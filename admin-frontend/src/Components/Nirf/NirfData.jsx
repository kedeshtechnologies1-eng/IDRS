import React, { useMemo, useState } from "react";
import { Upload, Download, Pencil, Trash2, Plus, ExternalLink } from "lucide-react";
import { Card, Empty, Button } from "./ui";
import { importRecords, createRecord, updateRecord, deleteRecord, setHome, errMsg } from "../../api/nirfApi";
import { csvToObjects, downloadCsv, TEMPLATE_HEADER, rankLabel, fmt, shortName } from "./nirfUtils";

const FIELDS = [
  { k: "name", label: "Institution name", required: true, span: 3 },
  { k: "instituteId", label: "NIRF institute ID", span: 1 },
  { k: "city", label: "City" }, { k: "state", label: "State" },
  { k: "type", label: "Type", options: ["IIT", "NIT", "IIIT", "Central", "State", "Private", "Deemed", "University", "Other"] },
  { k: "rank", label: "Exact rank", num: true }, { k: "band", label: "Rank band (e.g. 201-300)" },
  { k: "score", label: "Score", num: true }, { k: "tlr", label: "TLR", num: true }, { k: "rpc", label: "RPC", num: true },
  { k: "go", label: "GO", num: true }, { k: "oi", label: "OI", num: true }, { k: "pr", label: "Perception", num: true },
];
const OUTCOMES = [
  { k: "graduatingYear", label: "Graduating class (e.g. 2023-24)" }, { k: "graduatedOnTime", label: "Graduated on time", num: true },
  { k: "placed", label: "Students placed", num: true }, { k: "placedPct", label: "Placed % (only if no counts)", num: true },
  { k: "medianSalaryLakh", label: "Median salary (₹ lakh)", num: true }, { k: "higherStudies", label: "Higher studies", num: true },
  { k: "totalStudents", label: "Total students", num: true }, { k: "faculty", label: "Faculty", num: true },
  { k: "phdFaculty", label: "PhD faculty", num: true }, { k: "phdStudents", label: "PhD students", num: true },
  { k: "sponsoredProjects", label: "Sponsored projects", num: true }, { k: "researchFundingCr", label: "Research funding (₹ crore)", num: true },
  { k: "patentsGranted", label: "Patents granted", num: true },
];

const toForm = (r, year, category) => {
  const f = { year: r?.year ?? year, category: r?.category ?? category, sourceUrl: r?.sourceUrl ?? "", source: r?.source ?? "", notes: r?.notes ?? "", verified: !!r?.verified };
  FIELDS.forEach(({ k }) => { f[k] = r?.[k] ?? ""; });
  OUTCOMES.forEach(({ k }) => { f[k] = r?.outcomes?.[k] ?? ""; });
  if (r?._id) f._id = r._id;
  return f;
};

