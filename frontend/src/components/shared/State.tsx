import { AlertCircle, Inbox, RotateCw } from 'lucide-react';

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-md ${className}`} />;
}

export function LoadingState({ rows = 4 }: { rows?: number }) {
  return (
    <div className="space-y-2.5 p-4">
      <SkeletonBlock className="h-9 w-64" />
      {Array.from({ length: rows }).map((_, index) => (
        <SkeletonBlock
          key={index}
          className="h-11 w-full"
          // A uniform block reads as a loading bar; slight variation reads as
          // content arriving.
        />
      ))}
    </div>
  );
}

export function EmptyState({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="card flex min-h-56 flex-col items-center justify-center gap-3 p-8 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-surface-inset text-faint">
        <Inbox size={22} aria-hidden />
      </span>
      <p className="text-sm font-medium text-text-secondary">{title}</p>
      {action}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="tone-red rounded-lg border p-4 text-sm shadow-sm">
      <div className="flex items-center gap-2 font-semibold">
        <AlertCircle size={16} aria-hidden /> {message}
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="focus-ring mt-3 inline-flex h-9 cursor-pointer items-center gap-2 rounded-md border border-[#5c2328] bg-[--surface] px-3 font-medium text-[--text] transition-colors duration-200 hover:bg-[--surface-inset]"
        >
          <RotateCw size={14} aria-hidden /> Retry
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, meta }: { title: string; meta?: React.ReactNode }) {
  return (
    <div className="glass z-30 flex shrink-0 flex-wrap items-center justify-between gap-3 border-b px-4 py-2.5">
      <h1 className="text-[17px] font-semibold tracking-tight">{title}</h1>
      {meta && <div className="text-[13px] text-muted">{meta}</div>}
    </div>
  );
}

/**
 * Full-height page shell.
 *
 * Pages used to be a plain `<div>` whose content ended wherever it ended,
 * leaving the rest of the viewport empty — most visibly on Compare, where the
 * form occupied the top two-thirds and the remainder was dead space. This
 * pins the header, gives the body the remaining height exactly, and scrolls
 * inside it, so a page always fills the window and `h-full` means something to
 * the content within.
 *
 * `min-h-0` on the body is load-bearing: a flex child defaults to
 * `min-height: auto`, which refuses to shrink below its content and would
 * push the overflow onto the window instead of the panel.
 */
export function Page({
  title,
  meta,
  children,
  bodyClassName = 'p-4',
}: {
  title: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
  bodyClassName?: string;
}) {
  return (
    <div className="flex h-[calc(100vh-58px)] flex-col [height:calc(100dvh-58px)]">
      <PageHeader title={title} meta={meta} />
      <div className={`min-h-0 flex-1 overflow-y-auto ${bodyClassName}`}>{children}</div>
    </div>
  );
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`card ${className}`}>{children}</section>;
}
