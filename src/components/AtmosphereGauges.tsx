import { windDirectionToCardinal } from '../utils/weatherApi';

interface WindCompassProps {
  directionDeg: number;
  size?: number;
}

export function WindCompass({ directionDeg, size = 76 }: WindCompassProps) {
  const cardinal = windDirectionToCardinal(directionDeg);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 80 80"
      aria-label={`Wind direction ${cardinal}, ${Math.round(directionDeg)} degrees`}
      className="shrink-0"
    >
      {/* Outer calibrated dial */}
      <circle
        cx="40"
        cy="40"
        r="34"
        fill="none"
        className="stroke-slate-200 dark:stroke-slate-700"
        strokeWidth="1.5"
      />
      {/* Minor tick marks */}
      {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
        <line
          key={deg}
          x1="40"
          y1={deg % 90 === 0 ? '6' : '8'}
          x2="40"
          y2="12"
          className={deg % 90 === 0 ? 'stroke-slate-400 dark:stroke-slate-400' : 'stroke-slate-300 dark:stroke-slate-600'}
          strokeWidth={deg % 90 === 0 ? '1.6' : '1'}
          transform={`rotate(${deg} 40 40)`}
        />
      ))}
      {/* Cardinal letters */}
      <text x="40" y="21" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400 font-mono text-[8px] font-semibold">
        N
      </text>
      <text x="61" y="42.5" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono text-[7px]">
        E
      </text>
      <text x="40" y="64" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono text-[7px]">
        S
      </text>
      <text x="19" y="42.5" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono text-[7px]">
        W
      </text>
      {/* Direction needle */}
      <g
        style={{
          transform: `rotate(${directionDeg}deg)`,
          transformOrigin: '40px 40px',
          transition: 'transform 350ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <line x1="40" y1="40" x2="40" y2="14" className="stroke-sky-600 dark:stroke-sky-400" strokeWidth="2.2" strokeLinecap="round" />
        <polygon points="40,11 36.2,19 43.8,19" className="fill-sky-600 dark:fill-sky-400" />
        <line x1="40" y1="40" x2="40" y2="57" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth="1.8" strokeLinecap="round" />
        <circle cx="40" cy="40" r="3" className="fill-sky-600 dark:fill-sky-400" />
      </g>
    </svg>
  );
}

interface PressureGaugeProps {
  pressureHpa: number;
  width?: number;
  height?: number;
}

export function PressureGauge({ pressureHpa, width = 92, height = 56 }: PressureGaugeProps) {
  const minHpa = 970;
  const maxHpa = 1050;
  const ratio = Math.max(0, Math.min(1, (pressureHpa - minHpa) / (maxHpa - minHpa)));

  // Semi-circle arc centered at (46, 48) with radius 34
  const cx = 46;
  const cy = 48;
  const r = 34;
  const startAngle = Math.PI; // left
  const angle = startAngle + ratio * Math.PI;
  const nx = cx + r * Math.cos(angle);
  const ny = cy + r * Math.sin(angle);

  // Arc stroke dash calculation for semi-circle
  const arcLength = Math.PI * r;
  const dashOffset = arcLength * (1 - ratio);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 92 56"
      aria-label={`Barometric pressure ${Math.round(pressureHpa)} hectopascals`}
      className="shrink-0"
    >
      {/* Background track */}
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        className="stroke-slate-200 dark:stroke-slate-700"
        strokeWidth="5"
        strokeLinecap="round"
      />
      {/* Active value arc */}
      <path
        d={`M ${cx - r} ${cy} A ${r} ${r} 0 0 1 ${cx + r} ${cy}`}
        fill="none"
        className="stroke-sky-600 dark:stroke-sky-400"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={arcLength}
        strokeDashoffset={dashOffset}
        style={{ transition: 'stroke-dashoffset 400ms cubic-bezier(0.16, 1, 0.3, 1)' }}
      />
      {/* Standard atmosphere reference marker (1013.25 hPa) */}
      <line
        x1={cx}
        y1={cy - r - 3.5}
        x2={cx}
        y2={cy - r + 3.5}
        className="stroke-slate-400 dark:stroke-slate-500"
        strokeWidth="1.5"
      />
      {/* Indicator knob */}
      <circle
        cx={nx}
        cy={ny}
        r="4"
        className="fill-white dark:fill-slate-900 stroke-sky-600 dark:stroke-sky-400"
        strokeWidth="2.2"
      />
      <text x={cx - r} y="55" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono text-[6.5px]">
        970
      </text>
      <text x={cx + r} y="55" textAnchor="middle" className="fill-slate-400 dark:fill-slate-500 font-mono text-[6.5px]">
        1050
      </text>
    </svg>
  );
}

interface SolarArcProps {
  progress: number; // 0..1
  isDay: boolean;
}

export function SolarArc({ progress, isDay }: SolarArcProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const width = 112;
  const height = 52;
  const cx = 56;
  const cy = 44;
  const rx = 44;
  const ry = 32;

  const angle = Math.PI + clamped * Math.PI;
  const sx = cx + rx * Math.cos(angle);
  const sy = cy + ry * Math.sin(angle);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 112 52"
      aria-label={`Daylight progress ${Math.round(clamped * 100)} percent`}
      className="shrink-0"
    >
      {/* Horizon line */}
      <line
        x1="8"
        y1={cy}
        x2="104"
        y2={cy}
        className="stroke-slate-200 dark:stroke-slate-700"
        strokeWidth="1.5"
      />
      {/* Full dashed elliptical solar path */}
      <path
        d={`M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${cx + rx} ${cy}`}
        fill="none"
        className="stroke-slate-300 dark:stroke-slate-600"
        strokeWidth="1.5"
        strokeDasharray="3 3"
      />
      {/* Elapsed path */}
      {isDay && clamped > 0 && (
        <path
          d={`M ${cx - rx} ${cy} A ${rx} ${ry} 0 0 1 ${sx} ${sy}`}
          fill="none"
          stroke="#f59e0b"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      )}
      {/* Sun marker */}
      <circle
        cx={sx}
        cy={sy}
        r={isDay ? 5 : 4}
        fill={isDay ? '#f59e0b' : '#64748b'}
        className="stroke-white dark:stroke-slate-900"
        strokeWidth="1.8"
      />
    </svg>
  );
}
