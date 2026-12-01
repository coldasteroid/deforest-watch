import { Trees } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ForestMark as Handle } from './ForestMarkScene';

/**
 * The header brand mark.
 *
 * three.js is ~150 KB gzipped, which is far too much to put in the critical
 * path of an operational dashboard for a logo. So it is behind a dynamic
 * `import()`: the chunk is fetched after mount, and until it arrives — or if
 * WebGL is unavailable, or the import fails — the static icon is what renders.
 * The dashboard never waits on it and never breaks without it.
 */
export function ForestMark({ size = 38 }: { size?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<Handle | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;

    // A lost or unavailable WebGL context should degrade to the icon rather
    // than throw inside the renderer constructor.
    const canWebGL = (() => {
      try {
        const probe = document.createElement('canvas');
        return Boolean(probe.getContext('webgl2') || probe.getContext('webgl'));
      } catch {
        return false;
      }
    })();
    if (!canWebGL) return undefined;

    void import('./ForestMarkScene')
      .then(({ createForestMark }) => {
        if (cancelled || !canvasRef.current) return;
        handleRef.current = createForestMark(canvasRef.current, size);
        setReady(true);
      })
      .catch(() => {
        // Keep the static mark; a decorative logo is never worth an error.
      });

    return () => {
      cancelled = true;
      handleRef.current?.dispose();
      handleRef.current = null;
    };
  }, [size]);

  return (
    <span
      className="group relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-sunken shadow-sm ring-1 ring-inset ring-white/10 transition-all duration-300 hover:shadow-[var(--glow-accent)] hover:ring-white/20"
      style={{ width: size, height: size }}
      onPointerMove={(event) => {
        const box = event.currentTarget.getBoundingClientRect();
        handleRef.current?.setPointer(
          ((event.clientX - box.left) / box.width) * 2 - 1,
          ((event.clientY - box.top) / box.height) * 2 - 1,
        );
      }}
      onPointerEnter={() => handleRef.current?.setHovered(true)}
      onPointerLeave={() => handleRef.current?.setHovered(false)}
      aria-hidden
    >
      {/* Static mark: visible until the scene is ready, and permanently if it
          never is. */}
      {!ready && <Trees size={Math.round(size * 0.46)} className="text-[--verified]" aria-hidden />}
      <canvas
        ref={canvasRef}
        width={size}
        height={size}
        className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
      />
    </span>
  );
}
