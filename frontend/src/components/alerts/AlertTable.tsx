import { ArrowDown, ArrowUp, ArrowUpDown, Mail, MessageSquare } from 'lucide-react';
import type { AlertOut } from '../../api/types';
import { fmtDate, pct, relativeDate } from '../../utils/format';
import { StatusBadge, TierBadge } from './Badges';

/** Columns the backend can order by; anything else is rejected with a 400. */
export type AlertSort = 'detected_at' | 'area_ha' | 'confidence';
export type SortOrder = 'asc' | 'desc';

const sortable: { key: AlertSort; label: string; align: 'left' | 'right' }[] = [
  { key: 'area_ha', label: 'Area ha', align: 'right' },
  { key: 'confidence', label: 'Confidence', align: 'left' },
  { key: 'detected_at', label: 'Detected', align: 'left' },
];

function SortHeader({
  column,
  sort,
  order,
  onSort,
}: {
  column: (typeof sortable)[number];
  sort: AlertSort;
  order: SortOrder;
  onSort: (key: AlertSort) => void;
}) {
  const active = sort === column.key;
  const Icon = active ? (order === 'asc' ? ArrowUp : ArrowDown) : ArrowUpDown;
  return (
    <th
      scope="col"
      // aria-sort is what tells a screen reader this column is the one in use
      // and in which direction; the arrow glyph alone conveys nothing.
      aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : 'none'}
      className={`px-3 py-2 ${column.align === 'right' ? 'text-right' : 'text-left'}`}
    >
      <button
        type="button"
        onClick={() => onSort(column.key)}
        className={`focus-ring inline-flex cursor-pointer items-center gap-1 rounded uppercase transition-colors duration-200 hover:text-text ${
          column.align === 'right' ? 'flex-row-reverse' : ''
        } ${active ? 'text-text' : ''}`}
      >
        {column.label}
        <Icon size={12} aria-hidden className={active ? '' : 'opacity-40'} />
      </button>
    </th>
  );
}

export function AlertTable({
  alerts,
  onSelect,
  sort,
  order,
  onSort,
}: {
  alerts: AlertOut[];
  onSelect: (alert: AlertOut) => void;
  sort: AlertSort;
  order: SortOrder;
  onSort: (key: AlertSort) => void;
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="hidden min-h-0 flex-1 overflow-auto md:block">
        <table className="table-sticky w-full text-left text-[13px]">
          <caption className="sr-only">
            Detected forest-loss alerts, sorted by {sort.replace('_', ' ')} {order === 'asc' ? 'ascending' : 'descending'}
          </caption>
          <thead className="border-b border-border bg-surface-sunken text-[11px] uppercase tracking-[0.06em] text-muted">
            <tr>
              <th scope="col" className="px-3 py-2">Severity</th>
              <th scope="col" className="px-3 py-2">Region</th>
              <SortHeader column={sortable[0]} sort={sort} order={order} onSort={onSort} />
              <SortHeader column={sortable[1]} sort={sort} order={order} onSort={onSort} />
              <th scope="col" className="px-3 py-2">NDVI drop</th>
              <SortHeader column={sortable[2]} sort={sort} order={order} onSort={onSort} />
              <th scope="col" className="px-3 py-2">Status</th>
              <th scope="col" className="px-3 py-2">Notified</th>
            </tr>
          </thead>
          <tbody>
            {alerts.map((alert) => (
              <tr
                key={alert.id}
                tabIndex={0}
                role="button"
                aria-label={`Open alert detail for ${alert.area_ha.toFixed(1)} hectares in ${alert.aoi_name}`}
                onClick={() => onSelect(alert)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    onSelect(alert);
                  }
                }}
                className={`focus-ring group cursor-pointer border-b border-border-subtle transition-colors duration-150 last:border-0 hover:bg-accent-soft/60 ${
                  alert.status === 'false_positive' ? 'text-muted' : ''
                }`}
              >
                <td className="px-3 py-2"><TierBadge tier={alert.tier} /></td>
                <td className="px-3 py-2 font-medium">{alert.aoi_name}</td>
                <td className="px-3 py-2 text-right num tabular-nums">{alert.area_ha.toFixed(1)}</td>
                <td className="px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="num w-9 shrink-0">{pct(alert.confidence)}</span>
                    <span
                      className="h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-surface-inset"
                      role="img"
                      aria-label={`Confidence ${pct(alert.confidence)}`}
                    >
                      <span
                        className="block h-full rounded bg-faint transition-colors duration-200 group-hover:bg-[--accent]"
                        style={{ width: pct(alert.confidence) }}
                      />
                    </span>
                  </div>
                </td>
                <td className="px-3 py-2 num">{alert.ndvi_drop_mean.toFixed(2)}</td>
                <td className="px-3 py-2">
                  <div className="num">{fmtDate(alert.detected_at)}</div>
                  <div className="text-xs text-muted">{relativeDate(alert.detected_at)}</div>
                </td>
                <td className="px-3 py-2"><StatusBadge status={alert.status} /></td>
                <td className="px-3 py-2">
                  <span
                    className="inline-flex items-center gap-2 text-muted num"
                    title={`${alert.deliveries.sms} SMS, ${alert.deliveries.email} email`}
                  >
                    <MessageSquare size={14} aria-hidden />
                    {alert.deliveries.sms}
                    <Mail size={14} aria-hidden />
                    {alert.deliveries.email}
                    <span className="sr-only">
                      {alert.deliveries.sms} SMS and {alert.deliveries.email} email notifications sent
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Below 768px the table collapses to cards, per spec §3.2. */}
      <div className="grid min-h-0 flex-1 content-start gap-2 overflow-y-auto p-3 md:hidden">
        {alerts.map((alert) => (
          <button
            key={alert.id}
            type="button"
            onClick={() => onSelect(alert)}
            className={`focus-ring card card-interactive cursor-pointer p-3 text-left ${
              alert.status === 'false_positive' ? 'text-muted' : ''
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <TierBadge tier={alert.tier} />
              <StatusBadge status={alert.status} />
            </div>
            <div className="mt-2 text-xl font-semibold num">{alert.area_ha.toFixed(1)} ha</div>
            <div className="text-sm text-muted">{alert.aoi_name}</div>
            <div className="mt-1 flex flex-wrap gap-x-3 text-xs text-muted num">
              <span>{fmtDate(alert.detected_at)}</span>
              <span>Confidence {pct(alert.confidence)}</span>
              <span>NDVI {alert.ndvi_drop_mean.toFixed(2)}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
