import React, { useMemo, useState } from "react";
import { BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from "recharts";
import { Card, Empty, ChartTooltip, Legend, Chip, axis, grid } from "./ui";
import { PARAMS, SERIES, NEUTRAL, fmt, median, shortName } from "./nirfUtils";

const TYPES = ["IIT", "NIT", "IIIT", "University", "College", "Institute"];
const UP = "#257de0";   // diverging pair: blue = improved
const DOWN = "#f47230"; // orange = dropped

export default function NirfInsights({ records, byYear, year, years, homeKey }) {
  const [param, setParam] = useState("score");
  const ranked = useMemo(() => byYear.filter((r) => r.rank && r.score != null), [byYear]);
  const home = byYear.find((r) => r.key === homeKey);
  const homeState = home?.state;

  // 1. Average parameter score by institution type (ranked institutions only)
  const presentTypes = TYPES.filter((t) => ranked.some((r) => r.type === t));
  const byType = PARAMS.map((p) => {
    const row = { param: p.short };
    presentTypes.forEach((t) => { row[t] = median(ranked.filter((r) => r.type === t).map((r) => r[p.key])); });
    return row;
  });
  const typeCounts = presentTypes.map((t) => `${t} ${ranked.filter((r) => r.type === t).length}`).join(" · ");

  // 2. Ranked institutions by state (all ranks and bands)
  const states = useMemo(() => {
    const m = {};
    byYear.forEach((r) => { if (r.state) { m[r.state] ??= { state: r.state, top100: 0, bands: 0 }; r.rank ? m[r.state].top100++ : m[r.state].bands++; } });
    return Object.values(m).sort((a, b) => b.top100 + b.bands - (a.top100 + a.bands)).slice(0, 12);
  }, [byYear]);

  // 3. Biggest movers vs previous year (exact ranks both years)
  const prevYear = [...years].sort((a, b) => b - a).find((y) => y < year);
  const movers = useMemo(() => {
    if (!prevYear) return [];
    const prev = new Map(records.filter((r) => r.year === prevYear && r.rank).map((r) => [r.key, r]));
    return ranked
      .filter((r) => prev.has(r.key))
      .map((r) => ({ key: r.key, name: shortName(r.name), change: prev.get(r.key).rank - r.rank, from: prev.get(r.key).rank, to: r.rank }))
      .filter((m) => m.change !== 0)
      .sort((a, b) => b.change - a.change);
  }, [records, ranked, prevYear]);
  const moverRows = [...movers.slice(0, 8), ...movers.slice(-8).filter((m) => m.change < 0 && !movers.slice(0, 8).includes(m))];
  const newEntrants = prevYear ? ranked.filter((r) => !records.some((x) => x.year === prevYear && x.key === r.key && x.rank)).slice(0, 8) : [];

  // 4. Leaders per parameter
  const leaders = [{ key: "score", short: "Overall" }, ...PARAMS].map((p) => ({
    ...p,
    top: [...ranked].sort((a, b) => (b[p.key] ?? -1) - (a[p.key] ?? -1)).slice(0, 5),
  }));
  const shownLeaders = leaders.find((l) => l.key === param);

  if (ranked.length === 0) return <Empty>No ranked institutions with scores for {year}.</Empty>;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        <Card title="Strengths by institution type" hint={`Median parameter score of ranked (top-100) institutions in NIRF ${year}. Count: ${typeCounts}.`}>
          <Legend items={presentTypes.map((t, i) => ({ name: t, color: SERIES[i] }))} />
          <div className="h-[300px]">
            <ResponsiveContainer>
              <BarChart data={byType} barGap={2} barCategoryGap="18%" margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="param" {...axis} tick={{ fontSize: 13, fill: "#334155", fontWeight: 600 }} />
                <YAxis domain={[0, 100]} {...axis} />
                <Tooltip content={<ChartTooltip digits={1} />} cursor={{ fill: "#f1f5f9" }} />
                {presentTypes.map((t, i) => <Bar key={t} dataKey={t} name={t} fill={SERIES[i]} radius={[3, 3, 0, 0]} maxBarSize={16} />)}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Where the ranked institutions are" hint="Institutions per state in the selected year: exact ranks (top 100) and rank bands. Top 12 states.">
          <Legend items={[{ name: "Top 100", color: SERIES[0] }, { name: "Rank bands (101-300)", color: "#cbd5e1" }]} />
          <div className="h-[300px]">
            <ResponsiveContainer>
              <BarChart data={states} layout="vertical" margin={{ top: 0, right: 24, left: 8, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="state" width={110} {...axis} tick={({ x, y, payload }) => (
                  <text x={x} y={y} dy={4} textAnchor="end" fontSize={12} fill={payload.value === homeState ? "#1d4ed8" : "#475569"} fontWeight={payload.value === homeState ? 700 : 400}>{payload.value}</text>
                )} />
                <Tooltip content={<ChartTooltip digits={0} />} cursor={{ fill: "#f1f5f9" }} />
                <Bar dataKey="top100" name="Top 100" stackId="a" fill={SERIES[0]} maxBarSize={16} />
                <Bar dataKey="bands" name="Rank bands" stackId="a" fill="#cbd5e1" radius={[0, 4, 4, 0]} maxBarSize={16} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <Card title={prevYear ? `Biggest movers, ${prevYear} → ${year}` : "Biggest movers"} hint="Change in exact rank for institutions ranked in the top 100 both years. Positive = moved up." className="xl:col-span-7">
          {moverRows.length === 0 ? <Empty>Need two years of exact ranks.</Empty> : (
            <>
              <Legend items={[{ name: "Moved up", color: UP }, { name: "Moved down", color: DOWN }]} />
              <div style={{ height: moverRows.length * 26 + 20 }}>
                <ResponsiveContainer>
                  <BarChart data={moverRows} layout="vertical" margin={{ top: 0, right: 40, left: 8, bottom: 0 }}>
                    <XAxis type="number" hide domain={["dataMin - 8", "dataMax + 6"]} />
                    <YAxis type="category" dataKey="name" width={200} {...axis} tick={{ fontSize: 11.5, fill: "#334155" }} />
                    <ReferenceLine x={0} stroke="#94a3b8" />
                    <Tooltip content={({ active, payload }) => active && payload?.length ? (
                      <div className="bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2 text-xs text-slate-700">
                        <div className="font-semibold text-slate-900">{payload[0].payload.name}</div>
                        <div>#{payload[0].payload.from} → #{payload[0].payload.to} ({payload[0].payload.change > 0 ? "+" : ""}{payload[0].payload.change})</div>
                      </div>
                    ) : null} cursor={{ fill: "#f1f5f9" }} />
                    <Bar dataKey="change" name="Rank change" radius={4} maxBarSize={14} label={{ position: "right", fontSize: 11, fill: "#334155", formatter: (v) => (v > 0 ? `+${v}` : v) }}>
                      {moverRows.map((m) => <Cell key={m.key} fill={m.change > 0 ? UP : DOWN} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </>
          )}
        </Card>

        <Card title="New in the top 100" hint={prevYear ? `Ranked in the top 100 in ${year} but not in ${prevYear}.` : ""} className="xl:col-span-5">
          {newEntrants.length === 0 ? <Empty>None.</Empty> : (
            <ul className="divide-y divide-slate-100">
              {newEntrants.map((r) => (
                <li key={r.key} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-slate-800 truncate pr-3">{shortName(r.name)}</span>
                  <span className="text-xs font-bold bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded-md tabular-nums">#{r.rank}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Leaders" hint="Top 5 institutions for each parameter in the selected year.">
        <div className="flex flex-wrap gap-2 mb-4">
          {leaders.map((l) => <Chip key={l.key} active={param === l.key} onClick={() => setParam(l.key)}>{l.short}{l.label ? `: ${l.label}` : ""}</Chip>)}
        </div>
        <ol className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {shownLeaders.top.map((r, i) => (
            <li key={r.key} className="rounded-xl border border-slate-200 p-3">
              <div className="flex items-center justify-between">
                <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${i === 0 ? "bg-amber-100 text-amber-800" : "bg-slate-100 text-slate-600"}`}>{i + 1}</span>
                <span className="text-lg font-bold tabular-nums text-slate-900">{fmt(r[param], 2)}</span>
              </div>
              <div className="mt-2 text-sm font-medium text-slate-800 leading-snug">{shortName(r.name)}</div>
              <div className="text-xs text-slate-500">#{r.rank} overall · {r.state}</div>
              <div className="mt-2 h-1.5 bg-slate-100 rounded-full overflow-hidden"><div className="h-full rounded-full" style={{ width: `${r[param]}%`, background: i === 0 ? SERIES[3] : NEUTRAL }} /></div>
            </li>
          ))}
        </ol>
      </Card>
    </div>
  );
}
