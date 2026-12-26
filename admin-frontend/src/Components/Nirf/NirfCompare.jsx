import React, { useMemo } from "react";
import { BarChart, Bar, LineChart, Line, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Card, Empty, ChartTooltip, Legend, Chip, TypeBadge, axis, grid } from "./ui";
import InstitutionPicker from "./InstitutionPicker";
import useSeriesColors from "./useSeriesColors";
import { PARAMS, fmt, fmtInt, rankLabel, rankValue, placedShare, higherShare, shortName } from "./nirfUtils";

const DETAIL = [
  { label: "Rank / band", get: (r) => (rankValue(r) === 9999 ? null : rankValue(r)), show: rankLabel, better: -1 },
  { label: "Score", get: (r) => r.score, show: (r) => fmt(r.score, 2), better: 1 },
  ...PARAMS.map((p) => ({ label: `${p.short} · ${p.label}`, get: (r) => r[p.key], show: (r) => fmt(r[p.key], 2), better: 1 })),
  { label: "Placed share", get: placedShare, show: (r) => (placedShare(r) == null ? "—" : `${fmt(placedShare(r))}%`), better: 1 },
  { label: "Median salary (₹ L)", get: (r) => r.outcomes?.medianSalaryLakh, show: (r) => fmt(r.outcomes?.medianSalaryLakh), better: 1 },
  { label: "Higher studies share", get: higherShare, show: (r) => (higherShare(r) == null ? "—" : `${fmt(higherShare(r))}%`), better: 1 },
  { label: "On-time graduates", get: (r) => r.outcomes?.graduatedOnTime, show: (r) => fmtInt(r.outcomes?.graduatedOnTime) },
  { label: "Research funding (₹ Cr)", get: (r) => r.outcomes?.researchFundingCr, show: (r) => fmt(r.outcomes?.researchFundingCr, 2), better: 1 },
];

