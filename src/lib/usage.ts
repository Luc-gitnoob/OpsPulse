import source from "../../service-usage.json";

type Reading = (typeof source)[number];
export type Usage = Reading & { validCostUsd: number | null };

const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function normalizeUsage(input: Reading[] = source) {
  const rows: Usage[] = [];
  const quarantinedRows: Reading[] = [];
  const notes: string[] = [];
  let duplicatesDropped = 0,
    negativeCosts = 0,
    missingLatency = 0,
    outOfOrder = 0;
  const seen = new Set<string>();
  const groups = new Map<string, Reading[]>();

  input.forEach((row, i) => {
    const { date, service, region, requests, errors, p95_ms, cost_usd } = row;
    if (i && date < input[i - 1].date) {
      outOfOrder++;
      notes.push(`${date} · ${service} — Restored chronological order.`);
    }
    const signature = JSON.stringify([date, service, region, requests, errors, p95_ms, cost_usd]);
    if (seen.has(signature)) {
      duplicatesDropped++;
      notes.push(`${date} · ${service} — Dropped an exact duplicate.`);
      return;
    }
    seen.add(signature);
    const key = date + "/" + service.trim().toLowerCase();
    const group = groups.get(key) ?? [];
    group.push(row);
    groups.set(key, group);
  });

  for (const group of groups.values()) {
    // Prefer a unique canonical spelling. Ambiguous conflicts have no winner.
    const canonical = group.filter((r) => r.service === r.service.trim().toLowerCase());
    const keep = group.length === 1 ? group[0] : canonical.length === 1 ? canonical[0] : null;
    for (const row of group) {
      if (row !== keep) quarantinedRows.push(row);
    }
    if (!keep) continue;
    const { date, service, cost_usd, p95_ms } = keep;
    if (cost_usd < 0) {
      negativeCosts++;
      notes.push(`${date} · ${service} — Excluded -$${(-cost_usd).toFixed(2)} from spend.`);
    }
    if (p95_ms === null) {
      missingLatency++;
      notes.push(`${date} · ${service} — Missing p95 excluded from latency averages.`);
    }
    rows.push({ ...keep, validCostUsd: cost_usd < 0 ? null : cost_usd });
  }
  rows.sort((a, b) => compare(a.date, b.date) || compare(a.service, b.service));
  const availableServices = [...new Set(rows.map((r) => r.service))].sort();
  for (const { date, service } of quarantinedRows) {
    const present = new Set(rows.filter((r) => r.date === date).map((r) => r.service));
    const missing = availableServices.filter((s) => !present.has(s));
    notes.push(
      `${date} · ${service} — Quarantined conflicting ${service.trim().toLowerCase()} reading. No reassignment.` +
        (missing.length ? ` Missing that day: ${missing.join(", ")}.` : ""),
    );
  }
  return {
    rows,
    availableServices,
    dateBounds: { from: rows[0]?.date, to: rows.at(-1)?.date },
    dataQuality: {
      anomalyCount: notes.length,
      duplicatesDropped,
      negativeCosts,
      missingLatency,
      outOfOrder,
      quarantinedCount: quarantinedRows.length,
      quarantinedRows,
      notes: notes.sort(),
    },
  };
}
