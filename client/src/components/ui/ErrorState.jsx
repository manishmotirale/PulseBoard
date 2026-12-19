export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-rose-200 bg-rose-50/70 p-6 text-center text-rose-900"
    >
      <h3 className="text-base font-semibold">{title}</h3>
      {message ? <p className="mt-1 text-sm text-rose-700">{message}</p> : null}
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm hover:bg-rose-700"
        >
          Try again
        </button>
      ) : null}
    </div>
  );
}
