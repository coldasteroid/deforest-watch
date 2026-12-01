// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AlertOut, AlertTier } from '../../api/types';
import { groupAlertsByRun } from './AnalyticsCharts';

const alert = (runId: string, tier: AlertTier, detectedAt: string): AlertOut =>
  ({
    id: `${runId}-${tier}-${detectedAt}`,
    aoi_id: 'aoi-1',
    aoi_name: 'PEKB Block',
    tier,
    status: 'new',
    area_ha: 1,
    confidence: 0.5,
    ndvi_drop_mean: 0.3,
    centroid: { lat: 22.8, lon: 82.8 },
    geometry: { type: 'Polygon', coordinates: [] },
    detected_at: detectedAt,
    notified_at: null,
    times_seen: 1,
    run_id: runId,
    thumbnail_url: null,
    deliveries: { sms: 0, email: 0, failed: 0 },
  }) as AlertOut;

describe('groupAlertsByRun', () => {
  it('groups by the real run id instead of fixed buckets', () => {
    // This chart previously plotted three fixed labels where only the first
    // bar came from data: the other two were hardcoded `[.., 1, 2]` numbers.
    const grouped = groupAlertsByRun([
      alert('run-a', 'watch', '2026-01-10T00:00:00Z'),
      alert('run-a', 'critical', '2026-01-11T00:00:00Z'),
      alert('run-b', 'alert', '2026-02-10T00:00:00Z'),
    ]);

    expect(grouped.runCount).toBe(2);
    expect(grouped.runIds).toEqual(['run-a', 'run-b']);
    // Severity totals belong to the run they came from.
    expect(grouped.series.watch).toEqual([1, 0]);
    expect(grouped.series.critical).toEqual([1, 0]);
    expect(grouped.series.alert).toEqual([0, 1]);
  });

  it('dates each run by its earliest detection, whatever order alerts arrive in', () => {
    const grouped = groupAlertsByRun([
      alert('run-a', 'watch', '2026-03-05T00:00:00Z'),
      alert('run-a', 'watch', '2026-01-02T00:00:00Z'),
    ]);
    expect(grouped.labels).toHaveLength(1);
    expect(grouped.labels[0]).toContain('2026');
    expect(grouped.series.watch).toEqual([2]);
  });

  it('keeps the most recent runs when there are more than the bar limit', () => {
    const many = Array.from({ length: 12 }, (_, index) =>
      alert(`run-${index}`, 'watch', `2026-01-${String(index + 1).padStart(2, '0')}T00:00:00Z`),
    );
    const grouped = groupAlertsByRun(many, 8);
    expect(grouped.runCount).toBe(12);
    expect(grouped.runIds).toHaveLength(8);
    // Oldest dropped, newest kept, and still in chronological order.
    expect(grouped.runIds[0]).toBe('run-4');
    expect(grouped.runIds[grouped.runIds.length - 1]).toBe('run-11');
  });

  it('returns nothing to plot for an empty alert list', () => {
    const grouped = groupAlertsByRun([]);
    expect(grouped.runCount).toBe(0);
    expect(grouped.labels).toEqual([]);
  });
});
