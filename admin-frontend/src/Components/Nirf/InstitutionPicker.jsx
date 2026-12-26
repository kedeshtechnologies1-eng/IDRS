import React, { useMemo, useState } from "react";
import { X } from "lucide-react";
import { shortName } from "./nirfUtils";

// Chips for the selected institutions + a search box to add more (max 6).
export default function InstitutionPicker({ records, keys, setKeys, colorOf, homeKey, max = 6 }) {
  const [q, setQ] = useState("");
  const all = useMemo(() => {
    const m = new Map();
    [...records].sort((a, b) => b.year - a.year).forEach((r) => { if (!m.has(r.key)) m.set(r.key, r); });
    return [...m.values()];
  }, [records]);
  const nameOf = (k) => all.find((r) => r.key === k)?.name || k;
  const matches = q.trim()
    ? all.filter((r) => !keys.includes(r.key) && (r.name.toLowerCase().includes(q.toLowerCase()) || r.city?.toLowerCase().includes(q.toLowerCase()))).slice(0, 8)
    : [];

  return (
    <div className="flex flex-wrap items-center gap-2">
      {keys.map((k) => (
        <span key={k} className="inline-flex items-center gap-1.5 bg-gray-100 border border-gray-200 rounded-full pl-2 pr-1 py-0.5 text-sm text-gray-800">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: colorOf(k) }} />
          {shortName(nameOf(k))}{k === homeKey && <span className="text-xs text-blue-700">(you)</span>}
          <button aria-label={`Remove ${nameOf(k)}`} onClick={() => setKeys(keys.filter((x) => x !== k))} className="p-0.5 rounded-full hover:bg-gray-200"><X size={14} /></button>
        </span>
      ))}
      {keys.length < max && (
        <div className="relative">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Add institution…"
            className="border border-gray-300 rounded-md px-3 py-1 text-sm w-56 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
          {matches.length > 0 && (
            <ul className="absolute z-20 mt-1 w-80 bg-white border border-gray-200 rounded-md shadow-lg max-h-64 overflow-y-auto">
              {matches.map((r) => (
                <li key={r.key}>
                  <button className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50" onClick={() => { setKeys([...keys, r.key]); setQ(""); }}>
                    <div className="text-gray-900">{r.name}</div>
                    <div className="text-xs text-gray-500">{[r.city, r.state].filter(Boolean).join(", ")}</div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
