import { AlertTriangle, CheckCircle2, ImagePlus, ScanSearch } from 'lucide-react';
import { useEffect, useState } from 'react';
import { compareImages, type ComparisonResult } from '../api/client';
import { Card, Page } from '../components/shared/State';
import { Button, inputClass } from '../components/shared/Ui';

function FilePicker({ label, file, onChange }: { label: string; file: File | null; onChange: (file: File | null) => void }) {
  const [preview, setPreview] = useState<string>();
  useEffect(() => {
    if (!file) { setPreview(undefined); return; }
    const url = URL.createObjectURL(file); setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <label className="group flex min-h-0 cursor-pointer flex-col rounded-lg border-2 border-dashed border-border bg-surface-sunken p-4 transition-colors duration-200 hover:border-[--accent] hover:bg-accent-soft/40">
      <span className="flex items-center gap-2 text-[13px] font-semibold"><ImagePlus size={15} aria-hidden className="text-muted transition-colors duration-200 group-hover:text-[--accent]" /> {label}</span>
      <span className="mt-1 block text-[11px] text-faint">RGB image or 4-band GeoTIFF</span>
      {preview ? <img src={preview} alt={`${label} preview`} className="mt-3 min-h-0 w-full flex-1 rounded object-cover" /> : file?.name.match(/\.tiff?$/i) ? <span className="mt-3 flex min-h-0 flex-1 flex-col items-center justify-center rounded border border-border bg-surface text-sm text-muted"><span className="font-semibold text-text-secondary">GeoTIFF selected</span><span className="mt-1 text-xs">Preview unavailable in the browser</span></span> : <span className="mt-3 flex min-h-[140px] flex-1 items-center justify-center rounded border border-border bg-surface text-[13px] text-faint">Choose image</span>}
      <input className="sr-only" type="file" accept="image/*,.tif,.tiff" onChange={(event) => onChange(event.target.files?.[0] ?? null)} />
      {file && <span className="mt-2 block truncate text-xs text-muted">{file.name}</span>}
    </label>
  );
}

export function ComparePage() {
  const [before, setBefore] = useState<File | null>(null);
  const [after, setAfter] = useState<File | null>(null);
  const [threshold, setThreshold] = useState(0.2);
  const [pixelSizeM, setPixelSizeM] = useState(10);
  const [result, setResult] = useState<ComparisonResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!before || !after) { setError('Select both a before and an after image.'); return; }
    setLoading(true); setError(''); setResult(null);
    try { setResult(await compareImages(before, after, threshold, 25, pixelSizeM)); }
    catch (err) {
      const detail = (err as { detail?: string }).detail;
      setError(/timeout/i.test(detail ?? '')
        ? `The comparison did not finish in time (${detail}). Large composites can take a few minutes; try again or use a smaller pair.`
        : detail ?? 'Comparison failed. Check that both images have matching dimensions.');
    }
    finally { setLoading(false); }
  }

  const apiUrl = import.meta.env.VITE_API_URL ?? '/api';
  const imageUrl = (path: string) => path.startsWith('http') ? path : `${apiUrl.replace(/\/$/, '')}${path.replace(/^\/api/, '')}`;

  return (
    <Page
      title="Compare imagery"
      meta="Upload before and after images to detect vegetation loss"
      bodyClassName="p-4"
    >
      {/* `h-full` on the grid and `flex-1` down the left column let the drop
          zones absorb the leftover height instead of leaving the lower third
          of the window empty. */}
      <div className="grid h-full min-h-[560px] gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <div className="flex min-h-0 flex-col gap-4">
        <Card className="flex min-h-0 flex-1 flex-col p-4">
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="mb-4 flex items-start gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-[--accent] ring-1 ring-inset ring-[--accent-border]"><ScanSearch size={18} /></div><div><h2 className="text-[15px] font-semibold tracking-tight">Image comparison</h2><p className="mt-0.5 text-[13px] text-muted">The detector computes NDVI for satellite imagery and an excess-green index for ordinary RGB photos.</p></div></div>
            <div className="grid min-h-0 flex-1 gap-4 md:grid-cols-2"><FilePicker label="Before image" file={before} onChange={setBefore} /><FilePicker label="After image" file={after} onChange={setAfter} /></div>
            <div className="mt-4 flex shrink-0 flex-wrap items-end gap-3 border-t border-border pt-4">
              {/* Label above field, not inline beside it: these sit in a
                  flex row with the submit button, and an inline label makes
                  each control a different height so nothing shares a
                  baseline. The unit moves into the label rather than floating
                  after the input. */}
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] text-text-secondary">Vegetation drop threshold</span>
                <input
                  className={`${inputClass} w-32`}
                  type="number"
                  min="0.01"
                  max="2"
                  step="0.01"
                  value={threshold}
                  onChange={(event) => setThreshold(Number(event.target.value))}
                />
              </label>
              <label className="flex flex-col gap-1.5">
                <span className="text-[13px] text-text-secondary">
                  Pixel size <span className="text-faint">(m)</span>
                </span>
                <input
                  className={`${inputClass} w-28`}
                  type="number"
                  min="1"
                  step="1"
                  value={pixelSizeM}
                  onChange={(event) => setPixelSizeM(Number(event.target.value))}
                />
              </label>
              <Button variant="primary" size="lg" disabled={loading} type="submit">{loading ? 'Comparing…' : 'Detect deforestation'}</Button>
            </div>
          </form>
          {error && <div className="mt-4 flex items-center gap-2 rounded-md border border-[#4d2224] bg-[--critical-bg] p-3 text-sm text-[--danger]"><AlertTriangle size={16} /> {error}</div>}
        </Card>
        {result && <Card className="shrink-0 p-4"><div className="mb-3 flex items-center gap-2 text-[15px] font-semibold tracking-tight"><CheckCircle2 size={18} className="text-[--verified]" /> Detection overlay</div><img src={imageUrl(result.overlay_url)} alt="Detected deforestation overlay" className="max-h-[560px] w-full rounded border border-border object-contain" /></Card>}
        </div>
      {result ? <aside className="flex min-h-0 flex-col gap-4 overflow-y-auto"><Card className="p-4"><h2 className="mb-3 text-[15px] font-semibold tracking-tight">Comparison result</h2><div className="grid grid-cols-2 gap-3 text-sm"><Metric label="Detected area" value={`${result.loss_area_ha.toFixed(2)} ha`} /><Metric label="Regions" value={String(result.detections.features.length)} /><Metric label="Mean vegetation drop" value={result.mean_drop.toFixed(3)} /><Metric label="Pixels changed" value={result.loss_pixels.toLocaleString()} /><Metric label="Before index" value={result.before_index.toFixed(3)} /><Metric label="After index" value={result.after_index.toFixed(3)} /></div></Card><Card className="p-4"><h2 className="mb-3 text-[15px] font-semibold tracking-tight">Change map</h2><img src={imageUrl(result.change_url)} alt="Vegetation change map" className="w-full rounded border border-border" /><p className="mt-2 text-[11px] text-faint">Red indicates vegetation loss; green indicates vegetation gain.</p></Card></aside> : (
          <aside className="flex min-h-0 flex-col gap-4">
            <Card className="p-4 text-[13px] text-muted">
              <h2 className="mb-2 text-[15px] font-semibold tracking-tight text-text">How it works</h2>
              <p>
                Regions are counted only when vegetation drops beyond the threshold and the
                changed pixels form a connected patch. Small isolated noise is ignored.
              </p>
            </Card>
            {/* Fills the rest of the rail so the column does not stop a third
                of the way down beside a full-height form. */}
            <Card className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 p-6 text-center">
              <ScanSearch size={26} className="text-faint" aria-hidden />
              <p className="text-[13px] font-medium text-text-secondary">No comparison yet</p>
              <p className="max-w-[26ch] text-[12px] text-faint">
                Results appear here once both images are uploaded and the detector has run.
              </p>
            </Card>
          </aside>
        )}
      </div>
    </Page>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface-sunken p-3">
      <div className="eyebrow">{label}</div>
      <div className="num mt-1 text-[15px] font-semibold">{value}</div>
    </div>
  );
}
