import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { CircleMarker, GeoJSON, ImageOverlay, LayersControl, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { AlertOut, AoiOut, GeoJsonFeatureCollection, RunDetailOut } from '../../api/types';
import { ALL_REGIONS, useUiStore } from '../../store/uiStore';
import { TierBadge } from '../alerts/Badges';

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

const tierColor = { watch: '#f46036', alert: '#d7263d', critical: '#8b0000' };

function FocusAlert({ alerts }: { alerts: AlertOut[] }) {
  const map = useMap();
  const focusAlertId = useUiStore((state) => state.focusAlertId);
  const setFocusAlertId = useUiStore((state) => state.setFocusAlertId);
  useEffect(() => {
    const alert = alerts.find((item) => item.id === focusAlertId);
    if (alert) {
      map.flyTo([alert.centroid.lat, alert.centroid.lon], 14);
      setFocusAlertId(null);
    }
  }, [alerts, focusAlertId, map, setFocusAlertId]);
  return null;
}

/** Alerts a reviewer has dismissed are not findings; keep them off the map.
 *
 * They stay in the database, in `/api/alerts` and in the CSV export, where the
 * status filter can bring them back. Drawing them here would have made the
 * Aravalli generalisation failure -- 318 dismissed detections -- the largest
 * red cluster on the map.
 */
function isLiveAlert(alert: { status: string }) {
  return alert.status !== 'false_positive';
}

/** Track zoom so small detections can be drawn as markers when zoomed out. */
function useZoomLevel(initial: number) {
  const [zoom, setZoom] = useState(initial);
  useMapEvents({ zoomend: (event) => setZoom(event.target.getZoom()) });
  return zoom;
}

/** Alert centroids as fixed-pixel dots.
 *
 * Detections run from about 0.5 ha upward. At 10 m resolution that is roughly
 * a 70 m square, which falls below one screen pixel once the map is pulled
 * back past the AOI, so the polygons silently vanish and a region looks clean
 * when it is not. These markers keep every alert visible at any zoom.
 */
function AlertMarkers({ alerts }: { alerts: AlertOut[] }) {
  const zoom = useZoomLevel(11);
  if (zoom > 12) return null;
  return (
    <>
      {alerts.filter(isLiveAlert).map((alert) => (
        <CircleMarker
          key={alert.id}
          center={[alert.centroid.lat, alert.centroid.lon]}
          radius={alert.tier === 'critical' ? 7 : alert.tier === 'alert' ? 5 : 4}
          pathOptions={{
            color: tierColor[alert.tier],
            fillColor: tierColor[alert.tier],
            fillOpacity: 0.85,
            weight: 2,
          }}
        >
          <Popup>
            <strong>{alert.area_ha.toFixed(1)} ha</strong> &middot; {alert.tier}<br />
            {alert.aoi_name}<br />
            Confidence {Math.round(alert.confidence * 100)}% &middot; NDVI drop {alert.ndvi_drop_mean.toFixed(2)}<br />
            <small>{alert.status}</small>
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
}

function FitSelectedAoi({ aois }: { aois: AoiOut[] }) {
  const map = useMap();
  const selectedAoiId = useUiStore((state) => state.selectedAoiId);
  const flownTo = useRef<string | null>(null);
  useEffect(() => {
    // Only move when the selection itself changes, so panning and zooming by
    // hand is not undone on every refetch.
    if (!selectedAoiId || flownTo.current === selectedAoiId) return;
    // "All regions" has no single AOI to fly to, so frame every one of them.
    const geometries = selectedAoiId === ALL_REGIONS
      ? aois.map((item) => item.geometry)
      : [aois.find((item) => item.id === selectedAoiId)?.geometry];
    if (!geometries.length || geometries.some((geometry) => !geometry)) return;
    const bounds = L.geoJSON(geometries as never).getBounds();
    if (!bounds.isValid()) return;
    flownTo.current = selectedAoiId;
    map.flyToBounds(bounds, { padding: [40, 40], duration: 0.8 });
  }, [aois, map, selectedAoiId]);
  return null;
}

export function MapView({
  aois,
  alerts,
  alertGeoJson,
  latestRun,
  satelliteUrl,
  satelliteBounds,
  ndviUrl,
  forestMaskUrl,
  opacity,
}: {
  aois: AoiOut[];
  alerts: AlertOut[];
  alertGeoJson?: GeoJsonFeatureCollection;
  latestRun?: RunDetailOut;
  satelliteUrl?: string;
  satelliteBounds?: [[number, number], [number, number]];
  ndviUrl?: string;
  forestMaskUrl?: string;
  opacity: number;
}) {
  const showAlerts = useUiStore((state) => state.showAlerts);
  const showSatellite = useUiStore((state) => state.showSatellite);
  const showLossOverlay = useUiStore((state) => state.showLossOverlay);
  const showNdvi = useUiStore((state) => state.showNdvi);
  const showForestMask = useUiStore((state) => state.showForestMask);
  const overlayBounds = latestRun?.overlay_bounds
    ? [
        [latestRun.overlay_bounds[0], latestRun.overlay_bounds[1]],
        [latestRun.overlay_bounds[2], latestRun.overlay_bounds[3]],
      ] as [[number, number], [number, number]]
    : null;

  return (
    <MapContainer center={[22.84, 82.81]} zoom={11} className="h-full w-full">
      <LayersControl position="topright">
        <LayersControl.BaseLayer checked name="OpenStreetMap">
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="Esri World Imagery">
          <TileLayer attribution="Tiles &copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" />
        </LayersControl.BaseLayer>
        {showSatellite && satelliteUrl && satelliteBounds && (
          <LayersControl.Overlay checked name="Live GEE composite">
            <ImageOverlay url={satelliteUrl} bounds={satelliteBounds} opacity={0.78} />
          </LayersControl.Overlay>
        )}
      </LayersControl>
      <FitSelectedAoi aois={aois} />
      {aois.map((aoi) => (
        <GeoJSON key={aoi.id} data={aoi.geometry} style={{ color: aoi.active ? '#0f172a' : '#94a3b8', weight: 2, fillOpacity: 0.03 }} />
      ))}
      {showAlerts && alertGeoJson && (
        <GeoJSON
          data={alertGeoJson}
          filter={(feature) => isLiveAlert({ status: String(feature?.properties?.status ?? 'new') })}
          style={(feature) => ({
            color: tierColor[(feature?.properties?.tier as keyof typeof tierColor) ?? 'watch'],
            weight: 2,
            fillOpacity: 0.28,
          })}
          onEachFeature={(feature, layer) => {
            const alert = alerts.find((item) => item.id === feature.properties?.id);
            if (!alert) return;
            const popup = document.createElement('div');
            popup.innerHTML = `<strong>${alert.area_ha.toFixed(1)} ha</strong><br/>Confidence ${Math.round(alert.confidence * 100)}%<br/>NDVI drop ${alert.ndvi_drop_mean.toFixed(2)}<br/>${new Date(alert.detected_at).toLocaleDateString('en-IN')}`;
            layer.bindPopup(popup);
          }}
        />
      )}
      {showLossOverlay && latestRun?.overlay_url && overlayBounds && (
        <ImageOverlay url={latestRun.overlay_url} bounds={overlayBounds} opacity={opacity / 100} />
      )}
      {showNdvi && ndviUrl && overlayBounds && (
        <ImageOverlay url={ndviUrl} bounds={overlayBounds} opacity={Math.min(0.8, opacity / 100)} />
      )}
      {showForestMask && forestMaskUrl && overlayBounds && (
        <ImageOverlay url={forestMaskUrl} bounds={overlayBounds} opacity={Math.min(0.45, opacity / 100)} />
      )}
      {showAlerts && <AlertMarkers alerts={alerts} />}
      <FocusAlert alerts={alerts} />
    </MapContainer>
  );
}

export function SeverityLegend() {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-center justify-between"><TierBadge tier="watch" /><span className="text-muted">0.5-1 ha</span></div>
      <div className="flex items-center justify-between"><TierBadge tier="alert" /><span className="text-muted">1-10 ha</span></div>
      <div className="flex items-center justify-between"><TierBadge tier="critical" /><span className="text-muted">&gt;10 ha</span></div>
    </div>
  );
}
