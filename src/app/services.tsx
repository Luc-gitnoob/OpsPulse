import { useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import type { Dashboard } from "../lib/analytics";
import { money, ms, number, percent } from "./trends";

type Row = Dashboard["services"][number];
const columns = [
  ["service", "Service"],
  ["region", "Region"],
  ["requests", "Requests"],
  ["errorRate", "Weighted error"],
  ["avgP95", "Avg p95"],
  ["spendUsd", "Valid spend"],
  ["status", "Status"],
] as const;

export default function Services({ rows, inspect }: { rows: Row[]; inspect: (name: string) => void }) {
  const [sort, setSort] = useState<keyof Row>("status");
  const [asc, setAsc] = useState(true);
  const sorted = rows.toSorted((a, b) => {
    const x = a[sort],
      y = b[sort];
    if (x === y) return a.service.localeCompare(b.service);
    if (x === null || y === null) return x === null ? 1 : -1;
    return (x < y ? -1 : 1) * (asc ? 1 : -1);
  });
  return (
    <section className="panel overflow-hidden">
      <h2 className="px-6 py-4">
        Service health <span className="count">{rows.length}</span>
      </h2>
      <div className="overflow-auto">
        <table className="w-full whitespace-nowrap">
          <thead>
            <tr>
              {columns.map(([key, title]) => {
                const Icon = sort !== key ? ArrowUpDown : asc ? ArrowUp : ArrowDown;
                return (
                  <th key={key} aria-sort={sort !== key ? "none" : asc ? "ascending" : "descending"}>
                    <button
                      onClick={() => {
                        setSort(key);
                        setAsc(key === sort ? !asc : typeof rows[0][key] !== "number");
                      }}
                    >
                      {title} <Icon size={13} className="inline text-slate-400" />
                    </button>
                  </th>
                );
              })}
              <th />
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.service} onClick={() => inspect(r.service)}>
                <td>
                  <button className="font-semibold">{r.service}</button>
                </td>
                <td className="text-slate-500">{r.region}</td>
                <td>{number(r.requests)}</td>
                <td>{percent(r.errorRate)}</td>
                <td>{ms(r.avgP95)}</td>
                <td>{money(r.spendUsd)}</td>
                <td>
                  <span className="badge" data-status={r.status}>
                    <i />
                    {r.status}
                  </span>
                </td>
                <td>
                  <ChevronRight size={15} className="text-slate-400" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
