/* VODA — site logic. No build step, no dependencies. */
const CONFIG = {
  token: { symbol: "VODA", address: "0x28cf5917b1c663cf3dc93e8b152fe83f181a7bb1" }, // fill in the $VODA contract address once deployed
  social: { x: "https://x.com/runvoda" }, // e.g. "https://x.com/yourhandle" — the X buttons stay hidden until this is set
  chain: { idHex: "0x1237", id: 4663, name: "Robinhood Chain", rpc: "https://rpc.mainnet.chain.robinhood.com", explorer: "https://robinhoodchain.blockscout.com" },
  openrouter: "https://openrouter.ai/api/v1",
};

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const short = (a) => (a ? a.slice(0, 8) + "…" + a.slice(-6) : "");
const store = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem("voda_" + k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem("voda_" + k, JSON.stringify(v)),
};
function toast(msg) {
  $(".toast")?.remove();
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; document.body.append(t);
  setTimeout(() => t.remove(), 2800);
}
const stamp = (d = new Date()) => d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC.";
const FACES = [0, 45, 95, 160, 215, 290]; // hue rotations of the mascot
const faceImg = (i, cls = "") => `<img class="${cls}" src="assets/voda.png" alt="" style="filter:hue-rotate(${FACES[i % FACES.length]}deg)" />`;

/* ---------------- theme / nav ---------------- */
function setTheme(t) {
  document.documentElement.dataset.theme = t; store.set("theme_raw", t); localStorage.setItem("voda_theme", t);
  $$(".theme-sw button").forEach((b) => b.classList.toggle("on", b.dataset.t === t));
}
$("#themeBtn").onclick = () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
$$(".theme-sw button").forEach((b) => (b.onclick = () => setTheme(b.dataset.t)));
setTheme(document.documentElement.dataset.theme);
$("#burger").onclick = () => $("#menu").classList.toggle("open");
$$("#menu a").forEach((a) => a.addEventListener("click", () => $("#menu").classList.remove("open")));

/* ---------------- hero ---------------- */
$$(".tabs button").forEach((b) => (b.onclick = () => {
  $$(".tabs button").forEach((x) => x.classList.toggle("on", x === b));
  $$(".tab-pane").forEach((p) => p.classList.toggle("on", p.id === b.dataset.tab));
}));
function makeBubbles(el, n) {
  if (!el) return;
  for (let i = 0; i < n; i++) {
    const b = document.createElement("i"), s = 6 + Math.random() * 26;
    Object.assign(b.style, { width: s + "px", height: s + "px", left: Math.random() * 100 + "%", animationDuration: 9 + Math.random() * 14 + "s", animationDelay: -Math.random() * 20 + "s" });
    b.style.setProperty("--dx", (Math.random() * 80 - 40) + "px");
    el.append(b);
  }
}
makeBubbles($("#bubbles"), 26); makeBubbles($("#bubbles2"), 14);
const LINES = ["gm. need an agent?", "ship it, anon.", "my agents never sleep.", "0% on top. no cap.", "click me again 👀", "water finds a way."];
let li = 0;
/* social links: hidden until configured */
if (CONFIG.social.x) $$(".x-link").forEach((a) => { a.href = CONFIG.social.x; a.hidden = false; a.closest(".x-item")?.removeAttribute("hidden"); });

/* token CA */
$$(".caFull").forEach((e) => (e.textContent = CONFIG.token.address));
/* the token chip, footer row and FAQ line only show once the contract address is set */
if (CONFIG.token.address) $$(".ca-only").forEach((e) => (e.hidden = false));
if (CONFIG.token.address) $$(".caLink").forEach((a) => (a.href = `${CONFIG.chain.explorer}/token/${CONFIG.token.address}`));
else $$(".caLink").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); toast("Contract address coming soon"); }));
$$(".copyCa").forEach((b) => (b.onclick = () => {
  if (!CONFIG.token.address) return toast("Contract address coming soon");
  navigator.clipboard.writeText(CONFIG.token.address).then(() => toast("Address copied"));
}));

/* PWA-ish install */
let deferred = null;
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js").catch(() => {});
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); deferred = e; });
addEventListener("appinstalled", () => { deferred = null; toast("VODA is installed. Open it from your apps."); });
const installed = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone;
async function install() {
  if (installed()) return toast("You are already using the VODA app.");
  if (deferred) { deferred.prompt(); const { outcome } = await deferred.userChoice; if (outcome === "accepted") deferred = null; return; }
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return toast("On iPhone: tap Share, then “Add to Home Screen”.");
  if (/Firefox/.test(ua)) return toast("Firefox can't install sites. Open VODA in Chrome or Edge to install it.");
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return toast("In Safari: File → Add to Dock.");
  toast("Click the install icon in the address bar, or browser menu → Install VODA.");
}
$("#installBtn").onclick = install; $("#installBtn2").onclick = install;

