// One interface over the AI providers the NIRF Advisor can use. API keys live only in the backend .env.
//   Groq   (GROQ_API_KEY, optional GROQ_MODEL)   used when GROQ_API_KEY is set
//   Gemini (GEMINI_API_KEY, optional GEMINI_MODEL)
// AI_PROVIDER=groq|gemini forces one.
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const provider = () => {
  const p = (process.env.AI_PROVIDER || "").trim().toLowerCase();
  if (p === "groq" || p === "gemini") return p;
  return process.env.GROQ_API_KEY ? "groq" : "gemini";
};
const providerLabel = () => (provider() === "groq" ? "Groq" : "Google Gemini");
const keyVar = () => (provider() === "groq" ? "GROQ_API_KEY" : "GEMINI_API_KEY");
const modelName = () =>
  provider() === "groq" ? process.env.GROQ_MODEL || "openai/gpt-oss-120b" : process.env.GEMINI_MODEL || "gemini-flash-latest";
const isConfigured = () => Boolean(process.env[keyVar()]);
// Groq's free tier has low tokens-per-minute limits, so it gets a smaller context.
const wantsCompactContext = () => provider() === "groq";

function fail(message, status = 502) {
  const e = new Error(message);
  e.status = status;
  return e;
}

function assertConfigured() {
  if (!isConfigured()) throw fail(`AI is not set up yet: add ${keyVar()} to the .env file and restart the admin backend.`, 503);
}

// Turn provider failures into messages an admin can act on.
function friendlyError(err) {
  if (err?.friendly) return err;
  const status = Number(err?.status || err?.code) || 0;
  const msg = String(err?.message || "");
  const who = providerLabel();
  let e;
  if (status === 401 || (status === 400 && /api key/i.test(msg))) e = fail(`The ${who} API key was rejected. Check ${keyVar()} in .env.`);
  else if (status === 403 && /billing|free tier/i.test(msg)) e = fail(`${who} refused the request: this key's project has no free tier. Turn on billing for it, or use another key.`);
  else if (status === 403) e = fail(`The ${who} key is not allowed to use model "${modelName()}".`);
  else if (status === 404 || /model_not_found|does not exist/i.test(msg)) e = fail(`${who} model "${modelName()}" was not found. Set ${provider() === "groq" ? "GROQ_MODEL" : "GEMINI_MODEL"} in .env to a model your key can use.`);
  else if (status === 413 || /request too large|tokens per minute|TPM/i.test(msg)) e = fail(`The request is larger than your ${who} plan allows per minute. Wait a minute and try again, or pick a model with higher limits.`, 429);
  else if (status === 429) e = fail(`${who} rate limit reached. Wait a minute and try again.`, 429);
  else if (status >= 500) e = fail(`${who} is temporarily unavailable. Try again shortly.`);
  else e = fail(msg || `The ${who} request failed.`);
  e.friendly = true;
  return e;
}

// ---------- Groq (OpenAI-compatible) ----------
async function groqFetch(body, signal) {
  const res = await fetch(GROQ_URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: modelName(), ...body }),
    signal,
  });
  if (!res.ok) {
    const j = await res.json().catch(() => ({}));
    const e = new Error(j.error?.message || `Groq request failed (${res.status})`);
    e.status = res.status;
    throw e;
  }
  return res;
}
// gpt-oss models think before answering; keep that short for chat.
const groqReasoning = (effort) => (modelName().startsWith("openai/gpt-oss") ? { reasoning_effort: effort } : {});

async function* groqStream(res) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    const lines = buf.split("\n");
    buf = lines.pop();
    for (const line of lines) {
      const data = line.trim().replace(/^data:\s*/, "");
      if (!data || data === "[DONE]" || !line.trim().startsWith("data:")) continue;
      const j = JSON.parse(data);
      if (j.error) throw Object.assign(new Error(j.error.message), { status: 500 });
      const t = j.choices?.[0]?.delta?.content;
      if (t) yield t;
    }
  }
}

// ---------- Gemini ----------
let gemini = null;
function geminiClient() {
  if (!gemini) {
    const { GoogleGenAI } = require("@google/genai");
    gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return gemini;
}

// ---------- Public API ----------

// Returns the parsed JSON object the model produced.
async function generateJson({ system, prompt, schema }) {
  assertConfigured();
  let text;
  try {
    if (provider() === "groq") {
      const res = await groqFetch({
        messages: [
          { role: "system", content: `${system}\n\nReply with a single JSON object only. It must match this JSON Schema:\n${JSON.stringify(schema)}` },
          { role: "user", content: prompt },
        ],
        response_format: { type: "json_object" },
        temperature: 0.3,
        // Groq counts prompt + max answer against the per-minute token limit (8k on the free tier).
        max_completion_tokens: 3500,
        ...groqReasoning("low"),
      });
      text = (await res.json()).choices?.[0]?.message?.content;
    } else {
      const r = await geminiClient().models.generateContent({
        model: modelName(),
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        config: { systemInstruction: system, responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0.3 },
      });
      text = r.text;
    }
  } catch (e) {
    throw friendlyError(e);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw Object.assign(fail("The AI returned an answer that could not be read. Try again."), { friendly: true });
  }
}

// Starts a streamed chat answer. Resolves once the provider has accepted the request (so errors
// can still be sent as JSON), with an async iterator of text pieces.
// messages: [{ role: "user" | "assistant", content }]
async function startChatStream({ system, messages, signal }) {
  assertConfigured();
  try {
    if (provider() === "groq") {
      const res = await groqFetch(
        {
          messages: [{ role: "system", content: system }, ...messages.map((m) => ({ role: m.role, content: m.content }))],
          stream: true,
          temperature: 0.4,
          max_completion_tokens: 2500,
          ...groqReasoning("medium"),
        },
        signal
      );
      return groqStream(res);
    }
    const stream = await geminiClient().models.generateContentStream({
      model: modelName(),
      contents: messages.map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
      config: { systemInstruction: system, temperature: 0.4 },
    });
    return (async function* () { for await (const c of stream) if (c.text) yield c.text; })();
  } catch (e) {
    throw friendlyError(e);
  }
}

module.exports = { provider, providerLabel, modelName, isConfigured, assertConfigured, wantsCompactContext, generateJson, startChatStream, friendlyError };
