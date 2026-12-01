import { Plus, Radio, WifiOff } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import type { AlertOut } from '../api/types';
import { useAois } from '../hooks/useAois';
import { useAlertGeoJson, useAlerts } from '../hooks/useAlerts';
import { useLatestRun } from '../hooks/useRuns';
import { useLiveSnapshot } from '../hooks/useLiveSnapshot';
import { useWs } from '../hooks/useWs';
import { ALL_REGIONS, useUiStore } from '../store/uiStore';
import { RunStatusBadge } from '../components/alerts/Badges';
import { MapView, SeverityLegend } from '../components/map/MapView';
import { Group, Row, Slider, Toggle, selectClass } from '../components/shared/Ui';
import { EmptyState, ErrorState, LoadingState } from '../components/shared/State';
import { fmtDateTime, maybe } from '../utils/format';
import { AlertDrawer } from '../components/alerts/AlertDrawer';
import { useToasts } from '../components/shared/Toasts';

export function MapPage() {
  const aois = useAois();
  const selectedAoiId = useUiStore((state) => state.selectedAoiId);
  // The alert layer has to follow the region selector. Querying without
  // aoi_id drew every region's alerts over whichever region was selected, so
  // picking a region with no runs still showed another region's polygons
  // beside a "No successful run yet" card.
  // 'all' is an explicit choice, distinct from "nothing picked yet" (null),
  // which the effect below still resolves to a sensible default region.
  const showingAllRegions = selectedAoiId === ALL_REGIONS;
  const alertFilters = showingAllRegions || !selectedAoiId ? undefined : { aoi_id: selectedAoiId };
  // The list backs the polygon popups, and its route caps at 500, so ask for
  // the cap: at the default 50 every alert past the first page drew on the
  // map with no popup behind it.
  const alerts = useAlerts({ ...alertFilters, limit: 500 });
  const geoJson = useAlertGeoJson(alertFilters);
  const setSelectedAoiId = useUiStore((state) => state.setSelectedAoiId);
  const setFocusAlertId = useUiStore((state) => state.setFocusAlertId);
  const opacity = useUiStore((state) => state.overlayOpacity);
  const setOverlayOpacity = useUiStore((state) => state.setOverlayOpacity);
          const layers = useUiStore();
  const latestRun = useLatestRun(showingAllRegions ? undefined : selectedAoiId ?? undefined);
  const liveSnapshot = useLiveSnapshot();
  const ws = useWs(selectedAoiId ?? undefined);
  const [drawerAlert, setDrawerAlert] = useState<AlertOut | null>(null);
  const { push } = useToasts();

  // LiveFeed (spec §4.1): raise a toast for each `alert.created` message.
  // `useWs` already collected the messages, but nothing rendered them, so a
  // live detection arrived silently. Each event is announced once: the hook
  // keeps the last three in state, so this effect re-runs over messages it
  // has already seen.
  const announced = useRef(new Set<string>());
  useEffect(() => {
    const regionName = (aoiId: string) =>
      aois.data?.items.find((aoi) => aoi.id === aoiId)?.name ?? 'an unnamed region';

    // This screen is the default route and is left open for days at a time,
    // so the seen-event set is bounded rather than growing one key per event
    // for the lifetime of the tab. A Set keeps insertion order, so the oldest
    // keys go first, and the window is far larger than the three messages the
    // socket hook retains.
    const remember = (key: string) => {
      announced.current.add(key);
      if (announced.current.size > 500) {
        const oldest = announced.current.values().next().value;
        if (oldest !== undefined) announced.current.delete(oldest);
      }
    };

    ws.messages.forEach((message) => {
      if (message.type === 'alert.created') {
        const { alert_id: alertId, tier, area_ha: areaHa, aoi_id: aoiId } = message.payload;
        if (announced.current.has(alertId)) return;
        remember(alertId);
        push({
          message: `New ${tier} alert: ${areaHa.toFixed(1)} ha in ${regionName(aoiId)}.`,
          tone: tier === 'watch' ? 'info' : 'alert',
          action: { label: 'Show on map', onClick: () => setFocusAlertId(alertId) },
        });
        return;
      }
      // Run events matter on this screen too: the latest-run card changes
      // under the operator while a scheduled run completes.
      //
      // Only the run events, though. The socket also delivers the server's
      // own subscribe acknowledgement, which carries no `status`, and the
      // WsMessage union does not describe it because it is never modelled as
      // an event. Falling through to the run branch read `.replace` off
      // undefined and took the whole page down with an uncaught TypeError the
      // moment the socket connected.
      if (message.type !== 'run.started' && message.type !== 'run.finished') return;
      const { run_id: runId, status, aoi_id: aoiId, detections_count: detections } = message.payload;
      const eventKey = `${message.type}:${runId}`;
      if (announced.current.has(eventKey)) return;
      remember(eventKey);
      push({
        message:
          message.type === 'run.started'
            ? `Run started for ${regionName(aoiId)}.`
            : `Run ${(status ?? 'updated').replace(/_/g, ' ')} for ${regionName(aoiId)}${
                detections == null ? '' : `: ${detections} detections`
              }.`,
        tone: status === 'failed' ? 'error' : 'info',
        ttl: message.type === 'run.started' ? 5000 : 8000,
      });
    });
  }, [ws.messages, push, setFocusAlertId, aois.data]);

  // Open on the region that actually has a run, not on whichever AOI happens
  // to sort first: with no selection the latest-run query returns the newest
  // run across all regions, so its AOI is the one worth showing. Falling back
  // to the first active region keeps a sensible default before that resolves.
  useEffect(() => {
    // Wait for the latest-run query to settle: choosing a fallback while it is
    // still pending lands on a region that has no runs and the selection is
    // then never revisited.
    if (selectedAoiId || !aois.data?.items.length || latestRun.isLoading) return;
    const fromLatestRun = latestRun.data?.aoi_id
      && aois.data.items.find((aoi) => aoi.id === latestRun.data?.aoi_id)?.id;
    const firstActive = aois.data.items.find((aoi) => aoi.active)?.id;
    setSelectedAoiId(fromLatestRun || firstActive || aois.data.items[0].id);
  }, [aois.data, latestRun.data, latestRun.isLoading, selectedAoiId, setSelectedAoiId]);

  if (aois.isLoading || alerts.isLoading) return <LoadingState rows={8} />;
  if (aois.isError || alerts.isError) return <ErrorState message="Dashboard data could not be loaded." onRetry={() => void aois.refetch()} />;
  if (!aois.data?.items.length) {
    return (
      <div className="p-4">
        <EmptyState
          title="No regions yet."
          action={
            // This button previously had no handler at all.
            <Link
              to="/regions"
              className="focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-[--accent] px-3 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-[--accent-hover]"
            >
              <Plus size={15} aria-hidden /> Create region
            </Link>
          }
        />
      </div>
    );
  }
  // The run card and the alert polygons come from the database, never from
  // /api/live/snapshot. That endpoint runs an unfiltered NDVI-drop comparison
  // over the newest cached composite -- no forest mask, no model, no patch
  // tiering -- and used to replace both: its blob count stood in for the
  // detector's own result, and its blobs replaced the stored alert polygons on
  // the map. Its imagery rasters below are real and still drawn as layers.
  const displayedRun = latestRun.data;
  const liveBounds = liveSnapshot.data?.overlay_bounds
    ? [[liveSnapshot.data.overlay_bounds[0], liveSnapshot.data.overlay_bounds[1]], [liveSnapshot.data.overlay_bounds[2], liveSnapshot.data.overlay_bounds[3]]] as [[number, number], [number, number]]
    : undefined;
  const displayedAlertGeoJson = geoJson.data;
  // The snapshot always reads the newest cached composite, whatever region it
  // belongs to, so its rasters are only drawn when that is the region on
  // screen. Otherwise one region's imagery sits under another's outline.
  const selectedAoi = showingAllRegions ? undefined : aois.data.items.find((aoi) => aoi.id === selectedAoiId);
  const imagery = liveSnapshot.data && liveSnapshot.data.aoi_name === selectedAoi?.name
    ? liveSnapshot.data
    : undefined;

  return (
    <div className="grid h-[calc(100vh-58px)] grid-cols-1 [height:calc(100dvh-58px)] md:grid-cols-[292px_minmax(0,1fr)]">
      <aside className="flex flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-3.5">
        <Group label="Region">
          <select
            id="map-region"
            aria-label="Select the region to display"
            className={`${selectClass} w-full`}
            value={selectedAoiId ?? ''}
            onChange={(event) => setSelectedAoiId(event.target.value)}
          >
            <option value={ALL_REGIONS}>All regions</option>
            {aois.data.items.map((aoi) => (
              <option key={aoi.id} value={aoi.id}>{aoi.name}</option>
            ))}
          </select>
          {selectedAoi && (
            <p className="mt-1.5 num text-[11px] text-faint">
              {selectedAoi.area_km2.toLocaleString('en-IN')} km² · every {selectedAoi.cadence_days} days
              {!selectedAoi.active && ' · paused'}
            </p>
          )}
        </Group>

        <div className="h-px bg-border-subtle" />

        <Group label="Layers">
          <div className="space-y-0.5">
            <Toggle label="Alerts" checked={layers.showAlerts} onChange={(v) => layers.setLayer('showAlerts', v)} />
            <Toggle
              label="Live GEE composite"
              hint={imagery ? undefined : 'No cached composite'}
              checked={layers.showSatellite}
              onChange={(v) => layers.setLayer('showSatellite', v)}
            />
            <Toggle label="Loss overlay" checked={layers.showLossOverlay} onChange={(v) => layers.setLayer('showLossOverlay', v)} />
            <Toggle label="NDVI difference" checked={layers.showNdvi} onChange={(v) => layers.setLayer('showNdvi', v)} />
            <Toggle label="Forest mask" checked={layers.showForestMask} onChange={(v) => layers.setLayer('showForestMask', v)} />
          </div>
          <div className="mt-3">
            <Slider id="overlay-opacity" label="Overlay opacity" value={opacity} onChange={setOverlayOpacity} step={5} />
          </div>
        </Group>

        <div className="h-px bg-border-subtle" />

        <Group label="Severity">
          <SeverityLegend />
        </Group>

        <div className="h-px bg-border-subtle" />

        <Group label="Latest run">
          {displayedRun ? (
            <div className="rounded-lg border border-border bg-surface-sunken p-3">
              <div className="flex items-center justify-between gap-2">
                <RunStatusBadge status={displayedRun.status} />
                <span className="num text-[11px] text-faint">{fmtDateTime(displayedRun.started_at)}</span>
              </div>
              <p className="mt-2 truncate text-[13px] font-medium">{displayedRun.aoi_name}</p>
              <dl className="mt-1.5 divide-y divide-border-subtle">
                <Row label="Cloud" value={maybe(displayedRun.cloud_pct_mean, '%')} />
                <Row label="Detections" value={maybe(displayedRun.detections_count)} />
                <Row label="Model" value={displayedRun.model_version ?? 'NDVI baseline'} />
              </dl>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-border bg-surface-sunken p-3 text-[13px] text-muted">
              No successful run yet.
            </p>
          )}
          {imagery ? (
            <p className="mt-2 text-[11px] leading-snug text-faint">
              Imagery layers come from the newest cached composite ({imagery.aoi_name}). Unfiltered
              index imagery, not detector output.
            </p>
          ) : liveSnapshot.data ? (
            <p className="mt-2 text-[11px] leading-snug text-faint">
              No cached composite for this region, so the imagery layers are off. The newest covers{' '}
              {liveSnapshot.data.aoi_name}.
            </p>
          ) : null}
        </Group>

        <div
          className={`mt-auto flex items-center gap-2 rounded-lg border p-2.5 text-[12px] ${
            ws.connected
              ? 'tone-green'
              : 'tone-amber'
          }`}
        >
          {ws.connected ? (
            <>
              <Radio size={14} aria-hidden className="shrink-0" /> Live updates connected
            </>
          ) : (
            <>
              <WifiOff size={14} aria-hidden className="shrink-0" /> Live updates off; polling every 30s
            </>
          )}
        </div>
      </aside>

      <section className="relative min-h-[520px]">
        <MapView
          aois={aois.data.items}
          alerts={alerts.data?.items ?? []}
          alertGeoJson={displayedAlertGeoJson}
          latestRun={displayedRun}
          satelliteUrl={imagery?.satellite_url}
          satelliteBounds={imagery && liveBounds}
          ndviUrl={imagery?.change_url}
          forestMaskUrl={imagery?.forest_url}
          opacity={opacity}
          onOpenAlert={setDrawerAlert}
        />
      </section>
      <AlertDrawer alert={drawerAlert} onClose={() => setDrawerAlert(null)} />
    </div>
  );
}
