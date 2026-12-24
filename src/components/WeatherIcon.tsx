import { getWeatherMeta } from '../utils/weatherApi';

interface WeatherIconProps {
  code: number;
  isDay?: boolean;
  size?: number;
  className?: string;
}

/**
 * Dynamic geometric SVG weather icon driven by WMO weather codes and day/night state.
 * Uses only compositor-safe subtle animations (transform / opacity).
 */
export function WeatherIcon({
  code,
  isDay = true,
  size = 48,
  className = '',
}: WeatherIconProps) {
  const { category } = getWeatherMeta(code);

  const label = getWeatherMeta(code).label;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={label}
      className={`shrink-0 ${className}`}
    >
      {category === 'clear' && isDay && (
        <g>
          <g className="animate-subtle-spin" style={{ transformOrigin: '32px 32px' }}>
            {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
              <line
                key={angle}
                x1="32"
                y1="9"
                x2="32"
                y2="14"
                stroke="#f59e0b"
                strokeWidth="2.6"
                strokeLinecap="round"
                transform={`rotate(${angle} 32 32)`}
              />
            ))}
          </g>
          <circle cx="32" cy="32" r="12.5" fill="#fbbf24" stroke="#d97706" strokeWidth="1.5" />
          <circle cx="32" cy="32" r="8" fill="#fef3c7" fillOpacity="0.45" />
        </g>
      )}

      {category === 'clear' && !isDay && (
        <g>
          <path
            d="M39.5 40.5A14 14 0 0 1 23.5 18.5a13.5 13.5 0 1 0 16 22Z"
            fill="#60a5fa"
            fillOpacity="0.22"
            stroke="#3b82f6"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="44" cy="18" r="1.8" fill="#60a5fa" className="animate-gentle-pulse" />
          <circle cx="49" cy="27" r="1.3" fill="#93c5fd" />
          <circle cx="18" cy="24" r="1.2" fill="#93c5fd" />
        </g>
      )}

      {category === 'partly-cloudy' && (
        <g>
          {isDay ? (
            <g>
              <g>
                {[0, 45, 90, 270, 315].map((angle) => (
                  <line
                    key={angle}
                    x1="24"
                    y1="10"
                    x2="24"
                    y2="13.5"
                    stroke="#f59e0b"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                    transform={`rotate(${angle} 24 24)`}
                  />
                ))}
              </g>
              <circle cx="24" cy="24" r="8.5" fill="#fbbf24" stroke="#d97706" strokeWidth="1.4" />
            </g>
          ) : (
            <path
              d="M28.5 29.5A9 9 0 0 1 18.5 15.5a9 9 0 1 0 10 14Z"
              fill="#60a5fa"
              fillOpacity="0.25"
              stroke="#3b82f6"
              strokeWidth="1.8"
              strokeLinejoin="round"
            />
          )}
          <path
            d="M21 46h24.5a7.5 7.5 0 0 0 1.4-14.87A11 11 0 0 0 26 28.4 8.5 8.5 0 0 0 21 46Z"
            className="fill-slate-100 stroke-slate-400 dark:fill-slate-700 dark:stroke-slate-400"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {category === 'overcast' && (
        <g>
          <path
            d="M24 34h21.5a6.5 6.5 0 0 0 1-12.92A9.5 9.5 0 0 0 28.3 19a7.5 7.5 0 0 0-4.3 15Z"
            className="fill-slate-200 stroke-slate-400 dark:fill-slate-600 dark:stroke-slate-500"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path
            d="M17.5 47h26a7.5 7.5 0 0 0 1.2-14.9A10.5 10.5 0 0 0 24.5 29a8.5 8.5 0 0 0-7 18Z"
            className="fill-slate-100 stroke-slate-500 dark:fill-slate-700 dark:stroke-slate-300"
            strokeWidth="2"
            strokeLinejoin="round"
          />
        </g>
      )}

      {category === 'fog' && (
        <g>
          <path
            d="M19 32h25a6.5 6.5 0 0 0 1-12.9A9.5 9.5 0 0 0 26.8 17a7.5 7.5 0 0 0-7.8 15Z"
            className="fill-slate-100 stroke-slate-400 dark:fill-slate-700 dark:stroke-slate-400"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <line x1="14" y1="39" x2="49" y2="39" className="stroke-slate-400 dark:stroke-slate-400" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="18" y1="45" x2="45" y2="45" className="stroke-slate-300 dark:stroke-slate-500" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="22" y1="51" x2="41" y2="51" className="stroke-slate-300 dark:stroke-slate-500" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}

      {category === 'drizzle' && (
        <g>
          <path
            d="M18.5 36h26a7 7 0 0 0 1.2-13.9A10 10 0 0 0 26 19.5a8 8 0 0 0-7.5 16.5Z"
            className="fill-slate-100 stroke-slate-500 dark:fill-slate-700 dark:stroke-slate-300"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="23" cy="43" r="1.8" className="fill-sky-600 dark:fill-sky-400 animate-gentle-pulse" />
          <circle cx="32" cy="46" r="1.8" className="fill-sky-600 dark:fill-sky-400" />
          <circle cx="41" cy="43" r="1.8" className="fill-sky-600 dark:fill-sky-400 animate-gentle-pulse" />
          <circle cx="27" cy="51" r="1.5" className="fill-sky-400 dark:fill-sky-300" />
          <circle cx="37" cy="51" r="1.5" className="fill-sky-400 dark:fill-sky-300" />
        </g>
      )}

      {category === 'rain' && (
        <g>
          <path
            d="M18.5 35h26a7 7 0 0 0 1.2-13.9A10 10 0 0 0 26 18.5a8 8 0 0 0-7.5 16.5Z"
            className="fill-slate-200 stroke-slate-500 dark:fill-slate-700 dark:stroke-slate-300"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <g className="stroke-sky-600 dark:stroke-sky-400 animate-gentle-pulse" strokeWidth="2.4" strokeLinecap="round">
            <line x1="23" y1="41" x2="20" y2="50" />
            <line x1="33" y1="41" x2="30" y2="50" />
            <line x1="43" y1="41" x2="40" y2="50" />
          </g>
        </g>
      )}

      {category === 'snow' && (
        <g>
          <path
            d="M18.5 35h26a7 7 0 0 0 1.2-13.9A10 10 0 0 0 26 18.5a8 8 0 0 0-7.5 16.5Z"
            className="fill-slate-100 stroke-slate-400 dark:fill-slate-700 dark:stroke-slate-300"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {[
            { cx: 23, cy: 44 },
            { cx: 33, cy: 48 },
            { cx: 42, cy: 43 },
          ].map(({ cx, cy }) => (
            <g key={`${cx}-${cy}`} className="stroke-sky-500 dark:stroke-sky-300" strokeWidth="1.8" strokeLinecap="round">
              <line x1={cx} y1={cy - 3.2} x2={cx} y2={cy + 3.2} />
              <line x1={cx - 2.8} y1={cy - 1.6} x2={cx + 2.8} y2={cy + 1.6} />
              <line x1={cx - 2.8} y1={cy + 1.6} x2={cx + 2.8} y2={cy - 1.6} />
            </g>
          ))}
        </g>
      )}

      {category === 'thunderstorm' && (
        <g>
          <path
            d="M18 34h27a7 7 0 0 0 1.2-13.9A10 10 0 0 0 26.2 17.5a8 8 0 0 0-8.2 16.5Z"
            className="fill-slate-300 stroke-slate-600 dark:fill-slate-600 dark:stroke-slate-300"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <polygon
            points="34,34 27,45 33,45 29,55 40,42 34,42"
            fill="#f59e0b"
            stroke="#d97706"
            strokeWidth="1"
            strokeLinejoin="round"
            className="animate-gentle-pulse"
          />
          <line x1="20" y1="40" x2="18" y2="47" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
          <line x1="45" y1="40" x2="43" y2="47" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
    </svg>
  );
}
