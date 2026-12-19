import { Link, useParams } from 'react-router-dom';
import { useIncidentActions, useIncidentDetail } from '../hooks/useIncidents';
import { StatusBadge } from '../components/ui/StatusBadge';
import { StatCard } from '../components/ui/StatCard';
import { PageLoader } from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/ErrorState';
import { IncidentNotesTimeline } from '../components/incidents/IncidentNotesTimeline';
import { extractApiErrorMessage, formatDateTime, formatDuration } from '../utils/formatters';

export function IncidentDetailPage() {
  const { id } = useParams();
  const { data: incident, isLoading, isError, error, refetch } = useIncidentDetail(id);
  const { acknowledgeMutation, resolveMutation, addNoteMutation } = useIncidentActions();

  if (isLoading) {
    return <PageLoader label="Loading incident details..." />;
  }

  if (isError) {
    return (
      <ErrorState
        title="Incident not found"
        message={extractApiErrorMessage(error)}
        onRetry={refetch}
      />
    );
  }

  const monitor = incident.monitor;

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/incidents"
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-cyan-400"
        >
          &larr; Back to Incidents
        </Link>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <StatusBadge status={incident.status} />
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {monitor?.name || 'Monitored Service'} Outage
              </h1>
            </div>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">
              {incident.triggerReason}
            </p>
            {monitor?.id ? (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Target:{' '}
                <Link
                  to={`/monitors/${monitor.id}`}
                  className="font-semibold text-indigo-600 hover:text-indigo-500 dark:text-cyan-400"
                >
                  {monitor.url}
                </Link>
              </p>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {incident.status === 'open' ? (
              <button
                type="button"
                disabled={acknowledgeMutation.isPending}
                onClick={() => acknowledgeMutation.mutate(incident.id)}
                className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                {acknowledgeMutation.isPending ? 'Acknowledging...' : 'Acknowledge'}
              </button>
            ) : null}

            {incident.status !== 'resolved' ? (
              <button
                type="button"
                disabled={resolveMutation.isPending}
                onClick={() => resolveMutation.mutate(incident.id)}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
              >
                {resolveMutation.isPending ? 'Resolving...' : 'Resolve Incident'}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      <section
        aria-label="Incident timestamps and summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <StatCard label="Started At" value={formatDateTime(incident.startedAt)} />
        <StatCard
          label="Acknowledged At"
          value={incident.acknowledgedAt ? formatDateTime(incident.acknowledgedAt) : '—'}
        />
        <StatCard
          label="Resolved At"
          value={incident.resolvedAt ? formatDateTime(incident.resolvedAt) : 'Ongoing'}
          accent={incident.resolvedAt ? 'success' : 'danger'}
        />
        <StatCard
          label="Duration / Failed Checks"
          value={formatDuration(incident.startedAt, incident.resolvedAt)}
          subtitle={`${incident.failedChecks} consecutive failed checks`}
        />
      </section>

      <IncidentNotesTimeline
        notes={incident.notes || []}
        isSubmittingNote={addNoteMutation.isPending}
        onAddNote={(text) => addNoteMutation.mutateAsync({ id: incident.id, text })}
      />
    </div>
  );
}