export default function NirfData({ records, byYear, year, homeKey, reload, category }) {
  const [csv, setCsv] = useState(null);
  const [importYear, setImportYear] = useState(year || new Date().getFullYear());
  const [source, setSource] = useState("NIRF official ranking table");
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState(null);
  const [search, setSearch] = useState("");

  const institutions = useMemo(() => {
    const m = new Map();
    [...records].sort((a, b) => b.year - a.year).forEach((r) => { if (!m.has(r.key)) m.set(r.key, r); });
    return [...m.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [records]);

  const onFile = async (file) => {
    setMsg(null);
    if (!file) return setCsv(null);
    if (!/\.csv$/i.test(file.name)) return setMsg({ err: true, text: "Please choose a .csv file. In Excel use File → Save As → CSV UTF-8." });
    const parsed = csvToObjects(await file.text());
    if (!parsed.fields.includes("name")) return setMsg({ err: true, text: "No Name column found. Download the template to see the expected columns." });
    setCsv({ ...parsed, file: file.name });
  };

  const doImport = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await importRecords({ year: Number(importYear), category, source, rows: csv.data });
      setMsg({ text: `Imported ${csv.file}: ${r.inserted} new, ${r.updated} updated${r.skipped.length ? `, ${r.skipped.length} skipped (rows ${r.skipped.slice(0, 10).map((s) => s.row).join(", ")})` : ""}.` });
      setCsv(null);
      await reload();
    } catch (e) { setMsg({ err: true, text: errMsg(e) }); } finally { setBusy(false); }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const { _id, ...data } = form;
      if (_id) await updateRecord(_id, data); else await createRecord(data);
      setForm(null);
      setMsg({ text: "Saved." });
      await reload();
    } catch (err) { setMsg({ err: true, text: errMsg(err) }); } finally { setBusy(false); }
  };

  const remove = async (r) => {
    if (!window.confirm(`Delete the ${r.year} record for ${r.name}?`)) return;
    try { await deleteRecord(r._id); await reload(); } catch (err) { setMsg({ err: true, text: errMsg(err) }); }
  };

  const list = byYear.filter((r) => !search || r.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="space-y-5">
      {msg && <div className={`rounded-md px-4 py-3 text-sm border ${msg.err ? "bg-red-50 border-red-200 text-red-800" : "bg-green-50 border-green-200 text-green-800"}`}>{msg.text}</div>}

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <Card title="Your institution" hint="Used for the overview, highlights and the simulator">
          <select
            value={homeKey || ""}
            onChange={async (e) => { await setHome(e.target.value); await reload(); }}
            className="w-full border border-gray-300 rounded-md px-2 py-1.5 bg-white text-sm"
          >
            <option value="" disabled>Choose…</option>
            {institutions.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}
          </select>
        </Card>

        <Card title="Import a CSV" hint="Adds new rows and updates existing ones (matched by NIRF ID, else name). Empty cells never erase data." className="xl:col-span-2">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm text-gray-700">Ranking year
              <input type="number" value={importYear} onChange={(e) => setImportYear(e.target.value)} className="mt-1 block w-24 border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="text-sm text-gray-700 flex-1 min-w-[200px]">Source label
              <input value={source} onChange={(e) => setSource(e.target.value)} className="mt-1 block w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-sm font-medium bg-white border border-gray-300 hover:bg-gray-50 cursor-pointer">
              <Upload size={14} /> Choose CSV
              <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { onFile(e.target.files[0]); e.target.value = ""; }} />
            </label>
            <Button variant="secondary" className="inline-flex items-center gap-1" onClick={() => downloadCsv("nirf-template.csv", TEMPLATE_HEADER, [])}>
              <Download size={14} /> Template
            </Button>
          </div>
          {csv && (
            <div className="mt-4 text-sm">
              <p className="text-gray-700"><b>{csv.file}</b>: {csv.data.length} rows. Columns found: {csv.fields.join(", ")}.</p>
              {csv.unknown.length > 0 && <p className="text-amber-800 mt-1">Ignored columns: {csv.unknown.join(", ")}</p>}
              <div className="overflow-x-auto mt-2 border rounded-md">
                <table className="text-xs w-full">
                  <thead className="bg-gray-50"><tr>{csv.fields.slice(0, 10).map((f) => <th key={f} className="px-2 py-1 text-left font-medium text-gray-600">{f}</th>)}</tr></thead>
                  <tbody>{csv.data.slice(0, 5).map((r, i) => <tr key={i} className="border-t">{csv.fields.slice(0, 10).map((f) => <td key={f} className="px-2 py-1 text-gray-800">{r[f]}</td>)}</tr>)}</tbody>
                </table>
              </div>
              <div className="mt-3 flex gap-2">
                <Button onClick={doImport} disabled={busy}>{busy ? "Importing…" : `Import ${csv.data.length} rows into ${importYear}`}</Button>
                <Button variant="secondary" onClick={() => setCsv(null)}>Cancel</Button>
              </div>
            </div>
          )}
          <details className="mt-4 text-sm text-gray-600">
            <summary className="cursor-pointer text-gray-800">Where to get the official data</summary>
            <ul className="list-disc ml-5 mt-2 space-y-1">
              <li>Ranking table with parameter scores (top 100) and rank bands: <a className="text-blue-700 hover:underline inline-flex items-center gap-0.5" href={`https://www.nirfindia.org/Rankings/${importYear}/EngineeringRanking.html`} target="_blank" rel="noreferrer">nirfindia.org {importYear} Engineering <ExternalLink size={12} /></a>. Copy the table into Excel, match the template's column names, save as CSV.</li>
              <li>Placement, salary, faculty and research figures: each institution's "data submitted" PDF (the PDF icon next to its name on the ranking page).</li>
              <li>Parameter scores for an institution in a rank band are not published; use NIRF's feedback to the institution.</li>
            </ul>
          </details>
        </Card>
      </div>

      <Card
        title={`Records for ${year}`}
        hint={`${byYear.length} institutions`}
        right={<Button onClick={() => setForm(toForm(null, year, category))} className="inline-flex items-center gap-1"><Plus size={14} /> Add record</Button>}
      >
        {form && (
          <form onSubmit={save} className="mb-5 bg-gray-50 border border-gray-200 rounded-lg p-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <label className="text-sm text-gray-700">Ranking year
                <input type="number" required value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value })} disabled={!!form._id} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
              </label>
              {FIELDS.map((f) => (
                <label key={f.k} className={`text-sm text-gray-700 ${f.span === 3 ? "md:col-span-3 col-span-2" : ""}`}>{f.label}
                  {f.options ? (
                    <select value={form[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 bg-white">
                      <option value="">Auto</option>{f.options.map((o) => <option key={o}>{o}</option>)}
                    </select>
                  ) : (
                    <input required={f.required} type={f.num ? "number" : "text"} step="any" value={form[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
                  )}
                </label>
              ))}
            </div>
            <h4 className="text-sm font-semibold text-gray-800 mt-5 mb-2">Outcomes and resources (from the data-submitted PDF)</h4>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {OUTCOMES.map((f) => (
                <label key={f.k} className="text-sm text-gray-700">{f.label}
                  <input type={f.num ? "number" : "text"} step="any" value={form[f.k]} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
                </label>
              ))}
              <label className="text-sm text-gray-700 md:col-span-2">Source link
                <input value={form.sourceUrl} onChange={(e) => setForm({ ...form, sourceUrl: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
              </label>
              <label className="text-sm text-gray-700 md:col-span-2">Notes
                <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
              </label>
              <label className="text-sm text-gray-700 inline-flex items-center gap-2">
                <input type="checkbox" checked={form.verified} onChange={(e) => setForm({ ...form, verified: e.target.checked })} /> Checked against the official source
              </label>
            </div>
            <p className="text-xs text-gray-500 mt-3">Leave a field empty if the value is not available. Empty is shown as “—”, never as 0.</p>
            <div className="mt-3 flex gap-2">
              <Button type="submit" disabled={busy}>{busy ? "Saving…" : form._id ? "Save changes" : "Add record"}</Button>
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            </div>
          </form>
        )}

        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search institutions" className="mb-3 border border-gray-300 rounded-md px-3 py-1.5 text-sm w-64" />
        {list.length === 0 ? <Empty>No records for {year}.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500 border-b"><th className="py-2 pr-3">Institution</th><th className="pr-3">Rank / band</th><th className="pr-3 text-right">Score</th><th className="pr-3">Source</th><th className="pr-3">Checked</th><th></th></tr></thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r._id} className={`border-b last:border-0 ${r.key === homeKey ? "bg-blue-50" : ""}`}>
                    <td className="py-2 pr-3"><div className="text-gray-900">{shortName(r.name)}</div>{r.notes && <div className="text-xs text-amber-800">{r.notes}</div>}</td>
                    <td className="pr-3">{rankLabel(r)}</td>
                    <td className="pr-3 text-right tabular-nums">{fmt(r.score, 2)}</td>
                    <td className="pr-3 text-gray-600 text-xs max-w-[260px]">{r.sourceUrl ? <a href={r.sourceUrl} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">{r.source || "link"}</a> : r.source || "—"}</td>
                    <td className="pr-3">{r.verified ? <span className="text-green-700">Yes</span> : <span className="text-amber-700">Not yet</span>}</td>
                    <td className="text-right whitespace-nowrap">
                      <button aria-label="Edit record" onClick={() => setForm(toForm(r))} className="p-1 text-gray-500 hover:text-gray-900"><Pencil size={15} /></button>
                      <button aria-label="Delete record" onClick={() => remove(r)} className="p-1 text-gray-500 hover:text-red-700"><Trash2 size={15} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
