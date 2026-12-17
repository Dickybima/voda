#!/usr/bin/env node
/*
 * VODA Gateway — your own AI router. One file, MIT licence, Node.js 18+.
 *
 * Runs an OpenAI-compatible endpoint on http://127.0.0.1:8377/v1 and forwards
 * every request to OpenRouter with YOUR OpenRouter key. Each agent or tool gets
 * its own local key with a daily budget and a routing rule; every request is
 * logged to ~/.voda/usage.jsonl with its cost.
 *
 *   node voda-gateway.js init sk-or-...                 save your OpenRouter key
 *   node voda-gateway.js keys add <name> [--budget 2] [--route price|throughput|latency] [--private]
 *   node voda-gateway.js keys list | keys rm <name>
 *   node voda-gateway.js start [--port 8377]
 *   node voda-gateway.js usage
 *
 * Then point any OpenAI SDK/tool at base URL http://127.0.0.1:8377/v1 with the local key.
 */
"use strict";
const http = require("http");
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");

const DIR = path.join(os.homedir(), ".voda");
const CONFIG = path.join(DIR, "config.json");
const USAGE = path.join(DIR, "usage.jsonl");
const UPSTREAM = "https://openrouter.ai/api/v1";

function load() {
  try { return JSON.parse(fs.readFileSync(CONFIG, "utf8")); } catch { return { openrouterKey: "", keys: {} }; }
}
function save(cfg) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(CONFIG, JSON.stringify(cfg, null, 2), { mode: 0o600 });
  fs.chmodSync(CONFIG, 0o600);
}
function flag(args, name, def) {
  const i = args.indexOf("--" + name);
  if (i === -1) return def;
  const v = args[i + 1];
  return v === undefined || v.startsWith("--") ? true : v;
}
const today = () => new Date().toISOString().slice(0, 10);
function spentToday(name) {
  if (!fs.existsSync(USAGE)) return 0;
  const d = today();
  return fs.readFileSync(USAGE, "utf8").split("\n").filter(Boolean).reduce((s, l) => {
    try { const r = JSON.parse(l); return r.key === name && r.time.startsWith(d) ? s + (r.cost || 0) : s; } catch { return s; }
  }, 0);
}
function logUsage(row) {
  fs.mkdirSync(DIR, { recursive: true, mode: 0o700 });
  fs.appendFileSync(USAGE, JSON.stringify(row) + "\n", { mode: 0o600 });
}
function send(res, code, obj) {
  res.writeHead(code, { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" });
  res.end(JSON.stringify(obj));
}
const err = (res, code, message) => send(res, code, { error: { message, type: "voda_gateway" } });

/* ---------------- server ---------------- */
function start(port) {
  const server = http.createServer(async (req, res) => {
    if (req.method === "OPTIONS") {
      res.writeHead(204, { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" });
      return res.end();
    }
    const cfg = load(); // re-read so `keys add` works without restart
    if (!cfg.openrouterKey) return err(res, 500, "No OpenRouter key. Run: node voda-gateway.js init sk-or-...");
    const url = req.url.replace(/^\/api/, "");

    if (req.method === "GET" && url === "/health") return send(res, 200, { ok: true });
    if (req.method === "GET" && url.startsWith("/v1/models")) {
      const r = await fetch(UPSTREAM + "/models");
      return send(res, r.status, await r.json());
    }

    // auth with a local key
    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    const name = Object.keys(cfg.keys).find((k) => cfg.keys[k].key === token);
    if (!name) return err(res, 401, "Unknown local key. Create one with: node voda-gateway.js keys add <name>");
    const k = cfg.keys[name];
    if (k.budget && spentToday(name) >= k.budget) return err(res, 429, `Daily budget of $${k.budget} reached for "${name}". Resets at midnight UTC.`);

    if (req.method !== "POST" || !/^\/v1\/(chat\/completions|completions|embeddings)$/.test(url)) return err(res, 404, "Not found: " + url);

    let body = "";
    for await (const chunk of req) body += chunk;
    let payload;
    try { payload = JSON.parse(body); } catch { return err(res, 400, "Body is not valid JSON"); }
    if (k.models && k.models.length && !k.models.includes(payload.model)) return err(res, 403, `Model ${payload.model} is not allowed for "${name}"`);

    payload.usage = { include: true };
    payload.provider = { ...(payload.provider || {}) };
    if (k.route) payload.provider.sort = k.route;
    if (k.private) payload.provider.data_collection = "deny";

    const started = Date.now();
    let upstream;
    try {
      upstream = await fetch(UPSTREAM + url.replace(/^\/v1/, ""), {
        method: "POST",
        headers: { Authorization: "Bearer " + cfg.openrouterKey, "Content-Type": "application/json", "X-Title": "VODA Gateway" },
        body: JSON.stringify(payload),
      });
    } catch (e) { return err(res, 502, "Could not reach OpenRouter: " + e.message); }

    const record = (j) => logUsage({
      time: new Date().toISOString(), key: name, model: j?.model || payload.model, provider: j?.provider || null,
      tokens_in: j?.usage?.prompt_tokens || 0, tokens_out: j?.usage?.completion_tokens || 0,
      cost: j?.usage?.cost || 0, ms: Date.now() - started, status: upstream.status,
    });

    res.writeHead(upstream.status, { "Content-Type": upstream.headers.get("content-type") || "application/json", "Access-Control-Allow-Origin": "*" });
    if (!payload.stream) {
      const text = await upstream.text();
      res.end(text);
      try { record(JSON.parse(text)); } catch { record(null); }
      return;
    }
    // stream through, and pick the usage out of the last chunk
    const reader = upstream.body.getReader();
    const dec = new TextDecoder();
    let buf = "", last = null;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(value);
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n"); buf = lines.pop();
      for (const l of lines) {
        if (!l.startsWith("data: ") || l.includes("[DONE]")) continue;
        try { const j = JSON.parse(l.slice(6)); if (j.usage) last = j; else if (!last) last = { model: j.model, provider: j.provider }; } catch {}
      }
    }
    res.end();
    record(last);
  });
  server.listen(port, "127.0.0.1", () => {
    console.log(`VODA Gateway running on http://127.0.0.1:${port}/v1`);
    console.log(`Config: ${CONFIG}\nUsage log: ${USAGE}`);
  });
}

/* ---------------- CLI ---------------- */
const [cmd, sub, ...rest] = process.argv.slice(2);
const cfg = load();
switch (cmd) {
  case "init": {
    if (!sub || !sub.startsWith("sk-or-")) { console.error("Usage: node voda-gateway.js init sk-or-..."); process.exit(1); }
    cfg.openrouterKey = sub; save(cfg);
    console.log("Saved your OpenRouter key to " + CONFIG + " (readable only by you).");
    break;
  }
  case "keys": {
    if (sub === "add") {
      const name = rest[0];
      if (!name) { console.error("Usage: keys add <name> [--budget 2] [--route price|throughput|latency] [--private] [--models a,b]"); process.exit(1); }
      const budget = Number(flag(rest, "budget", 0)) || 0;
      const route = flag(rest, "route", "");
      if (route && !["price", "throughput", "latency"].includes(route)) { console.error("--route must be price, throughput or latency"); process.exit(1); }
      const models = flag(rest, "models", "");
      cfg.keys[name] = { key: "voda-" + crypto.randomBytes(18).toString("hex"), budget, route: route || undefined, private: !!flag(rest, "private", false), models: models ? String(models).split(",") : undefined };
      save(cfg);
      console.log(`Key for "${name}":\n  ${cfg.keys[name].key}\nBase URL: http://127.0.0.1:8377/v1`);
    } else if (sub === "rm") {
      delete cfg.keys[rest[0]]; save(cfg); console.log("Removed " + rest[0]);
    } else {
      const rows = Object.entries(cfg.keys);
      if (!rows.length) console.log("No local keys yet. Add one: node voda-gateway.js keys add <name>");
      for (const [n, k] of rows) console.log(`${n.padEnd(16)} budget $${k.budget || "∞"}/day  route ${k.route || "default"}${k.private ? "  private" : ""}  spent today $${spentToday(n).toFixed(4)}`);
    }
    break;
  }
  case "usage": {
    if (!fs.existsSync(USAGE)) { console.log("No usage yet."); break; }
    const sum = {};
    for (const l of fs.readFileSync(USAGE, "utf8").split("\n").filter(Boolean)) {
      try {
        const r = JSON.parse(l), id = `${r.key}  ${r.model}`;
        sum[id] = sum[id] || { n: 0, tin: 0, tout: 0, cost: 0 };
        Object.assign(sum[id], { n: sum[id].n + 1, tin: sum[id].tin + r.tokens_in, tout: sum[id].tout + r.tokens_out, cost: sum[id].cost + r.cost });
      } catch {}
    }
    console.log("key / model".padEnd(56) + "requests   tokens in   tokens out   cost");
    for (const [id, s] of Object.entries(sum)) console.log(id.padEnd(56) + String(s.n).padEnd(11) + String(s.tin).padEnd(12) + String(s.tout).padEnd(13) + "$" + s.cost.toFixed(5));
    break;
  }
  case "start":
    start(Number(flag(process.argv, "port", 8377)));
    break;
  default:
    console.log(fs.readFileSync(__filename, "utf8").split("*/")[0].replace(/^#!.*\n\/\*\n?/, "").replace(/^ \* ?/gm, ""));
}
