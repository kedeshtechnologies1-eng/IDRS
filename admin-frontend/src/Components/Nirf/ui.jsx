import React from "react";
import { Info } from "lucide-react";
import { fmt } from "./nirfUtils";

export const Card = ({ title, hint, right, children, className = "", pad = "p-5" }) => (
  <section className={`bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(16,24,40,0.04)] ${pad} ${className}`}>
    {(title || right) && (
      <div className="flex items-center justify-between gap-3 mb-4">
        <h3 className="text-[15px] font-semibold text-slate-900 flex items-center gap-1.5">
          {title}
          {hint && (
            <span className="relative group inline-flex">
              <Info size={14} className="text-slate-400 cursor-help" />
              <span className="pointer-events-none absolute left-1/2 -translate-x-1/2 top-6 z-30 w-64 rounded-lg bg-slate-900 px-3 py-2 text-xs font-normal leading-relaxed text-white opacity-0 shadow-lg transition group-hover:opacity-100">
                {hint}
              </span>
            </span>
          )}
        </h3>
        {right}
      </div>
    )}
    {children}
  </section>
);

export const Kpi = ({ icon, label, value, delta, tone, foot }) => (
  <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex gap-3 items-start h-full">
    {icon && <div className="shrink-0 w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">{icon}</div>}
    <div className="min-w-0">
      <div className="text-xs font-medium text-slate-500">{label}</div>
      <div className="text-2xl font-bold text-slate-900 tabular-nums leading-tight mt-0.5">{value}</div>
      {delta && (
        <div className={`text-xs font-medium mt-1 ${tone === "good" ? "text-emerald-700" : tone === "bad" ? "text-rose-700" : "text-slate-500"}`}>{delta}</div>
      )}
      {foot && <div className="text-xs text-slate-400 mt-0.5">{foot}</div>}
    </div>
  </div>
);

export const Empty = ({ children }) => (
  <div className="text-sm text-slate-500 bg-slate-50 rounded-xl p-6 text-center">{children}</div>
);

export const Select = ({ label, value, onChange, options, className = "" }) => (
  <label className={`flex items-center gap-2 text-sm text-slate-600 ${className}`}>
    {label && <span className="whitespace-nowrap">{label}</span>}
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white text-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
    >
      {options.map((o) => (typeof o === "object" ? <option key={o.value} value={o.value}>{o.label}</option> : <option key={o} value={o}>{o}</option>))}
    </select>
  </label>
);

export const Button = ({ variant = "primary", className = "", ...props }) => {
  const v = {
    primary: "bg-blue-600 text-white hover:bg-blue-700",
    secondary: "bg-white text-slate-800 border border-slate-300 hover:bg-slate-50",
    ghost: "text-slate-600 hover:bg-slate-100",
    danger: "bg-white text-rose-700 border border-rose-300 hover:bg-rose-50",
  }[variant];
  return <button className={`px-3 py-1.5 rounded-lg text-sm font-medium disabled:opacity-50 ${v} ${className}`} {...props} />;
};

export const Chip = ({ active, children, ...props }) => (
  <button
    className={`px-3 py-1 rounded-full text-xs font-medium border transition ${active ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-300 hover:border-slate-400"}`}
    {...props}
  >
    {children}
  </button>
);

const TYPE_STYLE = {
  IIT: "bg-indigo-50 text-indigo-700",
  NIT: "bg-sky-50 text-sky-700",
  IIIT: "bg-violet-50 text-violet-700",
  University: "bg-amber-50 text-amber-800",
  College: "bg-emerald-50 text-emerald-700",
  Institute: "bg-slate-100 text-slate-700",
};
export const TypeBadge = ({ type }) => (
  <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${TYPE_STYLE[type] || TYPE_STYLE.Institute}`}>{type}</span>
);

export const RankPill = ({ r, home }) => {
  const label = r?.rank ? `#${r.rank}` : r?.band || "—";
  return (
    <span className={`inline-flex justify-center min-w-[64px] px-2 py-0.5 rounded-lg text-xs font-bold tabular-nums ${home ? "bg-blue-600 text-white" : r?.rank ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-700"}`}>
      {label}
    </span>
  );
};

// Tooltip for recharts: text in text colours, a swatch carries identity.
export const ChartTooltip = ({ active, payload, label, digits = 1, suffix = "" }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-white border border-slate-200 rounded-lg shadow-lg px-3 py-2 text-xs">
      {label !== undefined && <div className="font-semibold text-slate-900 mb-1">{label}</div>}
      {payload.filter((p) => p.value != null).map((p) => (
        <div key={p.dataKey + p.name} className="flex items-center gap-2 text-slate-700">
          <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: p.color || p.payload?.fill }} />
          <span className="truncate max-w-[220px]">{p.name}</span>
          <span className="ml-auto pl-3 font-semibold text-slate-900 tabular-nums">{fmt(p.value, digits)}{suffix}</span>
        </div>
      ))}
    </div>
  );
};

export const Legend = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 mb-3">
    {items.map((it) => (
      <span key={it.name} className="inline-flex items-center gap-1.5">
        <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: it.color }} />
        {it.name}
      </span>
    ))}
  </div>
);

export const axis = { tick: { fontSize: 12, fill: "#64748b" }, axisLine: false, tickLine: false };
export const grid = { vertical: false, stroke: "#eef2f6" };