/* ---------------- chain data ---------------- */
async function rpc(method, params = []) {
  const r = await fetch(CONFIG.chain.rpc, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
async function rpcBatch(calls) {
  const r = await fetch(CONFIG.chain.rpc, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(calls.map(([method, params], id) => ({ jsonrpc: "2.0", id, method, params }))) });
  const j = await r.json(); return j.sort((a, b) => a.id - b.id).map((x) => x.result);
}
const chain = { block: 0, gas: 0, blockTime: 0, tps: 0, txs: [] };
async function loadChain() {
  try {
    const [bn, gas] = await rpcBatch([["eth_blockNumber", []], ["eth_gasPrice", []]]);
    chain.block = parseInt(bn, 16); chain.gas = parseInt(gas, 16) / 1e9;
    const nums = Array.from({ length: 24 }, (_, i) => "0x" + (chain.block - 23 + i).toString(16));
    const blocks = await rpcBatch(nums.map((n) => ["eth_getBlockByNumber", [n, false]]));
    const ok = blocks.filter(Boolean);
    chain.txs = ok.map((b) => b.transactions.length);
    const span = parseInt(ok.at(-1).timestamp, 16) - parseInt(ok[0].timestamp, 16);
    chain.blockTime = span / (ok.length - 1);
    chain.tps = span > 0 ? chain.txs.slice(1).reduce((a, b) => a + b, 0) / span : 0;
    $("#sBlock").textContent = chain.block.toLocaleString("en-US");
    $("#sGas").textContent = (chain.gas < 1 ? chain.gas.toFixed(3) : chain.gas.toFixed(2)) + " gwei";
    $$(".tsChain").forEach((e) => (e.textContent = stamp()));
    if (stTab === "chain") renderStats();
  } catch (e) { $$(".tsChain").forEach((x) => (x.textContent = "unavailable right now.")); }
}

/* ---------------- models ---------------- */
let MODELS = [];
const priceM = (p) => { const v = Number(p) * 1e6; if (!v) return "Free"; return "$" + (v < 0.1 ? +v.toPrecision(3) : v < 10 ? v.toFixed(2) : Math.round(v)); };
const ctx = (n) => (n >= 1e6 ? (n / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : Math.round(n / 1e3) + "K") + " ctx";
const lab = (id) => id.split("/")[0].replace(/^~/, "");
const labName = (m) => (m.name.includes(":") ? m.name.split(":")[0] : lab(m.id));
const isFree = (m) => Number(m.pricing?.prompt) === 0 && Number(m.pricing?.completion) === 0;
async function loadModels() {
  try {
    const r = await fetch(CONFIG.openrouter + "/models");
    MODELS = (await r.json()).data.filter((m) => m.pricing && Number(m.pricing.prompt) >= 0);
  } catch { MODELS = []; }
  const ts = stamp();
  $$(".tsModels").forEach((e) => (e.textContent = MODELS.length ? ts : "unavailable right now."));
  if (!MODELS.length) { fillModelSelects(); return; }
  const n = MODELS.length;
  $("#sModels").textContent = n; $("#mCount").textContent = n; $$(".mCount2").forEach((e) => (e.textContent = n));
  const labs = {};
  MODELS.forEach((m) => { const k = lab(m.id); labs[k] = (labs[k] || 0) + 1; });
  const top = Object.entries(labs).sort((a, b) => b[1] - a[1]);
  $("#sLabs").textContent = top.length;
  $("#labsLine").textContent = `${n} models priced from ${top.length} labs, including`;
  $("#labsGrid").innerHTML = top.slice(0, 10).map(([k, c]) => `<div class="lab">${labIcon(k)}${esc(prettyLab(k))}<em>${c}</em></div>`).join("");
  renderMarquee(); fillModelSelects(); renderStats();
}
const LAB_LOGOS = new Set(["01-ai", "ai21", "aion-labs", "alibaba", "allenai", "amazon", "anthropic", "arcee-ai", "baidu", "bytedance", "bytedance-seed", "cognitivecomputations", "cohere", "deepseek", "eleutherai", "fireworks", "google", "huggingfaceh4", "ibm-granite", "inclusionai", "inference-net", "liquid", "meta", "meta-llama", "microsoft", "minimax", "mistralai", "moonshotai", "morph", "nousresearch", "nvidia", "openai", "openrouter", "perceptron", "perplexity", "qwen", "reflection", "rekaai", "relace", "sakana", "stepfun", "tencent", "thudm", "typesafe", "upstage", "x-ai", "xiaomi", "z-ai"]);
const labIcon = (k, cls = "lab-ic") => LAB_LOGOS.has(k) ? `<img class="${cls} lab-logo" src="assets/labs/${k}.svg" alt="" loading="lazy" />` : `<span class="${cls}">${esc(k[0])}</span>`;
const prettyLab = (k) => ({ openai: "OpenAI", "meta-llama": "Meta", anthropic: "Anthropic", google: "Google", qwen: "Qwen", deepseek: "DeepSeek", mistralai: "Mistral", "x-ai": "xAI", "z-ai": "Z.ai", moonshotai: "MoonshotAI", nvidia: "NVIDIA", microsoft: "Microsoft", amazon: "Amazon", cohere: "Cohere", minimax: "MiniMax", meta: "Meta", openrouter: "OpenRouter", "aion-labs": "AionLabs", inclusionai: "inclusionAI", tencent: "Tencent", perplexity: "Perplexity", xiaomi: "Xiaomi", sakana: "Sakana AI", "bytedance-seed": "ByteDance Seed", bytedance: "ByteDance", stepfun: "StepFun", baidu: "Baidu", "ibm-granite": "IBM Granite", nousresearch: "Nous Research", rekaai: "Reka", "inference-net": "Inference.net", thinkingmachines: "Thinking Machines", cognitivecomputations: "Cognitive Computations" }[k] || k.replace(/(^|-)(\w)/g, (_, a, b) => (a ? " " : "") + b.toUpperCase()));

let mTab = "cheap";
function pickModels(tab) {
  let list = [...MODELS];
  if (tab === "cheap") list = list.filter((m) => !isFree(m) && Number(m.pricing.prompt) > 0).sort((a, b) => a.pricing.prompt - b.pricing.prompt);
  if (tab === "new") list.sort((a, b) => b.created - a.created);
  if (tab === "free") list = list.filter(isFree);
  if (tab === "image") list = list.filter((m) => (m.architecture?.output_modalities || []).includes("image"));
  return list.slice(0, 24);
}
function mcard(m, i) {
  const badge = isFree(m) ? "Free" : (Date.now() / 1000 - m.created < 60 * 86400 ? "New" : "Open");
  return `<a class="mcard" href="https://openrouter.ai/${esc(m.id)}" target="_blank" rel="noopener">
    <div class="top">${labIcon(lab(m.id))}<span class="badge">${badge}</span></div>
    <div class="lab-name">${esc(prettyLab(lab(m.id)))}</div>
    <div class="name">${esc(m.name.replace(/^[^:]+:\s*/, ""))}</div>
    <div class="price">${priceM(m.pricing.prompt)} in · ${priceM(m.pricing.completion)} out</div>
    <div class="ctx">${m.context_length ? ctx(m.context_length) : ""}</div>
    ${i % 2 ? faceImg(i, "buddy") : ""}</a>`;
}
function renderMarquee() {
  const list = pickModels(mTab);
  const half = Math.ceil(list.length / 2);
  const a = list.slice(0, half), b = list.slice(half).length ? list.slice(half) : a;
  $("#row1").innerHTML = [...a, ...a].map(mcard).join("");
  $("#row2").innerHTML = [...b, ...b].map((m, i) => mcard(m, i + 1)).join("");
  if (!list.length) $("#row1").innerHTML = `<p class="muted" style="padding:2rem">No models in this group right now.</p>`;
}
$$("#mtabs button").forEach((b) => (b.onclick = () => { mTab = b.dataset.m; $$("#mtabs button").forEach((x) => x.classList.toggle("on", x === b)); renderMarquee(); }));

/* stats window */
let stTab = "models";
function renderStats() {
  const el = $("#stMain");
  if (stTab === "models") {
    const list = pickModels("cheap").slice(0, 6);
    el.innerHTML = `<h5>Models</h5><p>Cheapest paid models right now, price per 1M tokens.</p>
      <table class="st-table"><tr><th>Model</th><th class="n">Input</th><th class="n">Output</th></tr>
      ${list.map((m) => `<tr><td><span class="st-m">${labIcon(lab(m.id), "st-ic")}<span>${esc(m.name.replace(/^[^:]+:\s*/, ""))}<br><small class="muted">${esc(prettyLab(lab(m.id)))} · ${ctx(m.context_length || 0)}</small></span></span></td><td class="n">${priceM(m.pricing.prompt)}</td><td class="n">${priceM(m.pricing.completion)}</td></tr>`).join("") || "<tr><td>Loading…</td></tr>"}</table>`;
  } else if (stTab === "labs") {
    const labs = {}; MODELS.forEach((m) => { const k = lab(m.id); labs[k] = (labs[k] || 0) + 1; });
    const top = Object.entries(labs).sort((a, b) => b[1] - a[1]).slice(0, 7), max = top[0]?.[1] || 1;
    el.innerHTML = `<h5>Labs</h5><p>AI labs ranked by how many of their models are priced today.</p>
      <table class="st-table"><tr><th>Lab</th><th>Share</th><th class="n">Models</th></tr>
      ${top.map(([k, c]) => `<tr><td><span class="st-m">${labIcon(k, "st-ic")}${esc(prettyLab(k))}</span></td><td><div style="height:6px;border-radius:4px;background:var(--grad);width:${(c / max) * 100}%"></div></td><td class="n">${c}</td></tr>`).join("")}</table>`;
  } else {
    const mx = Math.max(1, ...chain.txs);
    el.innerHTML = `<h5>Robinhood Chain</h5><p>The chain VODA is built around. Block ${chain.block ? chain.block.toLocaleString("en-US") : "…"}.</p>
      <div class="kpis"><div><span>Block time</span><b>${chain.blockTime ? chain.blockTime.toFixed(2) + " s" : "…"}</b></div><div><span>Gas price</span><b>${chain.gas ? chain.gas.toFixed(3) + " gwei" : "…"}</b></div>
      <div><span>Tx / second</span><b>${chain.tps ? chain.tps.toFixed(2) : "…"}</b></div><div><span>Chain ID</span><b>${CONFIG.chain.id}</b></div></div>
      <p style="margin-top:.7rem">Transactions in each of the last 24 blocks</p>
      <div class="blocks">${chain.txs.map((t) => `<i style="height:${(t / mx) * 100}%" title="${t} tx"></i>`).join("")}</div>`;
  }
}
$$(".st-side button").forEach((b) => (b.onclick = () => { stTab = b.dataset.st; $$(".st-side button").forEach((x) => x.classList.toggle("on", x === b)); renderStats(); }));

/* model pickers */
const FALLBACK = { fast: "google/gemini-2.5-flash", balanced: "anthropic/claude-sonnet-4.5", deep: "anthropic/claude-opus-4.1" };
function tierModel(tier) {
  const pool = MODELS.filter((m) => ["anthropic", "openai", "google"].includes(lab(m.id)) && !isFree(m) && !m.id.includes(":") && !/batch|preview|image|audio|search|realtime|deep-research/i.test(m.id + m.name) && (m.architecture?.output_modalities || ["text"]).includes("text") && !(m.architecture?.output_modalities || []).includes("image"))
    .sort((a, b) => b.created - a.created).slice(0, 24) // the 24 newest models only
    .sort((a, b) => a.pricing.completion - b.pricing.completion);
  if (pool.length < 3) return FALLBACK[tier];
  return (tier === "fast" ? pool[Math.floor(pool.length * 0.15)] : tier === "deep" ? pool[Math.floor(pool.length * 0.9)] : pool[Math.floor(pool.length * 0.55)]).id;
}
function fillModelSelects() {
  const ids = MODELS.length ? [...MODELS].sort((a, b) => a.id.localeCompare(b.id)).map((m) => m.id) : Object.values(FALLBACK);
  const opts = ids.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join("");
  const sel = $("#modelSel"), cur = sel.value;
  sel.innerHTML = opts;
  sel.value = cur && ids.includes(cur) ? cur : tierModel(wiz.elements.tier?.value || "balanced");
  const free = MODELS.filter(isFree).map((m) => m.id);
  const chatIds = [...new Set([...free.slice(0, 12), tierModel("fast"), tierModel("balanced"), tierModel("deep")])];
  $("#chatModel").innerHTML = `<option value="${FREE_ID}">VODA Free · no key needed</option>` + chatIds.map((id) => `<option value="${esc(id)}">${esc(id)}${free.includes(id) ? " (free)" : ""} · key</option>`).join("");
  const saved = store.get("chat_model", FREE_ID);
  $("#chatModel").value = [FREE_ID, ...chatIds].includes(saved) ? saved : FREE_ID;
  sel.insertAdjacentHTML("afterbegin", `<option value="${FREE_ID}">${FREE_ID} (free, no key needed)</option>`);
  if (!getKey() && !cur) sel.value = FREE_ID;
  updatePreview();
}

/* ---------------- AI engines: free (no key) or OpenRouter (your key) ---------------- */
const FREE_ID = "voda-free";
const FACTS = "Facts: Robinhood Chain is an Ethereum layer 2 network (chain ID 4663) with sub-second blocks; USDG is the Paxos dollar stablecoin on it. VODA is the open intelligence network built around Robinhood Chain: people launch AI agents, publish them, and anyone can run them. $VODA is its token. Never give financial advice.";
const FREE_API = "https://text.pollinations.ai/openai"; // free, keyless, OpenAI-compatible
const getKey = () => store.get("or_key", "");
/* which model actually answers: without a key everything runs on the free engine */
const engineFor = (model) => (getKey() ? model : FREE_ID);
/* free engine: the site's own /api/chat (owner's key, server side), else the public keyless fallback */
let ownApi = true;
async function freeFetch(messages, signal) {
  if (ownApi) {
    try {
      const r = await fetch("/api/chat", { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages }) });
      if (r.ok) return r;
      const j = await r.clone().json().catch(() => ({}));
      if (r.status === 429) throw Object.assign(new Error(j.error?.message || "Free limit reached. Try again later, or use your own OpenRouter key."), { code: "BUSY" });
      if (![404, 405, 501, 503].includes(r.status)) throw new Error(j.error?.message || "Free chat error " + r.status);
      ownApi = false; // not deployed or not configured: use the public fallback
    } catch (e) { if (e.name === "AbortError" || e.code === "BUSY" || /error/i.test(e.message) && !/fetch/i.test(e.message)) throw e; ownApi = false; }
  }
  const r = await fetch(FREE_API, { method: "POST", signal, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: "openai", messages, stream: true }) });
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const m = j.error?.message || j.error || "";
    if (/limit|retry/i.test(m)) throw Object.assign(new Error("The free AI is busy right now. Try again in a minute, or use your own OpenRouter key."), { code: "BUSY" });
    console.warn("[VODA] Free AI is not set up: deploy to Vercel and set GROQ_API_KEY (see README).");
    throw Object.assign(new Error("The free AI isn't switched on for this site yet. You can still run it with your own OpenRouter key."), { code: "OFF" });
  }
  return r;
}
/* show an error inside a chat bubble or run card, with a way forward */
function showRunError(el, e, retry) {
  el.textContent = "";
  const p = document.createElement("span"); p.textContent = e.message; el.append(p);
  const row = document.createElement("span"); row.className = "err-btns";
  const tryBtn = document.createElement("button"); tryBtn.type = "button"; tryBtn.className = "btn btn-ghost btn-sm"; tryBtn.textContent = "Try again";
  tryBtn.onclick = () => { row.remove(); retry(); };
  row.append(tryBtn);
  if (!getKey()) {
    const keyBtn = document.createElement("button"); keyBtn.type = "button"; keyBtn.className = "btn btn-dark btn-sm"; keyBtn.textContent = "Use my OpenRouter key";
    keyBtn.onclick = () => { if (askKey()) { row.remove(); retry(); } };
    const get = document.createElement("a"); get.className = "link small"; get.href = "https://openrouter.ai/keys"; get.target = "_blank"; get.rel = "noopener"; get.textContent = "Get a key →";
    row.append(keyBtn, get);
  }
  el.append(row);
}
function askKey() {
  const k = prompt("Paste your OpenRouter API key (sk-or-…).\nIt is stored only in this browser and sent only to openrouter.ai.", "");
  if (k === null) return false;
  if (!k.trim()) { store.set("or_key", ""); renderKeyState(); return false; }
  store.set("or_key", k.trim()); renderKeyState(); toast("OpenRouter connected"); return true;
}
function renderKeyState() {
  const k = getKey();
    $("#keyBtn").textContent = k ? "Disconnect key" : "Use my OpenRouter key";
  $("#chatKeyState").textContent = k ? `key …${k.slice(-4)}` : "free mode";
  $("#chatIn").placeholder = "Message";
  if (typeof wiz !== "undefined") updatePreview();
  $("#keyHint").innerHTML = k ? `Runs through your OpenRouter key …${esc(k.slice(-4))}.` : `Runs free on ${FREE_ID}, no key needed. To use the model you picked, <a class="link" href="https://openrouter.ai/keys" target="_blank" rel="noopener">add an OpenRouter key</a> in the chat.`;
}
$("#keyBtn").onclick = () => { if (getKey()) { store.set("or_key", ""); renderKeyState(); toast("Disconnected"); } else askKey(); };

