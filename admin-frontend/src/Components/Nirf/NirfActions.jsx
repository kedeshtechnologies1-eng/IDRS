import React, { useState } from "react";
import { AlertTriangle, CheckCircle2, Circle, Clock, Pencil, Trash2, Plus } from "lucide-react";
import { Card, Empty, Button, Select } from "./ui";
import { createAction, updateAction, deleteAction, errMsg } from "../../api/nirfApi";
import { PARAMS } from "./nirfUtils";

const PARAM_OPTIONS = [...PARAMS.map((p) => ({ value: p.short, label: `${p.short}: ${p.label}` })), { value: "DATA", label: "DATA: data collection & submission" }];
const blank = { parameter: "GO", title: "", details: "", owner: "", dueDate: "", status: "Open", targetYear: "", evidenceUrl: "" };

const statusView = (a) => {
  if (a.status === "Done") return { icon: <CheckCircle2 size={16} />, text: "Done", cls: "text-green-700" };
  if (a.dueDate && new Date(a.dueDate) < new Date()) return { icon: <AlertTriangle size={16} />, text: "Overdue", cls: "text-red-700" };
  if (a.status === "In progress") return { icon: <Clock size={16} />, text: "In progress", cls: "text-amber-700" };
  return { icon: <Circle size={16} />, text: "Open", cls: "text-gray-600" };
};

