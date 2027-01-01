// AI Advisor for NIRF: gap analysis with action points, and a chatbot grounded on the same data.
const NirfSetting = require("../../models/nirf/NirfSetting");
const { buildContext } = require("../../services/nirfAi/context");
const { getClient, modelName, isConfigured, friendlyError } = require("../../services/nirfAi/gemini");

const GROUNDING_RULES = `Rules:
- Use only the numbers in CONTEXT. Never invent a figure. If you estimate, write "estimate" next to it and say what it is based on.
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
- Keep answers short and scannable: a direct answer first, then bullets. Use Markdown (bold, bullet lists, small tables when comparing).
- Answer in the language the user writes in (for example Telugu or English).
- If asked about something unrelated to NIRF, rankings, accreditation or KITSW's academic data, say briefly that you only help with NIRF.`;

const cacheKey = (homeKey) => `aiSuggestions:${homeKey}`;

exports.status = async (req, res) => {
  res.json({ success: true, configured: isConfigured(), model: modelName() });
};

// Last saved report, so opening the tab does not call the AI every time.
exports.getSuggestions = async (req, res) => {
  const home = await NirfSetting.findOne({ key: "home" }).lean();
  const saved = await NirfSetting.findOne({ key: cacheKey(home?.value || "kitsw") }).lean();
  res.json({ success: true, configured: isConfigured(), model: modelName(), report: saved?.value || null });
};

exports.generateSuggestions = async (req, res) => {
  const ai = getClient();
  const ctx = await buildContext();
  let response;
  try {
    response = await ai.models.generateContent({
      model: modelName(),
      contents: [{ role: "user", parts: [{ text: `CONTEXT\n${ctx.text}\n\nTASK\n${SUGGESTION_TASK}` }] }],
      config: {
        systemInstruction: SUGGESTION_SYSTEM,
        responseMimeType: "application/json",
        responseJsonSchema: SUGGESTION_SCHEMA,
        temperature: 0.3,
      },
    });
  } catch (e) {
    throw friendlyError(e);
  }
  let result;
  try {
    result = JSON.parse(response.text);
  } catch {
    const e = new Error("The AI returned an answer that could not be read. Try again.");
    e.status = 502;
    throw e;
  }
  const report = { ...result, generatedAt: new Date(), model: modelName(), homeKey: ctx.homeKey, homeName: ctx.homeName, sources: ctx.sources };
  await NirfSetting.findOneAndUpdate({ key: cacheKey(ctx.homeKey) }, { value: report }, { upsert: true });
  res.json({ success: true, report });
};

// Streams the answer as plain text. Body: { messages: [{ role: "user" | "assistant", content }] }
exports.chat = async (req, res) => {
  const raw = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const contents = raw
    .filter((m) => m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .slice(-20)
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content.slice(0, 4000) }] }));
  if (!contents.length || contents[contents.length - 1].role !== "user") {
    return res.status(400).json({ success: false, message: "Send at least one question." });
  }

  const ai = getClient();
  const ctx = await buildContext();
  let stream;
  try {
    stream = await ai.models.generateContentStream({
      model: modelName(),
      contents,
      config: { systemInstruction: `${CHAT_SYSTEM}\n\nCONTEXT\n${ctx.text}`, temperature: 0.4 },
    });
  } catch (e) {
    throw friendlyError(e);
  }

  res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache", "X-Accel-Buffering": "no" });
  let closed = false;
  res.on("close", () => { closed = true; });
  try {
    for await (const chunk of stream) {
      if (closed) break;
      const t = chunk.text;
      if (t) res.write(t);
    }
  } catch (e) {
    if (!closed) res.write(`\n\n_The answer stopped early: ${friendlyError(e).message}_`);
  }
  res.end();
};
