import { useId, useMemo, useState } from 'react';
import type { HourlyPoint, UnitSystem } from '../types/weather';
import {
  convertTemp,
  convertWind,
  formatHourShort,
  formatLocalTime,
  getWeatherMeta,
  tempUnitLabel,
  windUnitLabel,
} from '../utils/weatherApi';

export type ChartMetric = 'temperature' | 'precipitation' | 'wind';

interface ForecastChartProps {
  hourly: HourlyPoint[];
  unit: UnitSystem;
  metric: ChartMetric;
  selectedDate: string | null; // null means full 5-day series (sampled every 3h)
  selectedDateLabel: string;
  isDark?: boolean;
}

const VIEW_W = 860;
const VIEW_H = 240;
const PAD_LEFT = 48;
const PAD_RIGHT = 20;
const PAD_TOP = 20;
const PAD_BOTTOM = 34;

export function ForecastChart({
  hourly,
  unit,
  metric,
  selectedDate,
  selectedDateLabel,
  isDark = false,
}: ForecastChartProps) {
  const gradientId = useId();
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => {
    const filtered = selectedDate
      ? hourly.filter((h) => h.dateKey === selectedDate)
      : hourly.filter((_, idx) => idx % 3 === 0);
    return filtered.length > 0 ? filtered : hourly.slice(0, 24);
  }, [hourly, selectedDate]);

  const pointsData = useMemo(() => {
    return series.map((item) => {
      const value =
        metric === 'temperature'
          ? convertTemp(item.temperatureC, unit)
          : metric === 'precipitation'
            ? item.precipProbability
            : convertWind(item.windSpeedKmh, unit);
      return { item, value };
    });
  }, [series, metric, unit]);

  const { minVal, maxVal, ticks } = useMemo(() => {
    if (pointsData.length === 0) {
      return { minVal: 0, maxVal: 10, ticks: [0, 5, 10] };
    }
    if (metric === 'precipitation') {
      return { minVal: 0, maxVal: 100, ticks: [0, 25, 50, 75, 100] };
    }
    const vals = pointsData.map((p) => p.value);
    const rawMin = Math.min(...vals);
    const rawMax = Math.max(...vals);
    if (metric === 'wind') {
      const top = Math.max(20, Math.ceil((rawMax + 4) / 10) * 10);
      const step = top / 4;
      return { minVal: 0, maxVal: top, ticks: [0, step, step * 2, step * 3, top] };
    }
    const spread = Math.max(4, rawMax - rawMin);
    const paddedMin = Math.floor(rawMin - spread * 0.2);
    const paddedMax = Math.ceil(rawMax + spread * 0.2);
    const step = (paddedMax - paddedMin) / 4;
    return {
      minVal: paddedMin,
      maxVal: paddedMax,
      ticks: [0, 1, 2, 3, 4].map((i) => Math.round(paddedMin + step * i)),
    };
  }, [pointsData, metric]);

  const innerW = VIEW_W - PAD_LEFT - PAD_RIGHT;
  const innerH = VIEW_H - PAD_TOP - PAD_BOTTOM;

  const coords = useMemo(() => {
    const denom = Math.max(1, pointsData.length - 1);
    const range = Math.max(0.001, maxVal - minVal);
    return pointsData.map((p, i) => {
      const x = PAD_LEFT + (i / denom) * innerW;
      const y = PAD_TOP + innerH - ((p.value - minVal) / range) * innerH;
      return { x, y, ...p };
    });
  }, [pointsData, minVal, maxVal, innerW, innerH]);

  const linePath = useMemo(() => {
    if (coords.length === 0) return '';
    if (coords.length === 1) return `M ${coords[0].x} ${coords[0].y}`;
    let d = `M ${coords[0].x.toFixed(1)} ${coords[0].y.toFixed(1)}`;
    for (let i = 0; i < coords.length - 1; i++) {
      const p0 = coords[Math.max(0, i - 1)];
      const p1 = coords[i];
      const p2 = coords[i + 1];
      const p3 = coords[Math.min(coords.length - 1, i + 2)];
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      const clampedCp1y = Math.max(PAD_TOP, Math.min(PAD_TOP + innerH, cp1y));
      const clampedCp2y = Math.max(PAD_TOP, Math.min(PAD_TOP + innerH, cp2y));
      d += ` C ${cp1x.toFixed(1)} ${clampedCp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${clampedCp2y.toFixed(
        1,
      )}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    return d;
  }, [coords, innerH]);

  const areaPath = useMemo(() => {
    if (coords.length === 0) return '';
    const baselineY = PAD_TOP + innerH;
    const first = coords[0];
    const last = coords[coords.length - 1];
    return `${linePath} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(
      1,
    )} ${baselineY.toFixed(1)} Z`;
  }, [linePath, coords, innerH]);

  const strokeColor = isDark
    ? metric === 'temperature'
      ? '#38bdf8'
      : metric === 'precipitation'
        ? '#60a5fa'
        : '#22d3ee'
    : metric === 'temperature'
      ? '#0284c7'
      : metric === 'precipitation'
        ? '#2563eb'
        : '#0891b2';

  const unitStr =
    metric === 'temperature' ? tempUnitLabel(unit) : metric === 'precipitation' ? '%' : ` ${windUnitLabel(unit)}`;

  function handlePointerMove(e: React.MouseEvent<SVGSVGElement>) {
    if (coords.length === 0) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = ((e.clientX - rect.left) / rect.width) * VIEW_W;
    let closest = 0;
    let minDist = Infinity;
    for (let i = 0; i < coords.length; i++) {
      const dist = Math.abs(coords[i].x - relX);
      if (dist < minDist) {
        minDist = dist;
        closest = i;
      }
    }
    setHoverIdx(closest);
  }

  const activePoint = hoverIdx !== null && coords[hoverIdx] ? coords[hoverIdx] : null;
  const labelStep = Math.max(1, Math.floor(coords.length / 8));

  const formatTick = (val: number): string => {
    if (metric === 'temperature') return `${Math.round(val)}°`;
    if (metric === 'precipitation') return `${Math.round(val)}%`;
    return `${Math.round(val)}`;
  };

  const formatXAxis = (item: HourlyPoint, index: number): string => {
    if (selectedDate) {
      return formatHourShort(item.time);
    }
    const [y, m, d] = item.dateKey.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    const day = dt.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
    const isStartOfDay = index === 0 || item.dateKey !== coords[index - 1]?.item.dateKey;
    return isStartOfDay ? day : formatHourShort(item.time);
  };

  const tooltipLeftPct = activePoint ? (activePoint.x / VIEW_W) * 100 : 50;
  const alignRight = tooltipLeftPct > 68;

  return (
    <div className="relative">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 text-xs text-slate-500 dark:text-slate-400">
        <span className="font-medium text-slate-700 dark:text-slate-300">
          {selectedDateLabel}
          <span className="mx-2 text-slate-300 dark:text-slate-600">·</span>
          <span className="font-normal text-slate-500 dark:text-slate-400">
            {metric === 'temperature'
              ? `Ambient temperature (${tempUnitLabel(unit)})`
              : metric === 'precipitation'
                ? 'Precipitation probability (%)'
                : `Sustained wind speed (${windUnitLabel(unit)})`}
          </span>
        </span>
        {activePoint ? (
          <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
            {activePoint.item.dateKey.slice(5)} {formatLocalTime(activePoint.item.time)}
            <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
            <span className="font-semibold text-sky-700 dark:text-sky-400">
              {metric === 'temperature'
                ? `${activePoint.value.toFixed(1)}${unitStr}`
                : metric === 'precipitation'
                  ? `${Math.round(activePoint.value)}%`
                  : `${activePoint.value.toFixed(1)}${unitStr}`}
            </span>
          </span>
        ) : (
          <span className="text-slate-400 dark:text-slate-500">
            Hover chart to inspect readings
          </span>
        )}
      </div>

      <div className="relative w-full select-none">
        <svg
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          className="w-full h-56 sm:h-64 cursor-crosshair overflow-visible"
          onMouseMove={handlePointerMove}
          onMouseLeave={() => setHoverIdx(null)}
          role="img"
          aria-label={`Interactive ${metric} chart for ${selectedDateLabel}`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={strokeColor} stopOpacity={isDark ? '0.28' : '0.18'} />
              <stop offset="100%" stopColor={strokeColor} stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {/* Horizontal calibrated gridlines */}
          {ticks.map((tick) => {
            const range = Math.max(0.001, maxVal - minVal);
            const y = PAD_TOP + innerH - ((tick - minVal) / range) * innerH;
            return (
              <g key={tick}>
                <line
                  x1={PAD_LEFT}
                  y1={y}
                  x2={VIEW_W - PAD_RIGHT}
                  y2={y}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth="1"
                  strokeDasharray={tick === ticks[0] ? undefined : '3 3'}
                />
                <text
                  x={PAD_LEFT - 10}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-slate-400 dark:fill-slate-500 font-mono text-[11px] tabular-nums"
                >
                  {formatTick(tick)}
                </text>
              </g>
            );
          })}

          {/* Area fill */}
          {metric === 'precipitation' ? (
            coords.map((p, idx) => {
              const barW = Math.max(4, (innerW / coords.length) * 0.62);
              const baselineY = PAD_TOP + innerH;
              const barH = Math.max(1, baselineY - p.y);
              const isActive = hoverIdx === idx;
              return (
                <rect
                  key={p.item.time}
                  x={p.x - barW / 2}
                  y={p.y}
                  width={barW}
                  height={barH}
                  rx="2"
                  fill={isActive ? strokeColor : isDark ? '#60a5fa' : '#38bdf8'}
                  fillOpacity={isActive ? 0.95 : isDark ? 0.55 : 0.45}
                />
              );
            })
          ) : (
            <>
              {areaPath && <path d={areaPath} fill={`url(#${gradientId})`} />}
              {linePath && (
                <path
                  d={linePath}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth="2.2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              )}
            </>
          )}

          {/* X-axis tick labels */}
          {coords.map((p, idx) => {
            if (idx % labelStep !== 0 && idx !== coords.length - 1) return null;
            return (
              <text
                key={`${p.item.time}-lbl`}
                x={p.x}
                y={VIEW_H - 10}
                textAnchor={idx === 0 ? 'start' : idx === coords.length - 1 ? 'end' : 'middle'}
                className="fill-slate-400 dark:fill-slate-500 font-mono text-[10.5px] tabular-nums"
              >
                {formatXAxis(p.item, idx)}
              </text>
            );
          })}

          {/* Active crosshair */}
          {activePoint && (
            <g>
              <line
                x1={activePoint.x}
                y1={PAD_TOP}
                x2={activePoint.x}
                y2={PAD_TOP + innerH}
                className="stroke-slate-400 dark:stroke-slate-500"
                strokeWidth="1"
                strokeDasharray="2 2"
              />
              <circle
                cx={activePoint.x}
                cy={activePoint.y}
                r="4.5"
                fill={strokeColor}
                className="stroke-white dark:stroke-slate-900"
                strokeWidth="2"
              />
            </g>
          )}
        </svg>

        {/* Compact floating monospace crosshair readout */}
        {activePoint && (
          <div
            className={`pointer-events-none hidden sm:block absolute top-2 z-10 rounded-md border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-2 shadow-sm text-xs ${
              alignRight ? 'right-4' : 'left-14'
            }`}
            style={
              !alignRight && tooltipLeftPct > 12
                ? { left: `min(calc(${tooltipLeftPct}% + 12px), 68%)` }
                : undefined
            }
          >
            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              {activePoint.item.dateKey.slice(5)} · {formatLocalTime(activePoint.item.time)}
            </div>
            <div className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
              {metric === 'temperature'
                ? `${activePoint.value.toFixed(1)}${unitStr}`
                : metric === 'precipitation'
                  ? `${Math.round(activePoint.value)}% chance`
                  : `${activePoint.value.toFixed(1)}${unitStr}`}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
              {getWeatherMeta(activePoint.item.weatherCode).label} · RH {Math.round(activePoint.item.humidity)}%
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
