import axios, { AxiosError, AxiosRequestConfig } from 'axios';
import type {
  AlertDetailOut,
  AlertFilters,
  AlertOut,
  AoiDetailOut,
  AoiOut,
  EffectiveConfig,
  GeoJsonFeatureCollection,
  HealthOut,
  ModelOut,
  Paginated,
  ResolveRequest,
  RunDetailOut,
  LiveSnapshot,
  RunOut,
  RunTriggerRequest,
  RunTriggerResponse,
  SdgMetrics,
  SubscriberCreate,
  SubscriberOut,
  TimeseriesResponse,
} from './types';

import { readApiKey } from '../utils/storage';

const WRITE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL ?? '/api',
  timeout: 12_000,
});

api.interceptors.request.use((config) => {
  if (config.method && WRITE_METHODS.has(config.method.toLowerCase())) {
    const key = readApiKey();
    if (key) config.headers.set('X-API-Key', key);
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError<{ detail?: string }>) => {
    const detail = error.response?.data?.detail ?? error.message ?? 'Request failed';
    return Promise.reject({ detail });
  },
);

const get = async <T>(url: string, config?: AxiosRequestConfig) =>
  (await api.get<T>(url, config)).data;

export const client = {
  health: () => get<HealthOut>('/health'),
  config: () => get<EffectiveConfig>('/config'),
  aois: () => get<Paginated<AoiOut>>('/aois'),
  aoi: (id: string) => get<AoiDetailOut>(`/aois/${id}`),
  createAoi: (data: import('./types').AoiCreate) => api.post<AoiOut>('/aois', data).then((res) => res.data),
  updateAoi: (id: string, data: import('./types').AoiPatch) => api.patch<AoiOut>(`/aois/${id}`, data).then((res) => res.data),
  deleteAoi: (id: string) => api.delete(`/aois/${id}`).then(() => undefined),
  triggerRun: (id: string, data: RunTriggerRequest = {}) =>
    api.post<RunTriggerResponse>(`/aois/${id}/runs`, data).then((res) => res.data),
  runs: (params?: Record<string, string | number | undefined>) =>
    get<Paginated<RunOut>>('/runs', { params }),
  run: (id: string) => get<RunDetailOut>(`/runs/${id}`),
  latestRun: (aoi_id?: string) => get<RunDetailOut>('/runs/latest', { params: { aoi_id } }),
  liveSnapshot: (aoiId?: string) => get<LiveSnapshot>('/live/snapshot', { params: aoiId ? { aoi_id: aoiId } : undefined }),
  alerts: (params?: AlertFilters & { sort?: string; order?: string }) =>
    get<Paginated<AlertOut>>('/alerts', { params }),
  alert: (id: string) => get<AlertDetailOut>(`/alerts/${id}`),
  alertsGeoJson: (params?: AlertFilters) =>
    get<GeoJsonFeatureCollection>('/alerts.geojson', { params }),
  subscribers: () => get<Paginated<SubscriberOut>>('/subscribers'),
  saveSubscriber: (data: SubscriberCreate) => api.post<SubscriberOut>('/subscribers', data).then((res) => res.data),
  updateSubscriber: (id: string, data: Partial<SubscriberCreate>) => api.patch<SubscriberOut>(`/subscribers/${id}`, data).then((res) => res.data),
  deleteSubscriber: (id: string) => api.delete(`/subscribers/${id}`).then(() => undefined),
  sdgMetrics: (aoi_id?: string) => get<SdgMetrics>('/metrics/sdg', { params: { aoi_id } }),
  timeseries: (aoi_id?: string) => get<TimeseriesResponse>('/metrics/timeseries', { params: { aoi_id, bucket: 'year' } }),
  models: () => get<Paginated<ModelOut>>('/models'),
  feedback: (id: string, verdict: 'verified' | 'false_positive', note?: string, author = 'dashboard') =>
    api.post<AlertOut>(`/alerts/${id}/feedback`, { verdict, note, author }).then((res) => res.data),
  resolve: (id: string, data: ResolveRequest = {}) =>
    api.post<AlertOut>(`/alerts/${id}/resolve`, data).then((res) => res.data),
};

/**
 * Download the CSV the current filters select.
 *
 * The previous implementation was a bare `<a href="/api/alerts/export.csv">`,
 * which ignored both `VITE_API_URL` and every active filter, so the file never
 * matched the table it was downloaded from. Fetching through the configured
 * axios instance keeps the base URL and the filters in one place.
 */
export const downloadAlertsCsv = async (
  params?: AlertFilters & { sort?: string; order?: string },
) => {
  const { limit: _limit, offset: _offset, ...exportParams } = params ?? {};
  const response = await api.get<Blob>('/alerts/export.csv', {
    params: exportParams,
    responseType: 'blob',
  });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'deforestwatch-alerts.csv';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking immediately can cancel the download in Safari; one tick is enough.
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export type NormalizedApiError = { detail: string };

export interface ComparisonResult {
  id: string;
  width: number;
  height: number;
  threshold: number;
  before_index: number;
  after_index: number;
  mean_drop: number;
  loss_pixels: number;
  loss_area_ha: number;
  detections: GeoJsonFeatureCollection;
  overlay_url: string;
  change_url: string;
  created_at: string;
}

export const compareImages = async (before: File, after: File, threshold = 0.2, minPixels = 25, pixelSizeM = 10) => {
  const form = new FormData();
  form.append('before', before);
  form.append('after', after);
  form.append('threshold', String(threshold));
  form.append('min_pixels', String(minPixels));
  form.append('pixel_size_m', String(pixelSizeM));
  // A pair of Sentinel-2 composites is tens of megabytes each and the
  // comparison runs over every pixel, so this request is nothing like the
  // JSON calls the 12s client default is sized for: it was aborting mid-upload
  // and surfacing as "images have matching dimensions", which is not what went
  // wrong.
  return (await api.post<ComparisonResult>('/compare', form, { timeout: 15 * 60_000 })).data;
};
