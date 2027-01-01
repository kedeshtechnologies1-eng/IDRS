import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Sparkles, RefreshCw, AlertTriangle, CheckCircle2, Plus, Check, Send, Square, Bot, KeyRound, Database,
  ExternalLink, Target, ChevronDown, ListChecks, MessageSquare, ShieldAlert, ArrowRight,
} from "lucide-react";
import Markdown from "./Markdown";
import { PARAMS, fmt, fmtInt, rankLabel } from "./nirfUtils";
import { getAiReport, generateAiReport, streamAiChat, createAction, errMsg } from "../../api/nirfApi";

const PARAM_LABEL = Object.fromEntries([...PARAMS.map((p) => [p.short, p.label]), ["DATA", "Data quality"]]);
const SEV = {
  high: { label: "High", dot: "bg-rose-500", pill: "bg-rose-50 text-rose-700" },
  medium: { label: "Medium", dot: "bg-amber-500", pill: "bg-amber-50 text-amber-800" },
  low: { label: "Low", dot: "bg-slate-400", pill: "bg-slate-100 text-slate-600" },
};
const SEV_ORDER = { high: 0, medium: 1, low: 2 };
const SUGGESTED = [
  "Which NIRF parameter should KITSW fix first, and why?",
  "Compare KITSW with the Telangana colleges in the top 100.",
  "How can we raise our Graduation Outcomes (GO) score?",
  "Which numbers in our NIRF submissions don't match between years?",
];

export default function NirfAdvisor({ records, homeKey, actions, setActions, setTab }) {
  const [view, setView] = useState("priorities");
  const [report, setReport] = useState(null);
  const [status, setStatus] = useState({ configured: null, model: "", provider: "" });
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getAiReport()
      .then((d) => { setReport(d.report); setStatus({ configured: d.configured, model: d.model, provider: d.provider }); })
      .catch((e) => setError(errMsg(e)))
      .finally(() => setLoading(false));
  }, []);

  const generate = async () => {
    setGenerating(true); setError("");
    try { setReport(await generateAiReport()); setView("priorities"); } catch (e) { setError(errMsg(e)); } finally { setGenerating(false); }
  };

  const home = useMemo(() => records.filter((r) => r.key === homeKey).sort((a, b) => b.year - a.year)[0], [records, homeKey]);
  const checks = (report?.dataIssues?.length || 0) + (report?.missingData?.length || 0);
  const notSetUp = status.configured === false;

  const VIEWS = [
    { id: "priorities", label: "Priorities", icon: <ListChecks size={15} />, count: report?.gaps?.length },
    { id: "chat", label: "Ask AI", icon: <MessageSquare size={15} /> },
    { id: "checks", label: "Data checks", icon: <ShieldAlert size={15} />, count: checks || undefined },
  ];

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Sparkles size={18} /></div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 leading-tight">AI Advisor</h2>
            <p className="text-xs text-slate-500 truncate">
              {home ? `KITSW · NIRF ${home.year}: ${rankLabel(home)}` : "KITSW"}
              {report?.generatedAt && ` · analysed ${new Date(report.generatedAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`}
            </p>
          </div>
        </div>
        <button
          onClick={generate}
          disabled={generating || notSetUp}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw size={14} className={generating ? "animate-spin" : ""} />
          {generating ? "Analysing…" : report ? "Refresh analysis" : "Run analysis"}
        </button>
      </div>

      {notSetUp && (
        <Notice tone="amber" icon={<KeyRound size={16} />}>
          <b>AI is not set up.</b> Add <code>GROQ_API_KEY</code> to the backend's <code>.env</code> (or the Render environment) and restart it.
        </Notice>
      )}
      {error && <Notice tone="rose" icon={<AlertTriangle size={16} />}>{error}</Notice>}

      {/* View switcher */}
      <div role="tablist" aria-label="AI Advisor sections" className="flex sm:inline-flex w-full sm:w-auto rounded-xl bg-slate-100 p-1">
        {VIEWS.map(({ id, label, icon, count }) => (
          <button
            key={id}
            role="tab"
            aria-selected={view === id}
            onClick={() => setView(id)}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition ${view === id ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800"}`}
          >
            {icon} {label}
            {count ? <span className={`ml-0.5 text-[11px] px-1.5 rounded-full ${view === id ? "bg-slate-100 text-slate-600" : "bg-slate-200 text-slate-500"}`}>{count}</span> : null}
          </button>
        ))}
      </div>

      {view === "priorities" && (
        <Priorities
          loading={loading} generating={generating} report={report} home={home} notSetUp={notSetUp}
          onGenerate={generate} actions={actions} setActions={setActions} setTab={setTab} setError={setError}
        />
      )}
      {view === "checks" && <Checks report={report} />}
      {/* Kept mounted so the conversation survives switching sections */}
      <div className={view === "chat" ? "" : "hidden"}>
        <NirfChat disabled={notSetUp} model={status.model} provider={status.provider} />
      </div>
    </div>
  );
}

