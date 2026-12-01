// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { setupServer } from 'msw/node';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { handlers } from '../mocks/handlers';
import { ApiKeyProvider } from '../components/shared/ApiKeyGate';
import { ToastProvider } from '../components/shared/Toasts';
import { AppShell } from '../components/shared/AppShell';

// Chart.js and Leaflet both need a real canvas and a measured container,
// which jsdom has neither of. Stubbing the leaf renderers keeps this a test of
// whether each page mounts and queries correctly, which is what regressed when
// pages were rewired.
vi.mock('react-chartjs-2', () => ({
  Line: () => <div data-testid="chart-line" />,
  Bar: () => <div data-testid="chart-bar" />,
  Doughnut: () => <div data-testid="chart-doughnut" />,
}));
vi.mock('../components/map/MapView', () => ({
  MapView: () => <div data-testid="map-view" />,
  SeverityLegend: () => <div data-testid="severity-legend" />,
}));
vi.mock('react-leaflet', () => ({
  MapContainer: ({ children }: { children?: React.ReactNode }) => <div data-testid="leaflet">{children}</div>,
  TileLayer: () => null,
  Polygon: () => null,
  useMap: () => ({ addControl: () => {}, removeControl: () => {}, on: () => {}, off: () => {}, removeLayer: () => {} }),
}));

const server = setupServer(...handlers);

const routes: [string, string, RegExp][] = [
  ['Map', '/', /Overlay opacity/],
  ['Alerts', '/alerts', /Export CSV/],
  ['Analytics', '/analytics', /Cumulative forest loss/],
  ['Regions', '/regions', /Create region/],
  ['Runs', '/runs', /All statuses/],
  ['Settings', '/settings', /Detection settings/],
];

describe('every route mounts against the fixture API', () => {
  const errors: unknown[] = [];
  beforeAll(() => {
    server.listen({ onUnhandledRequest: 'bypass' });
    // A React render error is reported through console.error, not a throw, so
    // a page can mount "successfully" while logging a real fault.
    vi.spyOn(console, 'error').mockImplementation((...args) => errors.push(args));
  });
  afterEach(() => {
    server.resetHandlers();
    errors.length = 0;
  });
  afterAll(() => {
    server.close();
    vi.restoreAllMocks();
  });

  it.each(routes)('renders %s at %s', async (_name, path, marker) => {
    const { AlertsPage } = await import('./AlertsPage');
    const { AnalyticsPage } = await import('./AnalyticsPage');
    const { MapPage } = await import('./MapPage');
    const { RegionsPage } = await import('./RegionsPage');
    const { RunsPage } = await import('./RunsPage');
    const { SettingsPage } = await import('./SettingsPage');

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <ToastProvider>
          <ApiKeyProvider>
            <MemoryRouter initialEntries={[path]}>
              <AppShell>
                <Routes>
                  <Route path="/" element={<MapPage />} />
                  <Route path="/alerts" element={<AlertsPage />} />
                  <Route path="/analytics" element={<AnalyticsPage />} />
                  <Route path="/regions" element={<RegionsPage />} />
                  <Route path="/runs" element={<RunsPage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                </Routes>
              </AppShell>
            </MemoryRouter>
          </ApiKeyProvider>
        </ToastProvider>
      </QueryClientProvider>,
    );

    expect(await screen.findByText(marker, {}, { timeout: 5000 })).toBeTruthy();
    // The shell itself rendered around the page. Deliberately not asserting
    // the health-badge text: that depends on VITE_ENABLE_MSW, which vitest
    // does not load from .env.development, so it differs between a single-file
    // run and the whole suite.
    expect(screen.getByText('DeforestWatch')).toBeTruthy();
    expect(errors).toEqual([]);
  });
});