async function stream({ model, messages, signal, onText }) {
  const free = engineFor(model) === FREE_ID;
  const res = free ? await freeFetch(messages, signal) : await fetch(CONFIG.openrouter + "/chat/completions", {
    method: "POST", signal,
    headers: { Authorization: "Bearer " + getKey(), "Content-Type": "application/json", "X-Title": "VODA" },
    body: JSON.stringify({ model, messages, stream: true, usage: { include: true } }),
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message || res.status + " " + res.statusText);
  const reader = res.body.getReader(), dec = new TextDecoder();
  let buf = "", out = "", usage = null;
  for (;;) {
    const { done, value } = await reader.read(); if (done) break;
    buf += dec.decode(value, { stream: true });
    const lines = buf.split("\n"); buf = lines.pop();
    for (const l of lines) {
      if (!l.startsWith("data: ") || l.includes("[DONE]")) continue;
      try { const j = JSON.parse(l.slice(6)); out += j.choices?.[0]?.delta?.content || ""; if (j.usage) usage = j.usage; onText(out); } catch {}
    }
  }
  return { text: out, usage };
}

/* ---------------- tiny, safe markdown renderer for AI answers ---------------- */
function mdInline(t) {
  return esc(t)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>")
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
}
function md(src) {
  const lines = String(src).replace(/\r/g, "").split("\n"), out = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (/^```/.test(l)) { const code = []; while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]); out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`); continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(l)) { out.push("<hr>"); continue; }
    const h = l.match(/^(#{1,6})\s+(.*)/); if (h) { out.push(`<p class="md-h">${mdInline(h[2])}</p>`); continue; }
    if (/^\s*\|.*\|\s*$/.test(l)) {
      const rows = []; while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]); i--;
      const cells = (r) => r.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      const body = rows.filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r));
      out.push(`<div class="md-table"><table>${body.map((r, k) => `<tr>${cells(r).map((c) => (k === 0 && rows.length > 1 && /-{2,}/.test(rows[1]) ? `<th>${mdInline(c)}</th>` : `<td>${mdInline(c)}</td>`)).join("")}</tr>`).join("")}</table></div>`);
      continue;
    }
    if (/^\s*([-*+]|\d+[.)])\s+/.test(l)) {
      const ordered = /^\s*\d/.test(l), items = [];
      const same = ordered ? /^\s*\d+[.)]\s+/ : /^\s*[-*+]\s+/;
      while (i < lines.length && same.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+]|\d+[.)])\s+/, "")); i--;
      out.push(`<${ordered ? "ol" : "ul"}>${items.map((x) => `<li>${mdInline(x)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (!l.trim()) continue;
    out.push(`<p>${mdInline(l)}</p>`);
  }
  return out.join("");
}
const setMd = (el, text) => { el.classList.add("md"); el.innerHTML = md(text); };

