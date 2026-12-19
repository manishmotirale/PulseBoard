import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { fetchPublicStatusPage } from '../api/statusApi';
import { useAuth } from '../hooks/useAuth';
import { LIVE_POLL_INTERVAL_MS } from '../hooks/useMonitors';
import { BrandLogo } from '../components/ui/BrandLogo';
import { ThemeToggle } from '../components/ui/ThemeToggle';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PageLoader } from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/ErrorState';
import {
  extractApiErrorMessage,
  formatDateTime,
  formatDuration,
  formatLatency,
  formatRelativeTime,
  formatUptime,
} from '../utils/formatters';

const BANNER_CONFIG = {
  operational: {
    title: 'All Systems Operational',
    subtitle: 'Every monitored service is responding within expected parameters.',
    container:
      'border-emerald-200 bg-emerald-50/80 text-emerald-900 dark:border-emerald-900/70 dark:bg-emerald-950/40 dark:text-emerald-200',
    dot: 'bg-emerald-500',
  },
  partial_outage: {
    title: 'Partial System Outage',
    subtitle: 'One or more monitored endpoints are currently experiencing degraded availability.',
    container:
      'border-amber-200 bg-amber-50/80 text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/40 dark:text-amber-200',
    dot: 'bg-amber-500',
  },
  major_outage: {
    title: 'Major Service Disruption',
    subtitle: 'Multiple monitored endpoints are unreachable or returning error status codes.',
    container:
      'border-rose-200 bg-rose-50/80 text-rose-900 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200',
    dot: 'bg-rose-500',
  },
  no_monitors: {
    title: 'No Monitored Services Published',
    subtitle: 'This workspace has not configured any public service monitors yet.',
    container:
      'border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200',
    dot: 'bg-slate-400',
  },
};

