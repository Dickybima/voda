/*
 * VODA free chat — a serverless function (Vercel Edge) that lets visitors chat
 * without their own API key. The site owner's key stays on the server.
 *
 * Set at least one of these in Vercel → Project → Settings → Environment Variables:
 *   GROQ_API_KEY        free tier at console.groq.com, no card needed (recommended)
 *   OPENROUTER_API_KEY  openrouter.ai, uses the free "openrouter/free" model
 * With both set, Groq answers first and OpenRouter takes over when Groq is rate limited.
 * Optional:
 *   FREE_MODEL          force a Groq model id (by default the best active one is picked automatically)
 *   ALLOWED_ORIGINS     comma-separated list, e.g. https://voda.xyz,https://www.voda.xyz
 *   RATE_LIMIT          messages per visitor per 10 minutes (default 20)
 */
export const config = { runtime: "edge" };

const PROVIDERS = {
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", models: "https://api.groq.com/openai/v1/models", env: "GROQ_API_KEY" },
  openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", env: "OPENROUTER_API_KEY", model: "openrouter/free" },
};
/* Groq's model line-up changes, so pick the best active chat model from its own list */
const GROQ_PREFER = [/gpt-oss-120b/, /llama-3\.3-70b/, /llama-4-maverick/, /qwen3?-32b|qwen-?3/, /kimi/, /llama-4-scout/, /gpt-oss-20b/, /llama-3\.1-8b/];
const GROQ_SKIP = /whisper|guard|tts|playai|orpheus|compound|prompt-guard|distil|safeguard|embed/i;
let groqModel = null, groqModelAt = 0;
async function pickGroqModel(key) {
  if (groqModel && Date.now() - groqModelAt < 6 * 3600e3) return groqModel;
  try {
    const r = await fetch(PROVIDERS.groq.models, { headers: { Authorization: `Bearer ${key}` } });
    const ids = (await r.json()).data.filter((m) => m.active !== false).map((m) => m.id).filter((id) => !GROQ_SKIP.test(id));
    groqModel = GROQ_PREFER.map((re) => ids.find((id) => re.test(id))).find(Boolean) || ids[0] || "llama-3.3-70b-versatile";
  } catch { groqModel = groqModel || "llama-3.3-70b-versatile"; }
  groqModelAt = Date.now();
  return groqModel;
}
const MAX_MESSAGES = 16, MAX_CHARS = 4000, MAX_TOKENS = 2500, WINDOW_MS = 10 * 60 * 1000;
const hits = new Map(); // best-effort, per edge instance

const json = (status, body, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...extra } });

export default async function handler(req) {
  const env = globalThis.__VODA_TEST_ENV || process.env;
  const origin = req.headers.get("origin") || "";
  const allowed = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const cors = { "Access-Control-Allow-Origin": allowed.length ? (allowed.includes(origin) ? origin : allowed[0]) : "*", "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", Vary: "Origin" };
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (req.method !== "POST") return json(405, { error: { message: "Use POST" } }, cors);
  if (allowed.length && origin && !allowed.includes(origin)) return json(403, { error: { message: "Origin not allowed" } }, cors);

  const order = ["groq", "openrouter"].filter((n) => env[PROVIDERS[n].env]);
  if (!order.length) return json(503, { error: { code: "NOT_CONFIGURED", message: "Free chat is not set up on this server yet." } }, cors);

  // rate limit per visitor IP
  const ip = (req.headers.get("x-forwarded-for") || req.headers.get("x-real-ip") || "anon").split(",")[0].trim();
  const now = Date.now(), limit = Number(env.RATE_LIMIT) || 20;
  const list = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  if (list.length >= limit) {
    const wait = Math.ceil((WINDOW_MS - (now - list[0])) / 60000);
    return json(429, { error: { code: "RATE_LIMIT", message: `Free limit reached. Try again in about ${wait} min, or add your own OpenRouter key.` } }, cors);
  }
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) for (const [k, v] of hits) if (now - v.at(-1) > WINDOW_MS) hits.delete(k);

  let body;
  try { body = await req.json(); } catch { return json(400, { error: { message: "Body must be JSON" } }, cors); }
  const messages = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => m && ["system", "user", "assistant"].includes(m.role) && typeof m.content === "string")
    .slice(-MAX_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_CHARS) }));
  if (!messages.some((m) => m.role === "user")) return json(400, { error: { message: "No user message" } }, cors);

  let last = { status: 502, message: "Could not reach the AI provider" };
  for (const name of order) {
    const p = PROVIDERS[name], key = env[p.env];
    const model = name === "groq" ? env.FREE_MODEL || (await pickGroqModel(key)) : p.model;
    const upstream = await fetch(p.url, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json", "X-Title": "VODA" },
      // gpt-oss models think before answering: keep that short so answers come fast and are not cut off
      body: JSON.stringify({ model, messages, stream: true, max_tokens: MAX_TOKENS, ...(/gpt-oss/.test(model) ? { reasoning_effort: "low" } : {}) }),
    }).catch(() => null);
    if (upstream?.ok) return new Response(upstream.body, { status: 200, headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "X-Voda-Model": model, ...cors } });
    const err = upstream ? await upstream.json().catch(() => ({})) : {};
    if (name === "groq" && upstream && [400, 404].includes(upstream.status)) groqModel = null; // model retired: re-pick next time
    last = { status: upstream?.status === 429 ? 429 : 502, message: err.error?.message || (upstream ? `Provider error ${upstream.status}` : last.message) };
  }
  return json(last.status, { error: { message: last.status === 429 ? "The free AI is busy right now. Try again in a minute, or add your own OpenRouter key." : last.message } }, cors);
}