/* ---------------- chat ---------------- */
let chatHist = [], chatAbort = null;
function chatMsg(cls, text) {
  $("#chatEmpty")?.remove();
  const m = document.createElement("div"); m.className = "msg " + cls; m.textContent = text;
  $("#chatBody").append(m); $("#chatBody").scrollTop = 1e9; return m;
}
async function sendChat(text) {
  if (!text.trim() || chatAbort) return;
  chatMsg("me", text); chatHist.push({ role: "user", content: text });
  const bot = chatMsg("ai", "…"); chatAbort = new AbortController();
  try {
    const { text: out } = await stream({ model: $("#chatModel").value, messages: [{ role: "system", content: "You are VODA, a friendly, concise assistant on the VODA network. Keep answers short. " + FACTS }, ...chatHist], signal: chatAbort.signal, onText: (t) => { setMd(bot, t); $("#chatBody").scrollTop = 1e9; } });
    chatHist.push({ role: "assistant", content: out });
  } catch (e) {
    chatHist.pop();
    bot.className = "msg sys";
    if (e.name === "AbortError") bot.textContent = "Stopped.";
    else showRunError(bot, e, () => { bot.previousElementSibling?.remove(); bot.remove(); chatAbort = null; sendChat(text); });
  }
  chatAbort = null;
}
$("#chatForm").onsubmit = (e) => { e.preventDefault(); const v = $("#chatIn").value; $("#chatIn").value = ""; sendChat(v); };
$$(".sugg button").forEach((b) => (b.onclick = () => sendChat(b.textContent)));
$("#chatModel").onchange = (e) => store.set("chat_model", e.target.value);
$("#startChat").onclick = () => $("#chatIn").focus();

