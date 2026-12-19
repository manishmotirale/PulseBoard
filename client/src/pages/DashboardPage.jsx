import { Link } from 'react-router-dom';
import { useDashboardSummary, useMonitorActions } from '../hooks/useMonitors';
import { StatCard } from '../components/ui/StatCard';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PageLoader } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import {
  extractApiErrorMessage,
  formatLatency,
  formatRelativeTime,
  formatUptime,
} from '../utils/formatters';

export function DashboardPage() {
  const { data, isLoading, isError, error, refetch, isFetching } = useDashboardSummary();
  const { checkNowMutation } = useMonitorActions();

  if (isLoading) {
    return <PageLoader label="Loading dashboard overview..." />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Could not load dashboard"
        message={extractApiErrorMessage(error)}
        onRetry={refetch}
      />
    );
  }

  const { counts, incidents, last24h, monitors = [], activeIncidents = [] } = data;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">System Overview</h1>
          <p className="mt-1 flex items-center gap-2 text-xs text-slate-500">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            Live telemetry • auto-refreshes every 30s
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50"
          >
            {isFetching ? 'Refreshing...' : 'Refresh'}
          </button>
          <Link
            to="/monitors/new"
            className="rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700"
          >
            + Add Monitor
          </Link>
        </div>
      </div>

      <section
        aria-label="Summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <StatCard
          label="Total Monitors"
          value={counts.total}
          subtitle={`${counts.paused} paused`}
        />
        <StatCard
          label="Up"
          value={counts.up}
          subtitle="Healthy endpoints"
          accent={counts.up > 0 ? 'success' : 'default'}
        />
        <StatCard
          label="Down"
          value={counts.down}
          subtitle="Failing checks"
          accent={counts.down > 0 ? 'danger' : 'default'}
        />
        <StatCard
          label="Open Incidents"
          value={incidents.activeTotal}
          subtitle={`${incidents.open} open • ${incidents.acknowledged} ack`}
          accent={incidents.activeTotal > 0 ? 'danger' : 'default'}
        />
        <StatCard
          label="24h Uptime"
          value={formatUptime(last24h.uptimePercentage)}
          subtitle={`Avg ${formatLatency(last24h.avgResponseTimeMs)} (${last24h.totalChecks} checks)`}
        />
      </section>

      {activeIncidents.length > 0 ? (
        <section
          aria-label="Active incidents"
          className="rounded-xl border border-rose-200 bg-rose-50/70 p-5 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wide text-rose-900">
              Active Incidents ({activeIncidents.length})
            </h2>
            <Link
              to="/incidents"
              className="text-xs font-semibold text-rose-700 hover:text-rose-900"
            >
              View all incidents &rarr;
            </Link>
          </div>

          <div className="mt-3 divide-y divide-rose-200/70">
            {activeIncidents.map((incident) => (
              <div
                key={incident.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-1 last:pb-1"
              >
                <div>
                  <div className="flex items-center gap-2.5">
                    <StatusBadge status={incident.status} />
                    <Link
                      to={`/incidents/${incident.id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-indigo-600"
                    >
                      {incident.monitor?.name || 'Monitored Service'}
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-rose-800">{incident.triggerReason}</p>
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-600">
                  <span>Started {formatRelativeTime(incident.startedAt)}</span>
                  <Link
                    to={`/incidents/${incident.id}`}
                    className="rounded-lg border border-rose-300 bg-white px-3 py-1.5 font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Investigate
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label="Monitors status">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">Monitored Endpoints</h2>
          <Link
            to="/monitors"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
          >
            Manage all monitors &rarr;
          </Link>
        </div>

        {monitors.length === 0 ? (
          <EmptyState
            title="No monitors configured yet"
            description="Register your first website or REST API endpoint to begin automated uptime checks and incident alerts."
            action={
              <Link
                to="/monitors/new"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                + Add your first monitor
              </Link>
            }
          />
        ) : (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Monitor</th>
                    <th className="px-4 py-3">Interval</th>
                    <th className="px-4 py-3">Last Latency</th>
                    <th className="px-4 py-3">24h Uptime</th>
                    <th className="px-4 py-3">Last Checked</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {monitors.map((monitor) => (
                    <tr key={monitor.id} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={monitor.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/monitors/${monitor.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600"
                        >
                          {monitor.name}
                        </Link>
                        <p className="max-w-xs truncate text-xs text-slate-500">{monitor.url}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600">
                        {monitor.method} • {monitor.intervalMinutes}m
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800">
                        {formatLatency(monitor.lastResponseTimeMs)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800">
                        {formatUptime(monitor.uptime24h)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500">
                        {formatRelativeTime(monitor.lastCheckedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            disabled={checkNowMutation.isPending}
                            onClick={() => checkNowMutation.mutate(monitor.id)}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                          >
                            Check now
                          </button>
                          <Link
                            to={`/monitors/${monitor.id}`}
                            className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                          >
                            Details
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
