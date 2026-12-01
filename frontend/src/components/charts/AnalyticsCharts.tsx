import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Filler,
  Legend,
  LinearScale,
  LineElement,
  PointElement,
  Tooltip,
  type Chart,
  type Plugin,
  type TooltipItem,
} from 'chart.js';
import { useMemo } from 'react';
import { Bar, Doughnut, Line } from 'react-chartjs-2';
import type { AlertOut, AlertStatus, TimeseriesPoint } from '../../api/types';
import { publishedReference, severityColor, statusColor } from '../../utils/reference';
import { fmtDate } from '../../utils/format';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  ArcElement,
  Filler,
  Tooltip,
  Legend,
);

// Chart.js draws to canvas, so it cannot read the CSS custom properties and
// these have to mirror the dark token values by hand.
const INK = '#e9eef5';
const MUTED = '#8a97a8';
const GRID = '#1e2732';
const SURFACE = '#151b25';
const SERIES = '#7dd3fc';

/** Recessive axes and grid, shared by the cartesian charts. */
const axisStyle = {
  grid: { color: GRID, drawTicks: false },
  border: { display: false },
  ticks: { color: MUTED, font: { size: 11 }, padding: 6 },
} as const;

const baseOptions = {
  responsive: true,
  maintainAspectRatio: false,
  interaction: { mode: 'index' as const, intersect: false },
  plugins: {
    legend: {
      position: 'bottom' as const,
      labels: { color: INK, boxWidth: 10, boxHeight: 10, usePointStyle: true, padding: 16 },
    },
    tooltip: {
      backgroundColor: SURFACE,
      titleColor: INK,
      bodyColor: INK,
      borderColor: '#35414f',
      borderWidth: 1,
      padding: 10,
      displayColors: true,
      cornerRadius: 7,
    },
  },
};

/**
 * Print each stacked segment's value inside the bar.
 *
 * The three severity colours are measurably inseparable by eye: Watch against
 * Alert is ΔE 11.7 at normal vision, below the 15 floor, and the specification
 * itself requires that "severity must never be carried by colour alone". The
 * legend plus these in-bar numbers are the secondary encoding that makes the
 * chart readable without distinguishing the hues. Written as a local plugin so
 * no extra dependency is needed.
 */
const segmentLabels: Plugin<'bar'> = {
  id: 'segmentLabels',
  afterDatasetsDraw(chart: Chart<'bar'>) {
    const { ctx } = chart;
    ctx.save();
    ctx.font = "600 11px 'Fira Sans', Inter, system-ui, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    chart.data.datasets.forEach((dataset, datasetIndex) => {
      const meta = chart.getDatasetMeta(datasetIndex);
      if (meta.hidden) return;
      meta.data.forEach((element, index) => {
        const value = Number(dataset.data[index] ?? 0);
        // Only label a segment tall enough to hold the glyph.
        const { height } = (element as unknown as { height: number });
        if (!value || height < 16) return;
        const { x, y } = element.getProps(['x', 'y'], true) as { x: number; y: number };
        const base = (element as unknown as { base: number }).base;
        // Dark ink on the lifted severity fills, which are light.
        ctx.fillStyle = '#1a0d0d';
        ctx.fillText(String(value), x, (y + base) / 2);
      });
    });
    ctx.restore();
  },
};

export function LossTimeSeries({ points }: { points: TimeseriesPoint[] }) {
  const labels = points.map((point) => point.t.slice(0, 4));
  return (
    <Line
      aria-label="Cumulative detected forest loss by year, against the published reference"
      data={{
        labels,
        datasets: [
          {
            label: 'Detected (cumulative)',
            data: points.map((point) => point.cumulative_ha),
            borderColor: SERIES,
            backgroundColor: 'rgba(125, 211, 252, 0.10)',
            borderWidth: 2,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: SERIES,
            tension: 0.25,
            fill: true,
          },
          {
            label: publishedReference.label,
            data: points.map(() => publishedReference.cumulativeHa),
            borderColor: MUTED,
            borderWidth: 2,
            borderDash: [6, 4],
            pointRadius: 0,
            pointHitRadius: 0,
            fill: false,
          },
        ],
      }}
      options={{
        ...baseOptions,
        scales: {
          x: { ...axisStyle, grid: { ...axisStyle.grid, display: false } },
          y: {
            ...axisStyle,
            title: { display: true, text: 'Hectares', color: MUTED, font: { size: 11 } },
            beginAtZero: true,
          },
        },
        plugins: {
          ...baseOptions.plugins,
          tooltip: {
            ...baseOptions.plugins.tooltip,
            callbacks: {
              label: (item: TooltipItem<'line'>) =>
                `${item.dataset.label}: ${(item.parsed.y ?? 0).toLocaleString('en-IN')} ha`,
            },
          },
        },
      }}
    />
  );
}

/**
 * Detections per run, by severity.
 *
 * This previously plotted three fixed labels — "Latest run", "Prior run",
 * "Backfill" — where only the first bar came from data and the other two were
 * hardcoded numbers (`[count('watch'), 1, 2]`). It now groups the alerts by
 * their actual `run_id`, so every bar is a real run.
 */
export type RunGrouping = {
  runCount: number;
  labels: string[];
  runIds: string[];
  series: { watch: number[]; alert: number[]; critical: number[] };
};

/** How many runs the bar chart shows before it starts dropping the oldest. */
export const MAX_RUN_BARS = 8;

/**
 * Group alerts by the run that produced them, oldest run first.
 *
 * Exported so the grouping is testable without a canvas. Each run is dated by
 * its earliest detection, which is stable however the alert list is paged.
 */
