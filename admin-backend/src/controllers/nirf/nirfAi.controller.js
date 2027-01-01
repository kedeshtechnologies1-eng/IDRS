// AI Advisor for NIRF (Groq or Gemini, see services/nirfAi/llm.js): gap analysis with action points, and a chatbot grounded on the same data.
const NirfSetting = require("../../models/nirf/NirfSetting");
const { buildContext } = require("../../services/nirfAi/context");
const { providerLabel, modelName, isConfigured, assertConfigured, wantsCompactContext, generateJson, startChatStream, friendlyError } = require("../../services/nirfAi/llm");

const GROUNDING_RULES = `Rules:
- Use only the numbers in CONTEXT. Never invent a figure, average or benchmark: for example, top-100 placement rates, salaries or faculty PhD shares are NOT in CONTEXT, so do not quote any. The only benchmarks available are NIRF's own norms in the methodology and the parameter scores in CONTEXT.
- A parameter score (out of 100) cannot be turned into a raw figure. Never write things like "GO score 62 means about 70% placed" or "RPC 29 means 3 papers per faculty". Compare scores only with scores, and KITSW's raw figures only with NIRF's norms (for example 1:15 faculty-student ratio, PhD faculty close to 95%). If you estimate, write "estimate" next to it and say what it is based on.
- Say where each figure comes from (for example "KITSW NIRF 2025 submission" or "NIRF 2025 official ranking").
- If the data needed is not in CONTEXT (publications, citations, perception, official scores for rank-band institutions), say so plainly and say what data would answer it.
- NIRF does not publish parameter scores for institutions ranked 101-300, so KITSW's own TLR/RPC/GO/OI/PR scores are unknown. Compare KITSW's submitted figures with the methodology and with ranked peers instead.
- Be specific to KITSW and practical: name the office that should act and when.`;

const SUGGESTION_SYSTEM = `You are an NIRF ranking analyst advising the leadership of the home institution in CONTEXT on how to move up in the NIRF Engineering ranking.\n${GROUNDING_RULES}`;

const SUGGESTION_TASK = `Find where the home institution is lacking in NIRF Engineering and what it must do about it.
- summary: 3-4 sentences on where it stands and the main reasons it is not in the top 100.
- target: a realistic goal for the next ranking cycle (for example "move to the 151-200 band").
- gaps: 6 to 10 gaps, ordered by likely effect on the overall score (parameter weight x size of the gap). For each:
  parameter (TLR, RPC, GO, OI, PR, or DATA for data-quality problems), subParameter (for example "FQE: faculty with PhD"),
  severity (high, medium, low), finding (1-2 sentences quoting the institution's figure),
  current (the institution's figure with its source, or "not available"), benchmark (what it is compared with, with source),
  actions: 2 to 4 concrete steps, each with title (short imperative), details (1-2 sentences), owner (office or role),
  timeline (for example "before the next DCS submission", "0-6 months", "1-2 years"), impact (what improves and why).
- strengths: 3 to 5 things the institution already does well by NIRF's measures, with figures.
- dataIssues: inconsistencies or errors in the submitted data that could hurt the ranking, with the exact figures.
- missingData: data the portal should collect to make this analysis sharper.
Do not repeat tasks already in the action plan; you may say a gap is already being worked on.`;

const SUGGESTION_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    target: { type: "string" },
    gaps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          parameter: { type: "string", enum: ["TLR", "RPC", "GO", "OI", "PR", "DATA"] },
          subParameter: { type: "string" },
          severity: { type: "string", enum: ["high", "medium", "low"] },
          finding: { type: "string" },
          current: { type: "string" },
          benchmark: { type: "string" },
          actions: {
            type: "array",
            items: {
              type: "object",
              properties: {
                title: { type: "string" },
                details: { type: "string" },
                owner: { type: "string" },
                timeline: { type: "string" },
                impact: { type: "string" },
              },
              required: ["title", "details", "owner", "timeline", "impact"],
            },
          },
        },
        required: ["parameter", "subParameter", "severity", "finding", "current", "benchmark", "actions"],
      },
    },
    strengths: { type: "array", items: { type: "string" } },
    dataIssues: { type: "array", items: { type: "string" } },
    missingData: { type: "array", items: { type: "string" } },
  },
  required: ["summary", "target", "gaps", "strengths", "dataIssues", "missingData"],
};

