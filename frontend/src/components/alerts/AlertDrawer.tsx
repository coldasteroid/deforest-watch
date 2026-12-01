import { Check, ExternalLink, ImageOff, Loader2, ThumbsDown, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { AlertOut } from '../../api/types';
import { useAlert } from '../../hooks/useAlerts';
import { availableVerdicts, useAlertActions, type AlertVerdict } from '../../hooks/useAlertActions';
import { useUiStore } from '../../store/uiStore';
import { fmtDateTime, pct } from '../../utils/format';
import { StatusBadge, TierBadge } from './Badges';

const verdictButton: Record<AlertVerdict, { label: string; icon: typeof Check; primary: boolean }> = {
  verified: { label: 'Verify', icon: Check, primary: true },
  false_positive: { label: 'Mark false positive', icon: ThumbsDown, primary: false },
  resolved: { label: 'Resolve', icon: Check, primary: false },
};

export function AlertDrawer({ alert, onClose }: { alert: AlertOut | null; onClose: () => void }) {
  const setFocusAlertId = useUiStore((state) => state.setFocusAlertId);
  const [note, setNote] = useState('');
  const [thumbnailFailed, setThumbnailFailed] = useState(false);
  // The detail endpoint carries the delivery and feedback history the list
  // response does not, so the drawer fetches it once it is open.
  const detail = useAlert(alert?.id);
  const actions = useAlertActions(() => onClose());

  // Reset per-alert state when the drawer moves to a different alert, or the
  // previous reviewer's note would be submitted against the next one.
  useEffect(() => {
    setNote('');
    setThumbnailFailed(false);
  }, [alert?.id]);

  // Escape closes the drawer; a keyboard user otherwise has to tab to the X.
  useEffect(() => {
    if (!alert) return undefined;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [alert, onClose]);

  const verdicts = useMemo(() => (alert ? availableVerdicts(alert.status) : []), [alert?.status]);

  if (!alert) return null;
  const history = detail.data?.feedback ?? [];
  const deliveries = detail.data?.deliveries_detail ?? [];

  return (
    <div
      className="fixed inset-0 z-[1000] bg-black/65 backdrop-blur-[2px] motion-safe:animate-fade-in"
      role="presentation"
      onClick={onClose}
    >
      <aside
        className="ml-auto flex h-full w-full max-w-[480px] flex-col overflow-y-auto border-l border-border bg-surface shadow-xl motion-safe:animate-slide-in-right"
        role="dialog"
        aria-modal="true"
        aria-label={`Alert detail, ${alert.area_ha.toFixed(1)} hectares in ${alert.aoi_name}`}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="glass sticky top-0 z-10 flex items-start justify-between gap-3 border-b px-4 py-3">
          <div>
            <div className="flex flex-wrap gap-2">
              <TierBadge tier={alert.tier} />
              <StatusBadge status={alert.status} />
            </div>
            <div className="mt-2 text-3xl font-semibold tracking-tight num">
              {alert.area_ha.toFixed(1)} <span className="text-lg font-medium text-muted">ha</span>
            </div>
          </div>
          <button
            type="button"
            className="focus-ring cursor-pointer rounded-md p-2 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text"
            onClick={onClose}
            aria-label="Close alert detail"
          >
            <X size={18} aria-hidden />
          </button>
        </header>

        <div className="flex-1 px-4 pb-4">
          <figure className="mt-4 overflow-hidden rounded-md border border-border bg-surface-inset">
            {alert.thumbnail_url && !thumbnailFailed ? (
              <img
                src={alert.thumbnail_url}
                alt={`Satellite detail of the ${alert.area_ha.toFixed(1)} hectare detection in ${alert.aoi_name}`}
                className="aspect-video w-full object-cover"
                loading="lazy"
                onError={() => setThumbnailFailed(true)}
              />
            ) : (
              <div className="flex aspect-video w-full flex-col items-center justify-center gap-2 text-sm text-muted">
                <ImageOff size={22} aria-hidden />
                {thumbnailFailed ? 'Thumbnail could not be loaded' : 'No thumbnail for this alert'}
              </div>
            )}
          </figure>

          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2.5 text-sm">
            <dt className="text-muted">Region</dt>
            <dd className="font-medium">{alert.aoi_name}</dd>
            <dt className="text-muted">Confidence</dt>
            <dd className="num">{pct(alert.confidence)}</dd>
            <dt className="text-muted">NDVI drop</dt>
            <dd className="num">{alert.ndvi_drop_mean.toFixed(2)}</dd>
            <dt className="text-muted">Detected</dt>
            <dd className="num">{fmtDateTime(alert.detected_at)}</dd>
            <dt className="text-muted">Times seen</dt>
            <dd className="num">{alert.times_seen}</dd>
            <dt className="text-muted">Run ID</dt>
            <dd className="truncate font-mono text-xs">{alert.run_id}</dd>
            <dt className="text-muted">Coordinates</dt>
            <dd className="num font-mono text-xs">
              {alert.centroid.lat.toFixed(4)}, {alert.centroid.lon.toFixed(4)}
            </dd>
          </dl>

          <section className="mt-4 rounded-md border border-border p-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">Deliveries</h3>
            <p className="mt-1.5 text-sm num">
              {alert.deliveries.sms} SMS · {alert.deliveries.email} email · {alert.deliveries.failed} failed
            </p>
            {deliveries.length > 0 && (
              <ul className="mt-2 space-y-1 border-t border-border pt-2 text-xs text-muted">
                {deliveries.map((delivery) => (
                  <li key={delivery.id} className="flex justify-between gap-2">
                    <span className="truncate">
                      {delivery.channel} to {delivery.recipient}
                    </span>
                    <span className={delivery.status === 'failed' ? 'shrink-0 text-danger' : 'shrink-0'}>
                      {delivery.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {history.length > 0 && (
            <section className="mt-3 rounded-md border border-border p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                Review history
              </h3>
              <ul className="mt-2 space-y-2 text-sm">
                {history.map((entry, index) => (
                  <li key={index} className="border-l-2 border-border pl-2.5">
                    <div className="text-xs text-muted num">
                      {entry.author} · {fmtDateTime(entry.created_at)}
                    </div>
                    <div className="font-medium">{entry.verdict.replace('_', ' ')}</div>
                    {entry.note && <p className="mt-0.5 text-muted">{entry.note}</p>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {verdicts.length > 0 ? (
            <section className="mt-4">
              <label className="block text-sm font-medium" htmlFor="alert-note">
                Note
              </label>
              <textarea
                id="alert-note"
                className="focus-ring mt-1 h-24 w-full resize-y rounded-md border border-border p-2 text-sm"
                placeholder="Ground report or follow-up action"
                value={note}
                onChange={(event) => setNote(event.target.value)}
              />
              <p className="mt-1 text-xs text-muted">
                Saved with the verdict and appended to the retraining export.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {verdicts.map((verdict) => {
                  const { label, icon: Icon, primary } = verdictButton[verdict];
                  const busy = actions.pendingVerdict === verdict;
                  return (
                    <button
                      key={verdict}
                      type="button"
                      className={`focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm font-medium transition-colors duration-200 disabled:cursor-not-allowed disabled:opacity-60 ${
                        primary
                          ? 'bg-[--accent] text-white hover:bg-[--accent-hover]'
                          : 'border border-border hover:bg-surface-inset'
                      }`}
                      disabled={actions.isPending}
                      onClick={() => actions.submit(alert.id, verdict, note)}
                    >
                      {busy ? (
                        <Loader2 size={15} className="motion-safe:animate-spin" aria-hidden />
                      ) : (
                        <Icon size={15} aria-hidden />
                      )}
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>
          ) : (
            <p className="mt-4 rounded-md border border-border bg-surface-sunken p-3 text-sm text-muted">
              This alert is resolved. No further review action is available.
            </p>
          )}

          <Link
            to="/"
            onClick={() => setFocusAlertId(alert.id)}
            className="focus-ring mt-4 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-[--info] hover:underline"
          >
            <ExternalLink size={14} aria-hidden /> View on map
          </Link>
        </div>
      </aside>
    </div>
  );
}
