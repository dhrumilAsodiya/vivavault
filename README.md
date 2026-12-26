# VivaVault — Voice-First Markdown Study Viva Coach

**Turn passive Markdown study notes into an active, multilingual 5-minute spoken viva.**

Built for the **Sarvam Year-End Hackathon (Track: Learn a New Skill)**.

---

## The Problem
Students and developers take great notes in Markdown (Obsidian, VS Code, Notion exports), but passively rereading them creates an illusion of competence. Real retention happens when you **explain a concept out loud** and get grilled on the gaps—especially in the language you naturally think in (English, Hindi, Gujarati, or code-mixed Hinglish).

## The Solution
Upload any `.md` study note (or pick one of the 3 built-in sample notes) and launch a timed **3–5 question spoken viva**:
1. **Sarvam 105B Conversations** picks a concept section, asks a spoken-friendly question, and stores 3–5 ground-truth key points.
2. You explain the concept out loud (30s cap with countdown) in **English, Hindi, Gujarati, or Hinglish** — or use the **Text Fallback** toggle.
3. The backend runs the full 4-API Sarvam loop: **Saaras → Sarvam Prism → Sarvam 105B → Bulbul**.
4. You see calibrated **Prism probability bars**, hear **Bulbul** speak concise examiner feedback and the next question, inspect exact **Markdown citations**, and finish with a **Weak-Spot Report Card** + one-click **Retry Weak Spots**.

---

## Sarvam AI Stack (4 APIs)

| Sarvam Product | Model ID | Role in VivaVault |
| :--- | :--- | :--- |
| **Saaras (STT)** | `saaras:v4` (`mode="codemix"`) | Transcribes spoken answers (max 30s) with automatic language detection and code-mix support (EN / HI / GU). |
| **Sarvam Prism (Decisions)** | `sarvam-prism` | Classifies answers against stored key points (`Complete`, `Partial`, `Missed Key Concept`) with calibrated probabilities. Non-blocking fallback if Prism fails. |
| **Sarvam 105B (LLM)** | `sarvam-105b-conversations` (fallback: `sarvam-105b`) | Generates grounded viva questions, key points, spoken-friendly feedback (no Markdown symbols), missed points, and follow-up questions. |
| **Bulbul (TTS)** | `bulbul:v4-flash` (fallback: `bulbul:v3`) | Synthesises examiner feedback and follow-ups into natural English, Hindi (`hi-IN` also for Hinglish), and Gujarati speech. Non-blocking fallback if TTS fails. |

---

## Architecture

```mermaid
flowchart LR
    A[Markdown Notes] -->|Heading Parser| B[(SQLite DB)]
    C[User Voice / Text] -->|30s Blob or Text| D[FastAPI Backend]
    D -->|1. Transcribe| E[Saaras v4]
    E -->|Transcript + Lang| F[Sarvam Prism]
    B -->|Chunk + Key Points| F
    F -->|Mastery Probabilities| G[Sarvam 105B Conversations]
    G -->|Feedback + Follow-up| H[Bulbul v4 Flash]
    H -->|Audio + Score + Citations| I[Next.js Viva UI]
```

---

## API Endpoints

| Method | Path | Purpose |
| :--- | :--- | :--- |
| `GET` | `/api/health` | Service status, API key presence check, active model IDs |
| `GET` | `/api/notes` | List seeded & uploaded Markdown notes with section counts |
| `GET` | `/api/notes/{note_id}` | Fetch parsed `#` / `##` / `###` sections for a note |
| `POST` | `/api/notes/upload` | Upload a UTF-8 `.md` file (up to 2 MB) |
| `POST` | `/api/viva/start` | Start a 3–5 question timed viva and generate Q1 + key points |
| `POST` | `/api/viva/answer` | Submit `audio` (or `text_answer`) for full 4-API turn processing |
| `GET` | `/api/viva/summary?session_id=N` | Report card with mastery score, counts, strengths, and weak spots |
| `POST` | `/api/viva/{session_id}/complete` | Complete a session early (or on timer expiry) and return summary |
| `POST` | `/api/viva/{session_id}/retry-weak` | Start a focused retry session targeting weak sections |
| `GET` | `/api/viva/{session_id}` | Retrieve full session state (survives page refresh) |

---

