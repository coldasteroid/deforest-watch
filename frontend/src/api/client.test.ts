import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { handlers } from '../mocks/handlers';
import { client, downloadAlertsCsv } from './client';

const server = setupServer(...handlers);

describe('API client contract', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'error' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('reads configuration and paginated alerts from the mock contract', async () => {
    const config = await client.config();
    const health = await client.health();
    const response = await client.alerts({ tier: 'critical', sort: 'area_ha', order: 'desc' });
    expect(config).toHaveProperty('ndvi_drop_threshold');
    expect(['ok', 'degraded']).toContain(health.status);
    expect(response).toHaveProperty('items');
    expect(response).toHaveProperty('total');
  });

  it('sends the write API key on feedback', async () => {
    // `window.localStorage`, not the bare global: Node 24 defines a
    // `localStorage` global that stays undefined unless the process was
    // started with --localstorage-file, and it shadows jsdom's implementation.
    window.localStorage.setItem('dw_api_key', 'test-key');
    const response = await client.feedback('b2f1a7c3-4d55-4e8a-9f01-6b7c8d9e0a11', 'verified', 'checked');
    expect(response.status).toBe('verified');
    window.localStorage.removeItem('dw_api_key');
  });

  it('exports only the alerts the active filters select', async () => {
    // The export used to be a hardcoded <a href="/api/alerts/export.csv">,
    // which ignored both VITE_API_URL and every filter in the bar.
    let seen: URLSearchParams | null = null;
    server.use(
      http.get('*/api/alerts/export.csv', ({ request }) => {
        seen = new URL(request.url).searchParams;
        return new HttpResponse('alert_id,aoi\n', { headers: { 'Content-Type': 'text/csv' } });
      }),
    );
    await downloadAlertsCsv({ tier: 'critical', status: 'new', sort: 'area_ha', order: 'desc', limit: 50, offset: 100 });
    expect(seen).not.toBeNull();
    expect(seen!.get('tier')).toBe('critical');
    expect(seen!.get('status')).toBe('new');
    expect(seen!.get('sort')).toBe('area_ha');
    // Paging is a property of the on-screen table, not of the export.
    expect(seen!.get('limit')).toBeNull();
    expect(seen!.get('offset')).toBeNull();
  });
});
