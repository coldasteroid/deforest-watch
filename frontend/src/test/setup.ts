/**
 * Test environment shims.
 *
 * Two things jsdom does not give us under this Node version:
 *
 * 1. `localStorage`. Node 24 defines a `localStorage` global that stays
 *    `undefined` unless the process was started with `--localstorage-file`,
 *    and because vitest's jsdom environment shares one global object, that
 *    undefined property shadows jsdom's own implementation. The API-key test
 *    failed on this before any of the current changes.
 * 2. `URL.createObjectURL`, which jsdom has never implemented and which the
 *    CSV download path needs.
 */

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length() {
    return this.store.size;
  }

  clear() {
    this.store.clear();
  }

  getItem(key: string) {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number) {
    return [...this.store.keys()][index] ?? null;
  }

  removeItem(key: string) {
    this.store.delete(key);
  }

  setItem(key: string, value: string) {
    this.store.set(key, String(value));
  }
}

for (const name of ['localStorage', 'sessionStorage'] as const) {
  if (!globalThis[name]) {
    Object.defineProperty(globalThis, name, {
      value: new MemoryStorage(),
      configurable: true,
      writable: true,
    });
  }
}

if (typeof URL.createObjectURL !== 'function') {
  let counter = 0;
  URL.createObjectURL = () => `blob:deforestwatch/${(counter += 1)}`;
  URL.revokeObjectURL = () => undefined;
}

/*
 * Unmount rendered trees between tests.
 *
 * @testing-library/react registers this automatically only when vitest runs
 * with `globals: true`, which this project does not; without it each render
 * accumulates in the same document and every query matches several elements.
 */
import { cleanup } from '@testing-library/react';
import { afterEach } from 'vitest';

afterEach(() => cleanup());

/*
 * jsdom has no canvas, and calling getContext() makes it log
 * "Not implemented: HTMLCanvasElement.prototype.getContext" through
 * console.error rather than returning null. Returning null is what a browser
 * without WebGL actually does, and it is the branch the decorative brand mark
 * is built to take: it keeps the static icon and never loads three.js.
 */
if (typeof HTMLCanvasElement !== 'undefined') {
  // Guarded: this setup file also runs for the `@vitest-environment node`
  // suites, where no DOM class exists.
  HTMLCanvasElement.prototype.getContext =
    (() => null) as typeof HTMLCanvasElement.prototype.getContext;
}
