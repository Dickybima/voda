# VODA — The open intelligence network

Launch an AI agent in a minute, publish it, and let anyone run it. Built around Robinhood Chain.
Static site (no build step) plus a one-file local AI router.

## Halaman (index.html)
| Bagian | Isi |
|---|---|
| Hero | Judul pixel "The open intelligence network", kotak tab (Launch an agent / Gateway / Desktop app), chip kontrak $VODA, maskot V |
| Stats | Jumlah model & lab (live dari OpenRouter API), block & gas Robinhood Chain (live RPC) |
| Launch your agent | Template, wizard 4 langkah (Identity → Brain → Limits → Launch), pilih wajah, preview card, jalankan task, publish dengan handle |
| The network, live | Online now, newest agents, top creators |
| Models | Marquee harga model live: Cheapest / Newest / Free / Image |
| VODA Gateway | Penjelasan router lokal + jendela VODAStats (Models / Labs / Robinhood Chain) |
| VODA Chat | Chat live, streaming, pakai key OpenRouter milik pengguna |
| Privacy | Bagian gelap dengan 4 kartu |
| Take part / FAQ / CTA / Footer | Publish agent, Pools, FAQ, CTA, footer + toggle tema terang/gelap |

Agent dan run disimpan di `localStorage` browser. Agar "publish ke network" benar-benar terlihat oleh orang lain, perlu backend (misalnya Supabase).

## Konfigurasi
Edit `CONFIG` di `assets/js/site.js`:
- `token.address` — alamat kontrak $VODA (sekarang tampil "TBA")

## Jalankan
```bash
python3 -m http.server 8000
```

## VODA Gateway (`gateway/voda-gateway.js`)
```bash
node gateway/voda-gateway.js init sk-or-...
node gateway/voda-gateway.js keys add bot --budget 2 --route price --private
node gateway/voda-gateway.js start
```
Endpoint OpenAI-compatible di `http://127.0.0.1:8377/v1`. Config di `~/.voda/config.json` (mode 600), log biaya di `~/.voda/usage.jsonl` (`node gateway/voda-gateway.js usage`).

Font: Geist, Geist Mono, Geist Pixel (SIL Open Font License, lihat `assets/fonts/OFL-Geist.txt`).

Logo lab AI: [@lobehub/icons-static-svg](https://www.npmjs.com/package/@lobehub/icons-static-svg) (MIT), di `assets/labs/`.
Logo wallet: [@web3icons/core](https://www.npmjs.com/package/@web3icons/core) (MIT), di `assets/wallets/`.
Semua logo adalah merek dagang pemiliknya, dipakai hanya untuk menandai model/wallet masing-masing.
