import { ChevronLeft, ChevronRight } from 'lucide-react';

/**
 * Offset pagination footer for the list endpoints.
 *
 * `/api/alerts` and `/api/runs` both take `limit` and `offset` (max 500), but
 * no screen passed either, so every table silently showed only the server's
 * first 50 rows while the header reported a much larger total.
 */
export function Pagination({
  total,
  limit,
  offset,
  onOffsetChange,
  onLimitChange,
  label = 'records',
}: {
  total: number;
  limit: number;
  offset: number;
  onOffsetChange: (offset: number) => void;
  onLimitChange?: (limit: number) => void;
  label?: string;
}) {
  const first = total === 0 ? 0 : offset + 1;
  const last = Math.min(offset + limit, total);
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.max(1, Math.ceil(total / limit));

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-3 py-2.5 text-sm"
      aria-label={`${label} pagination`}
    >
      {/* One atomic status, not a bare number, so the announcement is meaningful. */}
      <p className="text-muted num" role="status" aria-atomic="true">
        {total === 0 ? `No ${label}` : `${first}–${last} of ${total.toLocaleString('en-IN')} ${label}`}
      </p>
      <div className="flex items-center gap-2">
        {onLimitChange && (
          <label className="flex items-center gap-1.5 text-muted">
            <span className="hidden sm:inline">Per page</span>
            <select
              className="focus-ring cursor-pointer rounded-md border border-border bg-surface px-2 py-1.5"
              value={limit}
              onChange={(event) => {
                onLimitChange(Number(event.target.value));
                onOffsetChange(0);
              }}
              aria-label="Rows per page"
            >
              {[25, 50, 100, 200].map((size) => (
                <option key={size} value={size}>{size}</option>
              ))}
            </select>
          </label>
        )}
        <span className="text-muted num">
          Page {page} of {pages}
        </span>
        <button
          type="button"
          className="focus-ring inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-border px-2.5 py-1.5 transition-colors duration-200 hover:bg-surface-inset disabled:cursor-not-allowed disabled:opacity-40"
          onClick={() => onOffsetChange(Math.max(0, offset - limit))}
          disabled={offset === 0}
        >
          <ChevronLeft size={15} aria-hidden /> Previous
        </button>
        <button
          type="button"
          className="focus-ring inline-flex min-h-9 cursor-pointer items-center gap-1 rounded-md border border-border px-2.5 py-1.5 transition-colors duration-200 hover:bg-surface-inset disabled:cursor-not-allowed disabled:opacity-40"
          onClick={() => onOffsetChange(offset + limit)}
          disabled={last >= total}
        >
          Next <ChevronRight size={15} aria-hidden />
        </button>
      </div>
    </nav>
  );
}
