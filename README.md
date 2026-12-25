# VivaVault — Voice-First Markdown Study Viva Coach

**Turn passive Markdown study notes into an active, multilingual 5-minute spoken viva.**

Built for the **Sarvam Year-End Hackathon (Track: Learn a New Skill)**.

---

## The Problem
Students and developers take great notes in Markdown (Obsidian, VS Code, Notion exports), but passively rereading them creates an illusion of competence. Real retention happens when you **explain a concept out loud** and get grilled on the gaps—especially in the language you naturally think in (English, Hindi, Gujarati, or code-mixed Hinglish).

## The Solution
Point **VivaVault** at a folder of `.md` study notes (or upload a Markdown file). It reads your notes, picks a concept, and runs an interactive spoken viva:
1. You explain the concept out loud in **English, Hindi, or Gujarati**.
2. VivaVault transcribes your speech, **scores your mastery** against your actual notes, highlights exactly what you missed, and **asks a grounded follow-up question by voice**.

---

## Sarvam AI Stack (4 APIs)

| Sarvam Product | Role in VivaVault |
| :--- | :--- |
| **Saaras (STT)** | Transcribes the user's spoken explanation with automatic language detection and code-mix support (EN / HI / GU). |
| **Sarvam Prism (Decisions)** | Classifies the user's explanation against key concepts from the notes (`Complete`, `Partial`, `Missed Key Concept`) with real-time probability scores. |
| **Sarvam 105B (LLM)** | Extracts testable concepts from Markdown notes, evaluates conceptual gaps, and generates concise, spoken-friendly examiner feedback + follow-up questions. |
| **Bulbul (TTS)** | Synthesises the examiner's feedback and next question into natural Indic/English speech. |

---

## Architecture

```mermaid
flowchart LR
    A[Markdown Notes Folder] -->|Parse & Chunk| B[(SQLite DB)]
    C[User Voice / Mic] -->|Audio Blob| D[FastAPI Backend]
    D -->|1. Transcribe| E[Saaras STT]
    E -->|Transcript + Lang| F[Sarvam Prism]
    B -->|Ground Truth Chunks| F
    F -->|Mastery Score| G[Sarvam 105B]
    G -->|Feedback + Follow-up| H[Bulbul TTS]
    H -->|Audio + Score + Citations| I[Next.js Viva UI]
```

---

## Tech Stack
* **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS
* **Backend:** Python 3.11+, FastAPI, Uvicorn
* **Storage:** SQLite (notes, chunks, viva sessions, mastery history)
* **AI Layer:** Sarvam AI APIs (`Saaras`, `Prism`, `Sarvam 105B`, `Bulbul`)

---

## Local Setup

### 1. Prerequisites
* Node.js 18+
* Python 3.11+
* A Sarvam AI API Key (Indus / Sarvam Dashboard)

### 2. Clone & Configure Environment
```bash
git clone https://github.com/<your-username>/vivavault.git
cd vivavault
```

Create `backend/.env`:
```env
SARVAM_API_KEY=your_sarvam_api_key_here
DATABASE_URL=sqlite:///./vivavault.db
```

Create `frontend/.env.local`:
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

## MVP Features
- [ ] Ingest local `.md` files / folder upload and chunk by headings (`#`, `##`, `###`).
- [ ] Topic & language selector (`English`, `Hindi`, `Gujarati`, `Hinglish`).
- [ ] Browser mic recording with **text-input fallback** (for mic-free demos).
- [ ] Full Sarvam loop: `Saaras` → `Prism` → `Sarvam 105B` → `Bulbul`.
- [ ] Visual Prism mastery breakdown (`Complete` / `Partial` / `Missed Key Concept` probability bars).
- [ ] Grounded note citations showing the exact Markdown snippet you missed.
- [ ] 5-minute viva session summary & weak-spot report.
