import L from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { CircleMarker, GeoJSON, ImageOverlay, LayersControl, MapContainer, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import type { AlertOut, AoiOut, GeoJsonFeatureCollection, RunDetailOut } from '../../api/types';
import { ALL_REGIONS, useUiStore } from '../../store/uiStore';
import { TierBadge } from '../alerts/Badges';
import { AlertPopup } from './AlertPopup';

delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Lifted severity hues. The specification's values assume a white basemap;
// against dark tiles #8b0000 is indistinguishable from the terrain, so these
// are the same three steps raised into legibility. Ordering and meaning are
// unchanged, and the popup still names the tier in text.
const tierColor = { watch: '#ffa04d', alert: '#ff6b6b', critical: '#ff3b3b' };

/** Track zoom so small detections can be drawn as markers when zoomed out. */
function useZoomLevel(initial: number) {
  const [zoom, setZoom] = useState(initial);
  useMapEvents({ zoomend: (event) => setZoom(event.target.getZoom()) });
  return zoom;
}

/** Alert centroids as fixed-pixel dots, for when the map is pulled back.
 *
 * Detections start around 0.5 ha, roughly a 70 m square. Once the view covers
 * more than one AOI that is under a screen pixel, so the polygons disappear
 * and a region with real clearing looks clean.
 *
 * Dismissed alerts are left out. The polygons above still draw them faintly,
 * which reads correctly when zoomed into one region, but 318 dismissed
 * Aravalli detections stacked into the largest red cluster on the map at the
 * zoom where these markers matter.
 */
function AlertMarkers({ alerts, onOpenDetails }: {
  alerts: AlertOut[];
  onOpenDetails: (alert: AlertOut) => void;
}) {
  const zoom = useZoomLevel(11);
  if (zoom > 12) return null;
  return (
    <>
      {alerts.filter((alert) => alert.status !== 'false_positive').map((alert) => (
        <CircleMarker
          key={alert.id}
          center={[alert.centroid.lat, alert.centroid.lon]}
          radius={alert.tier === 'critical' ? 7 : alert.tier === 'alert' ? 5 : 4}
          pathOptions={{ color: tierColor[alert.tier], fillColor: tierColor[alert.tier], fillOpacity: 0.85, weight: 2 }}
        >
          <Popup minWidth={232}>
            <AlertPopup alert={alert} onOpenDetails={onOpenDetails} />
          </Popup>
        </CircleMarker>
      ))}
    </>
  );
}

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
  onOpenAlert,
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
  onOpenAlert: (alert: AlertOut) => void;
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
        {/* Dark basemap first: a light tile layer inside a dark shell is a
            glaring white rectangle, and it also washes out the detection
            overlays drawn on top of it. The light and satellite layers stay
            available for anyone who wants them. */}
        {/* Satellite is the default rather than CARTO's dark basemap, which
            now answers unkeyed requests with a tile that reads "API KEY
            REQUIRED" -- 2.5 KB of watermark instead of a map, tiled across
            the whole viewport. Esri World Imagery needs no key, is dark
            enough for this theme, and shows standing forest against cleared
            ground directly, which is what the detections are drawn over. */}
        <LayersControl.BaseLayer checked name="Satellite">
          <TileLayer attribution="Tiles &copy; Esri" url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}" maxZoom={19} />
        </LayersControl.BaseLayer>
        <LayersControl.BaseLayer name="OpenStreetMap">
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        </LayersControl.BaseLayer>
        {showSatellite && satelliteUrl && satelliteBounds && (
          <LayersControl.Overlay checked name="Live GEE composite">
            <ImageOverlay url={satelliteUrl} bounds={satelliteBounds} opacity={0.78} />
          </LayersControl.Overlay>
        )}
      </LayersControl>
      <FitSelectedAoi aois={aois} />
      {aois.map((aoi) => (
        <GeoJSON key={aoi.id} data={aoi.geometry} style={{ color: aoi.active ? '#7dd3fc' : '#64717f', weight: 2, fillOpacity: 0.04, dashArray: aoi.active ? undefined : '5 4' }} />
      ))}
      {showAlerts && alertGeoJson?.features.map((feature) => {
        const alert = alerts.find((item) => item.id === feature.properties?.id);
        const tier = (feature.properties?.tier as keyof typeof tierColor) ?? 'watch';
        // One layer per feature, rather than a single GeoJSON with
        // `bindPopup(innerHTML)`: a string popup cannot carry the review
        // handlers the popup needs, so the actions were previously missing.
        return (
          <GeoJSON
            key={(feature.properties?.id as string) ?? JSON.stringify(feature.geometry)}
            data={feature}
            style={{
              color: tierColor[tier],
              weight: 2,
              fillOpacity: alert?.status === 'false_positive' ? 0.08 : 0.28,
              dashArray: alert?.status === 'false_positive' ? '4 3' : undefined,
            }}
          >
            {alert && (
              <Popup minWidth={232}>
                <AlertPopup alert={alert} onOpenDetails={onOpenAlert} />
              </Popup>
            )}
          </GeoJSON>
        );
      })}
      {showLossOverlay && latestRun?.overlay_url && overlayBounds && (
        <ImageOverlay url={latestRun.overlay_url} bounds={overlayBounds} opacity={opacity / 100} />
      )}
      {showNdvi && ndviUrl && overlayBounds && (
        <ImageOverlay url={ndviUrl} bounds={overlayBounds} opacity={Math.min(0.8, opacity / 100)} />
      )}
      {showForestMask && forestMaskUrl && overlayBounds && (
        <ImageOverlay url={forestMaskUrl} bounds={overlayBounds} opacity={Math.min(0.45, opacity / 100)} />
      )}
      {showAlerts && <AlertMarkers alerts={alerts} onOpenDetails={onOpenAlert} />}
      <FocusAlert alerts={alerts} />
    </MapContainer>
  );
}

export function SeverityLegend() {
  // Swatch plus text label plus range. The hues alone are measurably
  // inseparable (Watch against Alert is ΔE 11.7 at normal vision), so the
  // written label is load-bearing, not decoration.
  const rows = [
    { tier: 'watch' as const, label: 'Watch', range: '0.5–1 ha' },
    { tier: 'alert' as const, label: 'Alert', range: '1–10 ha' },
    { tier: 'critical' as const, label: 'Critical', range: '> 10 ha' },
  ];
  return (
    <ul className="space-y-1">
      {rows.map(({ tier, label, range }) => (
        <li key={tier} className="flex items-center gap-2 text-[13px]">
          <span
            aria-hidden
            className="h-3 w-3 shrink-0 rounded-[3px] ring-1 ring-inset ring-white/15"
            style={{ background: tierColor[tier] }}
          />
          <span className="flex-1 text-text-secondary">{label}</span>
          <span className="num text-[11px] text-faint">{range}</span>
        </li>
      ))}
    </ul>
  );
}
