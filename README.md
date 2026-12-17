# VODA — The Open Agent Network

Landing page + mini app: launch an AI agent, publish it, and let anyone run it. Built around Robinhood Chain.

## Fitur
- **Hero** dengan maskot VODA (animasi melayang, klik untuk ganti kata-kata)
- **Explore agents** — daftar agent + pencarian
- **Launch an agent** — form buat agent (nama, tagline, model, instruksi) dengan preview langsung; tersimpan di localStorage
- **Local gateway** — chat ke agent lewat OpenRouter memakai API key milik user (disimpan hanya di browser)
- **Connect wallet** — MetaMask/Rabby, otomatis switch/add Robinhood Chain (chain id 4663), tampil saldo ETH
- **Block counter** live dari RPC Robinhood Chain

## Jalankan
File statis, tanpa build:
```bash
python3 -m http.server 8000
```
Buka http://localhost:8000

## Konfigurasi
Edit `CONFIG` di `app.js` — isi `tokenAddress` setelah kontrak $VODA dideploy.
