import { Download, Loader2, RotateCcw, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { downloadAlertsCsv } from '../api/client';
import type { AlertOut, AlertStatus, AlertTier } from '../api/types';
import { AlertDrawer } from '../components/alerts/AlertDrawer';
import { AlertTable, type AlertSort, type SortOrder } from '../components/alerts/AlertTable';
import { Pagination } from '../components/shared/Pagination';
import { useToasts } from '../components/shared/Toasts';
import { EmptyState, ErrorState, LoadingState, Page } from '../components/shared/State';
import { useAois } from '../hooks/useAois';
import { useAlerts } from '../hooks/useAlerts';
import { useConfig } from '../hooks/useConfig';
import { Button, selectClass } from '../components/shared/Ui';


export function AlertsPage() {
  const [tier, setTier] = useState('');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [aoiId, setAoiId] = useState('');
  const [since, setSince] = useState('');
  const [until, setUntil] = useState('');
  const [sort, setSort] = useState<AlertSort>('detected_at');
  const [order, setOrder] = useState<SortOrder>('desc');
  const [limit, setLimit] = useState(50);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<AlertOut | null>(null);
  const [exporting, setExporting] = useState(false);
  const { push } = useToasts();

  const filters = useMemo(
    () => ({
      tier: (tier as AlertTier) || undefined,
      status: (status as AlertStatus) || undefined,
      aoi_id: aoiId || undefined,
      since: since || undefined,
      until: until || undefined,
      search: search || undefined,
      sort,
      order,
      limit,
      offset,
    }),
    [tier, status, search, aoiId, since, until, sort, order, limit, offset],
  );

  const alerts = useAlerts(filters);
  const aois = useAois();
  const config = useConfig();

  /** Any filter change invalidates the current page offset. */
  const withFilter = <T,>(setter: (value: T) => void) => (value: T) => {
    setter(value);
    setOffset(0);
  };

  const toggleSort = (key: AlertSort) => {
    if (key === sort) {
      setOrder((current) => (current === 'asc' ? 'desc' : 'asc'));
    } else {
      setSort(key);
      // Dates and magnitudes are both most useful largest/newest first.
      setOrder('desc');
    }
    setOffset(0);
  };

  const filtersActive = Boolean(tier || status || search || aoiId || since || until);

  const resetFilters = () => {
    setTier('');
    setStatus('');
    setSearch('');
    setAoiId('');
    setSince('');
    setUntil('');
    setOffset(0);
  };

  const exportCsv = async () => {
    setExporting(true);
    try {
      // Export exactly what the filter bar selects, not the whole table.
      await downloadAlertsCsv(filters);
      push({ message: 'Alert CSV downloaded.', tone: 'success', ttl: 4000 });
    } catch (error) {
      push({
        message: (error as { detail?: string })?.detail ?? 'The export could not be generated.',
        tone: 'error',
        ttl: 0,
      });
    } finally {
      setExporting(false);
    }
  };

  const total = alerts.data?.total ?? 0;

  return (
    <Page
      title="Alerts"
      bodyClassName="flex min-h-0 flex-col gap-3 p-4"
      meta={
          <span className="num" role="status" aria-atomic="true">
            {total.toLocaleString('en-IN')} {total === 1 ? 'result' : 'results'}
            {filtersActive && ' (filtered)'}
          </span>
      }
    >
        {config.data && !config.data.notifications_enabled && (
          <p className="rounded-md border border-[#4a3a12] bg-[#221a08] px-3 py-2 text-sm text-[#fcd34d]">
            Notifications are disabled: alerts below are recorded but not dispatched to subscribers.
          </p>
        )}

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
            aria-label="Filter by severity"
            value={tier}
            onChange={(event) => withFilter(setTier)(event.target.value)}
          >
            <option value="">All severities</option>
            <option value="watch">Watch</option>
            <option value="alert">Alert</option>
            <option value="critical">Critical</option>
          </select>
          <select
            className={selectClass}
            aria-label="Filter by status"
            value={status}
            onChange={(event) => withFilter(setStatus)(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="new">New</option>
            <option value="verified">Verified</option>
            <option value="false_positive">False positive</option>
            <option value="resolved">Resolved</option>
          </select>
          <input
            className={selectClass}
            type="date"
            aria-label="Detected on or after"
            value={since}
            onChange={(event) => withFilter(setSince)(event.target.value)}
          />
          <input
            className={selectClass}
            type="date"
            aria-label="Detected on or before"
            value={until}
            onChange={(event) => withFilter(setUntil)(event.target.value)}
          />
          <label className="field flex h-9 min-w-[200px] flex-1 items-center gap-2 rounded-md border border-border bg-surface px-2.5 text-[13px] focus-within:border-[--accent] focus-within:shadow-[0_0_0_3px_rgb(37_99_235_/_0.12)]">
            <Search size={15} aria-hidden className="shrink-0 text-faint" />
            <span className="sr-only">Search alerts by region or ID</span>
            <input
              className="w-full bg-transparent outline-none"
              placeholder="Search region or alert ID"
              value={search}
              onChange={(event) => withFilter(setSearch)(event.target.value)}
            />
          </label>
          {filtersActive && (
            <Button variant="ghost" onClick={resetFilters}>
              <RotateCcw size={14} aria-hidden /> Clear
            </Button>
          )}
          <Button onClick={() => void exportCsv()} disabled={exporting || total === 0}>
            {exporting ? (
              <Loader2 size={15} aria-hidden className="motion-safe:animate-spin" />
            ) : (
              <Download size={15} aria-hidden />
            )}
            Export CSV
          </Button>
        </div>

        {alerts.isLoading && <LoadingState rows={8} />}
        {alerts.isError && (
          <ErrorState message="Alerts could not be loaded." onRetry={() => void alerts.refetch()} />
        )}
        {alerts.data && alerts.data.items.length === 0 && (
          <EmptyState
            title={filtersActive ? 'No alerts match these filters.' : 'No alerts recorded yet.'}
            action={
              filtersActive ? (
                <Button onClick={resetFilters}>Clear filters</Button>
              ) : undefined
            }
          />
        )}
        {alerts.data && alerts.data.items.length > 0 && (
          <div className="card flex min-h-0 flex-1 flex-col overflow-hidden">
            <AlertTable
              alerts={alerts.data.items}
              onSelect={setSelected}
              sort={sort}
              order={order}
              onSort={toggleSort}
            />
            <Pagination
              total={total}
              limit={limit}
              offset={offset}
              onOffsetChange={setOffset}
              onLimitChange={setLimit}
              label="alerts"
            />
          </div>
        )}
      <AlertDrawer alert={selected} onClose={() => setSelected(null)} />
    </Page>
  );
}
