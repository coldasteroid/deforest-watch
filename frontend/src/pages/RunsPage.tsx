import { ChevronDown, CloudOff, RotateCcw } from 'lucide-react';
import { Fragment, useMemo, useState } from 'react';
import type { RunKind } from '../api/types';
import { RunStatusBadge } from '../components/alerts/Badges';
import { Pagination } from '../components/shared/Pagination';
import { EmptyState, ErrorState, LoadingState, Page } from '../components/shared/State';
import { useAois } from '../hooks/useAois';
import { useRuns } from '../hooks/useRuns';
import { fmtDate, fmtDateTime, maybe, seconds } from '../utils/format';
import { Button, selectClass } from '../components/shared/Ui';


const COLUMNS = 12;

export function RunsPage() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [status, setStatus] = useState('');
  const [aoiId, setAoiId] = useState('');
  const [kind, setKind] = useState('');
  const [limit, setLimit] = useState(50);
  const [offset, setOffset] = useState(0);

  const filters = useMemo(
    () => ({
      status: status || undefined,
      // These three were rendered as hardcoded <option> lists with no state,
      // so selecting a region or a run type changed nothing at all.
      aoi_id: aoiId || undefined,
      kind: kind || undefined,
      limit,
      offset,
    }),
    [status, aoiId, kind, limit, offset],
  );

  const runs = useRuns(filters);
  const aois = useAois();

  const withFilter = (setter: (value: string) => void) => (value: string) => {
    setter(value);
    setOffset(0);
  };

  const filtersActive = Boolean(status || aoiId || kind);
  const resetFilters = () => {
    setStatus('');
    setAoiId('');
    setKind('');
    setOffset(0);
  };

  const total = runs.data?.total ?? 0;

  return (
    <Page
      title="Runs"
      bodyClassName="flex min-h-0 flex-col gap-3 p-4"
      meta={
          <span className="num" role="status" aria-atomic="true">
            {total.toLocaleString('en-IN')} {total === 1 ? 'record' : 'records'}
            {filtersActive && ' (filtered)'}
          </span>
      }
    >
        <div className="card flex flex-wrap items-center gap-2 p-2.5">
          <select
            className={selectClass}
            aria-label="Filter by region"
            value={aoiId}
            onChange={(event) => withFilter(setAoiId)(event.target.value)}
          >
            <option value="">All regions</option>
            {aois.data?.items.map((aoi) => (
              <option key={aoi.id} value={aoi.id}>{aoi.name}</option>
            ))}
          </select>
          <select
            className={selectClass}
            aria-label="Filter by status"
            value={status}
            onChange={(event) => withFilter(setStatus)(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="queued">Queued</option>
            <option value="running">Running</option>
            <option value="succeeded">Succeeded</option>
            <option value="failed">Failed</option>
            <option value="skipped_no_clear_scene">No clear scene</option>
          </select>
          <select
            className={selectClass}
            aria-label="Filter by run type"
            value={kind}
            onChange={(event) => withFilter(setKind)(event.target.value)}
          >
            <option value="">All types</option>
            <option value="operational">Operational</option>
            <option value="annual">Annual backfill</option>
          </select>
          {filtersActive && (
            <Button variant="ghost" onClick={resetFilters}>
              <RotateCcw size={14} aria-hidden /> Clear
            </Button>
          )}
        </div>

        {runs.isLoading && <LoadingState rows={8} />}
        {runs.isError && (
          <ErrorState message="Runs could not be loaded." onRetry={() => void runs.refetch()} />
        )}
        {runs.data && runs.data.items.length === 0 && (
          <EmptyState
            title={filtersActive ? 'No runs match these filters.' : 'No runs recorded yet.'}
            action={
              filtersActive ? (
                <Button onClick={resetFilters}>Clear filters</Button>
              ) : undefined
            }
          />
        )}

        {runs.data && runs.data.items.length > 0 && (
          <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="min-h-0 flex-1 overflow-auto">
              <table className="table-sticky w-full text-left text-[13px]">
                <caption className="sr-only">Detector run log, newest first</caption>
                <thead className="border-b border-border bg-surface-sunken text-xs uppercase tracking-wide text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-2">Status</th>
                    <th scope="col" className="px-3 py-2">Region</th>
                    <th scope="col" className="px-3 py-2">Type</th>
                    <th scope="col" className="px-3 py-2">Sensor</th>
                    <th scope="col" className="px-3 py-2">Period</th>
                    <th scope="col" className="px-3 py-2 text-right">Cloud %</th>
                    <th scope="col" className="px-3 py-2 text-right">Chips</th>
                    <th scope="col" className="px-3 py-2 text-right">Detections</th>
                    <th scope="col" className="px-3 py-2 text-right">Alerts</th>
                    <th scope="col" className="px-3 py-2 text-right">Duration</th>
                    <th scope="col" className="px-3 py-2">Started</th>
                    <th scope="col" className="px-3 py-2"><span className="sr-only">Expand</span></th>
                  </tr>
                </thead>
                <tbody>
                  {runs.data.items.map((run) => {
                    const open = expanded === run.id;
                    return (
                      <Fragment key={run.id}>
                        <tr className="border-b border-border-subtle transition-colors duration-150 hover:bg-accent-soft/50">
                          <td className="px-3 py-2"><RunStatusBadge status={run.status} /></td>
                          <td className="px-3 py-2 font-medium">{run.aoi_name}</td>
                          <td className="px-3 py-2">{run.kind === 'annual' ? `Annual ${run.year ?? ''}`.trim() : 'Operational'}</td>
                          <td className="px-3 py-2">{run.sensor}</td>
                          <td className="px-3 py-2 num whitespace-nowrap text-xs">
                            {run.current_start ? `${fmtDate(run.current_start)} – ${fmtDate(run.current_end)}` : '—'}
                          </td>
                          <td className="px-3 py-2 text-right num">{maybe(run.cloud_pct_mean)}</td>
                          <td className="px-3 py-2 text-right num">
                            {run.chips_total == null ? '—' : `${run.chips_gated_in ?? 0}/${run.chips_total}`}
                          </td>
                          <td className="px-3 py-2 text-right num">{maybe(run.detections_count)}</td>
                          <td className="px-3 py-2 text-right num">{maybe(run.alerts_created)}</td>
                          <td className="px-3 py-2 text-right num">{seconds(run.duration_s)}</td>
                          <td className="px-3 py-2 num whitespace-nowrap text-xs">{fmtDateTime(run.started_at)}</td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              className="focus-ring cursor-pointer rounded p-1 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text"
                              onClick={() => setExpanded(open ? null : run.id)}
                              aria-expanded={open}
                              aria-label={`${open ? 'Collapse' : 'Expand'} run detail for ${run.aoi_name}`}
                            >
                              <ChevronDown
                                size={16}
                                aria-hidden
                                className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`}
                              />
                            </button>
                          </td>
                        </tr>
                        {open && (
                          <tr className="border-b border-border bg-surface-sunken">
                            <td colSpan={COLUMNS} className="px-3 py-3 text-sm">
                              <RunDetailBody run={run} />
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              total={total}
              limit={limit}
              offset={offset}
              onOffsetChange={setOffset}
              onLimitChange={setLimit}
              label="runs"
            />
          </div>
        )}
    </Page>
  );
}

function RunDetailBody({ run }: { run: import('../api/types').RunOut }) {
  if (run.status === 'skipped_no_clear_scene') {
    // Normal from mid-June to September. It must not read as a failure.
    return (
      <div className="flex gap-2.5 rounded-md border border-[#4a3a12] bg-[#221a08] p-3 text-[#fcd34d]">
        <CloudOff size={18} aria-hidden className="mt-0.5 shrink-0" />
        <p>
          No Sentinel-2 scene under 20% cloud in this window. Monsoon cover is heavy from mid-June
          to September. The next attempt is automatic in 48 hours.
        </p>
      </div>
    );
  }
  if (run.error) {
    return (
      <div className="rounded-md border border-[#4d2224] bg-[--critical-bg] p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-[--danger]">Run error</p>
        <pre className="mt-1.5 overflow-x-auto whitespace-pre-wrap font-mono text-xs text-[--danger]">
          {run.error}
        </pre>
      </div>
    );
  }
  return (
    <dl className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2 lg:grid-cols-3">
      <Detail label="Model" value={run.model_version ?? 'NDVI threshold detector'} />
      <Detail label="Trigger" value={run.trigger} />
      <Detail
        label="Baseline window"
        value={run.baseline_start ? `${fmtDate(run.baseline_start)} – ${fmtDate(run.baseline_end)}` : '—'}
      />
      <Detail
        label="Seasonal window"
        value={run.seasonal_start ? `${fmtDate(run.seasonal_start)} – ${fmtDate(run.seasonal_end)}` : '—'}
      />
      <Detail label="Alerts deduplicated" value={maybe(run.alerts_deduped)} />
      <Detail label="Finished" value={fmtDateTime(run.finished_at)} />
    </dl>
  );
}

function Detail({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="flex justify-between gap-3 border-b border-border/60 py-0.5 last:border-0">
      <dt className="text-muted">{label}</dt>
      <dd className="num text-right">{value}</dd>
    </div>
  );
}

/** Kept exported so the run-type labels stay in one place if more kinds appear. */
export const runKindLabel = (kind: RunKind) => (kind === 'annual' ? 'Annual backfill' : 'Operational');
