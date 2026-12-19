import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { monitorFormSchema, parseTagsInput } from '../../utils/validators';
import { extractApiErrorMessage, extractFieldErrors } from '../../utils/formatters';

const INTERVAL_OPTIONS = [
  { value: 1, label: 'Every 1 minute' },
  { value: 5, label: 'Every 5 minutes' },
  { value: 10, label: 'Every 10 minutes' },
  { value: 30, label: 'Every 30 minutes' },
];

const INPUT_CLASS =
  'mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100';

export function MonitorForm({
  initialValues = null,
  submitLabel = 'Create Monitor',
  onSubmitForm,
  onCancel,
}) {
  const [formError, setFormError] = useState('');

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(monitorFormSchema),
    defaultValues: {
      name: initialValues?.name || '',
      url: initialValues?.url || '',
      method: initialValues?.method || 'GET',
      intervalMinutes: initialValues?.intervalMinutes || 5,
      expectedStatus: initialValues?.expectedStatus || 200,
      timeoutMs: initialValues?.timeoutMs || 10000,
      tagsInput: Array.isArray(initialValues?.tags) ? initialValues.tags.join(', ') : '',
    },
  });

  const handleFormSubmit = async (values) => {
    setFormError('');
    const payload = {
      name: values.name.trim(),
      url: values.url.trim(),
      method: values.method,
      intervalMinutes: Number(values.intervalMinutes),
      expectedStatus: Number(values.expectedStatus),
      timeoutMs: Number(values.timeoutMs),
      tags: parseTagsInput(values.tagsInput),
    };

    try {
      await onSubmitForm(payload);
    } catch (err) {
      const fieldErrors = extractFieldErrors(err);
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field === 'tags') {
          setError('tagsInput', { type: 'server', message });
        } else {
          setError(field, { type: 'server', message });
        }
      }
      setFormError(extractApiErrorMessage(err, 'Could not save monitor.'));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(handleFormSubmit)}
      noValidate
      className="space-y-6 rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900"
    >
      {formError ? (
        <div
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-200"
        >
          {formError}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label
            htmlFor="monitor-name"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Monitor Name
          </label>
          <input
            id="monitor-name"
            type="text"
            placeholder="e.g. Core Billing API"
            aria-invalid={Boolean(errors.name)}
            aria-describedby={errors.name ? 'monitor-name-error' : undefined}
            {...register('name')}
            className={INPUT_CLASS}
          />
          {errors.name ? (
            <p
              id="monitor-name-error"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.name.message}
            </p>
          ) : null}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="monitor-url"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Target URL
          </label>
          <input
            id="monitor-url"
            type="url"
            placeholder="https://api.example.com/health"
            aria-invalid={Boolean(errors.url)}
            aria-describedby={errors.url ? 'monitor-url-error' : undefined}
            {...register('url')}
            className={INPUT_CLASS}
          />
          {errors.url ? (
            <p
              id="monitor-url-error"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.url.message}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Supports HTTP/HTTPS endpoints (for local demo try{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 dark:bg-slate-800 dark:text-slate-300">
                http://localhost:5000/api/demo/flaky?mode=up
              </code>
              ).
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor="monitor-method"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            HTTP Method
          </label>
          <select
            id="monitor-method"
            aria-invalid={Boolean(errors.method)}
            {...register('method')}
            className={INPUT_CLASS}
          >
            <option value="GET">GET</option>
            <option value="HEAD">HEAD</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="monitor-interval"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Check Interval
          </label>
          <select
            id="monitor-interval"
            aria-invalid={Boolean(errors.intervalMinutes)}
            {...register('intervalMinutes')}
            className={INPUT_CLASS}
          >
            {INTERVAL_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {errors.intervalMinutes ? (
            <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
              {errors.intervalMinutes.message}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="monitor-expected-status"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Expected Status Code
          </label>
          <input
            id="monitor-expected-status"
            type="number"
            min={100}
            max={599}
            aria-invalid={Boolean(errors.expectedStatus)}
            aria-describedby={errors.expectedStatus ? 'monitor-status-error' : undefined}
            {...register('expectedStatus')}
            className={INPUT_CLASS}
          />
          {errors.expectedStatus ? (
            <p
              id="monitor-status-error"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.expectedStatus.message}
            </p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="monitor-timeout"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Timeout (ms)
          </label>
          <input
            id="monitor-timeout"
            type="number"
            min={1000}
            max={30000}
            step={500}
            aria-invalid={Boolean(errors.timeoutMs)}
            aria-describedby={errors.timeoutMs ? 'monitor-timeout-error' : undefined}
            {...register('timeoutMs')}
            className={INPUT_CLASS}
          />
          {errors.timeoutMs ? (
            <p
              id="monitor-timeout-error"
              className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
            >
              {errors.timeoutMs.message}
            </p>
          ) : (
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Between 1,000 ms and 30,000 ms.
            </p>
          )}
        </div>

        <div className="sm:col-span-2">
          <label
            htmlFor="monitor-tags"
            className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          >
            Tags (comma-separated, optional)
          </label>
          <input
            id="monitor-tags"
            type="text"
            placeholder="production, payments, tier-1"
            aria-invalid={Boolean(errors.tagsInput)}
            {...register('tagsInput')}
            className={INPUT_CLASS}
          />
          {errors.tagsInput ? (
            <p className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400">
              {errors.tagsInput.message}
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
        {onCancel ? (
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Cancel
          </button>
        ) : null}
        <button
          type="submit"
          disabled={isSubmitting}
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
        >
          {isSubmitting ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
