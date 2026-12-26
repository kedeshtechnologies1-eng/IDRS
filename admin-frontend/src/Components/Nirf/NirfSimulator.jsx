import React, { useMemo, useState } from "react";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, ResponsiveContainer } from "recharts";
import { Card, Empty, Button, ChartTooltip } from "./ui";
import { PARAMS, DEFAULT_WEIGHTS, SERIES, fmt, weightedScore, shortName } from "./nirfUtils";

export default function NirfSimulator({ records, byYear, year, homeKey }) {
  const latestHome = useMemo(
    () => records.filter((r) => r.key === homeKey && PARAMS.some((p) => r[p.key] != null)).sort((a, b) => b.year - a.year)[0],
    [records, homeKey]
  );
  const start = () => Object.fromEntries(PARAMS.map((p) => [p.key, latestHome?.[p.key] ?? 50]));
  const [vals, setVals] = useState(start);
  const [weights, setWeights] = useState(DEFAULT_WEIGHTS);
  const [targetRank, setTargetRank] = useState(100);

  const total = weightedScore(vals, weights);
  const weightSum = Object.values(weights).reduce((a, b) => a + Number(b || 0), 0);

  const published = useMemo(() => byYear.filter((r) => r.rank && r.score != null).sort((a, b) => a.rank - b.rank), [byYear]);
  const above = total == null ? null : published.filter((r) => r.score > total).length;
  const lowest = published[published.length - 1];
  const target = published.find((r) => r.rank >= Number(targetRank)) || null;
  const gap = target && total != null ? target.score - total : null;

  const chartData = published.map((r) => ({ rank: r.rank, score: r.score, name: shortName(r.name) }));

  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-500">Planning estimate only. Real ranks depend on every other institution that year. Weights: NIRF 2024 Engineering framework.</p>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card
          title="Your parameter scores"
          hint={latestHome ? `Started from your NIRF ${latestHome.year} scores` : "No published scores for your institution yet: started at 50"}
          className="xl:col-span-2"
          right={<Button variant="secondary" onClick={() => { setVals(start()); setWeights(DEFAULT_WEIGHTS); }}>Reset</Button>}
        >
          <div className="space-y-4">
            {PARAMS.map((p) => (
              <div key={p.key} className="grid grid-cols-12 items-center gap-3">
                <label htmlFor={`sim-${p.key}`} className="col-span-4 text-sm text-gray-700">
                  <span className="font-semibold">{p.short}</span> <span className="text-gray-500">{p.label}</span>
                </label>
                <input
                  id={`sim-${p.key}`}
                  type="range" min="0" max="100" step="0.5"
                  value={vals[p.key]}
                  onChange={(e) => setVals({ ...vals, [p.key]: Number(e.target.value) })}
                  className="col-span-4 accent-blue-600"
                />
                <input
                  type="number" min="0" max="100" step="0.01" aria-label={`${p.short} score`}
                  value={vals[p.key]}
                  onChange={(e) => setVals({ ...vals, [p.key]: Math.min(100, Math.max(0, Number(e.target.value))) })}
                  className="col-span-2 border border-gray-300 rounded-md px-2 py-1 text-sm text-right tabular-nums"
                />
                <div className="col-span-2 flex items-center gap-1 text-sm text-gray-600">
                  ×
                  <input
                    type="number" min="0" max="1" step="0.05" aria-label={`${p.short} weight`}
                    value={weights[p.key]}
                    onChange={(e) => setWeights({ ...weights, [p.key]: Number(e.target.value) })}
                    className="w-16 border border-gray-300 rounded-md px-2 py-1 text-right tabular-nums"
                  />
                </div>
              </div>
            ))}
            {Math.abs(weightSum - 1) > 0.001 && <p className="text-sm text-red-700">Weights add up to {fmt(weightSum, 2)}; they should add up to 1.</p>}
          </div>
        </Card>

        <Card title="Estimated result" hint={`Against the published NIRF ${year} scores`}>
          <div className="text-xs uppercase tracking-wide text-gray-500">Estimated score</div>
          <div className="text-4xl font-semibold text-gray-900 tabular-nums">{fmt(total, 2)}</div>
          <div className="mt-4 text-sm text-gray-700 space-y-2">
            {published.length === 0 ? (
              <p>No published scores for {year}. Import the ranking table to estimate a position.</p>
            ) : total > (lowest?.score ?? Infinity) || total === lowest?.score ? (
              <p>About <b>rank {above + 1}</b> among the {published.length} institutions with published scores in {year}.</p>
            ) : (
              <p>Below the lowest published score in {year} (<b>{fmt(lowest.score, 2)}</b> at rank {lowest.rank}), so it would fall in a rank band.</p>
            )}
          </div>

          {published.length > 0 && (
            <div className="mt-5 border-t pt-4">
              <label className="text-sm text-gray-700 flex items-center gap-2">
                Target rank
                <input type="number" min="1" value={targetRank} onChange={(e) => setTargetRank(e.target.value)} className="w-20 border border-gray-300 rounded-md px-2 py-1 text-right" />
              </label>
              {target && (
                <div className="mt-3 text-sm text-gray-700">
                  Rank {target.rank} in {year} scored <b>{fmt(target.score, 2)}</b> ({shortName(target.name)}).
                  {gap <= 0 ? (
                    <p className="mt-1 text-green-800">Your estimate is already at or above it.</p>
                  ) : (
                    <>
                      <p className="mt-1">You need <b>{fmt(gap, 2)} more points</b>. If only one parameter improved:</p>
                      <ul className="mt-2 space-y-1">
                        {PARAMS.map((p) => {
                          const need = weights[p.key] ? gap / weights[p.key] : Infinity;
                          const reach = vals[p.key] + need;
                          return (
                            <li key={p.key} className="flex justify-between">
                              <span>{p.short}</span>
                              <span className={`tabular-nums ${reach > 100 ? "text-gray-400" : "text-gray-900"}`}>
                                {reach > 100 ? "not enough alone" : `+${fmt(need, 1)} → ${fmt(reach, 1)}`}
                              </span>
                            </li>
                          );
                        })}
                      </ul>
                    </>
                  )}
                </div>
              )}
            </div>
          )}
        </Card>
      </div>

      <Card title={`Published scores by rank, NIRF ${year}`} hint="The dashed line is your estimated score">
        {chartData.length === 0 ? <Empty>No published scores for {year}.</Empty> : (
          <div className="h-72">
            <ResponsiveContainer>
              <LineChart data={chartData} margin={{ top: 8, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="#eef0f3" />
                <XAxis dataKey="rank" type="number" domain={[1, "dataMax"]} tick={{ fontSize: 12, fill: "#4b5563" }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: "#6b7280" }} axisLine={false} tickLine={false} />
                <Tooltip content={({ active, payload }) => active && payload?.length ? (
                  <div className="bg-white border border-gray-200 rounded-md shadow-md px-3 py-2 text-xs text-gray-700">
                    <div className="font-semibold text-gray-900">Rank {payload[0].payload.rank}</div>
                    <div>{payload[0].payload.name}</div>
                    <div className="tabular-nums">Score {fmt(payload[0].payload.score, 2)}</div>
                  </div>
                ) : null} />
                <Line dataKey="score" stroke={SERIES[0]} strokeWidth={2} dot={false} activeDot={{ r: 5 }} />
                {total != null && <ReferenceLine y={total} stroke="#111827" strokeDasharray="4 4" label={{ value: `You ≈ ${fmt(total, 1)}`, position: "insideTopRight", fontSize: 11, fill: "#111827" }} />}
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