export function PublicStatusPage() {
  const { userId } = useParams();
  const { isAuthenticated } = useAuth();

  const statusQuery = useQuery({
    queryKey: ['status', 'public', userId],
    queryFn: () => fetchPublicStatusPage(userId),
    enabled: Boolean(userId),
    refetchInterval: LIVE_POLL_INTERVAL_MS,
  });

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.success('Public status URL copied to clipboard');
    } catch {
      toast.success(window.location.href);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link to={isAuthenticated ? '/' : '/login'} className="inline-flex items-center">
              <BrandLogo size="md" />
            </Link>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-cyan-300">
              Public Status
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={copyShareUrl}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Share link
            </button>
            <ThemeToggle compact />
            {isAuthenticated ? (
              <Link
                to="/"
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                Dashboard
              </Link>
            ) : (
              <Link
                to="/login"
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6">
        {statusQuery.isLoading ? (
          <PageLoader label="Loading live service status..." />
        ) : statusQuery.isError ? (
          <ErrorState
            title="Status page unavailable"
            message={extractApiErrorMessage(
              statusQuery.error,
              'Could not load public status page.'
            )}
            onRetry={statusQuery.refetch}
          />
        ) : (
          (() => {
            const {
              workspace,
              overallStatus,
              generatedAt,
              counts,
              last24h,
              services = [],
              activeIncidents = [],
              recentIncidents = [],
            } = statusQuery.data;

            const banner = BANNER_CONFIG[overallStatus] || BANNER_CONFIG.operational;

            return (
              <>
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-indigo-600 dark:text-cyan-400">
                      Live Service Status
                    </p>
                    <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
                      {workspace.name}
                    </h1>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Updated {formatDateTime(generatedAt)} • auto-refreshes every 30s
                  </p>
                </div>

                <section
                  aria-label="Overall system health"
                  className={`rounded-2xl border p-6 shadow-sm ${banner.container}`}
                >
                  <div className="flex items-center gap-3">
                    <span className="relative flex h-3.5 w-3.5">
                      <span
                        className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-75 ${banner.dot}`}
                      />
                      <span
                        className={`relative inline-flex h-3.5 w-3.5 rounded-full ${banner.dot}`}
                      />
                    </span>
                    <h2 className="text-lg font-bold">{banner.title}</h2>
                  </div>
                  <p className="mt-1.5 text-sm opacity-90">{banner.subtitle}</p>
                </section>

                <section
                  aria-label="Public status metrics"
                  className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
                >
                  <StatCard
                    label="Services Online"
                    value={`${counts.up} / ${counts.total}`}
                    subtitle={`${counts.paused} paused • ${counts.down} down`}
                    accent={counts.down > 0 ? 'warning' : 'success'}
                  />
                  <StatCard
                    label="24h Overall Uptime"
                    value={formatUptime(last24h.uptimePercentage)}
                    subtitle={`${last24h.totalChecks} checks in last 24h`}
                  />
                  <StatCard
                    label="24h Avg Latency"
                    value={formatLatency(last24h.avgResponseTimeMs)}
                    subtitle="Mean HTTP round-trip"
                  />
                  <StatCard
                    label="Active Incidents"
                    value={activeIncidents.length}
                    subtitle={
                      activeIncidents.length === 0 ? 'Zero active outages' : 'Ongoing investigation'
                    }
                    accent={activeIncidents.length > 0 ? 'danger' : 'default'}
                  />
                </section>

                {activeIncidents.length > 0 ? (
                  <section className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 shadow-sm dark:border-rose-900/70 dark:bg-rose-950/35">
                    <h2 className="text-sm font-bold uppercase tracking-wide text-rose-900 dark:text-rose-200">
                      Active Incidents ({activeIncidents.length})
                    </h2>
                    <div className="mt-4 divide-y divide-rose-200/70 dark:divide-rose-900/50">
                      {activeIncidents.map((incident) => (
                        <div key={incident.id} className="py-3 first:pt-0 last:pb-0">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2.5">
                              <StatusBadge status={incident.status} />
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {incident.monitorName}
                              </span>
                            </div>
                            <span className="text-xs text-slate-600 dark:text-slate-400">
                              Started {formatRelativeTime(incident.startedAt)}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-rose-800 dark:text-rose-300">
                            {incident.triggerReason}
                          </p>
                        </div>
                      ))}
                    </div>
                  </section>
                ) : null}

                <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <div className="border-b border-slate-200 px-6 py-4 dark:border-slate-800">
                    <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                      Monitored Components
                    </h2>
                  </div>

                  {services.length === 0 ? (
                    <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
                      No public components listed yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {services.map((service) => (
                        <div
                          key={service.id}
                          className="flex flex-wrap items-center justify-between gap-4 px-6 py-4"
                        >
                          <div>
                            <div className="flex items-center gap-2.5">
                              <p className="font-semibold text-slate-900 dark:text-slate-100">
                                {service.name}
                              </p>
                              {service.tags?.slice(0, 3).map((tag) => (
                                <span
                                  key={tag}
                                  className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  {tag}
                                </span>
                              ))}
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                              Host: {service.host} • Checked every {service.intervalMinutes}m • Last
                              probe {formatRelativeTime(service.lastCheckedAt)}
                            </p>
                          </div>

                          <div className="flex items-center gap-5 text-right">
                            <div>
                              <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                {formatUptime(service.uptime24h)}{' '}
                                <span className="font-normal text-slate-500 dark:text-slate-400">
                                  24h
                                </span>
                              </p>
                              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                {formatLatency(service.lastResponseTimeMs)}
                              </p>
                            </div>
                            <StatusBadge status={service.status} />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    Recent Resolved Incidents (Last 7 Days)
                  </h2>
                  {recentIncidents.length === 0 ? (
                    <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
                      No resolved incidents in the past 7 days.
                    </p>
                  ) : (
                    <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                      {recentIncidents.map((incident) => (
                        <div
                          key={incident.id}
                          className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <StatusBadge status={incident.status} />
                              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {incident.monitorName}
                              </span>
                            </div>
                            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                              {incident.triggerReason}
                            </p>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            Resolved {formatDateTime(incident.resolvedAt)} (
                            {formatDuration(incident.startedAt, incident.resolvedAt)})
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </section>
              </>
            );
          })()
        )}
      </main>
    </div>
  );
}
