import { Edit2, MapPin, Pause, Play, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import L from 'leaflet';
import { MapContainer, Polygon, TileLayer, useMap } from 'react-leaflet';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { client } from '../api/client';
import type { AoiOut, GeoJsonPolygon } from '../api/types';
import { ConfirmDialog, FormField } from '../components/shared/Primitives';
import { EmptyState, ErrorState, LoadingState, Page } from '../components/shared/State';
import { useApiKeyGate } from '../components/shared/ApiKeyGate';
import { useToasts } from '../components/shared/Toasts';
import { useAoi } from '../hooks/useAoi';
import { useAois } from '../hooks/useAois';
import { fmtDate } from '../utils/format';
import { fmtAreaKm2, polygonAreaKm2 } from '../utils/geo';
import { inputFullClass as INPUT_CLASS } from '../components/shared/Ui';

const HASDEO_CENTRE: [number, number] = [22.84, 82.81];


export function RegionsPage() {
  const aois = useAois();
  const queryClient = useQueryClient();
  const { requireKey } = useApiKeyGate();
  const { push } = useToasts();

  const [selectedId, setSelectedId] = useState<string>();
  const [draftGeometry, setDraftGeometry] = useState<GeoJsonPolygon>();
  const [name, setName] = useState('');
  const [cadence, setCadence] = useState(5);
  const [minPatch, setMinPatch] = useState(1);
  const [active, setActive] = useState(true);
  const [creating, setCreating] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const items = aois.data?.items ?? [];
  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? items[0],
    [items, selectedId],
  );
  // Alert and run counts for the delete confirmation's cascade message.
  const selectedDetail = useAoi(creating ? undefined : selected?.id);

  useEffect(() => {
    if (!selected || creating) return;
    setSelectedId(selected.id);
    setName(selected.name);
    setCadence(selected.cadence_days);
    setMinPatch(selected.min_patch_ha);
    setActive(selected.active);
    setDraftGeometry(undefined);
  }, [selected?.id, creating]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['aois'] });
    void queryClient.invalidateQueries({ queryKey: ['aoi'] });
  };
  const failed = (error: { detail?: string }) =>
    push({ message: error?.detail ?? 'The write could not be completed.', tone: 'error', ttl: 0 });

  const startCreating = () => {
    setCreating(true);
    setName('');
    setCadence(5);
    setMinPatch(1);
    setActive(true);
    // Deliberately empty: this used to copy the currently selected region's
    // polygon, so saving without drawing produced a second region covering
    // exactly the same ground.
    setDraftGeometry(undefined);
  };

  const cancelEditing = () => {
    setCreating(false);
    setDraftGeometry(undefined);
    if (selected) {
      setName(selected.name);
      setCadence(selected.cadence_days);
      setMinPatch(selected.min_patch_ha);
      setActive(selected.active);
    }
  };

  const create = useMutation({
    mutationFn: () =>
      client.createAoi({
        name,
        geometry: draftGeometry!,
        cadence_days: cadence,
        min_patch_ha: minPatch,
        subscriber_ids: [],
      }),
    onSuccess: (aoi) => {
      setCreating(false);
      setDraftGeometry(undefined);
      setSelectedId(aoi.id);
      refresh();
      push({ message: `Region "${aoi.name}" created.`, tone: 'success', ttl: 5000 });
    },
    onError: failed,
  });

  const save = useMutation({
    mutationFn: () =>
      client.updateAoi(selected!.id, {
        name,
        cadence_days: cadence,
        min_patch_ha: minPatch,
        active,
        ...(draftGeometry ? { geometry: draftGeometry } : {}),
      }),
    onSuccess: (aoi) => {
      setDraftGeometry(undefined);
      refresh();
      push({ message: `Region "${aoi.name}" saved.`, tone: 'success', ttl: 5000 });
    },
    onError: failed,
  });

  const runNow = useMutation({
    mutationFn: (id: string) => client.triggerRun(id),
    onSuccess: () => {
      refresh();
      void queryClient.invalidateQueries({ queryKey: ['runs'] });
      push({
        message: 'Run queued. It appears on the Runs page once the worker claims it.',
        tone: 'info',
      });
    },
    onError: failed,
  });

  const remove = useMutation({
    mutationFn: (id: string) => client.deleteAoi(id),
    onSuccess: () => {
      setConfirmDelete(false);
      setSelectedId(undefined);
      refresh();
      push({ message: 'Region deleted.', tone: 'success', ttl: 5000 });
    },
    onError: (error: { detail?: string }) => {
      setConfirmDelete(false);
      failed(error);
    },
  });

  if (aois.isLoading) return <LoadingState rows={7} />;
  if (aois.isError) {
    return <ErrorState message="Regions could not be loaded." onRetry={() => void aois.refetch()} />;
  }

  // First-run: the page used to return an empty state whose "Create region"
  // button had no handler, and the editor below needed an existing region to
  // render at all — so the first region could never be created here.
  if (!items.length && !creating) {
    return (
      <Page title="Regions">
        <div className="grid h-full place-items-center">
          <EmptyState
            title="No monitoring regions yet."
            action={
              <button
                type="button"
                onClick={startCreating}
                className="focus-ring inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md bg-[--accent] px-3 py-2 text-[13px] font-medium text-white shadow-sm transition-all duration-200 hover:bg-[--accent-hover]"
              >
                <Plus size={15} aria-hidden /> Create the first region
              </button>
            }
          />
        </div>
      </Page>
    );
  }

  const current = creating ? undefined : selected;
  const editorGeometry = draftGeometry ?? current?.geometry;
  const polygon = editorGeometry?.coordinates[0].map(([lon, lat]) => [lat, lon] as [number, number]);
  // Live readout: the drawn draft is measured client-side, since the server
  // has no record of it yet. A saved region keeps the authoritative figure.
  const areaKm2 = draftGeometry ? polygonAreaKm2(draftGeometry) : current?.area_km2 ?? null;
  const canSubmit = creating
    ? Boolean(name.trim() && draftGeometry)
    : Boolean(name.trim() && current);

  return (
    <Page
      title="Regions"
      bodyClassName="p-4"
      meta={
          <button
            type="button"
            onClick={startCreating}
            disabled={creating}
            className="focus-ring inline-flex h-9 cursor-pointer items-center gap-2 rounded-md bg-[--accent] px-3 text-[13px] font-medium text-white shadow-sm transition-all duration-200 hover:bg-[--accent-hover] disabled:pointer-events-none disabled:opacity-50"
          >
            <Plus size={15} aria-hidden /> Create region
          </button>
      }
    >
      <div className="grid h-full min-h-[520px] gap-3 xl:grid-cols-[minmax(0,3fr)_minmax(360px,2fr)]">
        <section className="card flex min-h-0 flex-col overflow-hidden">
          <div className="min-h-0 flex-1 overflow-auto">
            <table className="table-sticky w-full text-left text-[13px]">
              <caption className="sr-only">Monitoring regions</caption>
              <thead className="border-b border-border bg-surface-sunken text-[11px] uppercase tracking-[0.06em] text-muted">
                <tr>
                  <th scope="col" className="px-3 py-2">Name</th>
                  <th scope="col" className="px-3 py-2 text-right">Area km²</th>
                  <th scope="col" className="px-3 py-2 text-right">Cadence</th>
                  <th scope="col" className="px-3 py-2 text-right">Min patch</th>
                  <th scope="col" className="px-3 py-2">Status</th>
                  <th scope="col" className="px-3 py-2">Next run</th>
                  <th scope="col" className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((aoi) => (
                  <RegionRow
                    key={aoi.id}
                    aoi={aoi}
                    isSelected={!creating && aoi.id === current?.id}
                    runPending={runNow.isPending}
                    onSelect={() => { setCreating(false); setSelectedId(aoi.id); }}
                    onRunNow={() => {
                      setCreating(false);
                      setSelectedId(aoi.id);
                      // Pass the row's own id: reading the selection here would
                      // use the previous one, because setSelectedId has not
                      // applied yet.
                      requireKey(() => runNow.mutate(aoi.id));
                    }}
                    onDelete={() => { setCreating(false); setSelectedId(aoi.id); setConfirmDelete(true); }}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="card min-h-0 overflow-y-auto p-4">
          <h2 className="text-[15px] font-semibold tracking-tight">{creating ? 'Create region' : `Edit ${current?.name ?? 'region'}`}</h2>
          <div className="mt-3 h-64 overflow-hidden rounded-md border border-border">
            <MapContainer center={HASDEO_CENTRE} zoom={10} className="h-full w-full">
              <TileLayer
                attribution="&copy; OpenStreetMap contributors"
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />
              {polygon && (
                <Polygon
                  positions={polygon}
                  pathOptions={{
                    color: '#0f172a',
                    weight: 2,
                    fillOpacity: 0.08,
                    dashArray: draftGeometry ? '6 4' : undefined,
                  }}
                />
              )}
              <DrawControl onCreated={setDraftGeometry} />
            </MapContainer>
          </div>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <span className="num text-muted">
              {draftGeometry ? 'Drawn area' : 'Stored area'}: {fmtAreaKm2(areaKm2)}
            </span>
            {draftGeometry && (
              <button
                type="button"
                onClick={() => setDraftGeometry(undefined)}
                className="focus-ring cursor-pointer text-xs font-medium text-[--info] hover:underline"
              >
                Clear drawn shape
              </button>
            )}
          </div>
          {creating && !draftGeometry && (
            <p className="mt-2 flex items-start gap-2 rounded-md border border-[#4a3a12] bg-[#221a08] p-2.5 text-sm text-[#fcd34d]">
              <MapPin size={15} aria-hidden className="mt-0.5 shrink-0" />
              Draw a rectangle or polygon on the map to set this region's boundary.
            </p>
          )}

          <div className="mt-4 grid gap-3">
            <FormField label="Name">
              <input
                className={INPUT_CLASS}
                value={name}
                onChange={(event) => setName(event.target.value)}
                required
              />
            </FormField>
            <div className="grid grid-cols-2 gap-3">
              <FormField label="Cadence days" hint="Days between scheduled runs">
                <input
                  className={INPUT_CLASS}
                  type="number"
                  min={1}
                  value={cadence}
                  onChange={(event) => setCadence(Number(event.target.value))}
                />
              </FormField>
              <FormField label="Min patch ha" hint="Smallest clearing that alerts">
                <input
                  className={INPUT_CLASS}
                  type="number"
                  min={0}
                  step={0.1}
                  value={minPatch}
                  onChange={(event) => setMinPatch(Number(event.target.value))}
                />
              </FormField>
            </div>
            {!creating && (
              <label className="flex cursor-pointer items-center justify-between gap-3 text-sm font-medium">
                <span>
                  Active
                  <span className="mt-0.5 block text-xs font-normal text-muted">
                    Paused regions are skipped by the scheduler.
                  </span>
                </span>
                <input
                  type="checkbox"
                  className="focus-ring h-4 w-4 cursor-pointer"
                  checked={active}
                  onChange={(event) => setActive(event.target.checked)}
                />
              </label>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="focus-ring min-h-11 cursor-pointer rounded-md bg-[--accent] px-3 py-2 text-[13px] font-medium text-white shadow-sm transition-all duration-200 hover:bg-[--accent-hover] disabled:pointer-events-none disabled:opacity-50"
                disabled={save.isPending || create.isPending || !canSubmit}
                onClick={() => requireKey(() => (creating ? create.mutate() : save.mutate()))}
              >
                {creating ? 'Create region' : 'Save changes'}
              </button>
              <button
                type="button"
                className="focus-ring min-h-11 cursor-pointer rounded-md border border-border bg-surface px-3 py-2 text-[13px] transition-colors duration-200 hover:bg-surface-sunken"
                onClick={cancelEditing}
              >
                Cancel
              </button>
            </div>
          </div>

          {current && (
            <button
              type="button"
              className="focus-ring mt-4 inline-flex w-full cursor-pointer items-center gap-2 rounded-md border border-[#4d2224] bg-[--critical-bg] p-3 text-left text-sm text-[--danger] transition-colors duration-200 hover:bg-[--critical-bg]"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 size={15} aria-hidden /> Delete {current.name}
            </button>
          )}
        </aside>
      </div>

      <ConfirmDialog
        open={confirmDelete && Boolean(current)}
        title={`Delete ${current?.name ?? 'region'}?`}
        // Spec §4.4: the dialog names the cascade, with real counts when the
        // detail query has them.
        message={
          selectedDetail.data
            ? `This also deletes ${selectedDetail.data.alerts_total} alert${
                selectedDetail.data.alerts_total === 1 ? '' : 's'
              } and every run record for this region. It cannot be undone.`
            : 'This also deletes the region’s alerts and run records. It cannot be undone.'
        }
        confirmLabel={remove.isPending ? 'Deleting…' : 'Delete region'}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => current && requireKey(() => remove.mutate(current.id))}
      />
    </Page>
  );
}

function RegionRow({
  aoi,
  isSelected,
  runPending,
  onSelect,
  onRunNow,
  onDelete,
}: {
  aoi: AoiOut;
  isSelected: boolean;
  runPending: boolean;
  onSelect: () => void;
  onRunNow: () => void;
  onDelete: () => void;
}) {
  return (
    <tr
      className={`border-b border-border-subtle transition-colors duration-150 last:border-0 ${
        isSelected ? 'bg-accent-soft/70' : 'hover:bg-surface-sunken'
      }`}
    >
      <td className="px-3 py-2">
        <button
          type="button"
          onClick={onSelect}
          className="focus-ring cursor-pointer text-left font-medium hover:underline"
        >
          {aoi.name}
        </button>
      </td>
      <td className="px-3 py-2 text-right num">{aoi.area_km2.toLocaleString('en-IN')}</td>
      <td className="px-3 py-2 text-right num">{aoi.cadence_days} d</td>
      <td className="px-3 py-2 text-right num">{aoi.min_patch_ha} ha</td>
      <td className="px-3 py-2">
        <span
          className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium ${
            aoi.active
              ? 'tone-green'
              : 'tone-neutral'
          }`}
        >
          {aoi.active ? <Play size={11} aria-hidden /> : <Pause size={11} aria-hidden />}
          {aoi.active ? 'Active' : 'Paused'}
        </span>
      </td>
      <td className="px-3 py-2 num">{aoi.active ? fmtDate(aoi.next_run_at) : '—'}</td>
      <td className="px-3 py-2">
        <div className="flex gap-1">
          <button
            type="button"
            className="focus-ring cursor-pointer rounded p-1.5 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text"
            aria-label={`Edit ${aoi.name}`}
            onClick={onSelect}
          >
            <Edit2 size={15} aria-hidden />
          </button>
          <button
            type="button"
            className="focus-ring cursor-pointer rounded p-1.5 text-muted transition-colors duration-200 hover:bg-surface-inset hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
            aria-label={`Run detection now for ${aoi.name}`}
            disabled={runPending}
            onClick={onRunNow}
          >
            <Play size={15} aria-hidden />
          </button>
          <button
            type="button"
            className="focus-ring cursor-pointer rounded p-1.5 text-danger transition-colors duration-200 hover:bg-[--critical-bg]"
            aria-label={`Delete ${aoi.name}`}
            onClick={onDelete}
          >
            <Trash2 size={15} aria-hidden />
          </button>
        </div>
      </td>
    </tr>
  );
}

function DrawControl({ onCreated }: { onCreated: (geometry: GeoJsonPolygon) => void }) {
  const map = useMap();
  useEffect(() => {
    const Draw = (L.Control as unknown as { Draw: new (options: unknown) => L.Control }).Draw;
    if (!Draw) return undefined;
    const control = new Draw({
      draw: { polyline: false, circle: false, circlemarker: false, marker: false },
      edit: false,
    });
    map.addControl(control);
    const handleCreated = (event: { layer: L.Layer }) => {
      const geo = (event.layer as L.Layer & { toGeoJSON: () => GeoJSON.Feature }).toGeoJSON();
      if (geo.geometry.type === 'Polygon') onCreated(geo.geometry as GeoJsonPolygon);
      map.removeLayer(event.layer);
    };
    const eventName =
      (L as unknown as { Draw?: { Event?: { CREATED?: string } } }).Draw?.Event?.CREATED ?? 'draw:created';
    map.on(eventName, handleCreated);
    return () => {
      map.off(eventName, handleCreated);
      map.removeControl(control);
    };
  }, [map, onCreated]);
  return null;
}
