import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { incidentNoteFormSchema } from '../../utils/validators';
import { formatDateTime } from '../../utils/formatters';

export function IncidentNotesTimeline({ notes = [], isSubmittingNote = false, onAddNote }) {
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(incidentNoteFormSchema),
    defaultValues: { text: '' },
  });

  const submitNote = async (values) => {
    await onAddNote(values.text.trim());
    reset();
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        Timeline &amp; Investigation Notes
      </h2>

      {notes.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">
          No timeline notes yet. Add an investigation update below.
        </p>
      ) : (
        <ol className="mt-4 space-y-4 border-l-2 border-slate-200 pl-4 dark:border-slate-700">
          {notes.map((note, idx) => (
            <li key={note.id || `${note.createdAt}-${idx}`} className="relative">
              <span
                className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-indigo-600 ring-4 ring-white dark:bg-cyan-400 dark:ring-slate-900"
                aria-hidden="true"
              />
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {formatDateTime(note.createdAt)}
              </p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                {note.text}
              </p>
            </li>
          ))}
        </ol>
      )}

      <form
        onSubmit={handleSubmit(submitNote)}
        noValidate
        className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800"
      >
        <label
          htmlFor="incident-note-text"
          className="block text-sm font-medium text-slate-700 dark:text-slate-300"
        >
          Add Investigation Note
        </label>
        <textarea
          id="incident-note-text"
          rows={3}
          placeholder="Document root-cause findings, mitigation steps, or status updates..."
          aria-invalid={Boolean(errors.text)}
          aria-describedby={errors.text ? 'incident-note-error' : undefined}
          {...register('text')}
          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 shadow-sm focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        {errors.text ? (
          <p
            id="incident-note-error"
            className="mt-1 text-xs font-medium text-rose-600 dark:text-rose-400"
          >
            {errors.text.message}
          </p>
        ) : null}
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            disabled={isSubmittingNote}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
          >
            {isSubmittingNote ? 'Adding...' : 'Add Note'}
          </button>
        </div>
      </form>
    </div>
  );
}