/* ---------------- agent wizard ---------------- */
const TEMPLATES = {
  "Research scout": { name: "voda-scout", job: "Researches a topic, weighs the main viewpoints and writes a short brief that separates what is well established from what is uncertain.", task: "What should a small online shop know before accepting stablecoin payments?", face: 1, tier: "balanced", style: "Short brief" },
  "Support desk": { name: "help-desk", job: "Answers customer questions politely and clearly, asks for missing details, and hands off to a human when needed.", task: "A customer says their order arrived damaged. Draft a reply.", face: 0, tier: "fast", style: "Ready-to-send message", tone: "Friendly" },
  "Code reviewer": { name: "code-reviewer", job: "Reviews code for bugs, security problems and readability, and suggests concrete fixes.", task: "Review: function sum(a){ let t; for (i in a) t += a[i]; return t }", face: 3, tier: "deep", style: "Bullet points" },
  "Market digest": { name: "market-digest", job: "Summarises what moved in crypto and AI markets and why, without hype and without financial advice.", task: "Give me today's digest on layer 2 networks.", face: 4, tier: "balanced", style: "Bullet points" },
  "Community bot": { name: "community-bot", job: "Welcomes new members, answers common questions about the project and keeps the tone friendly.", task: "Write a welcome message for new members of the VODA community.", face: 5, tier: "fast", style: "Ready-to-send message", tone: "Friendly" },
  "Custom agent": { name: "", job: "", task: "", face: 2, tier: "balanced", style: "Short brief" },
};
const wiz = $("#wizard");
let step = 0, face = 1, role = "Research scout", currentId = null;
$("#templates").innerHTML = Object.keys(TEMPLATES).map((k) => `<button type="button" class="chip" data-t="${esc(k)}">${esc(k)}</button>`).join("");
$("#faces").innerHTML = FACES.map((_, i) => `<button type="button" data-f="${i}" aria-label="Face ${i + 1}">${faceImg(i)}</button>`).join("");
function applyTemplate(k) {
  const t = TEMPLATES[k]; role = k;
  wiz.elements.name.value = t.name; wiz.elements.job.value = t.job; wiz.elements.task.value = t.task; face = t.face;
  wiz.querySelector(`[name=tier][value=${t.tier}]`).checked = true;
  wiz.querySelector(`[name=style][value="${t.style}"]`).checked = true;
  wiz.querySelector(`[name=tone][value="${t.tone || "Plain"}"]`).checked = true;
  $("#modelSel").value = tierModel(t.tier) ;
  $$("#templates .chip").forEach((c) => c.classList.toggle("on", c.dataset.t === k));
  updatePreview();
}
$("#templates").onclick = (e) => { const c = e.target.closest("[data-t]"); if (c) applyTemplate(c.dataset.t); };
$("#faces").onclick = (e) => { const b = e.target.closest("[data-f]"); if (b) { face = +b.dataset.f; updatePreview(); } };
wiz.addEventListener("change", (e) => { if (e.target.name === "tier") $("#modelSel").value = tierModel(e.target.value); updatePreview(); });
wiz.addEventListener("input", updatePreview);

function formData() {
  const f = new FormData(wiz);
  return { name: f.get("name"), job: f.get("job"), tier: f.get("tier"), model: f.get("model"), style: f.get("style"), tone: f.get("tone"), limit: +f.get("limit"), length: f.get("length"), honest: !!f.get("honest"), task: f.get("task"), face, role };
}
function updatePreview(a) {
  const d = a && a.name ? a : formData();
  $("#limitOut").textContent = wiz.elements.limit.value;
  $$("#faces button").forEach((b) => b.classList.toggle("on", +b.dataset.f === d.face));
  $("#pvFace").style.filter = `hue-rotate(${FACES[d.face]}deg)`;
  $("#pvName").textContent = d.name || "agent";
  $("#pvRole").textContent = d.role;
  $("#pvJob").textContent = d.job;
  $("#pvBrain").textContent = engineFor(d.model) === FREE_ID ? "VODA Free · no key" : (d.model || "—") + " · OpenRouter";
  $("#pvStyle").textContent = `${d.style}, ${String(d.tone).toLowerCase()}`;
  $("#pvLen").textContent = d.length;
  $("#pvLimit").textContent = `${d.limit} runs a day`;
  const ag = currentId && agents().find((x) => x.id === currentId);
  const used = ag ? runsToday(ag) : 0;
  $("#pvRuns").textContent = `${used} of ${d.limit} runs`;
  $("#pvBar").style.width = Math.min(100, (used / d.limit) * 100) + "%";
  $("#pvSaved").textContent = ag ? "This browser" : "Not saved yet";
  $("#pvStatus").textContent = ag ? (ag.published ? "Published" : "Live") : "Draft";
  $("#pvDot").classList.toggle("on", !!ag);
}
function goStep(n) {
  if (n > step) { // validate current step
    const inputs = $$(`.step[data-s="${step}"] [required]`);
    for (const i of inputs) if (!i.reportValidity()) return;
  }
  step = Math.max(0, Math.min(3, n));
  $$(".step").forEach((s) => s.classList.toggle("on", +s.dataset.s === step));
  $$("#steps button").forEach((b) => { const i = +b.dataset.step; b.classList.toggle("on", i === step); b.classList.toggle("done", i < step); });
  $("#backBtn").hidden = step === 0; $("#nextBtn").hidden = step === 3; $("#launchBtn").hidden = step !== 3;
}
$("#nextBtn").onclick = () => goStep(step + 1);
$("#backBtn").onclick = () => goStep(step - 1);
$("#steps").onclick = (e) => { const b = e.target.closest("[data-step]"); if (b) goStep(+b.dataset.step); };

const agents = () => store.get("agents", []);
const saveAgents = (a) => { store.set("agents", a); renderNetwork(); };
const today = () => new Date().toISOString().slice(0, 10);
const runsToday = (a) => (a.runs || []).filter((r) => r.day === today()).length;
const sysPrompt = (a) => `You are "${a.name}", an AI agent on the VODA network. Your job: ${a.job}
${FACTS}
Answer style: ${a.style}. Tone: ${a.tone}. Length: ${a.length}.${a.honest ? "\nIf you are not sure about something, say so plainly instead of guessing." : ""}`;

