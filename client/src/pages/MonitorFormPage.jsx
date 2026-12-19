import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import * as monitorsApi from '../api/monitorsApi';
import { useMonitorDetail } from '../hooks/useMonitors';
import { MonitorForm } from '../components/monitors/MonitorForm';
import { PageLoader } from '../components/ui/Spinner';
import { ErrorState } from '../components/ui/ErrorState';
import { extractApiErrorMessage } from '../utils/formatters';

export function MonitorFormPage() {
  const { id } = useParams();
  const isEditMode = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const {
    data: existingMonitor,
    isLoading,
    isError,
    error,
    refetch,
  } = useMonitorDetail(isEditMode ? id : null);

  const handleSubmit = async (payload) => {
    const saved = isEditMode
      ? await monitorsApi.updateMonitor(id, payload)
      : await monitorsApi.createMonitor(payload);

    queryClient.invalidateQueries({ queryKey: ['monitors'] });
    queryClient.invalidateQueries({ queryKey: ['dashboard'] });

    toast.success(isEditMode ? 'Monitor updated' : 'Monitor created');
    navigate(`/monitors/${saved.id}`);
  };

  if (isEditMode && isLoading) {
    return <PageLoader label="Loading monitor settings..." />;
  }

  if (isEditMode && isError) {
    return (
      <ErrorState
        title="Could not load monitor"
        message={extractApiErrorMessage(error)}
        onRetry={refetch}
      />
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <Link
          to={isEditMode ? `/monitors/${id}` : '/monitors'}
          className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 dark:text-cyan-400"
        >
          &larr; {isEditMode ? 'Back to Monitor' : 'Back to Monitors'}
        </Link>
        <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {isEditMode ? `Edit "${existingMonitor.name}"` : 'Add New Monitor'}
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          {isEditMode
            ? 'Update probe schedule, expected HTTP status, or timeout threshold.'
            : 'PulseBoard will check this endpoint automatically on your chosen schedule.'}
        </p>
      </div>

      <MonitorForm
        key={isEditMode ? existingMonitor.id : 'create'}
        initialValues={existingMonitor}
        submitLabel={isEditMode ? 'Save Changes' : 'Create Monitor'}
        onSubmitForm={handleSubmit}
        onCancel={() => navigate(isEditMode ? `/monitors/${id}` : '/monitors')}
      />
    </div>
  );
}