export default function NirfActions({ actions, setActions }) {
  const [form, setForm] = useState(null);
  const [filter, setFilter] = useState("open");
  const [param, setParam] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const shown = actions
    .filter((a) => (filter === "open" ? a.status !== "Done" : filter === "overdue" ? a.status !== "Done" && a.dueDate && new Date(a.dueDate) < new Date() : true))
    .filter((a) => !param || a.parameter === param)
    .sort((a, b) => (a.status === "Done") - (b.status === "Done") || new Date(a.dueDate || 8.64e15) - new Date(b.dueDate || 8.64e15));

  const save = async (e) => {
    e.preventDefault();
    setSaving(true); setError("");
    try {
      const payload = { ...form, dueDate: form.dueDate || null };
      if (form._id) {
        const a = await updateAction(form._id, payload);
        setActions(actions.map((x) => (x._id === a._id ? a : x)));
      } else {
        const a = await createAction(payload);
        setActions([...actions, a]);
      }
      setForm(null);
    } catch (err) { setError(errMsg(err)); } finally { setSaving(false); }
  };

  const quickStatus = async (a, status) => {
    try {
      const u = await updateAction(a._id, { ...a, status });
      setActions(actions.map((x) => (x._id === u._id ? u : x)));
    } catch (err) { setError(errMsg(err)); }
  };

  const remove = async (a) => {
    if (!window.confirm(`Delete the task "${a.title}"?`)) return;
    try { await deleteAction(a._id); setActions(actions.filter((x) => x._id !== a._id)); } catch (err) { setError(errMsg(err)); }
  };

  const counts = PARAM_OPTIONS.map((p) => ({ ...p, open: actions.filter((a) => a.parameter === p.value && a.status !== "Done").length }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
        {counts.map((c) => (
          <button key={c.value} onClick={() => setParam(param === c.value ? "" : c.value)}
            className={`text-left bg-white rounded-lg border p-3 ${param === c.value ? "border-blue-500 ring-1 ring-blue-500" : "border-gray-200"}`}>
            <div className="text-xs font-semibold text-gray-500">{c.value}</div>
            <div className="text-xl font-semibold text-gray-900 tabular-nums">{c.open}</div>
            <div className="text-xs text-gray-500">open</div>
          </button>
        ))}
      </div>

      <Card
        title="Action plan"
        hint="Every gap gets an owner, a due date and proof when it is done"
        right={<Button onClick={() => setForm({ ...blank })} className="inline-flex items-center gap-1"><Plus size={14} /> Add task</Button>}
      >
        <div className="flex gap-3 mb-4">
          <Select value={filter} onChange={setFilter} options={[{ value: "open", label: "Open tasks" }, { value: "overdue", label: "Overdue only" }, { value: "all", label: "All tasks" }]} />
          {param && <Button variant="secondary" onClick={() => setParam("")}>Clear {param} filter</Button>}
        </div>
        {error && <div className="mb-3 text-sm text-red-700">{error}</div>}

        {form && (
          <form onSubmit={save} className="mb-5 grid grid-cols-1 md:grid-cols-6 gap-3 bg-gray-50 border border-gray-200 rounded-lg p-4">
            <label className="md:col-span-4 text-sm text-gray-700">Task
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="md:col-span-2 text-sm text-gray-700">Parameter
              <select value={form.parameter} onChange={(e) => setForm({ ...form, parameter: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 bg-white">
                {PARAM_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </select>
            </label>
            <label className="md:col-span-2 text-sm text-gray-700">Owner (office or person)
              <input value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="text-sm text-gray-700">Due date
              <input type="date" value={form.dueDate ? String(form.dueDate).slice(0, 10) : ""} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="text-sm text-gray-700">Status
              <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5 bg-white">
                {["Open", "In progress", "Done"].map((s) => <option key={s}>{s}</option>)}
              </select>
            </label>
            <label className="text-sm text-gray-700">For NIRF year
              <input type="number" value={form.targetYear ?? ""} onChange={(e) => setForm({ ...form, targetYear: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="text-sm text-gray-700">Evidence link
              <input value={form.evidenceUrl} onChange={(e) => setForm({ ...form, evidenceUrl: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <label className="md:col-span-6 text-sm text-gray-700">Details
              <textarea rows={2} value={form.details} onChange={(e) => setForm({ ...form, details: e.target.value })} className="mt-1 w-full border border-gray-300 rounded-md px-2 py-1.5" />
            </label>
            <div className="md:col-span-6 flex gap-2">
              <Button type="submit" disabled={saving}>{saving ? "Saving…" : form._id ? "Save changes" : "Add task"}</Button>
              <Button type="button" variant="secondary" onClick={() => setForm(null)}>Cancel</Button>
            </div>
          </form>
        )}

        {shown.length === 0 ? <Empty>No tasks here.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-gray-500 border-b"><th className="py-2 pr-3">Status</th><th className="pr-3">Param</th><th className="pr-3">Task</th><th className="pr-3">Owner</th><th className="pr-3">Due</th><th className="pr-3">Evidence</th><th></th></tr></thead>
              <tbody>
                {shown.map((a) => {
                  const s = statusView(a);
                  return (
                    <tr key={a._id} className="border-b last:border-0 align-top">
                      <td className={`py-2 pr-3 whitespace-nowrap ${s.cls}`}><span className="inline-flex items-center gap-1">{s.icon}{s.text}</span></td>
                      <td className="py-2 pr-3 font-semibold text-gray-700">{a.parameter}</td>
                      <td className="py-2 pr-3"><div className="text-gray-900">{a.title}</div>{a.details && <div className="text-xs text-gray-500">{a.details}</div>}</td>
                      <td className="py-2 pr-3 text-gray-700">{a.owner || "—"}</td>
                      <td className="py-2 pr-3 text-gray-700 whitespace-nowrap">{a.dueDate ? new Date(a.dueDate).toLocaleDateString() : "—"}</td>
                      <td className="py-2 pr-3">{a.evidenceUrl ? <a href={a.evidenceUrl} target="_blank" rel="noreferrer" className="text-blue-700 hover:underline">Open</a> : "—"}</td>
                      <td className="py-2 whitespace-nowrap text-right">
                        {a.status !== "Done" && <Button variant="secondary" className="mr-2" onClick={() => quickStatus(a, "Done")}>Mark done</Button>}
                        <button aria-label="Edit task" onClick={() => setForm({ ...a })} className="p-1 text-gray-500 hover:text-gray-900"><Pencil size={15} /></button>
                        <button aria-label="Delete task" onClick={() => remove(a)} className="p-1 text-gray-500 hover:text-red-700"><Trash2 size={15} /></button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
