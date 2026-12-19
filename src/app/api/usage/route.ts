import { dashboard } from "../../../lib/analytics";

export function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const { service, from, to, q } = Object.fromEntries(params);
  for (const date of [from, to]) {
    if (
      date &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date)
    ) {
      return Response.json({ error: "Use valid YYYY-MM-DD dates." }, { status: 400 });
    }
  }
  if (from && to && from > to) {
    return Response.json({ error: "Start date must precede or equal end date." }, { status: 400 });
  }
  return Response.json(dashboard({ service, from, to, q }));
}
