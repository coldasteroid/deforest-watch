import { X } from 'lucide-react';
import { useEffect } from 'react';
import type { ReactNode } from 'react';

/** Close an overlay on Escape; a keyboard user otherwise has to find the X. */
function useEscapeToClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
}

export function StatCard({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return <section className="rounded-md border border-border bg-surface p-4">
    <p className="text-xs font-medium uppercase tracking-wide text-muted">{label}</p>
    <p className="mt-2 text-2xl font-semibold tracking-tight num">{value}</p>
    {note && <p className="mt-1 text-xs text-muted">{note}</p>}
  </section>;
}

export function DataTable<T>({ items, columns, getKey, empty = 'No records.' }: {
  items: T[];
  columns: { key: string; label: string; render: (item: T) => ReactNode }[];
  getKey: (item: T) => string;
  empty?: ReactNode;
}) {
  if (!items.length) return <div className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted">{empty}</div>;
  return <div className="overflow-x-auto rounded-md border border-border bg-surface">
    <table className="w-full text-left text-sm"><thead className="border-b border-border bg-surface-sunken text-xs uppercase text-muted"><tr>
      {columns.map((column) => <th key={column.key} className="px-3 py-2">{column.label}</th>)}
    </tr></thead><tbody>{items.map((item) => <tr key={getKey(item)} className="border-b border-border last:border-0">
      {columns.map((column) => <td key={column.key} className="px-3 py-2">{column.render(item)}</td>)}
    </tr>)}</tbody></table>
  </div>;
}

export function Drawer({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useEscapeToClose(open, onClose);
  if (!open) return null;
  return <div className="fixed inset-0 z-[1000] bg-black/65" role="presentation" onClick={onClose}>
    <aside className="absolute right-0 top-0 h-full w-full max-w-[480px] overflow-y-auto border-l border-border bg-surface p-5 shadow-xl motion-safe:animate-slide-in-right" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2><button type="button" className="focus-ring cursor-pointer rounded p-1 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text" onClick={onClose} aria-label={`Close ${title}`}><X size={18} aria-hidden /></button></div>
      <div className="mt-4">{children}</div>
    </aside>
  </div>;
}

export function Modal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useEscapeToClose(open, onClose);
  if (!open) return null;
  return <div className="fixed inset-0 z-[1001] flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px] motion-safe:animate-fade-in" role="presentation" onClick={onClose}>
    <section className="w-full max-w-lg rounded-xl border border-border bg-surface p-5 shadow-xl motion-safe:animate-scale-in" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
      <div className="flex items-center justify-between gap-3"><h2 className="text-lg font-semibold">{title}</h2><button type="button" className="focus-ring cursor-pointer rounded p-1 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text" onClick={onClose} aria-label={`Close ${title}`}><X size={18} aria-hidden /></button></div>
      <div className="mt-4">{children}</div>
    </section>
  </div>;
}

export function FormField({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block text-sm font-medium">{label}<span className="mt-1 block">{children}</span>{hint && <span className="mt-1 block text-xs font-normal text-muted">{hint}</span>}</label>;
}

export function ConfirmDialog({ open, title, message, confirmLabel = 'Confirm', onCancel, onConfirm }: { open: boolean; title: string; message: string; confirmLabel?: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <Modal open={open} title={title} onClose={onCancel}>
      <p className="text-sm text-muted">{message}</p>
      <div className="mt-5 flex justify-end gap-2">
        <button type="button" className="focus-ring min-h-11 cursor-pointer rounded-md border border-border px-3 py-2 text-sm transition-colors duration-200 hover:bg-surface-inset" onClick={onCancel}>Cancel</button>
        <button type="button" className="focus-ring min-h-11 cursor-pointer rounded-md bg-[--danger] px-3 py-2 text-sm font-medium text-white transition-opacity duration-200 hover:opacity-90" onClick={onConfirm}>{confirmLabel}</button>
      </div>
    </Modal>
  );
}
