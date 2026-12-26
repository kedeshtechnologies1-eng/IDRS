import React, { useMemo, useState } from "react";
import { Download, ExternalLink, ChevronUp, ChevronDown, Search, GitCompare } from "lucide-react";
import { Card, Empty, Select, Button, Chip, TypeBadge, RankPill } from "./ui";
import { fmt, rankValue, officialPdf, downloadCsv, TEMPLATE_HEADER, recordToRow, SERIES } from "./nirfUtils";

const RANGES = [["all", "All"], ["1-10", "Top 10"], ["1-50", "Top 50"], ["1-100", "Top 100"], ["101-150", "101-150"], ["151-200", "151-200"], ["201-300", "201-300"]];
const TYPES = ["IIT", "NIT", "IIIT", "University", "College", "Institute"];
const PARAM_COLS = ["tlr", "rpc", "go", "oi", "pr"];
const PAGE = 25;

// Cell shade for a 0-100 parameter: one hue, light -> dark (sequential).
const shade = (v) => (v == null ? "transparent" : `rgba(37,125,224,${0.06 + (v / 100) * 0.38})`);

export default function NirfRankings({ byYear, year, homeKey, compareKeys, toggleCompare, setTab, category }) {
  const [search, setSearch] = useState("");
  const [state, setState] = useState("");
  const [types, setTypes] = useState([]);
  const [range, setRange] = useState("all");
  const [sort, setSort] = useState({ key: "rank", dir: 1 });
  const [page, setPage] = useState(0);

  const states = useMemo(() => [...new Set(byYear.map((r) => r.state).filter(Boolean))].sort(), [byYear]);
  const get = (r, k) => (k === "rank" ? rankValue(r) : k === "name" ? r.name : r[k]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const [lo, hi] = range === "all" ? [0, Infinity] : range.split("-").map(Number);
    return byYear
      .filter((r) => !q || r.name.toLowerCase().includes(q) || r.city?.toLowerCase().includes(q))
      .filter((r) => !state || r.state === state)
      .filter((r) => !types.length || types.includes(r.type))
      .filter((r) => { const v = rankValue(r); return v >= lo && v <= hi; })
      .sort((a, b) => {
        const x = get(a, sort.key), y = get(b, sort.key);
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        return (typeof x === "string" ? x.localeCompare(y) : x - y) * sort.dir || a.name.localeCompare(b.name);
      });
  }, [byYear, search, state, types, range, sort]);

  const pages = Math.max(1, Math.ceil(rows.length / PAGE));
  const shown = rows.slice(page * PAGE, page * PAGE + PAGE);
  const reset = (fn) => (v) => { fn(v); setPage(0); };
  const sortBy = (key) => { setSort((s) => ({ key, dir: s.key === key ? -s.dir : key === "rank" || key === "name" ? 1 : -1 })); setPage(0); };
  const toggleType = (t) => { setTypes((ts) => (ts.includes(t) ? ts.filter((x) => x !== t) : [...ts, t])); setPage(0); };

  const Th = ({ k, children, right }) => (
    <th className={`px-3 py-2.5 font-semibold text-slate-500 text-xs uppercase tracking-wide whitespace-nowrap ${right ? "text-right" : "text-left"}`}>
      <button onClick={() => sortBy(k)} className={`inline-flex items-center gap-0.5 hover:text-slate-900 ${sort.key === k ? "text-slate-900" : ""}`}>
        {children}
        {sort.key === k && (sort.dir === 1 ? <ChevronUp size={13} /> : <ChevronDown size={13} />)}
      </button>
    </th>
  );

  return (
    <Card pad="p-0">
      {/* Filters */}
      <div className="p-4 border-b border-slate-100 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search size={15} className="absolute left-2.5 top-2.5 text-slate-400" />
            <input
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              placeholder="Search institution or city"
              className="pl-8 pr-3 py-1.5 border border-slate-300 rounded-lg text-sm w-72 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <Select value={state} onChange={reset(setState)} options={[{ value: "", label: "All states" }, ...states.map((s) => ({ value: s, label: s }))]} />
          <div className="ml-auto flex items-center gap-2">
            <span className="text-sm text-slate-500">{rows.length} institutions</span>
            <Button variant="secondary" onClick={() => downloadCsv(`nirf-${category}-${year}.csv`, TEMPLATE_HEADER, rows.map(recordToRow))} className="inline-flex items-center gap-1.5">
              <Download size={14} /> Export
            </Button>
            {compareKeys.length > 0 && (
              <Button onClick={() => setTab("compare")} className="inline-flex items-center gap-1.5"><GitCompare size={14} /> Compare ({compareKeys.length})</Button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {RANGES.map(([v, l]) => <Chip key={v} active={range === v} onClick={() => reset(setRange)(v)}>{l}</Chip>)}
          <span className="w-px h-5 bg-slate-200 mx-1" />
          {TYPES.map((t) => <Chip key={t} active={types.includes(t)} onClick={() => toggleType(t)}>{t}</Chip>)}
        </div>
      </div>

      {byYear.length === 0 ? <div className="p-5"><Empty>No rankings loaded for {year}.</Empty></div> : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50/80">
                <tr>
                  <th className="pl-4 pr-1 w-8" />
                  <Th k="rank">Rank</Th>
                  <Th k="name">Institution</Th>
                  <th className="px-3 py-2.5 text-left font-semibold text-slate-500 text-xs uppercase tracking-wide">Type</th>
                  <Th k="score">Score</Th>
                  {PARAM_COLS.map((k) => <Th key={k} k={k} right>{k === "pr" ? "PR" : k.toUpperCase()}</Th>)}
                  <th className="pr-4" />
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => {
                  const checked = compareKeys.includes(r.key);
                  const isHome = r.key === homeKey;
                  return (
                    <tr key={r._id} className={`border-t border-slate-100 ${isHome ? "bg-blue-50/70" : "hover:bg-slate-50"}`}>
                      <td className="pl-4 pr-1">
                        <input type="checkbox" className="accent-blue-600" aria-label={`Compare ${r.name}`} checked={checked} disabled={!checked && compareKeys.length >= 6} onChange={() => toggleCompare(r.key)} />
                      </td>
                      <td className="px-3 py-2.5"><RankPill r={r} home={isHome} /></td>
                      <td className="px-3 py-2.5 min-w-[280px]">
                        <div className={`font-medium leading-snug ${isHome ? "text-blue-900" : "text-slate-900"}`}>{r.name}</div>
                        <div className="text-xs text-slate-500">{[r.city, r.state].filter(Boolean).join(", ")}</div>
                      </td>
                      <td className="px-3"><TypeBadge type={r.type} /></td>
                      <td className="px-3 w-40">
                        {r.score == null ? <span className="text-xs text-slate-400">not published</span> : (
                          <div className="flex items-center gap-2">
                            <span className="font-bold tabular-nums text-slate-900 w-11">{fmt(r.score, 2)}</span>
                            <span className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden"><span className="block h-full rounded-full" style={{ width: `${r.score}%`, background: SERIES[0] }} /></span>
                          </div>
                        )}
                      </td>
                      {PARAM_COLS.map((k) => (
                        <td key={k} className="px-1.5 text-right">
                          <span className="inline-block min-w-[46px] px-1.5 py-1 rounded-md tabular-nums text-xs text-slate-800" style={{ background: shade(r[k]) }}>{r[k] == null ? "—" : fmt(r[k], 1)}</span>
                        </td>
                      ))}
                      <td className="pr-4 pl-2">
                        {officialPdf(r) && <a href={officialPdf(r)} target="_blank" rel="noreferrer" title="Official data" className="text-slate-400 hover:text-blue-700"><ExternalLink size={14} /></a>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 text-sm text-slate-600">
            <span>Page {page + 1} of {pages}</span>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="secondary" disabled={page >= pages - 1} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        </>
      )}
    </Card>
  );
}
