import { normalizeUsage, type Usage } from "./usage";

const dataset = normalizeUsage();
export type Filters = Partial<Record<"service" | "from" | "to" | "q", string>>;

export function aggregate(rows: Usage[]) {
  let requests = 0,
    errors = 0,
    latency = 0,
    samples = 0,
    cents = 0;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
    if (row.p95_ms !== null) {
      latency += row.p95_ms;
      samples++;
    }
    if (row.validCostUsd !== null) cents += Math.round(row.validCostUsd * 100);
  }
  return {
    requests,
    errors,
    errorRate: requests ? errors / requests : null,
    avgP95: samples ? latency / samples : null,
    spendUsd: cents / 100,
  };
}

function daysBefore(end: string, days: number) {
  return new Date(Date.parse(end) - days * 86400000).toISOString().slice(0, 10);
}

export function compareWeeks(rows: Usage[], end: string) {
  const start = daysBefore(end, 13);
  const split = daysBefore(end, 6);
  const fortnight = rows.filter((r) => r.date >= start && r.date <= end);
  if (new Set(fortnight.map((r) => r.date)).size !== 14) return null;
  const baseline = aggregate(fortnight.filter((r) => r.date < split));
  const recent = aggregate(fortnight.filter((r) => r.date >= split));
  const errorSpike =
    baseline.errorRate !== null &&
    recent.errorRate !== null &&
    recent.errorRate >= 0.005 &&
    recent.errorRate >= baseline.errorRate * 1.5;
  const latencySpike =
    baseline.avgP95 !== null &&
    recent.avgP95 !== null &&
    recent.avgP95 > baseline.avgP95 &&
    recent.avgP95 >= baseline.avgP95 * 1.35;
  return { baseline, recent, degrading: errorSpike || latencySpike };
}

export function dashboard(filters: Filters = {}) {
  const { rows, ...metadata } = dataset;
  const q = filters.q?.trim().toLowerCase();
  const end = filters.to || metadata.dateBounds.to!;
  const selected = rows.filter(
    (r) =>
      (!filters.service || r.service === filters.service) &&
      (!filters.from || r.date >= filters.from) &&
      r.date <= end &&
      (!q || r.service.toLowerCase().includes(q) || r.region.toLowerCase().includes(q)),
  );
  const totals = aggregate(selected);
  const comparison = compareWeeks(selected, end);
  const prior = comparison?.baseline.errorRate;
  const current = comparison?.recent.errorRate;
  const alerts = [];
  const services = [];
  for (const [service, readings] of Map.groupBy(selected, (r) => r.service)) {
    const region = readings[0].region;
    const weeks = compareWeeks(readings, end);
    if (weeks?.degrading) alerts.push({ service, region, baseline: weeks.baseline, recent: weeks.recent });
    const status = !weeks ? "Insufficient data" : weeks.degrading ? "Degrading" : "Healthy";
    services.push({ service, region, ...aggregate(readings), status });
  }
  const top = services.filter((s) => s.spendUsd > 0).toSorted((a, b) => b.spendUsd - a.spendUsd)[0];
  const byDate = Map.groupBy(selected, (r) => r.date);
  // Keep gaps on the time axis when a service has no reading on a fleet day.
  const dates = new Set(rows.map((r) => r.date));
  const dailySeries = selected.length
    ? [...dates]
        .filter((date) => (!filters.from || date >= filters.from) && date <= end)
        .map((date) => ({ date, ...aggregate(byDate.get(date) ?? []) }))
    : [];
  return {
    ...metadata,
    alerts,
    services,
    dailySeries,
    kpis: {
      degradingCount: alerts.length,
      degradingServices: alerts.map((a) => a.service),
      weightedErrorRate: totals.errorRate,
      errorRateDeltaPct: prior && current != null ? (current / prior - 1) * 100 : null,
      totalSpendUsd: totals.spendUsd,
      topCostService: top?.service ?? null,
      totalRequests: totals.requests,
    },
  };
}

export type Dashboard = ReturnType<typeof dashboard>;
