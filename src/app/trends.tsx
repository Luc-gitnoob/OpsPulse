import { useState } from "react";
import type { Dashboard } from "../lib/analytics";

type Day = Dashboard["dailySeries"][number];
export const number = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 0 });
export const percent = (value: number | null) => (value === null ? "—" : (value * 100).toFixed(2) + "%");
export const ms = (value: number | null) => (value === null ? "—" : number(value) + " ms");
export const money = (value: number) => value.toLocaleString("en-US", { style: "currency", currency: "USD" });
export const shortDate = (date: string) =>
  new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

export function Sparkline({ values, color }: { values: number[]; color: "violet" | "aqua" }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const range = Math.max(...values) - min || 1;
  const points = values
    .map((v, i) => `${(i * 95) / (values.length - 1)},${33 - ((v - min) * 29) / range}`)
    .join(" ");
  return (
    <svg width="96" height="40" className="absolute right-5 bottom-5" aria-hidden>
      <defs>
        <linearGradient id={color} x2="0" y2="1">
          <stop stopColor={`var(--${color})`} stopOpacity=".2" />
          <stop offset="1" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={`0,40 ${points} 95,40`} fill={`url(#${color})`} />
      <polyline points={points} fill="none" stroke={`var(--${color})`} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

function axis(max: number) {
  const unit = 10 ** Math.floor(Math.log10(max / 4));
  return Math.ceil(max / 4 / unit) * unit * 4;
}

export default function Trends({ days }: { days: Day[] }) {
  const [hover, setHover] = useState<number>();
  const [visible, setVisible] = useState([true, true]);
  const lines = [
    {
      name: "Error rate",
      color: "var(--violet)",
      values: days.map((d) => (d.errorRate === null ? null : d.errorRate * 100)),
      min: 0.04,
    },
    { name: "Avg p95 latency", color: "var(--aqua)", values: days.map((d) => d.avgP95), min: 4 },
  ].map((line) => ({ ...line, max: axis(Math.max(line.min, ...line.values.map((v) => v ?? 0))) }));
  const x = (i: number) => (days.length === 1 ? 50 : (i * 100) / (days.length - 1));
  const active = hover === undefined ? undefined : days[hover];
  const ticks = Math.min(8, days.length);
  return (
    <section className="panel p-5 sm:px-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2>Daily trends</h2>
        <div className="flex gap-5">
          {lines.map(({ name, color }, i) => (
            <button
              key={name}
              aria-pressed={visible[i]}
              className="legend"
              onClick={() => setVisible(visible.map((v, j) => (i === j ? !v || !visible[1 - i] : v)))}
            >
              <span style={{ background: color }} />
              {name}
            </button>
          ))}
        </div>
      </div>
      <div
        className="relative h-48 mt-7 mb-8 ml-11 mr-16 chart"
        tabIndex={0}
        aria-label="Daily readings. Use left and right arrows to inspect."
        onKeyDown={(e) => {
          if (e.key === "ArrowRight") setHover(Math.min(days.length - 1, (hover ?? -1) + 1));
          if (e.key === "ArrowLeft") setHover(Math.max(0, (hover ?? days.length) - 1));
        }}
        onBlur={() => setHover(undefined)}
        onPointerLeave={() => setHover(undefined)}
        onPointerMove={(e) => {
          const box = e.currentTarget.getBoundingClientRect();
          setHover(Math.round(((e.clientX - box.left) / box.width) * (days.length - 1)));
        }}
      >
        {[0, 1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="absolute w-full border-t border-dashed border-slate-200"
            style={{ bottom: i * 25 + "%" }}
          >
            <span className="absolute right-full mr-3 -translate-y-1/2">
              {+((lines[0].max * i) / 4).toFixed(3)}%
            </span>
            <span className="absolute left-full ml-3 -translate-y-1/2">
              {number((lines[1].max * i) / 4)} ms
            </span>
          </div>
        ))}
        {Array.from({ length: ticks }, (_, j) => {
          const i = Math.round((j * (days.length - 1)) / Math.max(1, ticks - 1));
          return (
            <span
              key={i}
              className={`absolute top-full mt-3 -translate-x-1/2 ${ticks > 4 && j % 3 && j !== ticks - 1 ? "hidden sm:block" : ""}`}
              style={{ left: x(i) + "%" }}
            >
              {shortDate(days[i].date)}
            </span>
          );
        })}
        {lines.map(({ color, values, max, name }, index) => {
          if (!visible[index]) return null;
          const y = (v: number) => 100 - (v / max) * 100;
          const path = values
            .map((v, i) => (v === null ? "" : `${values[i - 1] == null ? "M" : "L"}${x(i)},${y(v)}`))
            .join(" ");
          return (
            <div key={name} className="absolute inset-0 pointer-events-none">
              <svg
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
                className="h-full w-full overflow-visible"
              >
                <defs>
                  <linearGradient id={"area" + index} x2="0" y2="1">
                    <stop stopColor={color} stopOpacity=".13" />
                    <stop offset="1" stopColor={color} stopOpacity="0" />
                  </linearGradient>
                </defs>
                {!values.includes(null) && (
                  <path d={path + " L100,100 L0,100 Z"} fill={`url(#area${index})`} />
                )}
                <path
                  d={path}
                  vectorEffect="non-scaling-stroke"
                  stroke={color}
                  strokeWidth="2.5"
                  fill="none"
                  strokeLinejoin="round"
                />
              </svg>
              {values.map(
                (v, i) =>
                  v !== null &&
                  (i === hover ||
                    i === days.length - 1 ||
                    (values[i - 1] == null && values[i + 1] == null)) && (
                    <span
                      key={i}
                      className="point"
                      style={{ left: x(i) + "%", top: y(v) + "%", background: color }}
                    />
                  ),
              )}
            </div>
          );
        })}
        {active && hover !== undefined && (
          <div
            className="absolute h-full border-l border-slate-300 pointer-events-none"
            style={{ left: x(hover) + "%" }}
          >
            <div
              className={`absolute top-2 bg-slate-900 text-white rounded-lg p-3 leading-5 ${x(hover) > 50 ? "right-2" : "left-2"}`}
              aria-live="polite"
            >
              <b>{shortDate(active.date)}</b>
              <br />
              Errors · {percent(active.errorRate)}
              <br />
              Avg p95 · {ms(active.avgP95)}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
