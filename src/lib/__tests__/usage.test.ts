import { expect, test } from "vitest";
import source from "../../../service-usage.json";
import { GET } from "../../app/api/usage/route";
import { normalizeUsage } from "../usage";
import { aggregate, dashboard, compareWeeks } from "../analytics";

const { rows, dataQuality } = normalizeUsage();
const fleet = dashboard();

test("one exact duplicate is removed, leaving 239 accepted rows after quarantine", () => {
  expect(dataQuality.duplicatesDropped).toBe(1);
  expect(rows.filter((r) => r.date === "2026-10-12" && r.service === "payments-api")).toMatchObject([
    { requests: 92895 },
  ]);
  expect(rows).toHaveLength(239);
  expect(dataQuality.anomalyCount).toBe(6);
});

test("the case collision keeps the canonical row even if the suspect row arrives first", () => {
  const day = source.filter((r) => r.date === "2026-10-19").reverse();
  const result = normalizeUsage(day);
  expect(result.dataQuality.quarantinedRows).toMatchObject([
    { service: "Payments-API", requests: 588035, p95_ms: 46, cost_usd: 147.03 },
  ]);
  expect(result.rows.filter((r) => r.service === "payments-api")).toMatchObject([
    { requests: 95398, p95_ms: 183, validCostUsd: 96.98 },
  ]);
  expect(result.rows.some((r) => r.service === "web-gateway")).toBe(false);
  expect(dataQuality.notes.join(" ")).toContain("web-gateway");
});

test("conflicting canonical readings are both quarantined", () => {
  const result = normalizeUsage([source[0], { ...source[0], errors: 0 }]);
  expect(result.rows).toHaveLength(0);
  expect(result.dataQuality.quarantinedRows).toHaveLength(2);
});

test("negative spend is excluded without dropping traffic", () => {
  const bad = rows.find((r) => r.date === "2026-10-09" && r.service === "search")!;
  expect(bad).toMatchObject({ cost_usd: -130.28, validCostUsd: null });
  expect(aggregate([bad])).toMatchObject({ requests: bad.requests, spendUsd: 0 });
  expect(fleet.kpis.totalSpendUsd).toBe(16713.25);
  expect(fleet.kpis.topCostService).toBe("web-gateway");
});

test("missing p95 leaves the denominator and an empty average stays null", () => {
  const missing = rows.filter((r) => r.p95_ms === null);
  expect(missing.map((r) => [r.date, r.service])).toEqual([
    ["2026-10-05", "media-resize"],
    ["2026-10-15", "auth-api"],
  ]);
  expect(aggregate(missing).avgP95).toBeNull();
  expect(aggregate([...missing, rows[0]]).avgP95).toBe(rows[0].p95_ms);
});

test("ledger is restored to Oct 25 and rows have deterministic secondary order", () => {
  const keys = rows.map((r) => r.date + "/" + r.service);
  expect(keys).toEqual(keys.toSorted());
  expect(dataQuality.outOfOrder).toBe(1);
  expect(dataQuality.notes.join(" ")).toContain("2026-10-25 · ledger");
  expect(fleet.dailySeries.map((d) => d.date)).toEqual([...new Set(rows.map((r) => r.date))]);
});

test("a one-request day has one request's weight", () => {
  expect(
    aggregate([
      { ...rows[0], requests: 1, errors: 1 },
      { ...rows[1], requests: 99, errors: 0 },
    ]).errorRate,
  ).toBe(0.01);
  expect(fleet.kpis.totalRequests).toBe(44229319);
  expect(fleet.kpis.weightedErrorRate).toBeCloseTo(0.00378749, 8);
  expect(fleet.kpis.errorRateDeltaPct).toBeCloseTo(72.3513, 4);
});

test("only search degrades across the last two full weeks despite weekend dips", () => {
  expect(fleet.kpis.degradingServices).toEqual(["search"]);
  const [alert] = fleet.alerts;
  expect(alert.baseline.errorRate).toBeCloseTo(0.008405, 6);
  expect(alert.recent.errorRate).toBeCloseTo(0.026951, 6);
  expect(alert.baseline.avgP95).toBeCloseTo(330.86);
  expect(alert.recent.avgP95).toBeCloseTo(1058.71);
  expect(fleet.services.filter((r) => r.status === "Healthy")).toHaveLength(6);
  expect(fleet.services.find((r) => r.service === "web-gateway")?.status).toBe("Insufficient data");
});

test("a short window cannot borrow readings outside the filter", () => {
  const result = dashboard({ from: "2026-10-18", service: "search" });
  expect(result.alerts).toEqual([]);
  expect(result.kpis.errorRateDeltaPct).toBeNull();
  expect(dashboard({ from: "2026-10-17", service: "search" }).alerts).toHaveLength(1);
});

test("each threshold works independently and the error floor suppresses small spikes", () => {
  function check(before: number, after: number, latency: number) {
    const readings = fleet.dailySeries.slice(-14).map(({ date }, i) => ({
      ...rows[0],
      date,
      requests: 10000,
      errors: i < 7 ? before : after,
      p95_ms: i < 7 ? 100 : latency,
    }));
    return compareWeeks(readings, "2026-10-30")?.degrading;
  }
  expect(check(40, 60, 100)).toBe(true);
  expect(check(20, 50, 100)).toBe(true);
  expect(check(20, 49, 134)).toBe(false);
  expect(check(40, 59, 135)).toBe(true);
});

test("a missing service day produces a chart gap", () => {
  expect(dashboard({ service: "web-gateway" }).dailySeries[18]).toMatchObject({
    date: "2026-10-19",
    errorRate: null,
    avgP95: null,
  });
});

const get = (query: string) => GET(new Request("http://localhost/api/usage?" + query));

test("HTTP filters intersect, match regions case-insensitively and include both dates", async () => {
  const result = await get("service=search&q=SOUTHEAST&from=2026-10-29&to=2026-10-30").json();
  expect(result.dailySeries).toHaveLength(2);
  expect(result.dailySeries[1].avgP95).toBe(1389);
  expect(result.services).toMatchObject([{ service: "search" }]);
  expect(result.availableServices).toHaveLength(8);
  expect((await get("q=PAYMENTS").json()).services).toMatchObject([{ service: "payments-api" }]);
  expect((await get("service=search&q=eu").json()).kpis.weightedErrorRate).toBeNull();
});

test("invalid calendar dates and reversed ranges return 400", () => {
  expect(get("to=2026-02-29").status).toBe(400);
  expect(get("from=2026-10-20&to=2026-10-01").status).toBe(400);
});
