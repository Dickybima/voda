/*
 * VODA free chat — a serverless function (Vercel Edge) that lets visitors chat
 * without their own API key. The site owner's key stays on the server.
 *
 * Set ONE of these in Vercel → Project → Settings → Environment Variables:
 *   GROQ_API_KEY        free tier at console.groq.com (recommended: high daily limits)
 *   OPENROUTER_API_KEY  openrouter.ai, uses free ":free" models
 * Optional:
 *   FREE_MODEL          model id to use (defaults below)
 *   ALLOWED_ORIGINS     comma-separated list, e.g. https://voda.xyz,https://www.voda.xyz
 *   RATE_LIMIT          messages per visitor per 10 minutes (default 20)
 */
export const config = { runtime: "edge" };

const PROVIDERS = {
  groq: { url: "https://api.groq.com/openai/v1/chat/completions", env: "GROQ_API_KEY", model: "llama-3.3-70b-versatile" },
  openrouter: { url: "https://openrouter.ai/api/v1/chat/completions", env: "OPENROUTER_API_KEY", model: "openrouter/free" },
};
const MAX_MESSAGES = 16, MAX_CHARS = 4000, MAX_TOKENS = 900, WINDOW_MS = 10 * 60 * 1000;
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

  const name = env.GROQ_API_KEY ? "groq" : env.OPENROUTER_API_KEY ? "openrouter" : null;
  if (!name) return json(503, { error: { code: "NOT_CONFIGURED", message: "Free chat is not set up on this server yet." } }, cors);
  const p = PROVIDERS[name];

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

  const upstream = await fetch(p.url, {
    method: "POST",
    headers: { Authorization: `Bearer ${env[p.env]}`, "Content-Type": "application/json", "X-Title": "VODA" },
    body: JSON.stringify({ model: env.FREE_MODEL || p.model, messages, stream: true, max_tokens: MAX_TOKENS }),
  }).catch((e) => null);
  if (!upstream) return json(502, { error: { message: "Could not reach the AI provider" } }, cors);
  if (!upstream.ok) {
    const err = await upstream.json().catch(() => ({}));
    return json(upstream.status === 429 ? 429 : 502, { error: { message: err.error?.message || `Provider error ${upstream.status}` } }, cors);
  }
  return new Response(upstream.body, { status: 200, headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-store", ...cors } });
}
