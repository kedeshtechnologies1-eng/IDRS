import React, { useEffect, useMemo, useRef, useState } from "react";
import { Sparkles, RefreshCw, AlertTriangle, CheckCircle2, Plus, Check, Send, Square, Bot, User, KeyRound, Database, ExternalLink, Target } from "lucide-react";
import { Card, Empty, Button, Chip, Kpi } from "./ui";
import Markdown from "./Markdown";
import { PARAMS, fmt, fmtInt, rankLabel } from "./nirfUtils";
import { getAiReport, generateAiReport, streamAiChat, createAction, errMsg } from "../../api/nirfApi";

const PARAM_LABEL = Object.fromEntries([...PARAMS.map((p) => [p.short, p.label]), ["DATA", "Data quality"]]);
const SEVERITY = {
  high: "bg-rose-50 text-rose-700 border-rose-200",
  medium: "bg-amber-50 text-amber-800 border-amber-200",
  low: "bg-slate-50 text-slate-600 border-slate-200",
};
const SUGGESTED = [
  "Why is KITSW not in the NIRF top 100?",
  "Which NIRF parameter should KITSW fix first, and why?",
  "Compare KITSW with the Telangana colleges ranked in the top 100.",
  "How can we raise our Graduation Outcomes (GO) score?",
  "What research targets would move KITSW into the 151-200 band?",
  "Which numbers in our NIRF submissions don't match between years?",
];

