const VARIANT_STYLES = {
  up: {
    label: 'Up',
    badge:
      'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30',
    dot: 'bg-emerald-500',
  },
  down: {
    label: 'Down',
    badge:
      'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30',
    dot: 'bg-rose-500',
  },
  paused: {
    label: 'Paused',
    badge:
      'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
    dot: 'bg-slate-400',
  },
  unknown: {
    label: 'Pending',
    badge:
      'bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30',
    dot: 'bg-amber-500',
  },
  open: {
    label: 'Open',
    badge:
      'bg-rose-50 text-rose-700 ring-rose-600/20 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-500/30',
    dot: 'bg-rose-500',
  },
  acknowledged: {
    label: 'Acknowledged',
    badge:
      'bg-amber-50 text-amber-800 ring-amber-600/20 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-500/30',
    dot: 'bg-amber-500',
  },
  resolved: {
    label: 'Resolved',
    badge:
      'bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-950/60 dark:text-emerald-300 dark:ring-emerald-500/30',
    dot: 'bg-emerald-500',
  },
};

export function StatusBadge({ status = 'unknown', className = '' }) {
  const key = String(status).toLowerCase();
  const config = VARIANT_STYLES[key] || {
    label: status,
    badge:
      'bg-slate-100 text-slate-700 ring-slate-500/20 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-600/40',
    dot: 'bg-slate-400',
  };

  return (
    <span
      data-testid={`status-badge-${key}`}
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${config.badge} ${className}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${config.dot}`} aria-hidden="true" />
      {config.label}
    </span>
  );
}