wiz.onsubmit = async (e) => {
  e.preventDefault();
  if (!wiz.elements.name.reportValidity() || !wiz.elements.job.reportValidity()) return goStep(0);
  const d = formData();
  let list = agents();
  if (currentId) list = list.map((a) => (a.id === currentId ? { ...a, ...d } : a));
  else { currentId = "ag_" + Date.now().toString(36); list.unshift({ id: currentId, ...d, created: Date.now(), runs: [], published: false }); }
  saveAgents(list);
  showRunner();
  toast(`${d.name} is live`);
  if (d.task?.trim()) runTask(d.task.trim());
};
function showRunner() {
  wiz.hidden = true; $("#steps").hidden = true; $("#templates").hidden = true; $("#runner").hidden = false;
  const a = agents().find((x) => x.id === currentId);
  updatePreview(a); renderRuns(a); renderPub(a);
}
function renderRuns(a) {
  $("#runLog").innerHTML = (a.runs || []).slice(0, 8).map((r) => `<div class="run"><div class="q">${esc(r.q)}</div><div class="a md">${md(r.a)}</div><div class="meta">${esc(new Date(r.t).toLocaleString())}${r.model ? " · " + esc(r.model) : ""}${r.cost ? " · $" + r.cost.toFixed(5) : ""}${r.tokens ? " · " + r.tokens + " tokens" : ""}</div></div>`).join("") || `<p class="muted small">No runs yet.</p>`;
}
function renderPub(a) {
  $("#pubDot").classList.toggle("on", a.published);
  $("#pubTxt").textContent = a.published ? `Published as @${a.handle}` : "Not published";
  $("#pubBtn").textContent = a.published ? "Unpublish" : "Publish to the network";
}
let runAbort = null;
async function runTask(q) {
  const a = agents().find((x) => x.id === currentId);
  if (!a) return;
  if (runsToday(a) >= a.limit) return toast(`Daily limit reached (${a.limit}). Resets at midnight UTC.`);
  const box = document.createElement("div"); box.className = "run";
  box.innerHTML = `<div class="q">${esc(q)}</div><div class="a">…</div><div class="meta">running on ${esc(engineFor(a.model))}</div>`;
  $("#runLog").querySelector("p")?.remove(); $("#runLog").prepend(box);
  $("#runBtn").disabled = true; $("#stopBtn").hidden = false; runAbort = new AbortController();
  try {
    const { text, usage } = await stream({ model: a.model, messages: [{ role: "system", content: sysPrompt(a) }, { role: "user", content: q }], signal: runAbort.signal, onText: (t) => setMd($(".a", box), t) });
    const run = { q, a: text, model: engineFor(a.model), t: Date.now(), day: today(), cost: usage?.cost || 0, tokens: usage?.total_tokens || 0 };
    saveAgents(agents().map((x) => (x.id === a.id ? { ...x, runs: [run, ...(x.runs || [])].slice(0, 50) } : x)));
    renderRuns(agents().find((x) => x.id === a.id)); updatePreview(agents().find((x) => x.id === a.id));
  } catch (e) {
    $(".meta", box).textContent = (e.name === "AbortError" ? "stopped" : "not run") + " · " + engineFor(a.model);
    if (e.name === "AbortError") $(".a", box).textContent = "Stopped.";
    else { box.classList.add("failed"); showRunError($(".a", box), e, () => { box.remove(); runTask(q); }); }
  }
  $("#runBtn").disabled = false; $("#stopBtn").hidden = true; runAbort = null;
}
$("#taskForm").onsubmit = (e) => { e.preventDefault(); const q = $("#taskIn").value.trim(); if (q) { $("#taskIn").value = ""; runTask(q); } };
$("#stopBtn").onclick = () => runAbort?.abort();
$("#pubBtn").onclick = () => {
  const a = agents().find((x) => x.id === currentId);
  if (a.published) { saveAgents(agents().map((x) => (x.id === a.id ? { ...x, published: false } : x))); renderPub({ ...a, published: false }); updatePreview({ ...a, published: false }); return; }
  $("#handleIn").value = store.get("handle", "") || (wallet ? wallet.slice(0, 8) : "");
  $("#handleForm").hidden = false; $("#handleIn").focus();
};
$("#handleForm").onsubmit = (e) => {
  e.preventDefault(); const h = $("#handleIn").value.trim(); store.set("handle", h);
  saveAgents(agents().map((x) => (x.id === currentId ? { ...x, published: true, handle: h, pubAt: Date.now() } : x)));
  $("#handleForm").hidden = true; const a = agents().find((x) => x.id === currentId); renderPub(a); updatePreview(a); toast("Published to the network");
};
function resetWizard() {
  wiz.hidden = false; $("#steps").hidden = false; $("#templates").hidden = false; $("#runner").hidden = true; $("#handleForm").hidden = true; goStep(0);
}
$("#editBtn").onclick = () => {
  const a = agents().find((x) => x.id === currentId);
  Object.entries({ name: a.name, job: a.job, task: "", limit: a.limit }).forEach(([k, v]) => (wiz.elements[k].value = v));
  face = a.face; role = a.role;
  ["tier", "style", "tone", "length"].forEach((k) => { const r = wiz.querySelector(`[name=${k}][value="${a[k]}"]`); if (r) r.checked = true; });
  $("#modelSel").value = a.model; wiz.elements.honest.checked = a.honest;
  resetWizard(); updatePreview();
};
$("#newBtn").onclick = () => { currentId = null; applyTemplate("Custom agent"); resetWizard(); };
$("#delBtn").onclick = () => { if (!confirm("Delete this agent and its runs?")) return; saveAgents(agents().filter((x) => x.id !== currentId)); currentId = null; applyTemplate("Research scout"); resetWizard(); };

/* ---------------- network ---------------- */
const SEED = [
  { name: "chart-whisperer", handle: "voda", face: 1, role: "Market digest", points: 42, pubAt: Date.now() - 864e5 * 2 },
  { name: "meme-forge", handle: "wavey", face: 4, role: "Community bot", points: 31, pubAt: Date.now() - 864e5 * 3 },
  { name: "solidity-buddy", handle: "0xdeep", face: 3, role: "Code reviewer", points: 27, pubAt: Date.now() - 864e5 * 5 },
  { name: "bahasa-tutor", handle: "nusantara", face: 2, role: "Custom agent", points: 18, pubAt: Date.now() - 864e5 * 6 },
  { name: "help-desk", handle: "wavey", face: 0, role: "Support desk", points: 9, pubAt: Date.now() - 864e5 * 8 },
];
const ago = (t) => { const s = (Date.now() - t) / 1000; return s < 3600 ? Math.max(1, Math.round(s / 60)) + "m" : s < 86400 ? Math.round(s / 3600) + "h" : Math.round(s / 86400) + "d"; };
function renderNetwork() {
  const mine = agents().filter((a) => a.published).map((a) => ({ ...a, points: 0 }));
  const all = [...mine, ...SEED].sort((a, b) => b.pubAt - a.pubAt);
  $("#newest").innerHTML = all.slice(0, 5).map((a) => `<li>${faceImg(a.face)}<span><b style="font-weight:500">${esc(a.name)}</b> <span class="muted small">by @${esc(a.handle)}</span></span><em>${ago(a.pubAt)}</em></li>`).join("");
  const pts = {}; all.forEach((a) => (pts[a.handle] = (pts[a.handle] || 0) + (a.points || 0)));
  $("#creators").innerHTML = Object.entries(pts).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([h, p], i) => `<li><span class="mono muted">${i + 1}</span>@${esc(h)}<em>${p} pts</em></li>`).join("");
}
/* online counter across tabs of this browser */
const bc = "BroadcastChannel" in window ? new BroadcastChannel("voda_presence") : null;
const peers = new Map(), me = Math.random().toString(36).slice(2);
function presence() {
  const now = Date.now(); peers.set(me, now);
  for (const [k, t] of peers) if (now - t > 6000) peers.delete(k);
  $("#online").textContent = peers.size; $("#onlineWord").textContent = peers.size === 1 ? "person" : "people";
  bc?.postMessage(me);
}
if (bc) bc.onmessage = (e) => peers.set(e.data, Date.now());
setInterval(presence, 2000); presence();

/* ---------------- privacy ---------------- */
$("#privList").onclick = (e) => {
  const b = e.target.closest("[data-p]"); if (!b) return;
  $$("#privList button").forEach((x) => x.classList.toggle("on", x === b));
  $$(".priv-card").forEach((c) => c.classList.toggle("on", c.dataset.c === b.dataset.p));
};

