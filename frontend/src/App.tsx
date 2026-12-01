import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/shared/AppShell';
import { AlertsPage } from './pages/AlertsPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { MapPage } from './pages/MapPage';
import { RegionsPage } from './pages/RegionsPage';
import { RunsPage } from './pages/RunsPage';
import { SettingsPage } from './pages/SettingsPage';
import { ComparePage } from './pages/ComparePage';
import { ErrorBoundary } from './components/shared/ErrorBoundary';
import { ApiKeyProvider } from './components/shared/ApiKeyGate';
import { ToastProvider } from './components/shared/Toasts';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

export default function App() {
  return (
    <ErrorBoundary><QueryClientProvider client={queryClient}>
      {/* Toasts sit outside the gate so the gate's own replayed action can
          report its result, and both sit outside the router so a route change
          does not unmount a pending prompt. */}
      <ToastProvider><ApiKeyProvider>
      <BrowserRouter>
        <AppShell>
          <Routes>
            <Route path="/" element={<MapPage />} />
            <Route path="/alerts" element={<AlertsPage />} />
            <Route path="/compare" element={<ComparePage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="/regions" element={<RegionsPage />} />
            <Route path="/runs" element={<RunsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
      </BrowserRouter>
      </ApiKeyProvider></ToastProvider>
    </QueryClientProvider></ErrorBoundary>
  );
}
