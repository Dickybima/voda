// ===== Config =====
const CONFIG = {
  chainIdHex: "0x1237", // Robinhood Chain mainnet (4663)
  chainName: "Robinhood Chain",
  rpcUrl: "https://rpc.mainnet.chain.robinhood.com",
  explorer: "https://robinhoodchain.blockscout.com",
  tokenAddress: "", // put the $VODA contract address here once deployed
};

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const short = (a) => a.slice(0, 6) + "…" + a.slice(-4);
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
}

// ===== Agents =====
const SEED = [
  { id: "seed-1", name: "Chart Whisperer", tagline: "Explains any token chart in plain words.", model: "openai/gpt-4o-mini", prompt: "You are Chart Whisperer, a calm market analyst. Explain price action, volume and risk in simple terms. Never give financial advice.", author: "voda" },
  { id: "seed-2", name: "Meme Forge", tagline: "Spits out meme ideas and captions on demand.", model: "openai/gpt-4o-mini", prompt: "You are Meme Forge, a witty meme writer. Reply with short, punchy meme concepts and captions.", author: "voda" },
  { id: "seed-3", name: "Solidity Buddy", tagline: "Reviews smart contracts for common bugs.", model: "anthropic/claude-sonnet-4.5", prompt: "You are Solidity Buddy, a careful smart contract reviewer. Point out bugs, risks and gas improvements clearly.", author: "voda" },
  { id: "seed-4", name: "Bahasa Tutor", tagline: "Belajar bahasa Inggris santai, dijelaskan dalam Bahasa Indonesia.", model: "google/gemini-2.5-flash", prompt: "Kamu adalah tutor bahasa Inggris yang santai. Jelaskan dalam Bahasa Indonesia dan beri contoh kalimat.", author: "voda" },
];
const loadMine = () => JSON.parse(localStorage.getItem("voda_agents") || "[]");
const saveMine = (a) => localStorage.setItem("voda_agents", JSON.stringify(a));
const allAgents = () => [...loadMine(), ...SEED];

function renderAgents() {
  const q = $("#search").value.trim().toLowerCase();
  const list = allAgents().filter((a) => !q || (a.name + a.tagline + a.model).toLowerCase().includes(q));
  $("#agentGrid").innerHTML = list.length
    ? list.map((a) => `
      <div class="card agent">
        <div class="agent-top">
          <div class="agent-avatar">${esc(a.name[0]?.toUpperCase())}</div>
          <div><h3>${esc(a.name)}</h3><span class="tag">${esc(a.model)}</span></div>
        </div>
        <p>${esc(a.tagline || "No tagline.")}</p>
        <div class="agent-meta">
          <span>by ${esc(a.author.startsWith("0x") ? short(a.author) : a.author)}</span>
          <span>${a.id.startsWith("seed") ? "" : `<button class="del" data-del="${esc(a.id)}">delete</button>`}
          <button class="btn btn-ghost" data-run="${esc(a.id)}">Run</button></span>
        </div>
      </div>`).join("")
    : `<p class="muted">No agents match “${esc(q)}”.</p>`;
  $("#statAgents").textContent = allAgents().length;
}

$("#agentGrid").addEventListener("click", (e) => {
  const run = e.target.closest("[data-run]");
  const del = e.target.closest("[data-del]");
  if (run) openChat(allAgents().find((a) => a.id === run.dataset.run));
  if (del && confirm("Delete this agent?")) {
    saveMine(loadMine().filter((a) => a.id !== del.dataset.del));
    renderAgents();
  }
});
$("#search").addEventListener("input", renderAgents);

// Launch form + live preview
const form = $("#launchForm");
form.addEventListener("input", () => {
  const d = new FormData(form);
  $("#pvName").textContent = d.get("name") || "Your agent";
  $("#pvTag").textContent = d.get("tagline") || "Tagline appears here.";
  $("#pvModel").textContent = d.get("model");
  $("#pvAvatar").textContent = (d.get("name") || "V")[0].toUpperCase();
});
form.addEventListener("submit", (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  const agent = { id: "a-" + Date.now(), ...d, author: wallet || "anon" };
  saveMine([agent, ...loadMine()]);
  form.reset(); form.dispatchEvent(new Event("input"));
  renderAgents();
  toast(`“${agent.name}” published 🚀`);
  location.hash = "#explore";
});

// ===== Gateway key =====
const getKey = () => localStorage.getItem("voda_or_key") || "";
function renderKey() {
  const k = getKey();
  $("#keyStatus").textContent = k ? `Key saved (…${k.slice(-4)}). Stored only in this browser.` : "No key saved.";
}
$("#saveKey").onclick = () => {
  const v = $("#keyInput").value.trim();
  if (!v) return toast("Paste your OpenRouter key first");
  localStorage.setItem("voda_or_key", v); $("#keyInput").value = ""; renderKey(); toast("Key saved locally");
};
$("#clearKey").onclick = () => { localStorage.removeItem("voda_or_key"); renderKey(); };