const Notice = ({ tone, icon, children }) => (
  <div className={`flex gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm ${tone === "amber" ? "bg-amber-50 border-amber-200 text-amber-900" : "bg-rose-50 border-rose-200 text-rose-800"}`}>
    <span className="shrink-0 mt-0.5">{icon}</span><div>{children}</div>
  </div>
);

const Panel = ({ children, className = "" }) => (
  <section className={`bg-white rounded-2xl border border-slate-200/80 ${className}`}>{children}</section>
);

// ---------------- Priorities ----------------

function Priorities({ loading, generating, report, home, notSetUp, onGenerate, actions, setActions, setTab, setError }) {
  const [param, setParam] = useState("");
  const [open, setOpen] = useState(0);
  const gaps = useMemo(
    () => [...(report?.gaps || [])].sort((a, b) => (SEV_ORDER[a.severity] ?? 3) - (SEV_ORDER[b.severity] ?? 3)),
    [report]
  );
  const shown = gaps.filter((g) => !param || g.parameter === param);
  const params = [...new Set(gaps.map((g) => g.parameter))];
  const sevCounts = ["high", "medium", "low"].map((s) => [s, gaps.filter((g) => g.severity === s).length]).filter(([, n]) => n);

  if (loading) return <div className="h-48 rounded-2xl bg-slate-200/60 animate-pulse" />;

  return (
    <div className="space-y-4">
      <Facts home={home} />

      {!report ? (
        <Panel className="p-8 text-center">
          <Sparkles className="mx-auto text-indigo-500" size={28} />
          <h3 className="mt-3 font-semibold text-slate-900">{generating ? "Analysing KITSW's NIRF data…" : "Find where KITSW is lacking"}</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
            {generating ? "This can take up to a minute." : "The AI compares KITSW's NIRF submissions with the ranked colleges and the NIRF method, then suggests actions."}
          </p>
          {!generating && !notSetUp && (
            <button onClick={onGenerate} className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700">
              <Sparkles size={15} /> Run analysis
            </button>
          )}
        </Panel>
      ) : (
        <>
          <Panel className="p-4">
            <p className="text-sm text-slate-700 leading-relaxed">{report.summary}</p>
            {report.target && (
              <div className="mt-3 inline-flex items-start gap-1.5 text-sm text-indigo-900 bg-indigo-50 rounded-lg px-2.5 py-1.5">
                <Target size={15} className="shrink-0 mt-0.5" /> <span><b>Target:</b> {report.target}</span>
              </div>
            )}
          </Panel>

          <Panel>
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-3.5 pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Where we are lacking</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {sevCounts.map(([s, n]) => `${n} ${SEV[s].label.toLowerCase()}`).join(" · ")} priority · most important first
                </p>
              </div>
              <div className="flex flex-wrap gap-1">
                {["", ...params].map((p) => (
                  <button
                    key={p || "all"}
                    onClick={() => { setParam(p); setOpen(0); }}
                    title={p ? PARAM_LABEL[p] : "All parameters"}
                    className={`px-2.5 py-1 rounded-md text-xs font-semibold ${param === p ? "bg-slate-900 text-white" : "text-slate-500 hover:bg-slate-100"}`}
                  >
                    {p || "All"}
                  </button>
                ))}
              </div>
            </div>
            <ul className="divide-y divide-slate-100">
              {shown.map((g, i) => (
                <GapRow
                  key={`${g.parameter}-${g.subParameter}`}
                  gap={g} open={open === i} onToggle={() => setOpen(open === i ? -1 : i)}
                  actions={actions} setActions={setActions} setTab={setTab} setError={setError}
                />
              ))}
            </ul>
          </Panel>

          {report.strengths?.length > 0 && (
            <Collapsible title="What is already working" count={report.strengths.length} icon={<CheckCircle2 size={15} className="text-emerald-600" />}>
              <ul className="space-y-1.5">
                {report.strengths.map((s, i) => <li key={i} className="text-sm text-slate-700 pl-4 relative before:absolute before:left-0 before:top-2 before:w-1.5 before:h-1.5 before:rounded-full before:bg-emerald-400">{s}</li>)}
              </ul>
            </Collapsible>
          )}
          <p className="text-[11px] text-slate-400">AI-generated by {report.model}. Check figures before acting on them.</p>
        </>
      )}
    </div>
  );
}

