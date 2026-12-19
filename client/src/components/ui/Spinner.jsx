const SIZE_MAP = {
  sm: 'h-4 w-4 border-2',
  md: 'h-7 w-7 border-2',
  lg: 'h-10 w-10 border-[3px]',
};

export function Spinner({ size = 'md', label = 'Loading...' }) {
  const sizeClass = SIZE_MAP[size] || SIZE_MAP.md;

  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-300"
    >
      <span
        className={`inline-block animate-spin rounded-full border-slate-300 border-t-indigo-600 dark:border-slate-700 dark:border-t-indigo-400 ${sizeClass}`}
        aria-hidden="true"
      />
      <span className="text-sm font-medium">{label}</span>
    </div>
  );
}

export function PageLoader({ label = 'Loading data...' }) {
  return (
    <div className="flex min-h-[260px] w-full items-center justify-center rounded-xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-slate-900">
      <Spinner size="md" label={label} />
    </div>
  );
}
