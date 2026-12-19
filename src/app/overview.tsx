"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ArrowRight,
  ChevronDown,
  CircleDollarSign,
  Database,
  Layers,
  Moon,
  Sun,
  RotateCcw,
  Search,
  Siren,
  TriangleAlert,
} from "lucide-react";
import type { Dashboard } from "../lib/analytics";
import Trends, { money, ms, percent, shortDate, Sparkline } from "./trends";
import Services from "./services";

function ThemeSwitch() {
  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "light" ? "dark" : "light";
    root.dataset.theme = theme;
    try {
      localStorage.setItem("opspulse-theme", theme);
    } catch {
      // The theme still works for this page when storage is disabled.
    }
  }

  return (
    <button className="theme-switch ml-auto md:ml-0" onClick={toggle}>
      <span className="to-light"><Sun size={18} /><span className="sr-only">Switch to light mode</span></span>
      <span className="to-dark"><Moon size={18} /><span className="sr-only">Switch to dark mode</span></span>
    </button>
  );
}

export default function Overview({ initial }: { initial: Dashboard }) {
  const defaults = { service: "", q: "", from: initial.dateBounds.from!, to: initial.dateBounds.to! };
  const [filters, setFilters] = useState(defaults);
  const [data, setData] = useState(initial);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { alerts, services, kpis, availableServices, dailySeries, dataQuality } = data;
  const delta = kpis.errorRateDeltaPct;

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/usage?" + new URLSearchParams(filters), { signal: controller.signal });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        setData(json);
        setError("");
      } catch (err) {
        if (!controller.signal.aborted)
          setError(err instanceof Error ? err.message : "Could not load readings.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters]);

  function inspect(service: string) {
    setFilters({ ...filters, service, q: "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const reset = () => setFilters(defaults);
  return (
    <>
      <header className="border-b border-slate-200">
        <div className="wrap flex items-center h-16 gap-3 sm:gap-5">
          <div className="flex gap-2 items-center text-[21px] font-bold tracking-tight">
            <span className="brand">
              <Activity size={22} strokeWidth={2.5} />
            </span>
            OpsPulse
          </div>
          <h1 className="border-l border-slate-200 pl-3 sm:pl-5 font-semibold text-base">Service overview</h1>
          <span className="hidden md:flex ml-auto items-center gap-2 text-slate-500 text-[13px]">
            <Database size={15} /> {shortDate(defaults.from)} – {shortDate(defaults.to)},{" "}
            {defaults.to.slice(0, 4)} snapshot
          </span>
          <ThemeSwitch />
        </div>
      </header>
      <main className="wrap py-6 space-y-5" aria-busy={loading}>
        {!error &&
          alerts.map(({ service, baseline, recent }) => (
            <section key={service} className="alert flex gap-3.5 items-center flex-wrap">
              <span className="icon bg-red-100 text-red-600">
                <TriangleAlert size={21} />
              </span>
              <div className="flex-1 min-w-48">
                <h2>{service} is degrading</h2>
                <div className="flex gap-x-5 gap-y-1 flex-wrap mt-1 text-[13px]">
                  <span>
                    Errors{" "}
                    <b>
                      {percent(baseline.errorRate)} → {percent(recent.errorRate)}
                    </b>
                  </span>
                  <span>
                    Avg p95{" "}
                    <b>
                      {ms(baseline.avgP95)} → {ms(recent.avgP95)}
                    </b>
                  </span>
                  <span className="text-slate-500">Prior 7 days → last 7 days</span>
                </div>
              </div>
              <button
                className="inspect"
                onClick={() => inspect(service)}
                disabled={filters.service === service}
              >
                {filters.service === service ? "Inspecting" : "Inspect"} {service} <ArrowRight size={16} />
              </button>
            </section>
          ))}
        {!error && services.length > 0 && (
          <div className="grid md:grid-cols-3 gap-4">
            <section className="panel metric">
              <h3>
                <span className="icon bg-orange-50 text-orange-600">
                  <Siren />
                </span>
                Services needing attention
              </h3>
              <strong>
                {kpis.degradingCount} <small>/ {services.length}</small>
              </strong>
              <div className="flex gap-2 items-center">
                {alerts.length ? (
                  <>
                    <i className="bg-red-500" />
                    {kpis.degradingServices.join(", ")}
                  </>
                ) : services.some((s) => s.status === "Insufficient data") ? (
                  "Incomplete 14-day coverage"
                ) : (
                  "All services healthy"
                )}
              </div>
              <div className="absolute bottom-6 right-5 flex gap-1" aria-hidden>
                {Array.from({ length: services.length }, (_, i) => (
                  <span
                    key={i}
                    className={`w-2 h-7 rounded-sm ${i < alerts.length ? "bg-red-400" : "bg-slate-200"}`}
                  />
                ))}
              </div>
            </section>
            <section className="panel metric">
              <h3>
                <span className="icon bg-indigo-50 text-indigo-600">
                  <Activity />
                </span>
                Weighted fleet error rate
              </h3>
              <strong>{percent(kpis.weightedErrorRate)}</strong>
              {delta === null ? (
                "No 7-day comparison"
              ) : (
                <div className="flex items-center gap-1">
                  <b className={delta > 0 ? "text-red-600" : "text-teal-700"}>
                    {delta > 0 ? "+" : ""}
                    {delta.toFixed(1)}%
                  </b>{" "}
                  7d vs prior 7d
                </div>
              )}
              <Sparkline color="violet" values={dailySeries.flatMap((d) => d.errorRate ?? [])} />
            </section>
            <section className="panel metric">
              <h3>
                <span className="icon bg-teal-50 text-teal-700">
                  <CircleDollarSign />
                </span>
                Total valid spend
              </h3>
              <strong>{money(kpis.totalSpendUsd)}</strong>
              Top driver <b>{kpis.topCostService ?? "—"}</b>
              <Sparkline color="aqua" values={dailySeries.map((d) => d.spendUsd)} />
            </section>
          </div>
        )}
        <div className="filters flex items-center flex-wrap gap-3">
          <label className="relative flex-1 min-w-48">
            <Search />
            <input
              aria-label="Search service or region"
              placeholder="Search service or region"
              type="search"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
          </label>
          <label className="relative">
            <Layers />
            <select
              aria-label="Service"
              value={filters.service}
              onChange={(e) => setFilters({ ...filters, service: e.target.value })}
            >
              <option value="">All services</option>
              {availableServices.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <ChevronDown className="right-3" />
          </label>
          <div className="flex gap-2 items-center text-slate-500">
            <input
              aria-label="From"
              type="date"
              min={defaults.from}
              max={defaults.to}
              value={filters.from}
              onChange={(e) => setFilters({ ...filters, from: e.target.value })}
            />
            <ArrowRight size={15} />
            <input
              aria-label="To"
              type="date"
              min={defaults.from}
              max={defaults.to}
              value={filters.to}
              onChange={(e) => setFilters({ ...filters, to: e.target.value })}
            />
          </div>
          <button
            className="flex gap-2 items-center px-2 py-2 text-slate-600 hover:text-indigo-700"
            onClick={reset}
          >
            <RotateCcw size={15} /> Reset
          </button>
        </div>
        {error || !services.length ? (
          <div className="panel p-10 text-center" role="status">
            {error || "No readings match these filters."}
            <button onClick={reset} className="text-indigo-600 ml-3">
              Reset filters
            </button>
          </div>
        ) : (
          <>
            <Trends days={dailySeries} />
            <Services rows={services} inspect={inspect} />
          </>
        )}
        <details className="panel p-5">
          <summary className="flex items-center gap-2 cursor-pointer font-semibold">
            <Database size={17} /> Data quality notes
            <span className="text-slate-500 font-normal">
              · {dataQuality.anomalyCount} issues in source data
            </span>
            <ChevronDown className="ml-auto" size={18} />
          </summary>
          <ul className="mt-4 leading-7 text-slate-600">
            {dataQuality.notes.map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
        </details>
      </main>
    </>
  );
}
