import { BarChart3, Bell, Images, Map, PlaySquare, Settings, Shapes } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useHealth } from '../../hooks/useHealth';
import { ForestMark } from '../brand/ForestMark';

const nav = [
  { to: '/', label: 'Map', icon: Map },
  { to: '/compare', label: 'Compare', icon: Images },
  { to: '/alerts', label: 'Alerts', icon: Bell },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/regions', label: 'Regions', icon: Shapes },
  { to: '/runs', label: 'Runs', icon: PlaySquare },
  { to: '/settings', label: 'Settings', icon: Settings },
];

type Tone = 'ok' | 'warn' | 'bad';

const TONES: Record<Tone, { chip: string; dot: string }> = {
  ok: { chip: 'tone-green', dot: 'bg-[--verified]' },
  warn: { chip: 'tone-amber', dot: 'bg-[--warning]' },
  bad: { chip: 'tone-red', dot: 'bg-[--danger]' },
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const health = useHealth();
  // The badge must never report "healthy" while the mock handlers are serving
  // the dashboard, or the UI would present fixtures as live results.
  const mockApi = import.meta.env.VITE_ENABLE_MSW === 'true';

  const status: { label: string; tone: Tone; detail: string } = (() => {
    if (mockApi) {
      return {
        label: 'Fixture API',
        tone: 'warn' as const,
        detail: 'Responses come from the bundled fixtures, not the server. Nothing shown is a live detection.',
      };
    }
    if (health.isLoading) {
      return { label: 'Checking', tone: 'warn' as const, detail: 'Querying the dependency health endpoint.' };
    }
    if (health.isError) {
      return { label: 'API unavailable', tone: 'bad' as const, detail: 'The dashboard cannot reach the server.' };
    }
    const detail = [
      `Database ${health.data?.db ? 'ok' : 'unavailable'}`,
      `Earth Engine ${health.data?.gee ? 'ok' : 'unavailable'}`,
      `Model ${health.data?.model ? 'loaded' : 'not loaded'}`,
    ].join(' · ');
    return health.data?.status === 'ok'
      ? { label: 'Healthy', tone: 'ok' as const, detail }
      : { label: 'Degraded', tone: 'warn' as const, detail };
  })();

  const tone = TONES[status.tone];

  return (
    <div className="min-h-screen bg-bg text-text">
      <a
        href="#main"
        className="focus-ring sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:shadow-lg"
      >
        Skip to content
      </a>

      <header className="glass sticky top-0 z-40 border-b">
        <div className="flex h-[58px] items-center gap-3 px-3 sm:px-4">
          {/* Brand lockup. A plain two-line text block read as placeholder; a
              mark gives the header an anchor on the left. */}
          <div className="flex min-w-fit items-center gap-2.5">
            <ForestMark size={38} />
            <span className="hidden text-[15px] font-semibold leading-none tracking-tight sm:block">
              DeforestWatch
            </span>
          </div>

          <div className="mx-1 hidden h-6 w-px bg-border lg:block" />

          <nav className="flex flex-1 items-center gap-0.5 overflow-x-auto" aria-label="Main">
            {nav.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                className={({ isActive }) =>
                  `focus-ring group relative flex h-9 shrink-0 cursor-pointer items-center gap-2 rounded-md px-2.5 text-[13px] font-medium transition-all duration-200 ${
                    isActive
                      ? 'bg-[--accent] text-white shadow-[var(--glow-accent)]'
                      : 'text-muted hover:bg-surface-inset hover:text-text'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <Icon
                      size={15}
                      aria-hidden
                      className={isActive ? '' : 'text-faint transition-colors group-hover:text-muted'}
                    />
                    <span className="hidden lg:inline">{label}</span>
                    <span className="sr-only lg:hidden">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </nav>

          <div
            className={`hidden shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold sm:flex ${tone.chip}`}
            title={status.detail}
            role="status"
            aria-atomic="true"
          >
            <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} aria-hidden />
            {status.label}
            {mockApi && <span className="font-normal opacity-70">· not live</span>}
          </div>
        </div>
      </header>

      <main id="main">{children}</main>
    </div>
  );
}
