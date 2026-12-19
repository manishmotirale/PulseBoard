import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useIncidentActions, useIncidentsList } from '../hooks/useIncidents';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PageLoader } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Pagination } from '../components/ui/Pagination';
import { extractApiErrorMessage, formatDateTime, formatDuration } from '../utils/formatters';

const STATUS_TABS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'acknowledged', label: 'Acknowledged' },
  { value: 'resolved', label: 'Resolved' },
];

export function IncidentsListPage() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const queryParams = {
    page,
    limit: 10,
    ...(status ? { status } : {}),
  };

  const { data, isLoading, isError, error, refetch } = useIncidentsList(queryParams);
  const { acknowledgeMutation, resolveMutation } = useIncidentActions();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Incidents
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Track outages opened automatically after consecutive failures, acknowledge alerts, and
            log investigation notes.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter incidents by status"
          className="inline-flex rounded-lg border border-slate-200 bg-white p-1 shadow-sm dark:border-slate-800 dark:bg-slate-900"
        >
          {STATUS_TABS.map((tab) => {
            const active = status === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatus(tab.value);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-cyan-300'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {isLoading ? (
        <PageLoader label="Loading incidents..." />
      ) : isError ? (
        <ErrorState
          title="Could not load incidents"
          message={extractApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : data.incidents.length === 0 ? (
        <EmptyState
          title={status ? `No ${status} incidents` : 'No incidents recorded'}
          description="Incidents open automatically when a monitor reaches the configured consecutive failure threshold."
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Monitor</th>
                  <th className="px-4 py-3">Trigger Reason</th>
                  <th className="px-4 py-3">Failed Checks</th>
                  <th className="px-4 py-3">Started</th>
                  <th className="px-4 py-3">Duration</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.incidents.map((incident) => {
                  const isAcking =
                    acknowledgeMutation.isPending && acknowledgeMutation.variables === incident.id;
                  const isResolving =
                    resolveMutation.isPending && resolveMutation.variables === incident.id;

                  return (
                    <tr
                      key={incident.id}
                      className="hover:bg-slate-50/75 dark:hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={incident.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        {incident.monitor?.id ? (
                          <Link
                            to={`/monitors/${incident.monitor.id}`}
                            className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-cyan-400"
                          >
                            {incident.monitor.name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            Deleted Monitor
                          </span>
                        )}
                        {incident.monitor?.url ? (
                          <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                            {incident.monitor.url}
                          </p>
                        ) : null}
                      </td>
                      <td className="max-w-xs px-4 py-3.5 text-xs text-slate-700 dark:text-slate-300">
                        <Link
                          to={`/incidents/${incident.id}`}
                          className="hover:text-indigo-600 dark:hover:text-cyan-400"
                        >
                          {incident.triggerReason}
                        </Link>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {incident.failedChecks}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatDateTime(incident.startedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                        {formatDuration(incident.startedAt, incident.resolvedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {incident.status === 'open' ? (
                            <button
                              type="button"
                              disabled={isAcking}
                              onClick={() => acknowledgeMutation.mutate(incident.id)}
                              className="rounded-md border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                            >
                              {isAcking ? 'Acking...' : 'Acknowledge'}
                            </button>
                          ) : null}

                          {incident.status !== 'resolved' ? (
                            <button
                              type="button"
                              disabled={isResolving}
                              onClick={() => resolveMutation.mutate(incident.id)}
                              className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                            >
                              {isResolving ? 'Resolving...' : 'Resolve'}
                            </button>
                          ) : null}

                          <Link
                            to={`/incidents/${incident.id}`}
                            className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            Details
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination meta={data.meta} onPageChange={setPage} />
        </div>
      )}
    </div>
  );
}