function Facts({ home }) {
  if (!home) return null;
  const o = home.outcomes || {};
  const pct = (a, b) => (a != null && b ? `${fmt((a / b) * 100, 0)}%` : "—");
  const items = [
    ["Placed (UG)", pct(o.placed, o.graduatedOnTime), o.graduatingYear],
    ["Median salary", o.medianSalaryLakh != null ? `₹${fmt(o.medianSalaryLakh)} L` : "—", "UG"],
    ["Faculty with PhD", pct(o.phdFaculty, o.faculty), "NIRF expects ~95%"],
    ["Students / faculty", o.faculty && o.totalStudents ? fmt(o.totalStudents / o.faculty, 1) : "—", "norm 15"],
    ["PhD students", fmtInt(o.phdStudents), "full + part time"],
    ["Research funding", o.researchFundingCr != null ? `₹${fmt(o.researchFundingCr, 2)} Cr` : "—", "sponsored, 1 yr"],
  ];
  return (
    <Panel className="grid grid-cols-3 xl:grid-cols-6 gap-px bg-slate-100 overflow-hidden">
      {items.map(([label, value, foot]) => (
        <div key={label} className="bg-white px-3 py-2.5 min-w-0">
          <div className="text-[11px] font-medium text-slate-500 truncate">{label}</div>
          <div className="text-base sm:text-lg font-bold text-slate-900 tabular-nums leading-tight mt-0.5">{value}</div>
          <div className="text-[11px] text-slate-400 truncate">{foot}</div>
        </div>
      ))}
    </Panel>
  );
}