export default function NirfCompare({ records, byYear, year, years, homeKey, compareKeys, setCompareKeys }) {
  const colorOf = useSeriesColors(compareKeys);
  const latest = (k) => byYear.find((r) => r.key === k) || [...records].filter((r) => r.key === k).sort((a, b) => b.year - a.year)[0];
  const sel = compareKeys.map((k) => ({ key: k, rec: byYear.find((r) => r.key === k), any: latest(k) }));
  const name = (k) => shortName(latest(k)?.name || k);
  const withScores = sel.filter((s) => s.rec && s.rec.tlr != null);

  // Presets built from the loaded data
  const ranked = byYear.filter((r) => r.rank).sort((a, b) => a.rank - b.rank);
  const home = byYear.find((r) => r.key === homeKey);
  const presets = [
    { label: `${home?.state || "State"} top 5`, keys: () => byYear.filter((r) => r.state === home?.state).sort((a, b) => rankValue(a) - rankValue(b)).slice(0, 5).map((r) => r.key) },
    { label: "Top 5 IITs", keys: () => ranked.filter((r) => r.type === "IIT").slice(0, 5).map((r) => r.key) },
    { label: "Top 5 NITs", keys: () => ranked.filter((r) => r.type === "NIT").slice(0, 5).map((r) => r.key) },
    { label: "Top private / deemed", keys: () => ranked.filter((r) => ["University", "Institute", "College"].includes(r.type)).slice(0, 5).map((r) => r.key) },
    { label: "Around rank 100", keys: () => ranked.filter((r) => r.rank >= 90).slice(-5).map((r) => r.key) },
  ];
  const applyPreset = (p) => setCompareKeys([...new Set([homeKey, ...p.keys()])].filter(Boolean).slice(0, 6));

  const paramData = PARAMS.map((p) => {
    const row = { param: p.short };
    withScores.forEach((s) => { row[s.key] = s.rec[p.key]; });
    return row;
  });
  const radar = withScores.slice(0, 3);

  const sortedYears = [...years].sort((a, b) => a - b);
  const trend = useMemo(() => sortedYears.map((y) => {
    const row = { year: String(y) };
    compareKeys.forEach((k) => { const r = records.find((x) => x.key === k && x.year === y); row[`${k}__s`] = r?.score ?? null; row[`${k}__r`] = r?.rank ?? null; });
    return row;
  }), [records, compareKeys, years]); // eslint-disable-line react-hooks/exhaustive-deps
  const scoreKeys = compareKeys.filter((k) => trend.some((r) => r[`${k}__s`] != null));
  const rankKeys = compareKeys.filter((k) => trend.some((r) => r[`${k}__r`] != null));

  return (
    <div className="space-y-5">
      <Card title="Compare institutions" hint="Pick up to 6. Colours stay with each institution across every chart.">
        <div className="flex flex-wrap gap-2 mb-4">
          <span className="text-xs font-medium text-slate-500 self-center mr-1">Quick picks:</span>
          {presets.map((p) => <Chip key={p.label} onClick={() => applyPreset(p)}>{p.label}</Chip>)}
          <Chip onClick={() => setCompareKeys([homeKey].filter(Boolean))}>Clear</Chip>
        </div>
        <InstitutionPicker records={records} keys={compareKeys} setKeys={setCompareKeys} colorOf={colorOf} homeKey={homeKey} />
      </Card>

      {compareKeys.length === 0 ? <Empty>Pick institutions above or use a quick pick.</Empty> : (
        <>
          {/* Scorecards */}
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            {sel.map((s) => (
              <div key={s.key} className={`rounded-2xl border bg-white p-4 ${s.key === homeKey ? "border-blue-300 ring-1 ring-blue-200" : "border-slate-200"}`} style={{ borderTop: `4px solid ${colorOf(s.key)}` }}>
                <div className="text-sm font-semibold text-slate-900 leading-snug line-clamp-2 min-h-[40px]" title={s.any?.name}>{name(s.key)}</div>
                <div className="mt-1"><TypeBadge type={s.any?.type} /></div>
                <div className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums">{s.rec ? rankLabel(s.rec) : "—"}</div>
                <div className="text-xs text-slate-500">{s.rec?.score != null ? `Score ${fmt(s.rec.score, 2)}` : s.rec ? "Score not published" : `No ${year} record`}</div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            <Card title="Parameter scores" hint={`NIRF ${year}. Only institutions with an exact rank have published parameter scores.`}>
              {withScores.length === 0 ? <Empty>No published parameter scores among these for {year}.</Empty> : (
                <>
                  <Legend items={withScores.map((s) => ({ name: name(s.key), color: colorOf(s.key) }))} />
                  <div className="h-[300px]">
                    <ResponsiveContainer>
                      <BarChart data={paramData} barGap={2} barCategoryGap="18%" margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                        <CartesianGrid {...grid} />
                        <XAxis dataKey="param" {...axis} tick={{ fontSize: 13, fill: "#334155", fontWeight: 600 }} />
                        <YAxis domain={[0, 100]} {...axis} />
                        <Tooltip content={<ChartTooltip digits={2} />} cursor={{ fill: "#f1f5f9" }} />
                        {withScores.map((s) => <Bar key={s.key} dataKey={s.key} name={name(s.key)} fill={colorOf(s.key)} radius={[3, 3, 0, 0]} maxBarSize={18} />)}
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </Card>

            <Card title="Strength profile" hint="Shape of the five parameter scores. Shows the first 3 institutions with scores so the shapes stay readable.">
              {radar.length === 0 ? <Empty>No parameter scores to draw.</Empty> : (
                <>
                  <Legend items={radar.map((s) => ({ name: name(s.key), color: colorOf(s.key) }))} />
                  <div className="h-[300px]">
                    <ResponsiveContainer>
                      <RadarChart data={paramData} outerRadius="78%">
                        <PolarGrid stroke="#e2e8f0" />
                        <PolarAngleAxis dataKey="param" tick={{ fontSize: 13, fill: "#334155", fontWeight: 600 }} />
                        <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                        <Tooltip content={<ChartTooltip digits={2} />} />
                        {radar.map((s) => <Radar key={s.key} dataKey={s.key} name={name(s.key)} stroke={colorOf(s.key)} strokeWidth={2} fill={colorOf(s.key)} fillOpacity={0.12} dot={{ r: 3 }} />)}
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </>
              )}
            </Card>

            <Card title="Score trend" hint="Published NIRF scores by ranking year.">
              {scoreKeys.length === 0 ? <Empty>No published scores across years.</Empty> : (
                <TrendChart data={trend} keys={scoreKeys} suffix="__s" colorOf={colorOf} name={name} domain={[30, 100]} digits={2} />
              )}
            </Card>

            <Card title="Rank trend" hint="Exact rank by year; higher on the chart is better. Years in a rank band are not plotted.">
              {rankKeys.length === 0 ? <Empty>No exact ranks across years.</Empty> : (
                <TrendChart data={trend} keys={rankKeys} suffix="__r" colorOf={colorOf} name={name} reversed digits={0} />
              )}
            </Card>
          </div>

          <Card title="Side by side" hint="★ marks the best value in each row. — means not published or not entered.">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-2 pr-4 text-xs font-semibold uppercase text-slate-500">Measure</th>
                    {sel.map((s) => (
                      <th key={s.key} className="text-right py-2 px-3 min-w-[110px]">
                        <span className="inline-flex items-center gap-1.5 justify-end text-xs font-semibold text-slate-800">
                          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: colorOf(s.key) }} />{name(s.key)}
                        </span>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {DETAIL.map((m) => {
                    const vals = sel.map((s) => (s.rec ? m.get(s.rec) : null));
                    const present = vals.filter((v) => v != null);
                    if (!present.length) return null;
                    const best = m.better && present.length > 1 ? (m.better > 0 ? Math.max(...present) : Math.min(...present)) : null;
                    return (
                      <tr key={m.label} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-4 text-slate-600">{m.label}</td>
                        {sel.map((s, i) => (
                          <td key={s.key} className={`py-2 px-3 text-right tabular-nums ${best != null && vals[i] === best ? "font-bold text-slate-900" : "text-slate-700"}`}>
                            {s.rec ? m.show(s.rec) : "—"}{best != null && vals[i] === best && <span className="ml-1 text-amber-500">★</span>}
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

function TrendChart({ data, keys, suffix, colorOf, name, domain, reversed, digits }) {
  return (
    <>
      <Legend items={keys.map((k) => ({ name: name(k), color: colorOf(k) }))} />
      <div className="h-[260px]">
        <ResponsiveContainer>
          <LineChart data={data} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
            <CartesianGrid {...grid} />
            <XAxis dataKey="year" {...axis} />
            <YAxis reversed={reversed} domain={domain || ["auto", "auto"]} allowDecimals={false} {...axis} />
            <Tooltip content={<ChartTooltip digits={digits} />} />
            {keys.map((k) => <Line key={k} dataKey={`${k}${suffix}`} name={name(k)} stroke={colorOf(k)} strokeWidth={2.5} dot={{ r: 4 }} activeDot={{ r: 6 }} connectNulls />)}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}
