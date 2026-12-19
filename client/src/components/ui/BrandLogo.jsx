import { useId } from 'react';

const SIZE_MAP = {
  sm: {
    box: 'h-8 w-8',
    title: 'text-base',
    subtitle: 'text-[10px]',
  },
  md: {
    box: 'h-9 w-9',
    title: 'text-lg',
    subtitle: 'text-[10px]',
  },
  lg: {
    box: 'h-12 w-12',
    title: 'text-2xl',
    subtitle: 'text-xs',
  },
};

export function BrandLogo({
  size = 'md',
  showWordmark = true,
  showSubtitle = false,
  className = '',
}) {
  const styles = SIZE_MAP[size] || SIZE_MAP.md;
  const rawId = useId();
  const gradientId = `pb-grad-${rawId.replace(/[^a-zA-Z0-9_-]/g, '')}`;

  return (
    <div className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <span
        className={`relative inline-flex shrink-0 items-center justify-center ${styles.box}`}
        aria-hidden="true"
      >
        <svg viewBox="0 0 40 40" fill="none" className="h-full w-full drop-shadow-sm">
          <defs>
            <linearGradient
              id={gradientId}
              x1="4"
              y1="4"
              x2="36"
              y2="36"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#4338CA" />
              <stop offset="55%" stopColor="#4F46E5" />
              <stop offset="100%" stopColor="#0891B2" />
            </linearGradient>
          </defs>
          <rect x="2" y="2" width="36" height="36" rx="10.5" fill={`url(#${gradientId})`} />
          <rect
            x="2.75"
            y="2.75"
            width="34.5"
            height="34.5"
            rx="9.75"
            stroke="#FFFFFF"
            strokeOpacity="0.24"
            strokeWidth="1.5"
          />
          <path
            d="M11 13.5C13.6 10.6 16.6 9.2 20 9.2C23.4 9.2 26.4 10.6 29 13.5"
            stroke="#A5F3FC"
            strokeOpacity="0.5"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M7.5 21.5H12.8L16.2 13L20.6 27.5L24.4 17.5L26.8 21.5H32.5"
            stroke="#FFFFFF"
            strokeWidth="2.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="30.5" cy="10.5" r="3.2" fill="#34D399" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      </span>

      {showWordmark ? (
        <div className="flex flex-col leading-none">
          <span
            className={`font-extrabold tracking-tight text-slate-900 dark:text-white ${styles.title}`}
          >
            Pulse<span className="text-indigo-600 dark:text-cyan-400">Board</span>
          </span>
          {showSubtitle ? (
            <span
              className={`mt-1 font-semibold uppercase tracking-widest text-slate-500 dark:text-slate-400 ${styles.subtitle}`}
            >
              Cloud Telemetry
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
