import type { ReactNode } from 'react';

/**
 * Shared visual vocabulary.
 *
 * Before this, every page hand-rolled its own `rounded-md border border-border
 * bg-surface p-4`, so padding, radius and header treatment drifted between
 * screens and nothing carried elevation. These are the shapes the whole
 * dashboard is built from.
 */

/** Panel. `flush` omits body padding, for tables that reach the edges. */
export function Panel({
  title,
  eyebrow,
  action,
  children,
  flush = false,
  className = '',
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  flush?: boolean;
  className?: string;
}) {
  return (
    <section className={`card overflow-hidden ${className}`}>
      {(title || action) && (
        <header className="flex items-start justify-between gap-3 border-b border-border-subtle px-4 py-3">
          <div className="min-w-0">
            {eyebrow && <p className="eyebrow mb-0.5">{eyebrow}</p>}
            {title && <h2 className="text-[15px] font-semibold leading-tight">{title}</h2>}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </header>
      )}
      <div className={flush ? '' : 'p-4'}>{children}</div>
    </section>
  );
}

/** Sidebar grouping: a labelled block without the full panel chrome. */
export function Group({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <p className="eyebrow mb-2.5">{label}</p>
      {children}
    </div>
  );
}

const VARIANTS = {
  primary:
    'bg-[--accent] text-white shadow-sm hover:bg-[--accent-hover] hover:shadow-md active:translate-y-px',
  secondary:
    'bg-surface text-text-secondary border border-border shadow-xs hover:border-border-strong hover:bg-surface-sunken active:translate-y-px',
  ghost: 'text-muted hover:bg-surface-inset hover:text-text',
  danger:
    'bg-[--danger] text-white shadow-sm hover:opacity-90 active:translate-y-px',
} as const;

const SIZES = {
  sm: 'h-8 px-2.5 text-[13px] gap-1.5',
  md: 'h-9 px-3 text-sm gap-2',
  lg: 'h-11 px-4 text-sm gap-2',
  icon: 'h-8 w-8 justify-center',
} as const;

export function Button({
  variant = 'secondary',
  size = 'md',
  className = '',
  children,
  ...props
}: {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={`focus-ring inline-flex cursor-pointer items-center justify-center rounded-md font-medium transition-all duration-200 disabled:pointer-events-none disabled:opacity-50 ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

/** Labelled toggle row, as used by the map layer panel. */
export function Toggle({
  label,
  hint,
  checked,
  onChange,
  swatch,
}: {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (value: boolean) => void;
  swatch?: string;
}) {
  return (
    <label className="-mx-2 flex min-h-9 cursor-pointer items-center justify-between gap-3 rounded-md px-2 py-1 transition-colors duration-150 hover:bg-surface-inset">
      <span className="flex min-w-0 items-center gap-2">
        {swatch && (
          <span
            aria-hidden
            className="h-2.5 w-2.5 shrink-0 rounded-[3px] ring-1 ring-inset ring-white/15"
            style={{ background: swatch }}
          />
        )}
        <span className="min-w-0">
          <span className="block truncate text-[13px] text-text-secondary">{label}</span>
          {hint && <span className="block text-[11px] text-faint">{hint}</span>}
        </span>
      </span>
      <input
        type="checkbox"
        className="switch focus-ring"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  );
}

/** Range input whose filled track follows the value. */
export function Slider({
  id,
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  suffix = '%',
}: {
  id: string;
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  suffix?: string;
}) {
  const fill = ((value - min) / (max - min)) * 100;
  return (
    <div>
      <label className="flex items-baseline justify-between text-[13px] text-text-secondary" htmlFor={id}>
        {label}
        <span className="num text-[11px] font-medium text-muted">
          {value}
          {suffix}
        </span>
      </label>
      <input
        id={id}
        type="range"
        className="range focus-ring mt-1.5"
        // The track gradient reads this, so the filled portion matches the thumb.
        style={{ '--fill': `${fill}%` } as React.CSSProperties}
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </div>
  );
}

/** Shared class strings for native controls that stay native. */
export const selectClass =
  'select field focus-ring h-9 cursor-pointer rounded-md border border-border bg-surface px-2.5 text-[13px] text-text-secondary';

/**
 * Text field, width deliberately NOT included.
 *
 * `w-full` used to be baked in here. Tailwind resolves conflicting utilities
 * by their order in the generated stylesheet, not by the order they appear in
 * the class attribute, so a caller appending `w-24` did not reliably win — the
 * field stayed full width, wrapped onto its own line under its label, and
 * stranded the adjacent unit text. Callers state their own width.
 */
export const inputClass =
  'field focus-ring h-9 rounded-md border border-border bg-surface px-2.5 text-[13px]';

/** The common case: a field that fills its form column. */
export const inputFullClass = `${inputClass} w-full`;

/** Key/value row used in detail lists. */
export function Row({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <dt className="shrink-0 text-[13px] text-muted">{label}</dt>
      <dd className="num min-w-0 truncate text-right text-[13px] font-medium">{value}</dd>
    </div>
  );
}