export default function NirfAdvisor({ records, homeKey, actions, setActions, setTab }) {
  const [report, setReport] = useState(null);
  const [configured, setConfigured] = useState(null);
  const [model, setModel] = useState("");
  const [provider, setProvider] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [param, setParam] = useState("");
  const [added, setAdded] = useState({});

  useEffect(() => {
    getAiReport()
      .then((d) => { setReport(d.report); setConfigured(d.configured); setModel(d.model); setProvider(d.provider); })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  }, []);

  const generate = async () => {
    setGenerating(true); setError("");
    try { setReport(await generateAiReport()); setAdded({}); } catch (e) { setError(errMsg(e)); } finally { setGenerating(false); }
  };

  const addToPlan = async (gap, a, id) => {
    try {
      const action = await createAction({
        parameter: gap.parameter,
        title: a.title,
        details: `${a.details}\n\nWhy: ${a.impact}\nTimeline: ${a.timeline}\n(Suggested by AI Advisor for ${gap.subParameter})`,
        owner: a.owner,
        status: "Open",
        targetYear: new Date().getFullYear() + 1,
      });
      setActions([...actions, action]);
      setAdded((s) => ({ ...s, [id]: true }));
    } catch (e) { setError(errMsg(e)); }
  };

  const home = useMemo(() => records.filter((r) => r.key === homeKey).sort((a, b) => b.year - a.year)[0], [records, homeKey]);
  const o = home?.outcomes || {};
  const gaps = (report?.gaps || []).filter((g) => !param || g.parameter === param);
  const paramsPresent = [...new Set((report?.gaps || []).map((g) => g.parameter))];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-2xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0"><Sparkles size={20} /></div>
          <div>
            <h2 className="text-lg font-semibold leading-tight">AI Advisor{home ? `: ${home.name}` : ""}</h2>
            <p className="text-sm text-blue-100 mt-0.5 max-w-2xl">
              Where the college is lacking in NIRF Engineering and what to do about it, from KITSW's own NIRF submissions, the official rankings and the NIRF method.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {report?.generatedAt && <span className="text-xs text-blue-100">Generated {new Date(report.generatedAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}</span>}
          <button
            onClick={generate}
            disabled={generating || configured === false}
            className="inline-flex items-center gap-2 bg-white text-indigo-700 font-semibold text-sm px-4 py-2 rounded-xl hover:bg-blue-50 disabled:opacity-60"
          >
            <RefreshCw size={15} className={generating ? "animate-spin" : ""} />
            {generating ? "Analysing… (up to a minute)" : report ? "Refresh analysis" : "Generate analysis"}
          </button>
        </div>
      </div>

      {configured === false && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm px-4 py-3 flex gap-3">
          <KeyRound size={18} className="shrink-0 mt-0.5" />
          <div>
            <b>AI is not set up yet.</b> Get an API key from Groq (console.groq.com/keys), put it in the project's <code>.env</code> as <code>GROQ_API_KEY=…</code>, and restart the admin backend. The key stays on the server.
          </div>
        </div>
      )}
      {error && <div className="rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm px-4 py-3">{error}</div>}

      {/* Facts from the submission, shown even without AI */}
      {home && (
        <div>
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">
            KITSW in NIRF {home.year}: {rankLabel(home)} · from its submitted data
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <Kpi label="Placed (UG)" value={o.placed && o.graduatedOnTime ? `${fmt((o.placed / o.graduatedOnTime) * 100, 0)}%` : "—"} foot={`${fmtInt(o.placed)} of ${fmtInt(o.graduatedOnTime)}, ${o.graduatingYear || ""}`} />
            <Kpi label="Median salary" value={o.medianSalaryLakh != null ? `₹${fmt(o.medianSalaryLakh)} L` : "—"} foot="UG, per year" />
            <Kpi label="Faculty with PhD" value={o.faculty && o.phdFaculty ? `${fmt((o.phdFaculty / o.faculty) * 100, 0)}%` : "—"} foot={o.faculty ? `${fmtInt(o.phdFaculty)} of ${fmtInt(o.faculty)}` : ""} />
            <Kpi label="Students per faculty" value={o.faculty && o.totalStudents ? fmt(o.totalStudents / o.faculty, 1) : "—"} foot="NIRF benchmark: 15" />
            <Kpi label="PhD students" value={fmtInt(o.phdStudents)} foot="full + part time" />
            <Kpi label="Research funding" value={o.researchFundingCr != null ? `₹${fmt(o.researchFundingCr, 2)} Cr` : "—"} foot={`${fmtInt(o.sponsoredProjects)} sponsored projects, 1 yr`} />
          </div>
        </div>
      )}

      {/* AI analysis */}
      {loading ? (
        <div className="h-40 bg-slate-200/60 rounded-2xl animate-pulse" />
      ) : !report ? (
        configured !== false && (
          <Empty>
            {generating ? "Reading the data and writing the analysis…" : "No analysis yet. Click Generate analysis to find where KITSW is lacking and get action points."}
          </Empty>
        )
      ) : (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
            <Card title="Where KITSW stands" className="xl:col-span-2">
              <p className="text-sm text-slate-700 leading-relaxed">{report.summary}</p>
              {report.target && (
                <div className="mt-3 flex items-start gap-2 text-sm bg-blue-50 text-blue-900 rounded-xl px-3 py-2">
                  <Target size={16} className="shrink-0 mt-0.5" /> <span><b>Next cycle target:</b> {report.target}</span>
                </div>
              )}
            </Card>
            <Card title="What is already working">
              <ul className="space-y-2">
                {report.strengths?.map((s, i) => (
                  <li key={i} className="flex gap-2 text-sm text-slate-700"><CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />{s}</li>
                ))}
              </ul>
            </Card>
          </div>

          <Card
            title="Where we are lacking, and what to do"
            hint="Ordered by likely effect on the overall NIRF score. Add any action to the Action plan tab to assign and track it."
            right={
              <div className="flex flex-wrap gap-1.5">
                <Chip active={!param} onClick={() => setParam("")}>All</Chip>
                {paramsPresent.map((p) => <Chip key={p} active={param === p} onClick={() => setParam(p)}>{p}</Chip>)}
              </div>
            }
          >
            <div className="space-y-4">
              {gaps.map((g, gi) => (
                <div key={gi} className="border border-slate-200 rounded-xl p-4">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-900 text-white text-[11px] font-bold" title={PARAM_LABEL[g.parameter]}>{g.parameter}</span>
                    <span className="font-semibold text-slate-900 text-sm">{g.subParameter}</span>
                    <span className={`ml-auto px-2 py-0.5 rounded-full border text-[11px] font-semibold capitalize ${SEVERITY[g.severity] || SEVERITY.low}`}>{g.severity} priority</span>
                  </div>
                  <p className="text-sm text-slate-700">{g.finding}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-3 text-xs">
                    <div className="bg-slate-50 rounded-lg px-3 py-2"><div className="font-semibold text-slate-500 mb-0.5">KITSW now</div><div className="text-slate-800">{g.current}</div></div>
                    <div className="bg-slate-50 rounded-lg px-3 py-2"><div className="font-semibold text-slate-500 mb-0.5">Compared with</div><div className="text-slate-800">{g.benchmark}</div></div>
                  </div>
                  <div className="mt-3 space-y-2">
                    {g.actions?.map((a, ai) => {
                      const id = `${report.generatedAt}-${gi}-${ai}`;
                      return (
                        <div key={ai} className="flex flex-wrap md:flex-nowrap items-start gap-3 rounded-lg border border-slate-100 px-3 py-2">
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-medium text-slate-900">{a.title}</div>
                            <div className="text-xs text-slate-600 mt-0.5">{a.details}</div>
                            <div className="text-xs text-slate-500 mt-1"><b>Owner:</b> {a.owner} · <b>When:</b> {a.timeline} · <b>Impact:</b> {a.impact}</div>
                          </div>
                          {added[id] ? (
                            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap"><Check size={14} /> Added</span>
                          ) : (
                            <Button variant="secondary" className="whitespace-nowrap inline-flex items-center gap-1 text-xs" onClick={() => addToPlan(g, a, id)}>
                              <Plus size={13} /> Action plan
                            </Button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
              {Object.keys(added).length > 0 && (
                <button className="text-sm text-blue-700 hover:underline" onClick={() => setTab("actions")}>Open the Action plan →</button>
              )}
            </div>
          </Card>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
            {report.dataIssues?.length > 0 && (
              <Card title="Data problems in our NIRF submissions">
                <ul className="space-y-2">
                  {report.dataIssues.map((s, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-700"><AlertTriangle size={16} className="text-amber-600 shrink-0 mt-0.5" />{s}</li>
                  ))}
                </ul>
              </Card>
            )}
            {report.missingData?.length > 0 && (
              <Card title="Data to collect for a sharper analysis">
                <ul className="space-y-2">
                  {report.missingData.map((s, i) => (
                    <li key={i} className="flex gap-2 text-sm text-slate-700"><Database size={16} className="text-slate-400 shrink-0 mt-0.5" />{s}</li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
          <p className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
            AI-generated by {report.model}; check figures before acting. Sources:
            {report.sources?.map((u) => (
              <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">{u.split("/").pop()} <ExternalLink size={11} /></a>
            ))}
            <span>and the NIRF rankings stored in this portal.</span>
          </p>
        </>
      )}

      <NirfChat disabled={configured === false} model={model} provider={provider} />
    </div>
  );
}

function NirfChat({ disabled, model, provider }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const send = async (text) => {
    const q = (text ?? input).trim();
    if (!q || busy) return;
    setInput(""); setError("");
    const history = [...messages, { role: "user", content: q }];
    setMessages([...history, { role: "assistant", content: "" }]);
    setBusy(true);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      await streamAiChat(history, (t) => setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = { role: "assistant", content: copy[copy.length - 1].content + t };
        return copy;
      }), ctrl.signal);
    } catch (e) {
      if (e.name !== "AbortError") {
        setError(e.message);
        setMessages((m) => (m[m.length - 1]?.content ? m : m.slice(0, -1)));
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  };

  return (
    <Card
      title={<span className="inline-flex items-center gap-2"><Bot size={18} className="text-indigo-600" /> Ask the NIRF Advisor</span>}
      hint="A chatbot grounded on KITSW's NIRF submissions, the official NIRF Engineering rankings stored in this portal, and the NIRF method. It says so when data is missing."
      right={messages.length > 0 && <Button variant="ghost" onClick={() => { abortRef.current?.abort(); setMessages([]); }}>New chat</Button>}
    >
      <div ref={listRef} className="max-h-[520px] overflow-y-auto space-y-4 pr-1">
        {messages.length === 0 && (
          <div>
            <p className="text-sm text-slate-500 mb-3">Ask anything about NIRF and KITSW's ranking, in English or Telugu. Try:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED.map((s) => (
                <button key={s} disabled={disabled} onClick={() => send(s)} className="text-left text-sm px-3 py-1.5 rounded-xl border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 disabled:opacity-50">{s}</button>
              ))}
            </div>
          </div>
        )}
        {messages.map((m, i) => (
          <div key={i} className={`flex gap-3 ${m.role === "user" ? "justify-end" : ""}`}>
            {m.role === "assistant" && <div className="w-8 h-8 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Bot size={16} /></div>}
            <div className={`rounded-2xl px-4 py-2.5 max-w-[85%] ${m.role === "user" ? "bg-blue-600 text-white text-sm whitespace-pre-wrap" : "bg-slate-50 border border-slate-100"}`}>
              {m.role === "user" ? m.content : m.content ? <Markdown text={m.content} /> : <span className="inline-flex gap-1 py-1">{[0, 1, 2].map((d) => <span key={d} className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${d * 120}ms` }} />)}</span>}
            </div>
            {m.role === "user" && <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center shrink-0"><User size={16} /></div>}
          </div>
        ))}
      </div>
      {error && <div className="mt-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm px-3 py-2">{error}</div>}
      <form onSubmit={(e) => { e.preventDefault(); send(); }} className="mt-4 flex gap-2 items-end">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
          rows={1}
          disabled={disabled}
          placeholder={disabled ? "Add GROQ_API_KEY to .env to use the chatbot" : "Ask about NIRF, e.g. How do we improve our RPC score?"}
          className="flex-1 resize-none border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
        />
        {busy ? (
          <Button type="button" variant="secondary" className="inline-flex items-center gap-1.5 h-[38px]" onClick={() => abortRef.current?.abort()}><Square size={14} /> Stop</Button>
        ) : (
          <Button type="submit" disabled={disabled || !input.trim()} className="inline-flex items-center gap-1.5 h-[38px] !bg-indigo-600 hover:!bg-indigo-700"><Send size={14} /> Send</Button>
        )}
      </form>
      {model && <p className="text-[11px] text-slate-400 mt-2">Answers by {provider || "AI"} ({model}). AI can make mistakes; check numbers against the official NIRF data.</p>}
    </Card>
  );
}
