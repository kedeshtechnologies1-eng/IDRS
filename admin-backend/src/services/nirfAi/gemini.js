// Google Gemini client. The API key lives only in the backend .env.
const { GoogleGenAI } = require("@google/genai");

let client = null;

const modelName = () => process.env.GEMINI_MODEL || "gemini-flash-latest";
const isConfigured = () => Boolean(process.env.GEMINI_API_KEY);

function getClient() {
  if (!isConfigured()) {
    const e = new Error("AI is not set up yet: add GEMINI_API_KEY to the .env file and restart the admin backend.");
    e.status = 503;
    throw e;
  }
  if (!client) client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  return client;
}

// Turn Gemini API failures into messages an admin can act on.
function friendlyError(err) {
  if (err?.status === 503 && /not set up/.test(err.message)) return err;
  const status = err?.status || err?.code;
  const msg = String(err?.message || "");
  const e = new Error(msg || "The AI service failed");
  e.status = 502;
  if (status === 400 && /API key/i.test(msg)) e.message = "The Gemini API key was rejected. Check GEMINI_API_KEY in .env.";
  else if (status === 403 && /billing|free tier/i.test(msg)) e.message = "Google refused the request: the Gemini API free tier is not available for this key's project. Turn on billing for that project in Google AI Studio, or use a key from a project where the free tier works.";
  else if (status === 403) e.message = "The Gemini API key is not allowed to use this model. Check the key's project in Google AI Studio.";
  else if (status === 404) e.message = `Gemini model "${modelName()}" was not found. Set GEMINI_MODEL in .env to a model your key can use.`;
  else if (status === 429) { e.message = "Gemini rate limit or quota reached. Wait a minute and try again."; e.status = 429; }
  else if (status >= 500) e.message = "Gemini is temporarily unavailable. Try again shortly.";
  return e;
}

module.exports = { getClient, modelName, isConfigured, friendlyError };