export function groupAlertsByRun(alerts: AlertOut[], maxBars = MAX_RUN_BARS): RunGrouping {
  const byRun = new Map<string, { detectedAt: string; watch: number; alert: number; critical: number }>();
  alerts.forEach((item) => {
    const bucket = byRun.get(item.run_id) ?? {
      detectedAt: item.detected_at,
      watch: 0,
      alert: 0,
      critical: 0,
    };
    bucket[item.tier] += 1;
    if (item.detected_at < bucket.detectedAt) bucket.detectedAt = item.detected_at;
    byRun.set(item.run_id, bucket);
  });

  // Oldest to newest, keeping only the most recent few so labels stay legible.
  const runs = [...byRun.entries()]
    .sort((a, b) => a[1].detectedAt.localeCompare(b[1].detectedAt))
    .slice(-maxBars);

  return {
    runCount: byRun.size,
    runIds: runs.map(([id]) => id),
    labels: runs.map(([, run]) => fmtDate(run.detectedAt)),
    series: {
      watch: runs.map(([, run]) => run.watch),
      alert: runs.map(([, run]) => run.alert),
      critical: runs.map(([, run]) => run.critical),
    },
  };
}

export function AlertsPerRunBar({ alerts }: { alerts: AlertOut[] }) {
  const { labels, series, runCount } = useMemo(() => groupAlertsByRun(alerts), [alerts]);

  if (!labels.length) {
    return <p className="flex h-full items-center justify-center text-sm text-muted">No alerts to group by run.</p>;
  }

  return (
    <>
      <Bar
        aria-label="Alerts per run, stacked by severity"
        plugins={[segmentLabels]}
        data={{
          labels,
          datasets: (['watch', 'alert', 'critical'] as const).map((tier) => ({
            label: tier[0].toUpperCase() + tier.slice(1),
            data: series[tier],
            backgroundColor: severityColor[tier],
            // A 2px surface gap keeps adjacent segments from fusing into one
            // block, which matters more than usual when the hues are this close.
            borderColor: SURFACE,
            borderWidth: { top: 2, right: 0, bottom: 0, left: 0 },
            borderSkipped: false,
            borderRadius: 2,
            maxBarThickness: 44,
          })),
        }}
        options={{
          ...baseOptions,
          scales: {
            x: { ...axisStyle, stacked: true, grid: { ...axisStyle.grid, display: false } },
            y: {
              ...axisStyle,
              stacked: true,
              beginAtZero: true,
              title: { display: true, text: 'Alerts', color: MUTED, font: { size: 11 } },
              ticks: { ...axisStyle.ticks, precision: 0 },
            },
          },
        }}
      />
      {runCount > labels.length && (
        <p className="mt-1 text-center text-xs text-muted">
          Showing the {labels.length} most recent of {runCount} runs on this page of alerts.
        </p>
      )}
    </>
  );
}

const STATUS_ORDER: AlertStatus[] = ['new', 'verified', 'false_positive', 'resolved'];
const STATUS_LABEL: Record<AlertStatus, string> = {
  new: 'New',
  verified: 'Verified',
  false_positive: 'False positive',
  resolved: 'Resolved',
};

/**
 * Status breakdown.
 *
 * Two of the four status colours are desaturated greys and `false_positive`
 * sits at 2.56:1 against white, under the 3:1 floor, so the figures are listed
 * beside the ring rather than left to the swatches alone.
 */
export function TierDonut({ alerts }: { alerts: AlertOut[] }) {
  const counts = STATUS_ORDER.map((status) => alerts.filter((item) => item.status === status).length);
  const total = counts.reduce((sum, count) => sum + count, 0);

  if (!total) {
    return <p className="flex h-full items-center justify-center text-sm text-muted">No alerts to break down.</p>;
  }

  return (
    <div className="flex h-full flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative h-full min-h-[180px] flex-1">
        <Doughnut
          aria-label="Alert status breakdown"
          data={{
            labels: STATUS_ORDER.map((status) => STATUS_LABEL[status]),
            datasets: [
              {
                data: counts,
                backgroundColor: STATUS_ORDER.map((status) => statusColor[status]),
                borderColor: SURFACE,
                borderWidth: 2,
                hoverOffset: 4,
              },
            ],
          }}
          options={{
            ...baseOptions,
            cutout: '62%',
            plugins: {
              ...baseOptions.plugins,
              legend: { display: false },
              tooltip: {
                ...baseOptions.plugins.tooltip,
                callbacks: {
                  label: (item: TooltipItem<'doughnut'>) =>
                    `${item.label}: ${item.parsed} (${Math.round((item.parsed / total) * 100)}%)`,
                },
              },
            },
          }}
        />
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold num">{total}</span>
          <span className="text-xs text-muted">alerts</span>
        </div>
      </div>
      {/* The table view the contrast result obliges, and the accessible name
          for the ring: identity never rests on the swatch. */}
      <table className="shrink-0 text-sm sm:w-44">
        <caption className="sr-only">Alert count by status</caption>
        <tbody>
          {STATUS_ORDER.map((status, index) => (
            <tr key={status} className="border-b border-border last:border-0">
              <th scope="row" className="py-1.5 pr-2 text-left font-normal">
                <span className="flex items-center gap-2">
                  <span
                    aria-hidden
                    className="h-2.5 w-2.5 shrink-0 rounded-sm ring-1 ring-inset ring-white/15"
                    style={{ background: statusColor[status] }}
                  />
                  {STATUS_LABEL[status]}
                </span>
              </th>
              <td className="py-1.5 text-right num font-medium">{counts[index]}</td>
              <td className="py-1.5 pl-2 text-right num text-muted">
                {Math.round((counts[index] / total) * 100)}%
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
