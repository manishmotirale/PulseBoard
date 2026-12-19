import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import * as monitorsApi from '../api/monitorsApi';
import {
  useMonitorActions,
  useMonitorChecks,
  useMonitorDetail,
  useMonitorStats,
} from '../hooks/useMonitors';
import { useIncidentsList } from '../hooks/useIncidents';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StatCard } from '../components/ui/StatCard';
import { PageLoader, Spinner } from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/ErrorState';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Pagination } from '../components/ui/Pagination';
import { ResponseTimeChart } from '../components/monitors/ResponseTimeChart';
import {
  extractApiErrorMessage,
  formatDateTime,
  formatDuration,
  formatLatency,
  formatUptime,
} from '../utils/formatters';

const RANGE_TABS = [
  { key: '24h', label: 'Last 24h' },
  { key: '7d', label: 'Last 7d' },
  { key: '30d', label: 'Last 30d' },
];

export function MonitorDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [range, setRange] = useState('24h');
  const [checksPage, setChecksPage] = useState(1);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [isExportingCsv, setIsExportingCsv] = useState(false);

  const monitorQuery = useMonitorDetail(id);
  const statsQuery = useMonitorStats(id, range);
  const checksQuery = useMonitorChecks(id, { page: checksPage, limit: 15 });
  const incidentsQuery = useIncidentsList({ monitorId: id, page: 1, limit: 10 });
  const { pauseMutation, resumeMutation, checkNowMutation, deleteMutation } = useMonitorActions();

  if (monitorQuery.isLoading) {
    return <PageLoader label="Loading monitor telemetry..." />;
  }

  if (monitorQuery.isError) {
    return (
      <ErrorState
        title="Monitor unavailable"
        message={extractApiErrorMessage(monitorQuery.error)}
        onRetry={monitorQuery.refetch}
      />
    );
  }

  const monitor = monitorQuery.data;
  const statsSummary = statsQuery.data?.summary;

  const handleConfirmDelete = async () => {
    await deleteMutation.mutateAsync(monitor.id);
    setShowDeleteConfirm(false);
    navigate('/monitors', { replace: true });
  };

  const handleExportCsv = async () => {
    setIsExportingCsv(true);
    try {
      const { filename } = await monitorsApi.exportMonitorChecksCsv(monitor.id, { range });
      toast.success(`Downloaded ${filename}`);
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Failed to export CSV'));
    } finally {
      setIsExportingCsv(false);
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/monitors"
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-cyan-400"
        >
          &larr; Back to Monitors
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {monitor.name}
              </h1>
              <StatusBadge status={monitor.status} />
            </div>
            <p className="mt-1 break-all text-sm text-slate-600 dark:text-slate-400">
              {monitor.url}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span>Method: {monitor.method}</span>
              <span>•</span>
              <span>Every {monitor.intervalMinutes} min</span>
              <span>•</span>
              <span>Expected HTTP {monitor.expectedStatus}</span>
              <span>•</span>
              <span>Timeout {monitor.timeoutMs} ms</span>
              {monitor.tags?.map((tag) => (
                <span
                  key={tag}
                  className="rounded bg-slate-100 px-2 py-0.5 font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={checkNowMutation.isPending}
              onClick={() => checkNowMutation.mutate(monitor.id)}
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {checkNowMutation.isPending ? 'Checking...' : 'Check now'}
            </button>

            {monitor.isActive ? (
              <button
                type="button"
                disabled={pauseMutation.isPending}
                onClick={() => pauseMutation.mutate(monitor.id)}
                className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
              >
                Pause
              </button>
            ) : (
              <button
                type="button"
                disabled={resumeMutation.isPending}
                onClick={() => resumeMutation.mutate(monitor.id)}
                className="rounded-lg border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-cyan-300"
              >
                Resume
              </button>
            )}

            <Link
              to={`/monitors/${monitor.id}/edit`}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              Edit
            </Link>

            <button
              type="button"
              onClick={() => setShowDeleteConfirm(true)}
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300 dark:hover:bg-rose-950"
            >
              Delete
            </button>
          </div>
        </div>
      </div>

      {monitor.lastError && monitor.status === 'down' ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/40 dark:text-rose-200"
        >
          <span className="font-semibold">Latest failure reason:</span> {monitor.lastError}
        </div>
      ) : null}

      <section
        aria-label="Monitor performance metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard
          label={`Uptime (${range})`}
          value={formatUptime(statsSummary?.uptimePercentage)}
          subtitle={
            statsSummary
              ? `${statsSummary.upChecks}/${statsSummary.totalChecks} checks passed`
              : 'Loading...'
          }
          accent={
            statsSummary?.uptimePercentage !== null && statsSummary?.uptimePercentage < 99
              ? 'warning'
              : 'success'
          }
        />
        <StatCard
          label={`Avg Latency (${range})`}
          value={formatLatency(statsSummary?.avgResponseTimeMs)}
          subtitle={`Latest: ${formatLatency(monitor.lastResponseTimeMs)}`}
        />
        <StatCard
          label={`p95 Latency (${range})`}
          value={formatLatency(statsSummary?.p95ResponseTimeMs)}
          subtitle="95th percentile response time"
        />
        <StatCard
          label="Consecutive Failures"
          value={monitor.consecutiveFailures}
          subtitle={`Last checked: ${formatDateTime(monitor.lastCheckedAt)}`}
          accent={monitor.consecutiveFailures > 0 ? 'danger' : 'default'}
        />
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Response Time
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              HTTP round-trip latency across checks
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Stats time range"
            className="inline-flex rounded-lg bg-slate-100 p-1 dark:bg-slate-800"
          >
            {RANGE_TABS.map((tab) => {
              const active = range === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setRange(tab.key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-cyan-300'
                      : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {statsQuery.isLoading ? (
          <div className="flex h-64 items-center justify-center">
            <Spinner label="Loading chart series..." />
          </div>
        ) : statsQuery.isError ? (
          <ErrorState
            title="Could not load chart"
            message={extractApiErrorMessage(statsQuery.error)}
            onRetry={statsQuery.refetch}
          />
        ) : (
          <ResponseTimeChart series={statsQuery.data.series} range={range} />
        )}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Monitor Incidents
          </h2>
          <Link
            to="/incidents"
            className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-cyan-400"
          >
            All incidents &rarr;
          </Link>
        </div>

        {incidentsQuery.isLoading ? (
          <div className="py-6">
            <Spinner size="sm" label="Loading incidents..." />
          </div>
        ) : incidentsQuery.isError ? (
          <div className="mt-4">
            <ErrorState
              title="Could not load incidents"
              message={extractApiErrorMessage(incidentsQuery.error)}
              onRetry={incidentsQuery.refetch}
            />
          </div>
        ) : incidentsQuery.data.incidents.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500 dark:text-slate-400">
            No incidents recorded for this monitor.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
            {incidentsQuery.data.incidents.map((incident) => (
              <div
                key={incident.id}
                className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={incident.status} />
                    <Link
                      to={`/incidents/${incident.id}`}
                      className="text-sm font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-cyan-400"
                    >
                      {incident.triggerReason}
                    </Link>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Started {formatDateTime(incident.startedAt)} • Duration{' '}
                    {formatDuration(incident.startedAt, incident.resolvedAt)} •{' '}
                    {incident.failedChecks} failed checks
                  </p>
                </div>
                <Link
                  to={`/incidents/${incident.id}`}
                  className="rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  Open incident
                </Link>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4 dark:border-slate-800">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Recent Checks
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Individual probe outcomes and latency telemetry
            </p>
          </div>

          <button
            type="button"
            disabled={isExportingCsv || checksQuery.data?.checks?.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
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
              <path d="M10 3.5v9M6.5 9.5L10 13l3.5-3.5M4 15.5h12" />
            </svg>
            {isExportingCsv ? 'Exporting...' : `Export CSV (${range})`}
          </button>
        </div>

        {checksQuery.isLoading ? (
          <div className="p-6">
            <Spinner size="sm" label="Loading check history..." />
          </div>
        ) : checksQuery.isError ? (
          <div className="p-6">
            <ErrorState
              title="Could not load check history"
              message={extractApiErrorMessage(checksQuery.error)}
              onRetry={checksQuery.refetch}
            />
          </div>
        ) : checksQuery.data.checks.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 dark:text-slate-400">
            No checks have run yet. Click &ldquo;Check now&rdquo; above to trigger an immediate
            probe.
          </p>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">HTTP Code</th>
                    <th className="px-6 py-3">Response Time</th>
                    <th className="px-6 py-3">Details / Error</th>
                    <th className="px-6 py-3">Checked At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {checksQuery.data.checks.map((check) => (
                    <tr key={check.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="whitespace-nowrap px-6 py-3">
                        <StatusBadge status={check.status} />
                      </td>
                      <td className="whitespace-nowrap px-6 py-3 text-slate-700 dark:text-slate-300">
                        {check.statusCode ?? '—'}
                      </td>
                      <td className="whitespace-nowrap px-6 py-3 font-medium text-slate-800 dark:text-slate-200">
                        {formatLatency(check.responseTimeMs)}
                      </td>
                      <td className="px-6 py-3 text-xs text-slate-600 dark:text-slate-400">
                        {check.error || 'Healthy response'}
                      </td>
                      <td className="whitespace-nowrap px-6 py-3 text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(check.checkedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination meta={checksQuery.data.meta} onPageChange={setChecksPage} />
          </>
        )}
      </section>

      <ConfirmDialog
        isOpen={showDeleteConfirm}
        title={`Delete "${monitor.name}"?`}
        description="This permanently deletes the monitor along with all of its historical checks and incident timelines. This action cannot be undone."
        confirmLabel="Delete Monitor"
        isDestructive
        isLoading={deleteMutation.isPending}
        onCancel={() => setShowDeleteConfirm(false)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