/* ---------------- CTA dots ---------------- */
(function dots() {
  const c = $("#dots"), g = c.getContext("2d"); let w, h, pts = [];
  function size() { w = c.width = c.offsetWidth * devicePixelRatio; h = c.height = c.offsetHeight * devicePixelRatio; pts = []; for (let x = 6; x < w; x += 14 * devicePixelRatio) for (let y = 6; y < h; y += 14 * devicePixelRatio) pts.push([x, y, Math.random() * 6.28]); }
  size(); addEventListener("resize", size);
  (function draw(t) {
    g.clearRect(0, 0, w, h);
    const dark = document.documentElement.dataset.theme === "dark";
    for (const [x, y, p] of pts) {
      const a = (Math.sin(t / 900 + p + x / 300) + 1) / 2;
      g.fillStyle = dark ? `rgba(140,147,255,${0.08 + a * 0.35})` : `rgba(74,63,216,${0.05 + a * 0.28})`;
      g.beginPath(); g.arc(x, y, 1.3 * devicePixelRatio, 0, 6.28); g.fill();
    }
    requestAnimationFrame(draw);
  })(0);
})();

/* ---------------- mascot eyes ---------------- */
$$("img.eyes").forEach((img, i) => {
  const w = document.createElement("span");
  w.className = "vm " + img.className.replace("eyes", "").trim();
  if (img.id) { w.id = img.id; img.removeAttribute("id"); }
  if (img.getAttribute("style")) { w.setAttribute("style", img.getAttribute("style")); img.removeAttribute("style"); }
  w.style.setProperty("--delay", -(i * 1.3) + "s");
  w.setAttribute("role", "img"); w.setAttribute("aria-label", img.alt || "VODA mascot");
  img.className = ""; img.alt = ""; img.src = "assets/voda-base.png";
  img.replaceWith(w); w.append(img);
  const eyes = document.createElement("span"); eyes.className = "vm-eyes";
  eyes.innerHTML = '<span class="vm-look"><i></i><i></i></span>';
  w.append(eyes);
});
/* hero mascot follows the cursor, then goes back to glancing around */
(() => {
  const m = $("#mascot"); if (!m) return; let idle;
  $(".hero").addEventListener("pointermove", (e) => {
    const r = m.getBoundingClientRect(), cx = r.left + r.width * 0.55;
    const t = Math.max(-1, Math.min(0, (e.clientX - cx) / (r.width * 1.2)));
    m.classList.add("following"); m.style.setProperty("--lx", (t * 12).toFixed(2) + "cqw");
    clearTimeout(idle); idle = setTimeout(() => m.classList.remove("following"), 1800);
  });
})();
$("#mascot").onclick = () => { const s = $("#say"); s.textContent = LINES[li = (li + 1) % LINES.length]; s.style.animation = "none"; s.offsetHeight; s.style.animation = ""; };

/* ---------------- wallet ---------------- */
const KNOWN_WALLETS = [
  { name: "MetaMask", icon: "assets/wallets/metamask.svg", rdns: "io.metamask", color: "#f6851b", url: "https://metamask.io/download/", deep: (u) => `https://metamask.app.link/dapp/${u.replace(/^https?:\/\//, "")}` },
  { name: "Rabby Wallet", icon: "assets/wallets/rabby.svg", rdns: "io.rabby", color: "#7084ff", url: "https://rabby.io/" },
  { name: "Coinbase Wallet", icon: "assets/wallets/coinbase.svg", rdns: "com.coinbase.wallet", color: "#0052ff", url: "https://www.coinbase.com/wallet/downloads", deep: (u) => `https://go.cb-w.com/dapp?cb_url=${encodeURIComponent(u)}` },
  { name: "OKX Wallet", icon: "assets/wallets/okx.svg", rdns: "com.okex.wallet", color: "#111111", url: "https://www.okx.com/web3", deep: (u) => `okx://wallet/dapp/url?dappUrl=${encodeURIComponent(u)}` },
  { name: "Trust Wallet", icon: "assets/wallets/trust.svg", rdns: "com.trustwallet.app", color: "#3375bb", url: "https://trustwallet.com/download", deep: (u) => `https://link.trustwallet.com/open_url?coin_id=60&url=${encodeURIComponent(u)}` },
  { name: "Phantom", icon: "assets/wallets/phantom.svg", rdns: "app.phantom", color: "#ab9ff2", url: "https://phantom.com/download", deep: (u) => `https://phantom.app/ul/browse/${encodeURIComponent(u)}?ref=${encodeURIComponent(u)}` },
  { name: "Rainbow", icon: "assets/wallets/rainbow.svg", rdns: "me.rainbow", color: "#ff5ca0", url: "https://rainbow.me/download" },
];
const detected = new Map(); // rdns -> { info, provider }
addEventListener("eip6963:announceProvider", (e) => { detected.set(e.detail.info.rdns, e.detail); if (!$("#walletModal").hidden && !wallet) renderWalletModal(); });
dispatchEvent(new Event("eip6963:requestProvider"));

let wallet = null, wProvider = null, wName = "", wIcon = "", wChain = null, wBal = { eth: null, token: null };
const isMobile = matchMedia("(max-width: 860px)").matches || /Android|iPhone|iPad/i.test(navigator.userAgent);

function walletOptions() {
  const list = [...detected.values()].map((d) => ({ name: d.info.name, icon: d.info.icon, rdns: d.info.rdns, provider: d.provider, installed: true }));
  if (!list.length && window.ethereum) list.push({ name: ethereum.isMetaMask ? "MetaMask" : "Browser wallet", icon: ethereum.isMetaMask ? "assets/wallets/metamask.svg" : "", rdns: "injected", provider: window.ethereum, installed: true });
  const others = KNOWN_WALLETS.filter((k) => !list.some((d) => d.rdns === k.rdns || d.name === k.name)).map((k) => ({ ...k, installed: false }));
  return { list, others };
}
const icon = (o) => (o.icon ? `<img src="${esc(o.icon)}" alt="" />` : `<span class="wm-ic" style="background:${o.color || "var(--fill)"}">${esc(o.name[0])}</span>`);

