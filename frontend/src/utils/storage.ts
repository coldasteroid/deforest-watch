/**
 * Guarded localStorage access.
 *
 * `localStorage` is not always a usable object: Safari's private mode throws
 * on write, a blocked-cookies profile throws on read, and Node 24 defines a
 * bare `localStorage` global that stays `undefined` unless the process was
 * started with `--localstorage-file`, which shadowed jsdom's implementation
 * and failed the client contract test. Every call site goes through here so a
 * storage failure degrades to "no stored value" instead of a blank dashboard.
 */
const store = (): Storage | null => {
  try {
    const candidate = typeof window !== 'undefined' ? window.localStorage : null;
    if (!candidate) return null;
    // Touch it: presence is not permission.
    candidate.getItem('__dw_probe__');
    return candidate;
  } catch {
    return null;
  }
};

export const readStored = (key: string): string | null => {
  try {
    return store()?.getItem(key) ?? null;
  } catch {
    return null;
  }
};

export const writeStored = (key: string, value: string): boolean => {
  try {
    store()?.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

export const clearStored = (key: string): void => {
  try {
    store()?.removeItem(key);
  } catch {
    /* nothing to do: the value was never stored */
  }
};

export const API_KEY_STORAGE = 'dw_api_key';

export const readApiKey = () => readStored(API_KEY_STORAGE);
export const hasApiKey = () => Boolean(readApiKey());
