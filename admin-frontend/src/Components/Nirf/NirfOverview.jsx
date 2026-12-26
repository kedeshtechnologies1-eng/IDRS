import React, { useMemo } from "react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { MapPin, Medal, Target, Briefcase, AlertTriangle, CheckCircle2, ExternalLink, ArrowRight } from "lucide-react";
import { Card, Kpi, Empty, ChartTooltip, Legend, TypeBadge, RankPill, axis, grid } from "./ui";
import { PARAMS, SERIES, NEUTRAL, fmt, rankLabel, rankValue, placedShare, median, shortName, officialPdf } from "./nirfUtils";

export default function NirfOverview({ records, byYear, year, years, homeKey, actions, setTab, setCompareKeys }) {
  const home = byYear.find((r) => r.key === homeKey);
  const history = useMemo(() => records.filter((r) => r.key === homeKey).sort((a, b) => a.year - b.year), [records, homeKey]);
  const prev = [...history].reverse().find((r) => r.year < year && (r.rank || r.band));

  const state = home?.state || "Telangana";
  const statePeers = useMemo(() => byYear.filter((r) => r.state === state).sort((a, b) => rankValue(a) - rankValue(b) || a.name.localeCompare(b.name)), [byYear, state]);
  const statePos = statePeers.findIndex((r) => r.key === homeKey) + 1;
  const betterInState = statePeers.filter((r) => home && rankValue(r) < rankValue(home)).length;

  const cutoff = (y, rank) => records.filter((r) => r.year === y && r.rank && r.rank <= rank && r.score != null).sort((a, b) => b.rank - a.rank)[0]?.score ?? null;
  const cut100 = cutoff(year, 100);
  const prevYear = [...years].sort((a, b) => b - a).find((y) => y < year);
  const cut100Prev = prevYear ? cutoff(prevYear, 100) : null;
  const cutTrend = [...years].sort((a, b) => a - b).map((y) => ({ year: String(y), top10: cutoff(y, 10), top50: cutoff(y, 50), top100: cutoff(y, 100) }));

  const ranked = byYear.filter((r) => r.score != null && r.rank);
  const stateRanked = ranked.filter((r) => r.state === state);
  const rank100 = ranked.find((r) => r.rank === Math.max(...ranked.map((x) => x.rank)));
  const bench = PARAMS.map((p) => ({
    param: p.short,
    you: home?.[p.key] ?? null,
    top100: median(ranked.map((r) => r[p.key])),
    state: median(stateRanked.map((r) => r[p.key])),
    entry: rank100?.[p.key] ?? null,
  }));
  const hasYou = bench.some((b) => b.you != null);

  const now = new Date();
  const open = actions.filter((a) => a.status !== "Done");
  const overdue = open.filter((a) => a.dueDate && new Date(a.dueDate) < now);
  const ps = placedShare(home);

  const bandChange = (() => {
    if (!home || !prev) return null;
    const a = rankValue(prev), b = rankValue(home);
    if (a === b) return { text: `Same as ${prev.year}`, tone: undefined };
    return b < a ? { text: `Up from ${rankLabel(prev)} (${prev.year})`, tone: "good" } : { text: `Down from ${rankLabel(prev)} (${prev.year})`, tone: "bad" };
  })();

  if (!homeKey) return <Empty>Choose your institution under <b>Manage data</b>.</Empty>;

  return (
    <div className="space-y-5">
      {/* Hero + KPIs */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        <div className="xl:col-span-5 rounded-2xl p-5 text-white bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900 relative overflow-hidden">
          <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-blue-500/20" />
          <div className="relative">
            <div className="flex items-center gap-2 text-blue-200 text-xs font-semibold uppercase tracking-wider">Your institution {home && <TypeBadge type={home.type} />}</div>
            <h2 className="text-xl font-bold mt-1 leading-snug">{home?.name || "No record for this year"}</h2>
            <div className="text-slate-300 text-sm flex items-center gap-1 mt-1"><MapPin size={14} /> {[home?.city, home?.state].filter(Boolean).join(", ")}</div>
            <div className="mt-5 flex items-end gap-4">
              <div>
                <div className="text-xs text-slate-300">NIRF {year} rank</div>
                <div className="text-4xl font-extrabold tabular-nums">{home ? rankLabel(home) : "—"}</div>
              </div>
              {bandChange && <div className={`mb-1.5 text-xs font-semibold px-2 py-1 rounded-lg ${bandChange.tone === "good" ? "bg-emerald-400/20 text-emerald-200" : bandChange.tone === "bad" ? "bg-rose-400/20 text-rose-200" : "bg-white/10 text-slate-200"}`}>{bandChange.text}</div>}
            </div>
            <div className="mt-4 flex gap-1.5">
              {history.filter((h) => h.rank || h.band).map((h) => (
                <div key={h.year} className={`px-2.5 py-1 rounded-lg text-xs ${h.year === year ? "bg-white text-slate-900 font-bold" : "bg-white/10 text-slate-200"}`}>
                  {h.year}: {rankLabel(h)}
                </div>
              ))}
            </div>
            {home && officialPdf(home) && (
              <a href={officialPdf(home)} target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1 text-xs text-blue-200 hover:text-white">
                Official source <ExternalLink size={12} />
              </a>
            )}
          </div>
        </div>

        <div className="xl:col-span-7 grid grid-cols-2 gap-4">
          <Kpi icon={<Medal size={20} />} label={`Position in ${state}`} value={statePos ? `${betterInState + 1} / ${statePeers.length}` : "—"} foot={`ranked institutions in ${state}`} />
          <Kpi
            icon={<Target size={20} />}
            label={`Top-100 entry score (${year})`}
            value={fmt(cut100, 2)}
            delta={cut100 != null && cut100Prev != null ? `${cut100 >= cut100Prev ? "▲" : "▼"} ${fmt(Math.abs(cut100 - cut100Prev), 2)} vs ${prevYear}` : null}
            tone={cut100 != null && cut100Prev != null && cut100 > cut100Prev ? "bad" : undefined}
            foot="score of the rank-100 institution"
          />
          <Kpi icon={<Briefcase size={20} />} label="Placed share" value={ps == null ? "—" : `${fmt(ps)}%`} foot={home?.outcomes?.medianSalaryLakh != null ? `Median salary ₹${fmt(home.outcomes.medianSalaryLakh)} L` : "of on-time graduates"} />
          <button onClick={() => setTab("actions")} className="text-left h-full">
            <Kpi
              icon={overdue.length ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
              label="Action plan"
              value={`${open.length} open`}
              delta={overdue.length ? `${overdue.length} overdue` : "Nothing overdue"}
              tone={overdue.length ? "bad" : "good"}
            />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* State leaderboard */}
        <Card
          title={`${state} leaderboard`}
          hint="All ranked engineering institutions in your state for the selected year. Bars show the published NIRF score (published only for ranks 1-100)."
          className="xl:col-span-7"
          right={
            <button
              onClick={() => { setCompareKeys([homeKey, ...statePeers.filter((r) => r.key !== homeKey && r.score != null).slice(0, 5).map((r) => r.key)]); setTab("compare"); }}
              className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1"
            >
              Compare top peers <ArrowRight size={12} />
            </button>
          }
        >
          {statePeers.length === 0 ? <Empty>No institutions loaded for {state}.</Empty> : (
            <ol className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1">
              {statePeers.map((r, i) => (
                <li key={r._id} className={`grid grid-cols-[24px_72px_1fr_120px] items-center gap-3 px-2 py-1.5 rounded-lg ${r.key === homeKey ? "bg-blue-50 ring-1 ring-blue-200" : "hover:bg-slate-50"}`}>
                  <span className="text-xs text-slate-400 tabular-nums">{i + 1}</span>
                  <RankPill r={r} home={r.key === homeKey} />
                  <span className={`text-sm truncate ${r.key === homeKey ? "font-semibold text-blue-900" : "text-slate-800"}`} title={r.name}>{shortName(r.name)}</span>
                  <span className="flex items-center gap-2">
                    <span className="flex-1 h-1.5 rounded-full bg-slate-100 overflow-hidden">
                      {r.score != null && <span className="block h-full rounded-full" style={{ width: `${r.score}%`, background: r.key === homeKey ? SERIES[0] : "#94a3b8" }} />}
                    </span>
                    <span className="text-xs tabular-nums text-slate-600 w-9 text-right">{fmt(r.score, 1)}</span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        {/* Entry score trend */}
        <Card title="How hard is it to rank?" hint="Score of the institution at rank 10, 50 and 100 each year. A rising line means the bar is going up." className="xl:col-span-5">
          <Legend items={[{ name: "Rank 10", color: SERIES[0] }, { name: "Rank 50", color: SERIES[1] }, { name: "Rank 100", color: SERIES[2] }]} />
          <div className="h-[300px]">
            <ResponsiveContainer>
              <LineChart data={cutTrend} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
                <CartesianGrid {...grid} />
                <XAxis dataKey="year" {...axis} />
                <YAxis domain={[30, 80]} {...axis} />
                <Tooltip content={<ChartTooltip digits={2} />} />
                <Line dataKey="top10" name="Rank 10" stroke={SERIES[0]} strokeWidth={2.5} dot={{ r: 4 }} />
                <Line dataKey="top50" name="Rank 50" stroke={SERIES[1]} strokeWidth={2.5} dot={{ r: 4 }} />
                <Line dataKey="top100" name="Rank 100" stroke={SERIES[2]} strokeWidth={2.5} dot={{ r: 4 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Parameter benchmark */}
      <Card
        title={`What it takes: parameter scores, NIRF ${year}`}
        hint="TLR teaching & resources (30%), RPC research (30%), GO graduation outcomes (20%), OI outreach & inclusivity (10%), PR perception (10%). Scores out of 100."
        right={<button onClick={() => setTab("simulator")} className="text-xs font-medium text-blue-700 hover:underline inline-flex items-center gap-1">Try your scores in the simulator <ArrowRight size={12} /></button>}
      >
        {ranked.length === 0 ? <Empty>No parameter scores for {year}.</Empty> : (
          <>
            <Legend items={[...(hasYou ? [{ name: "You", color: SERIES[0] }] : []), { name: "Top-100 median", color: NEUTRAL }, { name: `${state} ranked median`, color: SERIES[1] }, { name: `Rank ${rank100?.rank} (entry)`, color: SERIES[2] }]} />
            <div className="h-[280px]">
              <ResponsiveContainer>
                <BarChart data={bench} barGap={3} barCategoryGap="22%" margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid {...grid} />
                  <XAxis dataKey="param" {...axis} tick={{ fontSize: 13, fill: "#334155", fontWeight: 600 }} />
                  <YAxis domain={[0, 100]} {...axis} />
                  <Tooltip content={<ChartTooltip digits={2} />} cursor={{ fill: "#f1f5f9" }} />
                  {hasYou && <Bar dataKey="you" name="You" fill={SERIES[0]} radius={[4, 4, 0, 0]} maxBarSize={26} />}
                  <Bar dataKey="top100" name="Top-100 median" fill={NEUTRAL} radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="state" name={`${state} ranked median`} fill={SERIES[1]} radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="entry" name={`Rank ${rank100?.rank} (entry)`} fill={SERIES[2]} radius={[4, 4, 0, 0]} maxBarSize={26} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Card>
    </div>
  );
}
