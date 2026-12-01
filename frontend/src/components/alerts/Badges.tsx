import type { AlertStatus, AlertTier, RunStatus } from '../../api/types';

/**
 * Severity, status and run-state badges.
 *
 * Every badge carries its text label. The skill's palette validator measures
 * the three severity hues as inseparable — Watch against Alert is ΔE 11.7 at
 * normal vision, under the 15 floor — so the word is what conveys the tier and
 * the colour only reinforces it.
 */

const BASE =
  'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-5 whitespace-nowrap';

export function TierBadge({ tier }: { tier: AlertTier }) {
  const style = {
    watch: 'chip-watch',
    alert: 'tone-red',
    critical: 'chip-critical',
  }[tier];
  const dot = { watch: 'bg-[--watch]', alert: 'bg-[--alert]', critical: 'bg-surface/80' }[tier];
  const label = { watch: 'Watch', alert: 'Alert', critical: 'Critical' }[tier];
  return (
    <span className={`${BASE} ${style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {label}
    </span>
  );
}

export function StatusBadge({ status }: { status: AlertStatus }) {
  const labels: Record<AlertStatus, string> = {
    new: 'New',
    verified: 'Verified',
    false_positive: 'False positive',
    resolved: 'Resolved',
  };
  const style = {
    new: 'tone-blue',
    verified: 'tone-green',
    false_positive: 'tone-neutral',
    resolved: 'tone-neutral',
  }[status];
  const dot = {
    new: 'bg-[--info]',
    verified: 'bg-[--verified]',
    false_positive: 'bg-[--false-positive]',
    resolved: 'bg-[--resolved]',
  }[status];
  return (
    <span className={`${BASE} ${style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {labels[status]}
    </span>
  );
}

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const labels: Record<RunStatus, string> = {
    queued: 'Queued',
    running: 'Running',
    succeeded: 'Succeeded',
    failed: 'Failed',
    // Amber, informational. This is the normal outcome from mid-June to
    // September, when monsoon cloud blocks every pass, and must not read as
    // an error.
    skipped_no_clear_scene: 'No clear scene',
  };
  const style = {
    queued: 'tone-neutral',
    running: 'tone-blue',
    succeeded: 'tone-green',
    failed: 'tone-red',
    skipped_no_clear_scene: 'tone-amber',
  }[status];
  const dot = {
    queued: 'bg-faint',
    running: 'bg-[--accent] motion-safe:animate-pulse-dot',
    succeeded: 'bg-[--verified]',
    failed: 'bg-[--danger]',
    skipped_no_clear_scene: 'bg-[--warning]',
  }[status];
  return (
    <span className={`${BASE} ${style}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} aria-hidden />
      {labels[status]}
    </span>
  );
}
