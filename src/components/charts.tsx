"use client";

import { useMemo, useState } from "react";

/* Shared chart tokens (validated reference palette, light surface). */
const SERIES = "#257de0";
const GRID = "#eef1f5";
const TEXT_2 = "#64748b";
const SEQ = ["#eef4fc", "#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"];

/* ------------------------------------------------------------------ */
/* Horizontal bars — one series, value at the tip, per-bar hover        */
/* ------------------------------------------------------------------ */

export function HBarChart({
  rows,
  colorFor,
  suffix = "",
  max: maxRows = 8,
  empty = "No data for this period.",
}: {
  rows: { label: string; value: number; hint?: string }[];
  colorFor?: (label: string) => string;
  suffix?: string;
  max?: number;
  empty?: string;
}) {
  const [hover, setHover] = useState<string | null>(null);
  const visible = rows.slice(0, maxRows);
  const top = Math.max(1, ...visible.map((row) => row.value));
  if (visible.length === 0) return <EmptyChart text={empty} />;

  return (
    <ul className="space-y-2.5">
      {visible.map((row) => {
        const pct = Math.max(2, (row.value / top) * 100);
        const active = hover === row.label;
        return (
          <li
            key={row.label}
            className="group relative grid grid-cols-[minmax(0,120px)_minmax(0,1fr)] items-center gap-3"
            onMouseEnter={() => setHover(row.label)}
            onMouseLeave={() => setHover(null)}
          >
            <span className="truncate text-[13px] font-semibold text-ink" title={row.label}>
              {row.label}
            </span>
            <div className="flex min-w-0 items-center gap-2 py-1">
              <div
                className="h-3.5 rounded-r-[4px] transition-[width,opacity] duration-500"
                style={{
                  width: `calc(${pct}% - 44px)`,
                  minWidth: 4,
                  backgroundColor: colorFor?.(row.label) ?? SERIES,
                  opacity: hover && !active ? 0.45 : 1,
                }}
              />
              <span className="shrink-0 text-[12px] font-bold tabular-nums text-ink">
                {row.value.toLocaleString()}
                {suffix}
              </span>
            </div>
            {active && row.hint ? (
              <span className="pointer-events-none absolute -top-8 left-[130px] z-10 whitespace-nowrap rounded-lg bg-ink px-2.5 py-1 text-[11px] font-semibold text-white shadow-lg">
                {row.hint}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Trend — single series line + area wash, crosshair tooltip           */
/* ------------------------------------------------------------------ */

export function TrendChart({
  points,
  height = 220,
}: {
  points: { label: string; value: number }[];
  height?: number;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const width = 720;
  const pad = { top: 16, right: 16, bottom: 28, left: 36 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;

  const geometry = useMemo(() => {
    const maxValue = Math.max(1, ...points.map((point) => point.value));
    const step = niceStep(maxValue);
    const yMax = Math.ceil(maxValue / step) * step;
    const x = (index: number) =>
      pad.left + (points.length <= 1 ? innerW / 2 : (index / (points.length - 1)) * innerW);
    const y = (value: number) => pad.top + innerH - (value / yMax) * innerH;
    const ticks: number[] = [];
    for (let value = 0; value <= yMax; value += step) ticks.push(value);
    return { x, y, ticks };
  }, [points, innerW, innerH, pad.left, pad.top]);

  if (points.length === 0) return <EmptyChart text="No incidents for this period." />;

  const line = points
    .map((point, index) => `${index === 0 ? "M" : "L"}${geometry.x(index)},${geometry.y(point.value)}`)
    .join(" ");
  const area = `${line} L${geometry.x(points.length - 1)},${pad.top + innerH} L${geometry.x(0)},${pad.top + innerH} Z`;
  const labelEvery = Math.ceil(points.length / 8);
  const hovered = hoverIndex != null ? points[hoverIndex] : null;
  const last = points[points.length - 1];

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-auto w-full"
        role="img"
        aria-label="Incidents per day"
        onMouseLeave={() => setHoverIndex(null)}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const px = ((event.clientX - rect.left) / rect.width) * width;
          const ratio = (px - pad.left) / innerW;
          const index = Math.round(ratio * (points.length - 1));
          setHoverIndex(Math.max(0, Math.min(points.length - 1, index)));
        }}
      >
        {geometry.ticks.map((tick) => (
          <g key={tick}>
            <line x1={pad.left} x2={width - pad.right} y1={geometry.y(tick)} y2={geometry.y(tick)} stroke={GRID} strokeWidth={1} />
            <text x={pad.left - 8} y={geometry.y(tick) + 4} textAnchor="end" fontSize={11} fill={TEXT_2}>
              {tick}
            </text>
          </g>
        ))}
        {points.map((point, index) =>
          index % labelEvery === 0 || index === points.length - 1 ? (
            <text key={point.label} x={geometry.x(index)} y={height - 8} textAnchor="middle" fontSize={11} fill={TEXT_2}>
              {point.label}
            </text>
          ) : null,
        )}
        <path d={area} fill={SERIES} opacity={0.1} />
        <path d={line} fill="none" stroke={SERIES} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        <circle cx={geometry.x(points.length - 1)} cy={geometry.y(last.value)} r={4} fill={SERIES} stroke="#fff" strokeWidth={2} />
        {hoverIndex != null && hovered ? (
          <g>
            <line
              x1={geometry.x(hoverIndex)}
              x2={geometry.x(hoverIndex)}
              y1={pad.top}
              y2={pad.top + innerH}
              stroke="#94a3b8"
              strokeWidth={1}
            />
            <circle cx={geometry.x(hoverIndex)} cy={geometry.y(hovered.value)} r={5} fill={SERIES} stroke="#fff" strokeWidth={2} />
          </g>
        ) : null}
      </svg>
      {hovered && hoverIndex != null ? (
        <div
          className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg bg-ink px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
          style={{ left: `${(geometry.x(hoverIndex) / width) * 100}%` }}
        >
          {hovered.label} · <b>{hovered.value}</b> incident{hovered.value === 1 ? "" : "s"}
        </div>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Hour-of-day heat strip — sequential blue                            */
/* ------------------------------------------------------------------ */

export function HourHeatStrip({ counts }: { counts: number[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const top = Math.max(1, ...counts);
  return (
    <div className="relative">
      <div className="grid grid-cols-12 gap-[2px] sm:grid-cols-24">
        {counts.map((count, hour) => {
          const step = count === 0 ? 0 : Math.min(SEQ.length - 1, 1 + Math.floor((count / top) * (SEQ.length - 2)));
          return (
            <div
              key={hour}
              onMouseEnter={() => setHover(hour)}
              onMouseLeave={() => setHover(null)}
              className="relative h-10 rounded-[4px] transition-transform hover:scale-110"
              style={{ backgroundColor: SEQ[step] }}
            >
              {hover === hour ? (
                <span className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg bg-ink px-2 py-1 text-[11px] font-semibold text-white shadow-lg">
                  {formatHour(hour)} · {count}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-[11px] text-muted">
        <span>12AM</span>
        <span>6AM</span>
        <span>12PM</span>
        <span>6PM</span>
        <span>11PM</span>
      </div>
      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted">
        Fewer
        {SEQ.slice(1).map((color) => (
          <span key={color} className="h-2.5 w-5 rounded-[3px]" style={{ backgroundColor: color }} />
        ))}
        More
      </div>
    </div>
  );
}

function formatHour(hour: number) {
  const suffix = hour < 12 ? "AM" : "PM";
  const value = hour % 12 === 0 ? 12 : hour % 12;
  return `${value}${suffix}`;
}

/* ------------------------------------------------------------------ */
/* Donut — part-to-whole with ≤3 parts, legend always shown             */
/* ------------------------------------------------------------------ */

export function Donut({
  parts,
  centerLabel,
}: {
  parts: { label: string; value: number; color: string }[];
  centerLabel: string;
}) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const gap = total > 0 && parts.filter((part) => part.value > 0).length > 1 ? 3 : 0;
  const segments = parts.reduce<{ part: (typeof parts)[number]; length: number; offset: number }[]>(
    (list, part) => {
      const offset = list.reduce((sum, item) => sum + item.length + gap, 0);
      const length = total === 0 ? 0 : Math.max(0, (part.value / total) * circumference - gap);
      return [...list, { part, length, offset }];
    },
    [],
  );

  return (
    <div className="flex items-center gap-5">
      <svg viewBox="0 0 140 140" className="h-32 w-32 shrink-0 -rotate-90">
        <circle cx={70} cy={70} r={radius} fill="none" stroke={GRID} strokeWidth={16} />
        {segments.map(({ part, length, offset }) =>
          length > 0 ? (
            <circle
              key={part.label}
              cx={70}
              cy={70}
              r={radius}
              fill="none"
              stroke={part.color}
              strokeWidth={16}
              strokeDasharray={`${length} ${circumference - length}`}
              strokeDashoffset={-offset}
            >
              <title>{`${part.label}: ${part.value}`}</title>
            </circle>
          ) : null,
        )}
        <g className="rotate-90" style={{ transformOrigin: "70px 70px" }}>
          <text x={70} y={68} textAnchor="middle" fontSize={22} fontWeight={800} fill="#0f172a">
            {total}
          </text>
          <text x={70} y={86} textAnchor="middle" fontSize={10} fill={TEXT_2}>
            {centerLabel}
          </text>
        </g>
      </svg>
      <ul className="space-y-2">
        {parts.map((part) => (
          <li key={part.label} className="flex items-center gap-2 text-sm">
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: part.color }} />
            <span className="font-semibold text-ink">{part.label}</span>
            <span className="tabular-nums text-muted">
              {part.value} · {total ? Math.round((part.value / total) * 100) : 0}%
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function EmptyChart({ text }: { text: string }) {
  return (
    <div className="grid h-32 place-items-center rounded-xl border border-dashed border-line text-sm text-muted">
      {text}
    </div>
  );
}

function niceStep(maxValue: number) {
  const rough = maxValue / 4;
  const power = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
  const candidates = [1, 2, 5, 10].map((item) => item * power);
  return candidates.find((item) => item >= rough) ?? power * 10;
}
