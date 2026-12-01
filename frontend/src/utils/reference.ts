/**
 * Published reference figures, kept out of `mocks/`.
 *
 * `AnalyticsCharts` previously imported `publishedReferenceHa` from
 * `mocks/fixtures.ts`, so a production build drew a line sourced from mock
 * data whether or not MSW was enabled. The value itself is a published
 * figure, not a fixture, so it belongs here with its provenance attached.
 */
export const publishedReference = {
  /** Cumulative PEKB-area forest loss, 2013-2025, from the published record. */
  cumulativeHa: 1013,
  label: 'Published reference',
  /** Shown next to the chart so the number is never read as a model output. */
  note:
    'Detected area is measured from the imagery each run composited; the sensor and window are ' +
    'recorded on the run. The published reference figure carries its own uncertainty and is not ' +
    'a detector output.',
} as const;

/**
 * Severity colours for charts, lifted for the dark surface.
 *
 * The specification (§3.1) fixes these as #f46036 / #d7263d / #8b0000, which
 * are authored against white. Measured against the chart surface here,
 * #8b0000 lands at 1.81:1 — invisible. These are the same three steps raised
 * into legibility; the ordering and meaning are untouched, and because the
 * three remain inseparable by hue alone every chart still prints its values.
 */
export const severityColor = {
  watch: '#ffa04d',
  alert: '#ff8080',
  critical: '#ff4d4d',
} as const;

/**
 * Status colours for the breakdown chart.
 *
 * Two of these (`false_positive`, `resolved`) are deliberately desaturated
 * greys and one falls below 3:1 against white, so the chart that uses them
 * must carry visible labels rather than relying on the swatch.
 */
export const statusColor = {
  new: '#4b8bff',
  verified: '#4ade80',
  false_positive: '#7c8a9a',
  resolved: '#b7c2d0',
} as const;
