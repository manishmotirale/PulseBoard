const ACCENT_STYLES = {
  default: 'border-slate-200 bg-white text-slate-900',
  success: 'border-emerald-200 bg-white text-emerald-700',
  danger: 'border-rose-200 bg-white text-rose-700',
  warning: 'border-amber-200 bg-white text-amber-700',
};

export function StatCard({ label, value, subtitle, accent = 'default' }) {
  const styleClass = ACCENT_STYLES[accent] || ACCENT_STYLES.default;

  return (
    <div className={`rounded-xl border p-4 shadow-sm ${styleClass}`}>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
      {subtitle ? <p className="mt-1 text-xs text-slate-500">{subtitle}</p> : null}
    </div>
  );
}
