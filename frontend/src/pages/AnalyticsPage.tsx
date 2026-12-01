import { Leaf, ShieldCheck, Siren, Wind } from 'lucide-react';
import { useState } from 'react';
import { AlertsPerRunBar, LossTimeSeries, TierDonut } from '../components/charts/AnalyticsCharts';
import { Card, EmptyState, ErrorState, LoadingState, Page } from '../components/shared/State';
import { useAlerts } from '../hooks/useAlerts';
import { useAois } from '../hooks/useAois';
import { useConfig } from '../hooks/useConfig';
import { useSdgMetrics, useTimeseries } from '../hooks/useMetrics';
import { publishedReference } from '../utils/reference';
import { selectClass } from '../components/shared/Ui';

export function AnalyticsPage() {
  // `percent_of_aoi` is null unless a region filter is applied, and no screen
  // offered one, so the caption could never be shown at all.
  const [aoiId, setAoiId] = useState('');
  const regionFilter = aoiId || undefined;

  const aois = useAois();
  const config = useConfig();
  const metrics = useSdgMetrics(regionFilter);
  const timeseries = useTimeseries(regionFilter);
  // The charts summarise alerts, so they have to follow the same region.
  const alerts = useAlerts({ aoi_id: regionFilter, limit: 500 });

  const selectorLabel = aoiId
    ? aois.data?.items.find((aoi) => aoi.id === aoiId)?.name ?? 'Selected region'
    : 'All regions';

  const selector = (
    <label className="flex items-center gap-2 text-sm">
      <span className="text-muted">Region</span>
      <select
        className={selectClass}
        value={aoiId}
        onChange={(event) => setAoiId(event.target.value)}
        aria-label="Limit analytics to a region"
      >
        <option value="">All regions</option>
        {aois.data?.items.map((aoi) => (
          <option key={aoi.id} value={aoi.id}>{aoi.name}</option>
        ))}
      </select>
    </label>
  );

  if (metrics.isLoading || timeseries.isLoading) return <LoadingState rows={6} />;
  if (metrics.isError || timeseries.isError) {
    return <ErrorState message="Analytics could not be loaded." onRetry={() => void metrics.refetch()} />;
  }
  if (!metrics.data || !timeseries.data) return <EmptyState title="No metrics available yet." />;

  // The plotted range has to come from the data. A hardcoded "2013-2025" here
  // claimed a Landsat era that the loaded series does not contain.
  const years = timeseries.data.points.map((point) => new Date(point.t).getUTCFullYear()).filter(Number.isFinite);
  const coverage = years.length
    ? Math.min(...years) === Math.max(...years)
      ? `${years[0]}`
      : `${Math.min(...years)}–${Math.max(...years)}`
    : '';

  const stats = [
    {
      label: 'Forest loss detected',
      value: `${metrics.data.hectares_detected.toLocaleString('en-IN')} ha`,
      // Render an em dash, never "0%", when the API returns null.
      caption: metrics.data.percent_of_aoi == null ? null : `${metrics.data.percent_of_aoi}% of this region`,
      fallbackCaption: 'Select a region for its share of area',
      icon: Leaf,
    },
    {
      label: 'CO₂ equivalent',
      value: `${Math.round(metrics.data.co2e_tonnes).toLocaleString('en-IN')} t`,
      caption: `At ${config.data?.carbon_stock_tc_per_ha ?? '—'} tC/ha`,
      icon: Wind,
    },
    {
      label: 'Alerts dispatched',
      value: metrics.data.alerts_sent.toLocaleString('en-IN'),
      caption: config.data && !config.data.notifications_enabled ? 'Notifications disabled' : null,
      icon: Siren,
    },
    {
      label: 'Verified',
      value: `${metrics.data.verified} of ${metrics.data.alerts_total}`,
      caption:
        metrics.data.alerts_total > 0
          ? `${Math.round((metrics.data.verified / metrics.data.alerts_total) * 100)}% reviewed`
          : null,
      icon: ShieldCheck,
    },
  ];

  return (
    <Page title="Analytics" meta={selector} bodyClassName="flex min-h-0 flex-col gap-3 p-4">
        {!config.data?.model_version && (
          <p className="rounded-md border border-[#4a3a12] bg-[#221a08] px-3 py-2 text-sm text-[#fcd34d]">
            No model is loaded: detections are currently from the NDVI threshold detector.
          </p>
        )}

        <div className="grid shrink-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {stats.map(({ label, value, caption, fallbackCaption, icon: Icon }) => (
            <Card key={label} className="card-interactive group p-4">
              <div className="flex items-start justify-between gap-2">
                <h2 className="eyebrow">{label}</h2>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-surface-inset text-faint transition-colors duration-200 group-hover:bg-accent-soft group-hover:text-[--accent]">
                  <Icon size={15} aria-hidden />
                </span>
              </div>
              <p className="num mt-2.5 text-[26px] font-semibold leading-none tracking-tight">{value}</p>
              <p className="mt-1.5 text-[12px] text-muted">
                {caption ?? fallbackCaption ?? '—'}
              </p>
            </Card>
          ))}
        </div>

        <Card className="flex min-h-[300px] flex-[2] flex-col p-4">
          <h2 className="shrink-0 text-[15px] font-semibold tracking-tight">
            Cumulative forest loss{coverage && `, ${coverage}`}
            <span className="ml-2 text-sm font-normal text-muted">{selectorLabel}</span>
          </h2>
          <div className="mt-3 min-h-0 flex-1">
            <LossTimeSeries points={timeseries.data.points} />
          </div>
          <p className="mt-3 max-w-3xl shrink-0 text-[12px] text-muted">{publishedReference.note}</p>
        </Card>

        <div className="grid min-h-[260px] flex-1 grid-cols-1 gap-3 xl:grid-cols-2">
          <Card className="flex min-h-0 flex-col p-4">
            <h2 className="shrink-0 text-[15px] font-semibold tracking-tight">Detections per run by severity</h2>
            <div className="mt-3 min-h-0 flex-1">
              {alerts.isLoading ? (
                <LoadingState rows={3} />
              ) : (
                <AlertsPerRunBar alerts={alerts.data?.items ?? []} />
              )}
            </div>
          </Card>
          <Card className="flex min-h-0 flex-col p-4">
            <h2 className="shrink-0 text-[15px] font-semibold tracking-tight">Status breakdown</h2>
            <div className="mt-3 min-h-0 flex-1">
              {alerts.isLoading ? (
                <LoadingState rows={3} />
              ) : (
                <TierDonut alerts={alerts.data?.items ?? []} />
              )}
            </div>
          </Card>
        </div>
    </Page>
  );
}
