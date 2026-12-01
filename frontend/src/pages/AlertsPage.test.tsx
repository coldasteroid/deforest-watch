// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { handlers } from '../mocks/handlers';
import { alerts } from '../mocks/fixtures';
import { ApiKeyProvider } from '../components/shared/ApiKeyGate';
import { ToastProvider } from '../components/shared/Toasts';
import { AlertsPage } from './AlertsPage';

const server = setupServer(...handlers);

/** The most recent entry. `Array.prototype.at` needs ES2022; this target is ES2020. */
const last = <T,>(items: T[]): T => items[items.length - 1];

/** Query strings the page sent to /api/alerts, oldest first. */
const captureAlertQueries = () => {
  const seen: URLSearchParams[] = [];
  server.use(
    http.get('*/api/alerts', ({ request }) => {
      seen.push(new URL(request.url).searchParams);
      return HttpResponse.json({ items: alerts, total: 137 });
    }),
  );
  return seen;
};

const renderPage = () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ApiKeyProvider>
          <MemoryRouter>
            <AlertsPage />
          </MemoryRouter>
        </ApiKeyProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
};

describe('AlertsPage', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
  afterEach(() => server.resetHandlers());
  afterAll(() => server.close());

  it('asks the server to sort when a sortable header is used', async () => {
    const seen = captureAlertQueries();
    renderPage();
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    // Default: newest first.
    expect(seen[0].get('sort')).toBe('detected_at');
    expect(seen[0].get('order')).toBe('desc');

    await userEvent.click(await screen.findByRole('button', { name: /Area ha/ }));
    await waitFor(() => expect(last(seen).get('sort')).toBe('area_ha'));
    expect(last(seen).get('order')).toBe('desc');

    // A second click on the same column reverses it.
    await userEvent.click(screen.getByRole('button', { name: /Area ha/ }));
    await waitFor(() => expect(last(seen).get('order')).toBe('asc'));
  });

  it('pages through results with limit and offset', async () => {
    const seen = captureAlertQueries();
    renderPage();
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    expect(seen[0].get('limit')).toBe('50');
    expect(seen[0].get('offset')).toBe('0');

    // The server reports 137 results, so there is a second page.
    expect(await screen.findByText(/1–50 of 137 alerts/)).toBeTruthy();
    await userEvent.click(screen.getByRole('button', { name: /Next/ }));
    await waitFor(() => expect(last(seen).get('offset')).toBe('50'));
  });

  it('resets to the first page when a filter changes', async () => {
    const seen = captureAlertQueries();
    renderPage();
    await waitFor(() => expect(seen.length).toBeGreaterThan(0));
    await userEvent.click(await screen.findByRole('button', { name: /Next/ }));
    await waitFor(() => expect(last(seen).get('offset')).toBe('50'));

    // Leaving the offset at 50 while narrowing the filter can land the viewer
    // on an empty page of a now-shorter result set.
    await userEvent.selectOptions(screen.getByLabelText('Filter by severity'), 'critical');
    await waitFor(() => expect(last(seen).get('tier')).toBe('critical'));
    expect(last(seen).get('offset')).toBe('0');
  });

  it('carries the active filters into the CSV export', async () => {
    captureAlertQueries();
    let exportQuery: URLSearchParams | null = null;
    server.use(
      http.get('*/api/alerts/export.csv', ({ request }) => {
        exportQuery = new URL(request.url).searchParams;
        return new HttpResponse('alert_id,aoi\n', { headers: { 'Content-Type': 'text/csv' } });
      }),
    );

    renderPage();
    await userEvent.selectOptions(await screen.findByLabelText('Filter by status'), 'new');
    await userEvent.click(screen.getByRole('button', { name: /Export CSV/ }));

    await waitFor(() => expect(exportQuery).not.toBeNull());
    expect(exportQuery!.get('status')).toBe('new');
  });
});