function GapRow({ gap, open, onToggle, actions, setActions, setTab, setError }) {
  const sev = SEV[gap.severity] || SEV.low;
  const [adding, setAdding] = useState("");
  const inPlan = (title) => actions.some((a) => a.title === title);

  const add = async (a) => {
    setAdding(a.title);
    try {
      const created = await createAction({
        parameter: gap.parameter,
        title: a.title,
        details: `${a.details}\n\nWhy: ${a.impact}\nTimeline: ${a.timeline}\n(Suggested by AI Advisor for ${gap.subParameter})`,
        owner: a.owner,
        status: "Open",
        targetYear: new Date().getFullYear() + 1,
      });
      setActions([...actions, created]);
    } catch (e) { setError(errMsg(e)); } finally { setAdding(""); }
  };

  return (
    <li>
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-slate-50/70">
        <span className={`w-2 h-2 rounded-full shrink-0 ${sev.dot}`} title={`${sev.label} priority`} />
        <span className="w-11 shrink-0 text-[11px] font-bold text-slate-500" title={PARAM_LABEL[gap.parameter]}>{gap.parameter}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-medium text-slate-900 truncate">{gap.subParameter}</span>
          {!open && <span className="block text-xs text-slate-500 truncate">{gap.current}</span>}
        </span>
        <span className={`hidden sm:inline text-[11px] font-semibold px-2 py-0.5 rounded-full ${sev.pill}`}>{sev.label}</span>
        <ChevronDown size={16} className={`text-slate-400 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div className="px-4 pb-4 sm:pl-[4.25rem] space-y-3">
          <p className="text-sm text-slate-700">{gap.finding}</p>
          <dl className="grid sm:grid-cols-2 gap-2 text-xs">
            <div className="rounded-lg bg-slate-50 px-3 py-2"><dt className="font-semibold text-slate-500">KITSW now</dt><dd className="text-slate-800 mt-0.5">{gap.current}</dd></div>
            <div className="rounded-lg bg-slate-50 px-3 py-2"><dt className="font-semibold text-slate-500">Compared with</dt><dd className="text-slate-800 mt-0.5">{gap.benchmark}</dd></div>
          </dl>
          <div>
            <div className="text-xs font-semibold text-slate-500 mb-1.5">What to do</div>
            <ol className="space-y-2">
              {gap.actions?.map((a, i) => (
                <li key={i} className="flex gap-3 items-start">
                  <span className="w-5 h-5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-900">{a.title}</div>
                    <div className="text-xs text-slate-600 mt-0.5">{a.details}</div>
                    <div className="text-[11px] text-slate-400 mt-1">{a.owner} · {a.timeline}</div>
                  </div>
                  {inPlan(a.title) ? (
                    <button onClick={() => setTab("actions")} className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-emerald-700 px-2 py-1 rounded-md hover:bg-emerald-50" title="Open the Action plan">
                      <Check size={13} /> In plan
                    </button>
                  ) : (
                    <button
                      onClick={() => add(a)}
                      disabled={adding === a.title}
                      className="shrink-0 inline-flex items-center gap-1 text-xs font-medium text-indigo-700 px-2 py-1 rounded-md border border-indigo-200 hover:bg-indigo-50 disabled:opacity-50"
                    >
                      <Plus size={13} /> Add to plan
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </li>
  );
}

function Collapsible({ title, count, icon, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Panel>
      <button onClick={() => setOpen(!open)} aria-expanded={open} className="w-full flex items-center gap-2 px-4 py-3 text-left">
        {icon}
        <span className="text-sm font-semibold text-slate-900 flex-1">{title}</span>
        {count != null && <span className="text-xs text-slate-400">{count}</span>}
        <ChevronDown size={16} className={`text-slate-400 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </Panel>
  );
}

// ---------------- Data checks ----------------

function Checks({ report }) {
  if (!report) return <Panel className="p-6 text-sm text-slate-500 text-center">Run the analysis to see data checks.</Panel>;
  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><AlertTriangle size={15} className="text-amber-600" /> Problems in our NIRF submissions</h3>
        <p className="text-xs text-slate-500 mt-0.5 mb-3">Numbers that don't match between years can cost marks. Fix these before the next submission.</p>
        {report.dataIssues?.length ? (
          <ul className="space-y-2">
            {report.dataIssues.map((s, i) => <li key={i} className="text-sm text-slate-700 rounded-lg bg-amber-50/60 px-3 py-2">{s}</li>)}
          </ul>
        ) : <p className="text-sm text-slate-500">None found.</p>}
      </Panel>
      {report.missingData?.length > 0 && (
        <Panel className="p-4">
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2"><Database size={15} className="text-slate-400" /> Data to collect</h3>
          <p className="text-xs text-slate-500 mt-0.5 mb-3">Adding these to the portal makes the analysis sharper.</p>
          <ul className="space-y-1.5">
            {report.missingData.map((s, i) => <li key={i} className="text-sm text-slate-700 flex gap-2"><ArrowRight size={14} className="text-slate-400 shrink-0 mt-1" />{s}</li>)}
          </ul>
        </Panel>
      )}
      <div className="text-xs text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
        <span>Sources:</span>
        {report.sources?.map((u) => (
          <a key={u} href={u} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-blue-600 hover:underline">{u.split("/").pop()} <ExternalLink size={11} /></a>
        ))}
        <span>and the NIRF rankings stored in this portal.</span>
      </div>
    </div>
  );
}

