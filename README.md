# Chandru Video Studio — AI Video Generator

A full-stack, 24/7 publicly accessible **AI Video Generation SaaS** supporting **Text-to-Video** and **Image-to-Video** using free cloud infrastructure—without using your personal computer's CPU/GPU for inference.

## Features

- **Text-to-Video Studio:** Prompt editor with character counter, camera motion presets (`Default`, `Push In`, `Pan Right`, `Orbit`, `Drone`), aspect ratio (`16:9`, `9:16`, `1:1`), `480p` quality, `3s–5s` duration, model selection, and advanced settings (`negative_prompt`, `guidance_scale`, `steps`).
- **Image-to-Video Studio (`Wan2.1-I2V-14B-480P`):** Drag-and-drop JPG/JPEG/PNG upload (up to 10 MB with magic-byte validation), live image preview, replace/remove controls, and motion prompt editor.
- **3D Cinema Viewport & Media Library:** Interactive cinema player with fullscreen support, real duration/resolution metadata, MP4 export, search & category/status filters (`All`, `T2V`, `I2V`, `Completed`, `Failed`), and delete with confirmation.
- **User Accounts & Gmail OTP Verification:** Sign up, login, 6-digit Gmail OTP verification (via `cloudflare:sockets` TLS SMTP), PBKDF2 password hashing, HMAC-SHA256 session tokens, and per-user video history.
- **Live System Monitoring (`/api/system`):** Real-time Cloudflare D1 queue counts and live Hugging Face Space runtime & GPU availability.
- **Responsive Multi-Theme UI:** Desktop tri-pane studio, mobile bottom navigation bar, toast notifications, loading skeletons, and 3 live themes (*Obsidian Amber*, *Cobalt Slate*, *Emerald Studio*).

---

## System Architecture

```text
React + Vite + Tailwind Frontend (Cloudflare Pages)
        │  REST API + Adaptive 3s Polling
        ▼
Cloudflare Worker API Gateway (TypeScript)
   ├── Cloudflare D1 (Users, Email OTPs, Jobs, Rate Limits)
   ├── Cloudflare KV (Uploaded Images & Generated MP4s)
   ├── Gmail SMTP TLS (6-Digit OTP Email Verification)
   └── Hugging Face ZeroGPU Spaces (/gradio_api/call)
         ├── T2V: Lightricks/ltx-video-distilled (zero-a10g)
         └── I2V: multimodalart/wan2-1-fast (Wan2.1-I2V-14B, zero-a10g)
```

---

## Project Structure

```text
├── frontend/          # React 19 + Vite + Tailwind CSS + Lucide + Axios UI
├── worker/            # Cloudflare Worker (TypeScript), D1 schema.sql, Vitest tests
├── backend/           # Python FastAPI + Pydantic dev/testing backend + Pytest
├── hf_space/          # Standalone Gradio ZeroGPU Space (for HF PRO self-hosting)
├── .env.example       # Environment variable & secret template (no real keys)
├── .coderabbit.yaml   # CodeRabbit automated PR review rules
└── .gitignore         # Excludes .env, .dev.vars, node_modules, .venv, dist
```

---

## Free-Tier Notes & Limitations

- **Hugging Face ZeroGPU (Free Account):** Daily free GPU quota is limited and consumed on a reservation basis (especially for `14B` models). When quota is exhausted or a Space times out, the app reports the exact error cleanly and **never** silently falls back to paid APIs.
- **Cardless Cloudflare Storage:** Uses **Cloudflare KV** (`wan21-media-kv`, up to 25 MiB per object) and **Cloudflare D1** so no credit/debit card is required.
- **Real-Time Updates:** Uses adaptive 3-second HTTP polling (rather than WebSockets) while jobs are `queued` or `processing`.
- **Dev Sandbox:** If developing on a temporary cloud sandbox (such as InstaBox), use it only for development/testing—do not download large model checkpoints onto it.

---

## Local Development Setup

### 1. Environment Variables
Copy `.env.example` to `.env` (and `worker/.dev.vars` for local Wrangler dev). **Never commit `.env` or `.dev.vars`.**

```ini
HF_TOKEN="hf_your_read_token"
GMAIL_USER="your_email@gmail.com"
GMAIL_APP_PASSWORD="your_16_char_app_password"
AUTH_SECRET="your_random_32_char_secret"
```

### 2. Cloudflare Worker (`worker/`)
```bash
cd worker
npm install
npx wrangler d1 execute wan21-db --local --file=./schema.sql
npm run typecheck
npm test
npm run dev
```

### 3. React Frontend (`frontend/`)
```bash
cd frontend
npm install
npm test
npm run dev
```
The Vite dev server runs on `http://localhost:5173` and proxies `/api/*` to the configured Worker URL.

### 4. Python FastAPI Dev Backend (`backend/`, optional)
```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux:   source .venv/bin/activate
pip install -r requirements.txt
pytest -v
uvicorn app.main:app --reload --port 8000
```

---

## 24/7 Production Deployment (Cloudflare)

1. **Provision D1 & KV:**
   ```bash
   cd worker
   npx wrangler login
   npx wrangler d1 create wan21-db
   npx wrangler kv namespace create wan21-media-kv
   # Update database_id and kv id in worker/wrangler.toml
   npx wrangler d1 execute wan21-db --remote --file=./schema.sql
   ```

2. **Set Worker Secrets:**
   ```bash
   npx wrangler secret put HF_TOKEN
   npx wrangler secret put GMAIL_USER
   npx wrangler secret put GMAIL_APP_PASSWORD
   npx wrangler secret put AUTH_SECRET
   ```

3. **Deploy Worker:**
   ```bash
   npm run deploy
   ```

4. **Build & Deploy Frontend to Cloudflare Pages:**
   ```bash
   cd ../frontend
   VITE_API_BASE_URL=https://your-worker.your-subdomain.workers.dev npm run build
   npx wrangler pages deploy dist --project-name chandru-video-studio
   ```

---

## Testing

- **Worker TypeScript & Unit Tests:** `cd worker && npm run typecheck && npm test`
- **Frontend Unit Tests & Production Build:** `cd frontend && npm test && npm run build`
- **FastAPI Backend Tests:** `cd backend && pytest -v`