// ===== Chat =====
let current = null, history = [];
function addMsg(role, text) {
  const m = document.createElement("div");
  m.className = "msg " + role; m.textContent = text;
  $("#chatLog").appendChild(m); $("#chatLog").scrollTop = 1e9;
  return m;
}
function openChat(agent) {
  current = agent; history = [{ role: "system", content: agent.prompt }];
  $("#chatName").textContent = agent.name;
  $("#chatModel").textContent = agent.model;
  $("#chatAvatar").textContent = agent.name[0].toUpperCase();
  $("#chatLog").innerHTML = "";
  addMsg("sys", getKey() ? "Connected through your local gateway." : "Add your OpenRouter key in the Gateway section to chat.");
  $("#chatModal").hidden = false; $("#chatText").focus();
}
$("#closeChat").onclick = () => ($("#chatModal").hidden = true);
$("#chatModal").addEventListener("click", (e) => { if (e.target.id === "chatModal") $("#chatModal").hidden = true; });

$("#chatForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const text = $("#chatText").value.trim();
  if (!text) return;
  const key = getKey();
  if (!key) { $("#chatModal").hidden = true; location.hash = "#gateway"; return toast("Save an OpenRouter key first"); }
  $("#chatText").value = "";
  addMsg("user", text); history.push({ role: "user", content: text });
  const bot = addMsg("bot", "…");
  try {
    const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: "Bearer " + key, "Content-Type": "application/json", "X-Title": "VODA" },
      body: JSON.stringify({ model: current.model, messages: history, stream: true }),
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error?.message || res.statusText);
    const reader = res.body.getReader(); const dec = new TextDecoder();
    let buf = "", out = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      const lines = buf.split("\n"); buf = lines.pop();
      for (const l of lines) {
        if (!l.startsWith("data: ") || l === "data: [DONE]") continue;
        try { out += JSON.parse(l.slice(6)).choices?.[0]?.delta?.content || ""; } catch {}
        bot.textContent = out || "…"; $("#chatLog").scrollTop = 1e9;
      }
    }
    history.push({ role: "assistant", content: out });
  } catch (err) {
    bot.className = "msg sys"; bot.textContent = "Error: " + err.message;
    history.pop();
  }
});

// ===== Wallet =====
let wallet = null;
async function connectWallet() {
  if (!window.ethereum) return toast("No wallet found — install MetaMask or Rabby");
  try {
    const [addr] = await ethereum.request({ method: "eth_requestAccounts" });
    try {
      await ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CONFIG.chainIdHex }] });
    } catch (e) {
      if (e.code === 4902) {
        await ethereum.request({ method: "wallet_addEthereumChain", params: [{
          chainId: CONFIG.chainIdHex, chainName: CONFIG.chainName, rpcUrls: [CONFIG.rpcUrl],
          nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, blockExplorerUrls: [CONFIG.explorer],
        }] });
      }
    }
    setWallet(addr);
  } catch (e) { toast(e.message || "Wallet connection cancelled"); }
}
async function setWallet(addr) {
  wallet = addr;
  $("#walletBtn").textContent = short(addr);
  $("#balAddr").textContent = addr;
  const bal = await rpc("eth_getBalance", [addr, "latest"]);
  if (bal) $("#balEth").textContent = (Number(BigInt(bal)) / 1e18).toFixed(4) + " ETH";
}
$("#walletBtn").onclick = () => (wallet ? toast("Connected: " + short(wallet)) : connectWallet());

async function rpc(method, params = []) {
  try {
    const r = await fetch(CONFIG.rpcUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
    return (await r.json()).result;
  } catch { return null; }
}
async function tickBlock() {
  const b = await rpc("eth_blockNumber");
  if (b) $("#statBlock").textContent = "#" + parseInt(b, 16).toLocaleString();
}

// ===== Mascot =====
const lines = ["gm. need an agent?", "ship it, anon.", "my agents never sleep.", "0% fees. no cap.", "click me again 👀", "launch something cool."];
let li = 0;
$("#mascot").addEventListener("click", () => {
  li = (li + 1) % lines.length;
  const b = $("#bubble"); b.textContent = lines[li];
  b.style.animation = "none"; b.offsetHeight; b.style.animation = "";
});
document.addEventListener("mousemove", (e) => {
  const x = (e.clientX / innerWidth - 0.5) * 16, y = (e.clientY / innerHeight - 0.5) * 16;
  $("#mascot").style.translate = `${x}px ${y}px`;
});

// ===== Init =====
if (CONFIG.tokenAddress) $("#tokenAddr").textContent = CONFIG.tokenAddress;
renderAgents(); renderKey(); tickBlock(); setInterval(tickBlock, 15000);
if (window.ethereum) ethereum.request({ method: "eth_accounts" }).then((a) => a[0] && setWallet(a[0])).catch(() => {});