// ---------------- Chat ----------------

function NirfChat({ disabled, model, provider }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);
  const listRef = useRef(null);
  const inputRef = useRef(null);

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
      inputRef.current?.focus();
    }
  };

  return (
    <Panel className="flex flex-col h-[min(640px,calc(100vh-220px))] min-h-[420px]">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-slate-100">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-900"><Bot size={16} className="text-indigo-600" /> NIRF Advisor</div>
        {messages.length > 0 && (
          <button onClick={() => { abortRef.current?.abort(); setMessages([]); setError(""); }} className="text-xs font-medium text-slate-500 hover:text-slate-800 px-2 py-1 rounded-md hover:bg-slate-100">
            New chat
          </button>
        )}
      </div>

      <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center"><MessageSquare size={18} /></div>
            <p className="mt-3 text-sm font-medium text-slate-900">Ask anything about NIRF and KITSW</p>
            <p className="text-xs text-slate-500">Answers use KITSW's submissions and the official rankings. English or Telugu.</p>
            <div className="mt-4 grid sm:grid-cols-2 gap-2 max-w-xl w-full">
              {SUGGESTED.map((s) => (
                <button key={s} disabled={disabled} onClick={() => send(s)} className="text-left text-sm px-3 py-2 rounded-xl border border-slate-200 text-slate-700 hover:border-indigo-300 hover:bg-indigo-50/50 disabled:opacity-50">
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="flex justify-end">
                <div className="rounded-2xl rounded-br-md bg-indigo-600 text-white text-sm px-3.5 py-2 max-w-[80%] whitespace-pre-wrap">{m.content}</div>
              </div>
            ) : (
              <div key={i} className="flex gap-2.5">
                <div className="w-7 h-7 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0"><Bot size={14} /></div>
                <div className="min-w-0 flex-1 max-w-[92%]">
                  {m.content ? <Markdown text={m.content} /> : (
                    <span className="inline-flex gap-1 py-2">{[0, 1, 2].map((d) => <span key={d} className="w-1.5 h-1.5 rounded-full bg-slate-400 animate-bounce" style={{ animationDelay: `${d * 120}ms` }} />)}</span>
                  )}
                </div>
              </div>
            )
          )
        )}
      </div>

      <div className="border-t border-slate-100 p-3">
        {error && <div className="mb-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs px-3 py-2">{error}</div>}
        <form onSubmit={(e) => { e.preventDefault(); send(); }} className="flex gap-2 items-end">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            rows={1}
            disabled={disabled}
            aria-label="Your question"
            placeholder={disabled ? "AI is not set up" : "Ask about NIRF… (Enter to send)"}
            className="flex-1 resize-none max-h-32 border border-slate-300 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 disabled:bg-slate-50"
          />
          {busy ? (
            <button type="button" onClick={() => abortRef.current?.abort()} className="h-[38px] inline-flex items-center gap-1.5 px-3 rounded-xl border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50">
              <Square size={13} /> Stop
            </button>
          ) : (
            <button type="submit" disabled={disabled || !input.trim()} aria-label="Send" className="h-[38px] w-[38px] inline-flex items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-40">
              <Send size={15} />
            </button>
          )}
        </form>
        {model && <p className="text-[11px] text-slate-400 mt-1.5">{provider || "AI"} · {model}. AI can make mistakes; check numbers against official NIRF data.</p>}
      </div>
    </Panel>
  );
}
