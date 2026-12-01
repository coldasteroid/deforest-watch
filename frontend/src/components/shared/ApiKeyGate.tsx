import { KeyRound } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { API_KEY_STORAGE, readApiKey, writeStored } from '../../utils/storage';
import { Modal } from './Primitives';

/**
 * Write-access gate.
 *
 * The specification (§5) requires that a write attempted without an API key
 * "prompts for the key rather than failing silently". Before this, every write
 * button fired the request regardless, and the only feedback was a red line of
 * text under the form after the 401 came back. `requireKey` runs the action
 * when a key is present and otherwise opens one prompt, replaying the action
 * once the key is saved.
 */
type GateValue = {
  hasKey: boolean;
  /** Run `action` if a key is stored; otherwise prompt and run it afterwards. */
  requireKey: (action: () => void) => void;
};

const GateContext = createContext<GateValue>({ hasKey: false, requireKey: (action) => action() });

export const useApiKeyGate = () => useContext(GateContext);

export function ApiKeyProvider({ children }: { children: ReactNode }) {
  const [key, setKey] = useState(() => readApiKey() ?? '');
  const [draft, setDraft] = useState('');
  const [pending, setPending] = useState<(() => void) | null>(null);
  const [failed, setFailed] = useState(false);

  const requireKey = useCallback((action: () => void) => {
    if (readApiKey()) {
      action();
      return;
    }
    setDraft('');
    setFailed(false);
    // Store the action itself, not its result: a bare function in state would
    // be called by React as a lazy initialiser.
    setPending(() => action);
  }, []);

  const confirm = () => {
    const trimmed = draft.trim();
    if (!trimmed) return;
    if (!writeStored(API_KEY_STORAGE, trimmed)) {
      setFailed(true);
      return;
    }
    setKey(trimmed);
    const action = pending;
    setPending(null);
    action?.();
  };

  const value = useMemo(() => ({ hasKey: Boolean(key), requireKey }), [key, requireKey]);

  return (
    <GateContext.Provider value={value}>
      {children}
      <Modal open={pending !== null} title="API key required" onClose={() => setPending(null)}>
        <p className="text-sm text-muted">
          This action writes to the server. Paste the dashboard API key to continue; it is stored
          in this browser only and sent on write requests.
        </p>
        <label className="mt-4 block text-sm font-medium" htmlFor="gate-api-key">
          API key
        </label>
        <input
          id="gate-api-key"
          type="password"
          autoComplete="current-password"
          className="focus-ring mt-1 w-full rounded-md border border-border p-2 text-sm"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => event.key === 'Enter' && confirm()}
          autoFocus
        />
        {failed && (
          <p className="mt-2 text-sm text-danger">
            This browser blocked local storage, so the key cannot be saved. Allow site data and
            try again.
          </p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            className="focus-ring cursor-pointer rounded-md border border-border px-3 py-2 text-sm transition-colors duration-200 hover:bg-surface-inset"
            onClick={() => setPending(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            className="focus-ring inline-flex cursor-pointer items-center gap-2 rounded-md bg-[--accent] px-3 py-2 text-sm font-medium text-white transition-colors duration-200 hover:bg-[--accent-hover] disabled:cursor-not-allowed disabled:opacity-50"
            onClick={confirm}
            disabled={!draft.trim()}
          >
            <KeyRound size={15} aria-hidden /> Save and continue
          </button>
        </div>
      </Modal>
    </GateContext.Provider>
  );
}