## Tech Stack
* **Frontend:** Next.js 15 (App Router), React 19, TypeScript (strict), Tailwind CSS v4
* **Backend:** Python 3.11+, FastAPI, Uvicorn, `sarvamai` SDK (`AsyncSarvamAI`)
* **Storage:** SQLite (notes, heading chunks, viva sessions, turns, Prism scores)
* **AI Layer:** Sarvam AI APIs (`Saaras`, `Sarvam Prism`, `Sarvam 105B`, `Bulbul`)

---

## Local Setup

### 1. Prerequisites
* Node.js 18+
* Python 3.11+
* A Sarvam AI API key

### 2. Clone & Configure Environment
```bash
git clone https://github.com/dhrumilAsodiya/vivavault.git
cd vivavault
```

Create `backend/.env` (from `backend/.env.example`):
```env
SARVAM_API_KEY=your_sarvam_api_key_here
DATABASE_URL=sqlite:///./vivavault.db
CORS_ORIGINS=http://localhost:3000
```

Create `frontend/.env.local` (from `frontend/.env.local.example`):
```env
NEXT_PUBLIC_API_URL=http://localhost:8000
```

### 3. Run Backend (FastAPI)
```bash
cd backend
python -m venv venv
# Windows:
venv\Scripts\activate
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

### 4. Run Frontend (Next.js)
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Deployment

### Backend (Render / Railway)
* **One-click Blueprint (Render):** `render.yaml` is included at the repo root (**New → Blueprint** → select this repo).
* **Root directory:** `backend`
* **Build command:** `pip install -r requirements.txt`
* **Start command:** uses `backend/Procfile` (`uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}`)
* **Environment variables:**
  * `SARVAM_API_KEY` — your Sarvam API key (secret, server-side only)
  * `DATABASE_URL` — `sqlite:///./vivavault.db` (ephemeral on Render free tier — uploaded notes & sessions reset on restart/spin-down; the 3 bundled `sample_notes/` auto-reseed on startup)
  * `CORS_ORIGINS` — your deployed Vercel URL (e.g. `https://vivavault.vercel.app`)
  * `RATE_LIMIT_PER_MINUTE` (`12`), `RATE_LIMIT_PER_DAY` (`60`), `RATE_LIMIT_GLOBAL_PER_DAY` (`300`) — protects Sarvam credits
* **Health check path:** `/api/health`

### Frontend (Vercel)
* **Root directory:** `frontend`
* **Framework preset:** Next.js
* **Environment variable:** `NEXT_PUBLIC_API_URL` = your deployed backend URL (no trailing slash)

---

## Screenshots & Demo Video
* Demo script & screenshot checklist: [`docs/demo_script.md`](docs/demo_script.md)
* Add captured screenshots to `docs/screenshots/` and embed them here:
  * Dashboard (`docs/screenshots/dashboard.png`)
  * Active Viva Room with Prism bars & audio player (`docs/screenshots/viva-room.png`)
  * Grounded Citation Drawer (`docs/screenshots/citation-drawer.png`)
  * Report Card & Retry Weak Spots (`docs/screenshots/report-card.png`)

---

## MVP Features
- [x] Ingest `.md` files and pre-loaded sample notes, chunked by headings (`#`, `##`, `###`).
- [x] Topic, optional section, session length (3–5 Qs), and language selector (`English`, `Hindi`, `Gujarati`, `Hinglish`).
- [x] Browser mic recording (30s hard cap + countdown) with **text-input fallback** (for mic-free demos).
- [x] Full Sarvam loop: `Saaras` → `Prism` → `Sarvam 105B` → `Bulbul`, with graceful fallbacks when Prism or TTS fail.
- [x] Visual Prism mastery breakdown (`Complete` / `Partial` / `Missed Key Concept` probability bars).
- [x] Grounded note citations slide-over drawer showing the exact Markdown snippet and missed points.
- [x] 5-minute viva timer, session report card, and **Retry Weak Spots** mode.
- [ ] Batch folder upload (single `.md` upload is currently supported).

---

## Product Feedback (Hackathon Submission)
*(Add your final observations on Saaras code-mix accuracy, Prism calibration, `sarvam-105b-conversations` latency, and Bulbul v4 Flash Gujarati/Hindi/English voices before final submission on Dec 30.)*
