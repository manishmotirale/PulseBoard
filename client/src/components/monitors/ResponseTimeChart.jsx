import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../../hooks/useTheme';
import { formatDateTime, formatShortTime } from '../../utils/formatters';

function ChartTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) {
    return null;
  }

  const point = payload[0].payload;
  const isUp = point.status === 'up';

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md dark:border-slate-700 dark:bg-slate-800">
      <p className="font-semibold text-slate-900 dark:text-slate-100">
        {formatDateTime(point.checkedAt)}
      </p>
      <p className="mt-1 text-slate-600 dark:text-slate-300">
        Latency:{' '}
        <span className="font-semibold text-slate-900 dark:text-white">
          {point.responseTimeMs} ms
        </span>
      </p>
      <p
        className={`mt-0.5 font-semibold ${
          isUp ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
        }`}
      >
        Status: {isUp ? 'UP' : 'DOWN'}
        {point.statusCode ? ` (HTTP ${point.statusCode})` : ''}
      </p>
    </div>
  );
}

export function ResponseTimeChart({ series = [], range = '24h' }) {
  const { isDark } = useTheme();

  if (!series.length) {
    return (
      <div className="flex h-64 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-800/50 dark:text-slate-400">
        No check telemetry recorded in this time range yet.
      </div>
    );
  }

  const gridStroke = isDark ? '#1e293b' : '#e2e8f0';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const lineColor = isDark ? '#38bdf8' : '#4f46e5';

  return (
    <div className="h-72 w-full" aria-label={`Response time chart for ${range} range`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={series} margin={{ top: 10, right: 16, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} />
          <XAxis
            dataKey="checkedAt"
            tickFormatter={(val) => formatShortTime(val, range)}
            tick={{ fontSize: 11, fill: tickColor }}
            minTickGap={28}
          />
          <YAxis
            unit=" ms"
            width={64}
            tick={{ fontSize: 11, fill: tickColor }}
            allowDecimals={false}
          />
          <Tooltip content={<ChartTooltip />} />
          <Line
            type="monotone"
            dataKey="responseTimeMs"
            stroke={lineColor}
            strokeWidth={2.2}
            dot={false}
            activeDot={{ r: 4, fill: lineColor }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
