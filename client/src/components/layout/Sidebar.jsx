import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { useAuth } from '../../hooks/useAuth';
import { useTheme } from '../../hooks/useTheme';
import { LIVE_POLL_INTERVAL_MS, useDashboardSummary } from '../../hooks/useMonitors';
import { fetchApiHealth } from '../../api/statusApi';
import { BrandLogo } from '../ui/BrandLogo';

const SIDEBAR_COLLAPSED_KEY = 'pulseboard_sidebar_collapsed';

function readInitialCollapsed() {
  try {
    return window.localStorage?.getItem?.(SIDEBAR_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

function getInitials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PB';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function SidebarRailToggleIcon({ collapsed }) {
  return (
    <svg
      className="h-4 w-4"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2.5" y="3" width="15" height="14" rx="2.75" />
      <path d="M7.5 3v14" />
      {collapsed ? <path d="M11 8l2.5 2-2.5 2" /> : <path d="M13 8l-2.5 2 2.5 2" />}
    </svg>
  );
}

function NavIcon({ kind }) {
  if (kind === 'dashboard') {
    return (
      <svg
        className="h-5 w-5 shrink-0"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <rect x="2.5" y="2.5" width="6.2" height="6.8" rx="1.6" />
        <rect x="11.3" y="2.5" width="6.2" height="4.4" rx="1.6" />
        <rect x="11.3" y="9.3" width="6.2" height="8.2" rx="1.6" />
        <rect x="2.5" y="11.7" width="6.2" height="5.8" rx="1.6" />
      </svg>
    );
  }

  if (kind === 'monitors') {
    return (
      <svg
        className="h-5 w-5 shrink-0"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="10" cy="10" r="7.25" strokeOpacity="0.45" />
        <path d="M4.8 10.5h2.8l1.6-3.7 2.2 6.4 1.6-3.8 1 1.1h1.3" />
      </svg>
    );
  }

  if (kind === 'incidents') {
    return (
      <svg
        className="h-5 w-5 shrink-0"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M10 2.4l6.2 2.5v4.7c0 4.1-2.6 6.9-6.2 8.1-3.6-1.2-6.2-4-6.2-8.1V4.9L10 2.4z" />
        <path d="M10.4 6.7l-1.9 3.4h2.5l-1.4 3.4" />
      </svg>
    );
  }

  return (
    <svg
      className="h-5 w-5 shrink-0"
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="10" cy="10" r="2.2" />
      <path d="M6.4 6.4a5.1 5.1 0 0 0 0 7.2M13.6 6.4a5.1 5.1 0 0 1 0 7.2" />
      <path d="M3.9 3.9a8.6 8.6 0 0 0 0 12.2M16.1 3.9a8.6 8.6 0 0 1 0 12.2" strokeOpacity="0.6" />
    </svg>
  );
}

export function Sidebar() {
  const { user, logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const [mobileOpen, setMobileOpen] = useState(false);

  const summaryQuery = useDashboardSummary();
  const healthQuery = useQuery({
    queryKey: ['system', 'health'],
    queryFn: fetchApiHealth,
    refetchInterval: LIVE_POLL_INTERVAL_MS,
    retry: false,
  });

  useEffect(() => {
    try {
      window.localStorage?.setItem?.(SIDEBAR_COLLAPSED_KEY, String(collapsed));
    } catch {
      // Ignore storage errors
    }
  }, [collapsed]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  const totalMonitors = summaryQuery.data?.counts?.total ?? null;
  const activeIncidentsCount = summaryQuery.data?.incidents?.activeTotal ?? 0;
  const isApiHealthy = healthQuery.data?.db?.isConnected ?? !healthQuery.isError;
  const apiVersion = healthQuery.data?.version || '1.0.0';
  const publicStatusPath = user?.id ? `/status/${user.id}` : '/login';

  const navItems = [
    { to: '/', label: 'Dashboard', icon: 'dashboard', end: true, badge: null },
    {
      to: '/monitors',
      label: 'Monitors',
      icon: 'monitors',
      end: false,
      badge: totalMonitors !== null ? String(totalMonitors) : null,
      badgeTone: 'neutral',
    },
    {
      to: '/incidents',
      label: 'Incidents',
      icon: 'incidents',
      end: false,
      badge: activeIncidentsCount > 0 ? String(activeIncidentsCount) : null,
      badgeTone: 'danger',
    },
    {
      to: publicStatusPath,
      label: 'Status Page',
      icon: 'status',
      end: false,
      badge: 'Live',
      badgeTone: 'emerald',
    },
  ];

  const copyPublicStatusUrl = async () => {
    if (!user?.id) return;
    const fullUrl = `${window.location.origin}/status/${user.id}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      toast.success('Public status page link copied');
    } catch {
      toast.success(`Public URL: ${fullUrl}`);
    }
  };

  const renderSidebarBody = ({ isMobileDrawer = false }) => {
    const isCompact = !isMobileDrawer && collapsed;

    return (
      <div className="flex h-full flex-col justify-between">
        <div className="space-y-5 p-3.5">
          <div
            className={`flex items-center ${isCompact ? 'flex-col gap-2.5' : 'justify-between gap-2 px-1'}`}
          >
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              aria-label="PulseBoard home"
              className="inline-flex items-center"
            >
              <BrandLogo size="md" showWordmark={!isCompact} showSubtitle={!isCompact} />
            </Link>

            {isMobileDrawer ? (
              <button
                type="button"
                aria-label="Close navigation drawer"
                onClick={() => setMobileOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              >
                <svg
                  className="h-5 w-5"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                >
                  <path strokeLinecap="round" d="M5 5l10 10M15 5L5 15" />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                aria-label={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
                title={isCompact ? 'Expand sidebar' : 'Collapse sidebar'}
                onClick={() => setCollapsed((prev) => !prev)}
                className="rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:bg-slate-700 dark:hover:text-white"
              >
                <SidebarRailToggleIcon collapsed={isCompact} />
              </button>
            )}
          </div>

          <div>
            <Link
              to="/monitors/new"
              onClick={() => setMobileOpen(false)}
              title="Add Monitor"
              className={`flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 font-semibold text-white shadow-sm transition-all hover:from-indigo-700 hover:to-cyan-700 ${
                isCompact ? 'h-10 w-10 mx-auto text-sm' : 'w-full px-3.5 py-2.5 text-xs'
              }`}
            >
              <svg
                className="h-4 w-4 shrink-0"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                aria-hidden="true"
              >
                <path d="M10 4.5v11M4.5 10h11" />
              </svg>
              {isCompact ? <span className="sr-only">+ Add Monitor</span> : '+ Add Monitor'}
            </Link>
          </div>

          <div>
            {!isCompact ? (
              <p className="mb-2 px-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Navigation
              </p>
            ) : null}

            <nav
              aria-label={isMobileDrawer ? 'Mobile navigation' : 'Main navigation'}
              className="space-y-1"
            >
              {navItems.map((item) => (
                <NavLink
                  key={item.label}
                  to={item.to}
                  end={item.end}
                  aria-label={item.label}
                  title={isCompact ? item.label : undefined}
                  onClick={() => setMobileOpen(false)}
                  className={({ isActive }) =>
                    `group flex items-center rounded-xl text-sm font-medium transition-colors ${
                      isCompact ? 'justify-center p-2.5' : 'justify-between px-3 py-2.5'
                    } ${
                      isActive
                        ? 'bg-indigo-50 text-indigo-700 shadow-sm dark:bg-indigo-950/70 dark:text-cyan-300'
                        : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/80 dark:hover:text-white'
                    }`
                  }
                >
                  <span className="flex items-center gap-3">
                    <NavIcon kind={item.icon} />
                    {!isCompact ? <span>{item.label}</span> : null}
                  </span>

                  {!isCompact && item.badge ? (
                    <span
                      aria-hidden="true"
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        item.badgeTone === 'danger'
                          ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300'
                          : item.badgeTone === 'emerald'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/80 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {item.badgeTone === 'danger' ? (
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-rose-500" />
                      ) : null}
                      {item.badge}
                    </span>
                  ) : null}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>

        <div className="space-y-3 border-t border-slate-200 p-3.5 dark:border-slate-800">
          {!isCompact ? (
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/90 p-3 text-xs dark:border-slate-800 dark:bg-slate-800/60">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      isApiHealthy ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                    aria-hidden="true"
                  />
                  {isApiHealthy ? 'API & DB Operational' : 'Telemetry Reconnecting'}
                </span>
                <span className="rounded bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-400 dark:ring-slate-700">
                  v{apiVersion}
                </span>
              </div>
              {user?.id ? (
                <button
                  type="button"
                  onClick={copyPublicStatusUrl}
                  className="mt-2 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:bg-slate-900 dark:text-cyan-400 dark:hover:bg-slate-800"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    aria-hidden="true"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M8 12a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5L9.2 5.8M12 8a3.5 3.5 0 0 0-5 0L4.5 10.5a3.5 3.5 0 0 0 5 5l1.3-1.3"
                    />
                  </svg>
                  Copy public status link
                </button>
              ) : null}
            </div>
          ) : null}

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className={`flex w-full items-center rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-700 ${
              isCompact ? 'justify-center p-2.5' : 'justify-between px-3 py-2'
            }`}
          >
            <span className="inline-flex items-center gap-2.5">
              {isDark ? (
                <svg
                  className="h-4 w-4 text-amber-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg
                  className="h-4 w-4 text-indigo-600"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
              {!isCompact ? <span>{isDark ? 'Dark Theme' : 'Light Theme'}</span> : null}
            </span>
            {!isCompact ? (
              <span className="text-[11px] font-medium text-slate-400">
                {isDark ? 'On' : 'Switch'}
              </span>
            ) : null}
          </button>

          <div
            className={`flex items-center gap-2.5 pt-1 ${
              isCompact ? 'flex-col justify-center' : 'justify-between'
            }`}
          >
            {user ? (
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-600 to-cyan-600 text-xs font-bold text-white shadow-sm"
                  aria-hidden="true"
                >
                  {getInitials(user.name)}
                </span>
                {!isCompact ? (
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {user.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {user.email}
                    </p>
                  </div>
                ) : null}
              </div>
            ) : null}

            <button
              type="button"
              onClick={logout}
              title="Log out"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <svg
                className="h-3.5 w-3.5"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M7.5 3.5H4.8A1.8 1.8 0 0 0 3 5.3v9.4a1.8 1.8 0 0 0 1.8 1.8h2.7" />
                <path d="M13 13.5L16.5 10 13 6.5M7.5 10h9" />
              </svg>
              {isCompact ? <span className="sr-only">Log out</span> : 'Log out'}
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Mobile top bar (< md) */}
      <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur md:hidden dark:border-slate-800 dark:bg-slate-900/95">
        <Link to="/" className="inline-flex items-center">
          <BrandLogo size="sm" />
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-300"
          >
            {isDark ? (
              <svg
                className="h-4 w-4 text-amber-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2" />
              </svg>
            ) : (
              <svg
                className="h-4 w-4 text-indigo-600"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          <button
            type="button"
            aria-label="Toggle navigation menu"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2 text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-800 dark:text-slate-200"
          >
            <SidebarRailToggleIcon collapsed={!mobileOpen} />
          </button>
        </div>
      </header>

      {/* Mobile slide-over sidebar drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-40 flex md:hidden" role="dialog" aria-modal="true">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {renderSidebarBody({ isMobileDrawer: true })}
          </aside>
        </div>
      ) : null}

      {/* Desktop sticky left sidebar (md+) */}
      <aside
        aria-label="Application sidebar"
        className={`hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 md:sticky md:top-0 md:block md:h-screen dark:border-slate-800 dark:bg-slate-900 ${
          collapsed ? 'md:w-[76px]' : 'md:w-64'
        }`}
      >
        {renderSidebarBody({ isMobileDrawer: false })}
      </aside>
    </>
  );
}
