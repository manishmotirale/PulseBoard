import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMonitorActions, useMonitorsList } from '../hooks/useMonitors';
import { StatusBadge } from '../components/ui/StatusBadge';
import { PageLoader } from '../components/ui/Spinner';
import { EmptyState } from '../components/ui/EmptyState';
import { ErrorState } from '../components/ui/ErrorState';
import { Pagination } from '../components/ui/Pagination';
import {
  extractApiErrorMessage,
  formatLatency,
  formatRelativeTime,
  formatUptime,
} from '../utils/formatters';

export function MonitorsListPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState('createdAt_desc');

  const queryParams = {
    page,
    limit: 10,
    sort,
    ...(search.trim() ? { search: search.trim() } : {}),
    ...(status ? { status } : {}),
  };

  const { data, isLoading, isError, error, refetch } = useMonitorsList(queryParams);
  const { pauseMutation, resumeMutation, checkNowMutation } = useMonitorActions();

  const handleSearchChange = (event) => {
    setSearch(event.target.value);
    setPage(1);
  };

  const handleStatusChange = (event) => {
    setStatus(event.target.value);
    setPage(1);
  };

  const handleSortChange = (event) => {
    setSort(event.target.value);
    setPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Monitors
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Configure HTTP health checks, intervals, timeouts, and tags.
          </p>
        </div>
        <Link
          to="/monitors/new"
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
        >
          + Add Monitor
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="sm:col-span-2">
          <label htmlFor="monitors-search" className="sr-only">
            Search monitors
          </label>
          <input
            id="monitors-search"
            type="search"
            value={search}
            onChange={handleSearchChange}
            placeholder="Search by name, URL, or tag..."
            className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
          />
        </div>

        <div>
          <label htmlFor="monitors-status-filter" className="sr-only">
            Filter by status
          </label>
          <select
            id="monitors-status-filter"
            value={status}
            onChange={handleStatusChange}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">All statuses</option>
            <option value="up">Up</option>
            <option value="down">Down</option>
            <option value="paused">Paused</option>
            <option value="unknown">Pending</option>
          </select>
        </div>

        <div>
          <label htmlFor="monitors-sort" className="sr-only">
            Sort monitors
          </label>
          <select
            id="monitors-sort"
            value={sort}
            onChange={handleSortChange}
            className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="createdAt_desc">Newest first</option>
            <option value="createdAt_asc">Oldest first</option>
            <option value="name_asc">Name (A–Z)</option>
            <option value="name_desc">Name (Z–A)</option>
            <option value="status_asc">Status</option>
          </select>
        </div>
      </div>

      {isLoading ? (
        <PageLoader label="Loading monitors..." />
      ) : isError ? (
        <ErrorState
          title="Failed to load monitors"
          message={extractApiErrorMessage(error)}
          onRetry={refetch}
        />
      ) : data.monitors.length === 0 ? (
        <EmptyState
          title={search || status ? 'No matching monitors found' : 'No monitors yet'}
          description={
            search || status
              ? 'Try clearing your search query or changing the status filter.'
              : 'Add an HTTP or HTTPS URL to start monitoring availability and latency.'
          }
          action={
            search || status ? (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatus('');
                  setPage(1);
                }}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Reset filters
              </button>
            ) : (
              <Link
                to="/monitors/new"
                className="inline-flex items-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700"
              >
                + Add Monitor
              </Link>
            )
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm dark:divide-slate-800">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Name &amp; URL</th>
                  <th className="px-4 py-3">Tags</th>
                  <th className="px-4 py-3">Interval</th>
                  <th className="px-4 py-3">Latency</th>
                  <th className="px-4 py-3">24h Uptime</th>
                  <th className="px-4 py-3">Last Checked</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {data.monitors.map((monitor) => {
                  const isChecking =
                    checkNowMutation.isPending && checkNowMutation.variables === monitor.id;
                  const isPausing =
                    pauseMutation.isPending && pauseMutation.variables === monitor.id;
                  const isResuming =
                    resumeMutation.isPending && resumeMutation.variables === monitor.id;

                  return (
                    <tr
                      key={monitor.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                    >
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <StatusBadge status={monitor.status} />
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          to={`/monitors/${monitor.id}`}
                          className="font-semibold text-slate-900 hover:text-indigo-600 dark:text-slate-100 dark:hover:text-cyan-400"
                        >
                          {monitor.name}
                        </Link>
                        <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">
                          {monitor.url}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex flex-wrap gap-1">
                          {monitor.tags?.length ? (
                            monitor.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              >
                                {tag}
                              </span>
                            ))
                          ) : (
                            <span className="text-xs text-slate-400">—</span>
                          )}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-600 dark:text-slate-400">
                        {monitor.method} • {monitor.intervalMinutes}m
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {formatLatency(monitor.lastResponseTimeMs)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 font-medium text-slate-800 dark:text-slate-200">
                        {formatUptime(monitor.uptime24h)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
                        {formatRelativeTime(monitor.lastCheckedAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => checkNowMutation.mutate(monitor.id)}
                            disabled={isChecking}
                            className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            {isChecking ? 'Checking...' : 'Check'}
                          </button>
                          {monitor.isActive ? (
                            <button
                              type="button"
                              onClick={() => pauseMutation.mutate(monitor.id)}
                              disabled={isPausing}
                              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                            >
                              {isPausing ? 'Pausing...' : 'Pause'}
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => resumeMutation.mutate(monitor.id)}
                              disabled={isResuming}
                              className="rounded-md border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-cyan-300"
                            >
                              {isResuming ? 'Resuming...' : 'Resume'}
                            </button>
                          )}
                          <Link
                            to={`/monitors/${monitor.id}`}
                            className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                          >
                            Open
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
