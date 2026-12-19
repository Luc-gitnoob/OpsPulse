# OpsPulse

A morning operations dashboard for eight services, October 1–30, 2026. Start with **Inspect search** to see the late-month spike. Hover over the chart or focus it and use the arrow keys for daily values.

Dark mode is the default. The header switch saves your preference in this browser.

Use Node.js 22.13+ or 24 with npm. No environment variables or database are required.

| Task | Command |
| --- | --- |
| Install and run locally | `npm install && npm run dev` |
| Run the Vitest suite | `npm test` |
| Build and serve after installing | `npm run build && npm start` |

Open [localhost:3000](http://localhost:3000). For Vercel, import the project root with the Next.js preset.

[GET /api/usage](http://localhost:3000/api/usage?service=search&from=2026-10-17&to=2026-10-30) accepts an exact `service`, inclusive ISO dates `from` and `to`, and a case-insensitive substring `q` for service or region. Filters intersect. Invalid or reversed dates return 400. Source quality, bounds and service options stay global.

## How to read the numbers

Error rate is total errors divided by total requests. The API returns fractions for rates and relative percent change for `errorRateDeltaPct`. The comparison uses the final seven calendar days against the previous seven within the selection. A service needs all 14 dates. An error increase of at least 50% with a recent rate of at least 0.5%, or an average p95 increase of at least 35%, triggers an alert. Fleet comparisons use all available readings on each of 14 days.

## Five data issues

The 241 input rows yielded 239 accepted rows and six notes.

- **Order** — sorted by date then service, restoring the October 25 ledger record.
- **Duplicate** — removed one identical October 12 payments-api record.
- **Collision** — quarantined October 19 Payments-API, kept payments-api and left web-gateway missing. That gap prevents a complete comparison for web-gateway.
- **Negative cost** — excluded search’s October 9 charge of −$130.28 from spend, retaining traffic and latency.
- **Null p95** — omitted missing readings for media-resize on October 5 and auth-api on October 15 from averages. An empty average displays as —.

## Design trade-offs

- Next.js imports the snapshot server-side. A shared function serves the initial page and filter requests. Changing the snapshot requires a rebuild in production.
- The arithmetic mean of reported p95 values gives each observed service-day equal weight. Computing a true fleet percentile would require request samples or mergeable histograms.
- A small SVG chart avoids a chart dependency. Its two axes scale independently, so use the legend to isolate each trend and the tooltip for exact values.

## What I would change next

I would show how much the missing October 19 gateway reading affects the fleet comparison. A second calculation using only services present on all 14 days would help the operator separate a traffic mix change from a reliability change.
