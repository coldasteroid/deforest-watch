// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { setupServer } from 'msw/node';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { handlers } from '../../mocks/handlers';
import { alerts } from '../../mocks/fixtures';
import { ApiKeyProvider } from '../shared/ApiKeyGate';
import { ToastProvider } from '../shared/Toasts';
import { API_KEY_STORAGE } from '../../utils/storage';
import { AlertDrawer } from './AlertDrawer';

const server = setupServer(...handlers);

const renderDrawer = (onClose = vi.fn()) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ApiKeyProvider>
          <MemoryRouter>
            <AlertDrawer alert={alerts[0]} onClose={onClose} />
          </MemoryRouter>
        </ApiKeyProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );
  return onClose;
};

describe('AlertDrawer review actions', () => {
  beforeAll(() => server.listen({ onUnhandledRequest: 'bypass' }));
  afterEach(() => {
    server.resetHandlers();
    window.localStorage.clear();
  });
  afterAll(() => server.close());
  beforeEach(() => window.localStorage.clear());

  it('submits the verdict and the reviewer note', async () => {
    window.localStorage.setItem(API_KEY_STORAGE, 'test-key');
    let body: { verdict?: string; note?: string } | null = null;
    server.use(
      http.post('*/api/alerts/:id/feedback', async ({ request }) => {
        body = (await request.json()) as typeof body;
        return HttpResponse.json({ ...alerts[0], status: 'verified' });
      }),
    );

    const onClose = renderDrawer();
    await userEvent.type(screen.getByLabelText('Note'), 'Visited the site');
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

    await waitFor(() => expect(body).not.toBeNull());
    expect(body!.verdict).toBe('verified');
    expect(body!.note).toBe('Visited the site');
    // A recorded verdict closes the drawer and reports itself.
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await screen.findByText('Alert verified.')).toBeTruthy();
  });

  it('prompts for the API key instead of firing an unauthenticated write', async () => {
    let called = false;
    server.use(
      http.post('*/api/alerts/:id/feedback', () => {
        called = true;
        return HttpResponse.json({ ...alerts[0], status: 'verified' });
      }),
    );

    renderDrawer();
    await userEvent.click(screen.getByRole('button', { name: 'Verify' }));

    // Spec §5: a write with no key prompts, rather than failing silently.
    expect(await screen.findByLabelText('API key')).toBeTruthy();
    expect(called).toBe(false);

    await userEvent.type(screen.getByLabelText('API key'), 'pasted-key');
    await userEvent.click(screen.getByRole('button', { name: /Save and continue/ }));

    // The prompt replays the action it interrupted.
    await waitFor(() => expect(called).toBe(true));
    expect(window.localStorage.getItem(API_KEY_STORAGE)).toBe('pasted-key');
  });

  it('offers no review actions once an alert is resolved', () => {
    const resolved = { ...alerts[0], status: 'resolved' as const };
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ApiKeyProvider>
            <MemoryRouter>
              <AlertDrawer alert={resolved} onClose={vi.fn()} />
            </MemoryRouter>
          </ApiKeyProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(screen.queryByRole('button', { name: 'Verify' })).toBeNull();
    expect(screen.getByText(/This alert is resolved/)).toBeTruthy();
  });
});
