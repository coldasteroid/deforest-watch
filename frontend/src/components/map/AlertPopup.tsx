import { Check, Loader2, PanelRightOpen, ThumbsDown } from 'lucide-react';
import type { AlertOut } from '../../api/types';
import { useAlertActions } from '../../hooks/useAlertActions';
import { fmtDate, pct } from '../../utils/format';
import { StatusBadge, TierBadge } from '../alerts/Badges';

/**
 * Map popup for a single alert.
 *
 * Spec §4.1 requires Verify / False positive / Open details buttons here. The
 * previous implementation built the popup with `layer.bindPopup(innerHTML)`,
 * which cannot carry a React handler, so the popup was read-only text and a
 * reviewer had to leave the map to record anything.
 */
export function AlertPopup({
  alert,
  onOpenDetails,
}: {
  alert: AlertOut;
  onOpenDetails: (alert: AlertOut) => void;
}) {
  const actions = useAlertActions();
  const reviewable = alert.status !== 'resolved';

  return (
    <div className="min-w-[232px] font-sans">
      <div className="flex flex-wrap items-center gap-1.5">
        <TierBadge tier={alert.tier} />
        <StatusBadge status={alert.status} />
      </div>
      {/* Area is the largest element in the popup, per spec §4.1. */}
      <p className="mt-2 text-2xl font-semibold leading-none num">
        {alert.area_ha.toFixed(1)} <span className="text-base font-medium text-muted">ha</span>
      </p>
      <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-xs">
        <dt className="text-muted">Confidence</dt>
        <dd className="num text-right">{pct(alert.confidence)}</dd>
        <dt className="text-muted">NDVI drop</dt>
        <dd className="num text-right">{alert.ndvi_drop_mean.toFixed(2)}</dd>
        <dt className="text-muted">Detected</dt>
        <dd className="num text-right">{fmtDate(alert.detected_at)}</dd>
        <dt className="text-muted">Coordinates</dt>
        <dd className="num text-right font-mono">
          {alert.centroid.lat.toFixed(4)}, {alert.centroid.lon.toFixed(4)}
        </dd>
      </dl>
      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-border pt-2.5">
        {reviewable && (
          <>
            <button
              type="button"
              disabled={actions.isPending}
              onClick={() => actions.submit(alert.id, 'verified')}
              className="focus-ring inline-flex cursor-pointer items-center gap-1 rounded-md bg-[--accent] px-2 py-1.5 text-xs font-medium text-white transition-colors duration-200 hover:bg-[--accent-hover] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {actions.pendingVerdict === 'verified' ? (
                <Loader2 size={13} aria-hidden className="motion-safe:animate-spin" />
              ) : (
                <Check size={13} aria-hidden />
              )}
              Verify
            </button>
            <button
              type="button"
              disabled={actions.isPending}
              onClick={() => actions.submit(alert.id, 'false_positive')}
              className="focus-ring inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs transition-colors duration-200 hover:bg-surface-inset disabled:cursor-not-allowed disabled:opacity-60"
            >
              {actions.pendingVerdict === 'false_positive' ? (
                <Loader2 size={13} aria-hidden className="motion-safe:animate-spin" />
              ) : (
                <ThumbsDown size={13} aria-hidden />
              )}
              False positive
            </button>
          </>
        )}
        <button
          type="button"
          onClick={() => onOpenDetails(alert)}
          className="focus-ring inline-flex cursor-pointer items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs transition-colors duration-200 hover:bg-surface-inset"
        >
          <PanelRightOpen size={13} aria-hidden /> Open details
        </button>
      </div>
    </div>
  );
}
