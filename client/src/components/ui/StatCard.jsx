const ACCENT_STYLES = {
  default:
    'border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100',
  success:
    'border-emerald-200 bg-white text-emerald-700 dark:border-emerald-900/70 dark:bg-slate-900 dark:text-emerald-400',
  danger:
    'border-rose-200 bg-white text-rose-700 dark:border-rose-900/70 dark:bg-slate-900 dark:text-rose-400',
  warning:
    'border-amber-200 bg-white text-amber-700 dark:border-amber-900/70 dark:bg-slate-900 dark:text-amber-400',
};

export function StatCard({ label, value, subtitle, accent = 'default' }) {
  const styleClass = ACCENT_STYLES[accent] || ACCENT_STYLES.default;

  return (
    <div className={`rounded-xl border p-4 shadow-sm transition-colors ${styleClass}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
        {label}
      </p>
      <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
      {subtitle ? (
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
      ) : null}
    </div>
  );
}