function renderWalletModal() {
  const body = $("#wmBody");
  if (wallet) {
    $("#wmTitle").textContent = "Your wallet";
    const wrong = wChain && wChain !== CONFIG.chain.id;
    body.innerHTML = `
      <div class="wm-acct">${wIcon ? `<img src="${esc(wIcon)}" alt="" style="width:44px;height:44px;margin:0 auto;border-radius:12px" />` : `<img src="assets/voda.png" alt="" style="width:56px;margin:0 auto" />`}
        <div class="addr">${esc(wallet)}</div><small class="muted">${esc(wName)} · ${wrong ? "chain " + wChain : CONFIG.chain.name}</small></div>
      ${wrong ? `<div class="wm-warn">You are on another network.<button class="btn btn-dark btn-sm" id="wmSwitch">Switch to ${esc(CONFIG.chain.name)}</button></div>` : ""}
      <div class="wm-bals"><div><span>ETH</span><b>${wBal.eth ?? "…"}</b></div>${CONFIG.token.address ? `<div><span>${esc(CONFIG.token.symbol)}</span><b>${wBal.token ?? "…"}</b></div>` : ""}</div>
      <div class="wm-list">
        <button class="wm-item" id="wmCopy"><span class="wm-ic" style="background:var(--fill)">⧉</span><b>Copy address</b></button>
        <a class="wm-item" href="${CONFIG.chain.explorer}/address/${esc(wallet)}" target="_blank" rel="noopener"><span class="wm-ic" style="background:var(--fill)">↗</span><b>View on explorer</b></a>
        <button class="wm-item" id="wmOther"><span class="wm-ic" style="background:var(--fill)">⇄</span><b>Change wallet</b></button>
        <button class="wm-item" id="wmOut"><span class="wm-ic" style="background:#d9365e">⏻</span><b>Disconnect</b></button>
      </div>`;
    $("#wmCopy").onclick = () => navigator.clipboard.writeText(wallet).then(() => toast("Address copied"));
    $("#wmOther").onclick = () => { disconnect(false); renderWalletModal(); };
    $("#wmOut").onclick = () => { disconnect(true); closeWalletModal(); };
    if ($("#wmSwitch")) $("#wmSwitch").onclick = () => switchChain(wProvider).then(refreshWallet);
    return;
  }
  $("#wmTitle").textContent = "Connect a wallet";
  const { list, others } = walletOptions();
  const here = location.href.split("#")[0];
  body.innerHTML = `
    ${list.length ? `<div class="wm-label">Detected in this browser</div><div class="wm-list">${list.map((o, i) => `<button class="wm-item" data-i="${i}">${icon(o)}<div><b>${esc(o.name)}</b><small>Connect to ${esc(CONFIG.chain.name)}</small></div><span class="tag ok">Installed</span></button>`).join("")}</div>` : ""}
    <div class="wm-label">${list.length ? "Other wallets" : "Choose a wallet"}</div>
    <div class="wm-list">${others.map((o) => {
      const href = isMobile && o.deep ? o.deep(here) : o.url;
      return `<a class="wm-item" href="${esc(href)}" target="_blank" rel="noopener">${icon(o)}<div><b>${esc(o.name)}</b><small>${isMobile && o.deep ? "Open this site in the app" : "Not installed"}</small></div><span class="tag">${isMobile && o.deep ? "Open" : "Install"}</span></a>`;
    }).join("")}</div>`;
  $$("#wmBody [data-i]").forEach((b) => (b.onclick = () => connectWith(list[+b.dataset.i], b)));
}
function openWalletModal() { renderWalletModal(); $("#walletModal").hidden = false; dispatchEvent(new Event("eip6963:requestProvider")); }
function closeWalletModal() { $("#walletModal").hidden = true; }
$("#walletBtn").onclick = openWalletModal;
$("#wmClose").onclick = closeWalletModal;
$("#walletModal").onclick = (e) => { if (e.target.id === "walletModal") closeWalletModal(); };
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("#walletModal").hidden) closeWalletModal(); });

async function switchChain(p) {
  try { await p.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chain.idHex }] }); }
  catch (e) {
    if (e.code === 4902 || /unrecognized|not added|unknown chain/i.test(e.message || ""))
      await p.request({ method: "wallet_addEthereumChain", params: [{ chainId: CONFIG.chain.idHex, chainName: CONFIG.chain.name, rpcUrls: [CONFIG.chain.rpc], nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, blockExplorerUrls: [CONFIG.chain.explorer] }] });
    else throw e;
  }
}
async function connectWith(o, btn) {
  btn?.classList.add("busy");
  try {
    const [addr] = await o.provider.request({ method: "eth_requestAccounts" });
    try { await switchChain(o.provider); } catch { /* user can switch later from the menu */ }
    try { await o.provider.request({ method: "personal_sign", params: ["0x" + [...new TextEncoder().encode(`Sign in to VODA\n\nThis is a free message, not a transaction.\nTime: ${new Date().toISOString()}`)].map((b) => b.toString(16).padStart(2, "0")).join(""), addr] }); } catch { /* signing is optional */ }
    useProvider(o, addr);
    store.set("wallet_rdns", o.rdns);
    toast(`Connected with ${o.name}`);
    renderWalletModal();
  } catch (e) { toast(e.code === 4001 ? "Request rejected in the wallet" : e.message || "Could not connect"); }
  btn?.classList.remove("busy");
}
function useProvider(o, addr) {
  if (wProvider && wProvider !== o.provider) { wProvider.removeListener?.("accountsChanged", onAccounts); wProvider.removeListener?.("chainChanged", onChain); }
  wProvider = o.provider; wName = o.name; wIcon = o.icon || "";
  wProvider.on?.("accountsChanged", onAccounts); wProvider.on?.("chainChanged", onChain);
  wallet = addr; refreshWallet();
}
function onAccounts(a) { if (a[0]) { wallet = a[0]; refreshWallet(); } else disconnect(true); }
function onChain(c) { wChain = parseInt(c, 16); refreshWallet(); }
async function refreshWallet() {
  if (!wallet) return;
  $("#walletDot").classList.add("on");
  $("#walletTxt").textContent = wallet.slice(0, 6) + "…" + wallet.slice(-4);
  try { wChain = parseInt(await wProvider.request({ method: "eth_chainId" }), 16); } catch {}
  try {
    const bal = await rpc("eth_getBalance", [wallet, "latest"]);
    wBal.eth = (Number(BigInt(bal)) / 1e18).toFixed(4);
    if (CONFIG.token.address) {
      const t = await rpc("eth_call", [{ to: CONFIG.token.address, data: "0x70a08231" + wallet.slice(2).toLowerCase().padStart(64, "0") }, "latest"]);
      wBal.token = (Number(BigInt(t)) / 1e18).toLocaleString("en-US", { maximumFractionDigits: 2 });
    }
    $("#walletTxt").textContent = `${wallet.slice(0, 6)}…${wallet.slice(-4)} · ${wBal.eth} ETH`;
  } catch {}
  if (!$("#walletModal").hidden) renderWalletModal();
}
function disconnect(forget) {
  wProvider?.request?.({ method: "wallet_revokePermissions", params: [{ eth_accounts: {} }] }).catch(() => {});
  wallet = null; wBal = { eth: null, token: null }; wChain = null;
  if (forget) store.set("wallet_rdns", "");
  $("#walletDot").classList.remove("on"); $("#walletTxt").textContent = "Connect wallet";
}
/* reconnect silently to the wallet used last time */
setTimeout(async () => {
  const rd = store.get("wallet_rdns", ""); if (!rd) return;
  const { list } = walletOptions(); const o = list.find((x) => x.rdns === rd) || list[0]; if (!o) return;
  try { const [a] = await o.provider.request({ method: "eth_accounts" }); if (a) useProvider(o, a); } catch {}
}, 400);

/* ---------------- init ---------------- */
applyTemplate("Research scout"); goStep(0); renderKeyState(); renderNetwork(); renderStats(); fillModelSelects();
loadModels(); loadChain(); setInterval(loadChain, 20000);
const last = agents()[0]; if (last) { currentId = last.id; showRunner(); }
