import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Trophy, LayoutDashboard, ListOrdered, GitCompare, Lightbulb, SlidersHorizontal, ClipboardList, Database, Sparkles } from "lucide-react";
import { getMeta, getRecords, getActions, errMsg } from "../api/nirfApi";
import NirfOverview from "../Components/Nirf/NirfOverview";
import NirfRankings from "../Components/Nirf/NirfRankings";
import NirfCompare from "../Components/Nirf/NirfCompare";
import NirfInsights from "../Components/Nirf/NirfInsights";
import NirfSimulator from "../Components/Nirf/NirfSimulator";
import NirfActions from "../Components/Nirf/NirfActions";
import NirfData from "../Components/Nirf/NirfData";
import NirfAdvisor from "../Components/Nirf/NirfAdvisor";
import { rankValue } from "../Components/Nirf/nirfUtils";

const TABS = [
  { id: "overview", label: "Overview", icon: <LayoutDashboard size={16} /> },
  { id: "advisor", label: "AI Advisor", icon: <Sparkles size={16} /> },
  { id: "rankings", label: "Rankings", icon: <ListOrdered size={16} /> },
  { id: "compare", label: "Compare", icon: <GitCompare size={16} /> },
  { id: "insights", label: "Insights", icon: <Lightbulb size={16} /> },
  { id: "simulator", label: "Simulator", icon: <SlidersHorizontal size={16} /> },
  { id: "actions", label: "Action plan", icon: <ClipboardList size={16} /> },
];

export default function Nirf() {
  const [tab, setTab] = useState("overview");
  const [category] = useState("Engineering");
  const [meta, setMeta] = useState(null);
  const [records, setRecords] = useState([]);
  const [actions, setActions] = useState([]);
  const [year, setYear] = useState(null);
  const [compareKeys, setCompareKeys] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setError("");
      const [m, recs, acts] = await Promise.all([getMeta(category), getRecords({ category }), getActions()]);
      setMeta(m);
      setRecords(recs);
      setActions(acts);
      setYear((y) => (y && m.years.includes(y) ? y : m.years[0] ?? null));
      setCompareKeys((keys) => {
        if (keys.length) return keys;
        const latest = recs.filter((r) => r.year === m.years[0]);
        const home = latest.find((r) => r.key === m.homeKey);
        const peers = latest
          .filter((r) => r.key !== m.homeKey && r.state === home?.state && r.score != null)
          .sort((a, b) => rankValue(a) - rankValue(b))
          .slice(0, 4);
        return [m.homeKey, ...peers.map((r) => r.key)].filter(Boolean);
      });
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, [category]);

  useEffect(() => { reload(); }, [reload]);

  const byYear = useMemo(() => records.filter((r) => r.year === year), [records, year]);
  const toggleCompare = (key) =>
    setCompareKeys((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : keys.length >= 6 ? keys : [...keys, key]));

  const ctx = {
    records, byYear, year, years: meta?.years || [], homeKey: meta?.homeKey, meta, actions, setActions, reload,
    compareKeys, setCompareKeys, toggleCompare, category, setTab,
  };

  return (
    <div className="max-w-[1440px] mx-auto -m-2">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow-sm">
            <Trophy size={22} />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-900 leading-tight">NIRF Engineering</h1>
            <p className="text-sm text-slate-500">{byYear.length} institutions · India Rankings {year ?? ""}</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1" role="tablist" aria-label="Ranking year">
            {(meta?.years || []).map((y) => (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`px-3 py-1 rounded-lg text-sm font-semibold ${y === year ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
              >
                {y}
              </button>
            ))}
          </div>
          <button
            onClick={() => setTab("data")}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-sm font-medium border ${tab === "data" ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"}`}
          >
            <Database size={15} /> Manage data
          </button>
        </div>
      </div>

      {/* Tabs */}
      {/* On narrower screens inactive tabs show only their icon (label on hover), so the menu fits on one line. */}
      <nav aria-label="NIRF sections" className="flex gap-1 mb-5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden bg-white rounded-xl border border-slate-200/80 p-1">
        {TABS.map(({ id, label, icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              onClick={() => setTab(id)}
              title={label}
              aria-label={label}
              aria-current={active ? "page" : undefined}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition ${active ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {icon}
              <span className={active ? "" : "hidden xl:inline"}>{label}</span>
            </button>
          );
        })}
      </nav>

      {error && <div className="mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm px-4 py-3">Could not load NIRF data: {error}</div>}
      {loading ? (
        <div className="grid grid-cols-4 gap-4 animate-pulse">{[0, 1, 2, 3].map((i) => <div key={i} className="h-24 bg-slate-200/70 rounded-2xl" />)}</div>
      ) : (
        <>
          {tab === "overview" && <NirfOverview {...ctx} />}
          {tab === "rankings" && <NirfRankings {...ctx} />}
          {tab === "compare" && <NirfCompare {...ctx} />}
          {tab === "insights" && <NirfInsights {...ctx} />}
          {tab === "simulator" && <NirfSimulator {...ctx} />}
          {tab === "actions" && <NirfActions {...ctx} />}
          {tab === "advisor" && <NirfAdvisor {...ctx} />}
          {tab === "data" && <NirfData {...ctx} />}
        </>
      )}
    </div>
  );
}