const CHAT_SYSTEM = `You are "NIRF Advisor", the assistant inside the IDRS admin portal of Kakatiya Institute of Technology & Science, Warangal (KITSW).
You answer questions about NIRF rankings: how the Engineering ranking is scored, where KITSW stands, how it compares with other institutions, and what KITSW should do to improve.
${GROUNDING_RULES}
- Keep answers short: at most about 200 words unless the user asks for detail. Direct answer first, then a few bullets.
- Use Markdown: bold, bullet lists, and small tables (at most 4 columns) only when comparing. Never use HTML tags such as <br>.
- Answer in the language the user writes in (for example Telugu or English).
- If asked about something unrelated to NIRF, rankings, accreditation or KITSW's academic data, say briefly that you only help with NIRF.
- Length: about 200 words or fewer unless the user asks for a detailed report. One small table at most. No HTML.`;

// Repeated after the (long) context, where models follow it best.
const CHAT_REMINDER = `REMEMBER: quote only figures that appear in CONTEXT, with their source. Do not invent averages, typical values or benchmarks, and do not convert parameter scores into placement %, salaries, paper counts or PhD shares. If a comparison figure is not in CONTEXT, say it is not available. Keep the answer to about 200 words unless the user asks for detail; at most one small table; no HTML.`;

const cacheKey = (homeKey) => `aiSuggestions:${homeKey}`;

exports.status = async (req, res) => {
  res.json({ success: true, configured: isConfigured(), provider: providerLabel(), model: modelName() });
};

// Last saved report, so opening the tab does not call the AI every time.
exports.getSuggestions = async (req, res) => {
  const home = await NirfSetting.findOne({ key: "home" }).lean();
  const saved = await NirfSetting.findOne({ key: cacheKey(home?.value || "kitsw") }).lean();
  res.json({ success: true, configured: isConfigured(), provider: providerLabel(), model: modelName(), report: saved?.value || null });
};

exports.generateSuggestions = async (req, res) => {
  assertConfigured();
  const compact = wantsCompactContext();
  const ctx = await buildContext({ compact });
  const brief = compact ? "\nKeep the whole answer short: 6 to 8 gaps, 2 to 3 actions per gap, one sentence per text field." : "";
  const result = await generateJson({
    system: SUGGESTION_SYSTEM,
    prompt: `CONTEXT\n${ctx.text}\n\nTASK\n${SUGGESTION_TASK}${brief}`,
    schema: SUGGESTION_SCHEMA,
  });
  if (!Array.isArray(result.gaps)) throw Object.assign(new Error("The AI answer was incomplete. Try again."), { status: 502 });
  const report = {
    ...result,
    generatedAt: new Date(),
    model: `${providerLabel()} ${modelName()}`,
    homeKey: ctx.homeKey,
    homeName: ctx.homeName,
    sources: ctx.sources,
  };
  await NirfSetting.findOneAndUpdate({ key: cacheKey(ctx.homeKey) }, { value: report }, { upsert: true });
  res.json({ success: true, report });
};

// Streams the answer as plain text. Body: { messages: [{ role: "user" | "assistant", content }] }
exports.chat = async (req, res) => {
  const raw = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const messages = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
  if (!messages.length || messages[messages.length - 1].role !== "user") {
    return res.status(400).json({ success: false, message: "Send at least one question." });
  }

  const ctx = isConfigured() ? await buildContext({ compact: wantsCompactContext() }) : { text: "" };
  const abort = new AbortController();
  const stream = await startChatStream({ system: `${CHAT_SYSTEM}\n\nCONTEXT\n${ctx.text}\n\n${CHAT_REMINDER}`, messages, signal: abort.signal });

  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
  let closed = false;
  res.on("close", () => { closed = true; abort.abort(); });
  try {
    for await (const t of stream) {
      if (closed) break;
      res.write(t);
    }
  } catch (e) {
    if (!closed) res.write(`\n\n_The answer stopped early: ${friendlyError(e).message}_`);
  }
  res.end();
};
