# AGENTS.md — Coding Agent Instructions for VivaVault

This file defines the architecture, coding standards, and strict guardrails for AI coding agents working on **VivaVault**.

---

## 1. Project Context
- **Goal:** Build a Voice-First Markdown Study Viva Coach for the Sarvam Year-End Hackathon (5-day sprint: Dec 25–30).
- **Priority:** Working end-to-end demo over over-engineering. Keep dependencies minimal, code readable, and every phase runnable.

---

## 2. Repository Structure
```text
vivavault/
├── README.md
├── AGENTS.md
├── sample_notes/              # Pre-loaded sample .md notes (e.g., OS, CN, Book Summary) for instant demos
├── backend/
│   ├── app/
│   │   ├── main.py            # FastAPI entry point + CORS
│   │   ├── config.py          # Env vars (SARVAM_API_KEY, etc.)
│   │   ├── db.py              # SQLite connection & schema init
│   │   ├── models.py          # Pydantic schemas
│   │   ├── services/
│   │   │   ├── markdown_parser.py  # Heading-aware .md chunker
│   │   │   ├── sarvam_client.py    # Wrapper for Saaras, Prism, Sarvam 105B, Bulbul
│   │   │   └── viva_engine.py      # Orchestrates the 4-API viva loop
│   │   └── routers/
│   │       ├── notes.py       # POST /api/notes/upload, GET /api/notes
│   │       └── viva.py        # POST /api/viva/start, POST /api/viva/answer, GET /api/viva/summary
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── page.tsx       # Main dashboard (Note picker + Start Viva)
    │   │   └── viva/[id]/page.tsx  # Active Viva Room (Mic, Prism bars, Audio player, Citations)
    │   ├── components/
    │   │   ├── AudioRecorder.tsx   # MediaRecorder + Text Fallback toggle
    │   │   ├── PrismScoreCard.tsx  # Visual probability bars for Prism output
    │   │   ├── AudioPlayer.tsx     # Auto-plays Bulbul TTS audio
    │   │   └── CitationDrawer.tsx  # Shows exact Markdown snippet from notes
    │   └── lib/
    │       └── api.ts         # Typed fetch wrappers for FastAPI backend
    ├── package.json
    └── .env.local.example
```

---

## 3. Coding Conventions
- **Backend (Python / FastAPI):**
  - Use Python 3.11+ type hints everywhere.
  - Use the official `sarvamai` SDK (`AsyncSarvamAI`) for all Sarvam calls, pinned in `requirements.txt`, with explicit timeouts (30s). Check method signatures in the installed version.
  - Keep SQLite queries clean and parameterized (no heavy ORM required; `sqlite3` or `aiosqlite` is preferred for speed).
  - Never hardcode `SARVAM_API_KEY`. Always read from `config.py` / `.env`.
- **Frontend (Next.js / TypeScript / Tailwind):**
  - Strict TypeScript — no `any`.
  - Use functional components and clean Tailwind utility classes.
  - Design aesthetic: Clean, focused dark-mode study workspace (high contrast, minimal clutter, clear mic state: *Idle / Listening / Thinking / Speaking*).

---

## 4. Sarvam API Integration Rules
1. **All 4 APIs must be isolated in `backend/app/services/sarvam_client.py`:**
   - `transcribe_audio(audio_bytes, language_code)` → **Saaras**
   - `score_explanation(note_chunk, user_transcript)` → **Sarvam Prism** (returns label + probabilities for `Complete`, `Partial`, `Missed Key Concept`)
   - `generate_viva_response(note_chunk, user_transcript, prism_result, language)` → **Sarvam 105B** (returns concise spoken-friendly feedback + 1 follow-up question + missed bullet points)
   - `synthesize_speech(text, language_code, speaker)` → **Bulbul** (returns base64 audio or audio stream)
2. **Spoken-Friendly Prompts:** Instruct Sarvam 105B to keep spoken responses under 3–4 sentences, natural, and free of Markdown symbols (`**`, `#`, `-`) so Bulbul TTS reads them cleanly.
3. **Resilience:** Wrap every Sarvam API call in structured error handling. If TTS fails, still return the text feedback + Prism score so the UI never crashes during a live demo.
4. **Demo Safety:** Always support a **Text Input Fallback** on `/api/viva/answer` (accepting either `audio` file or `text_answer` string) so judges without a mic can test the full pipeline.

---

## 5. Git & Delivery Rules
- Do not commit `.env`, `venv/`, `node_modules/`, or `*.db` files.
- Keep commits atomic and descriptive (1 feature/phase per commit).
- Always include at least 2–3 rich sample Markdown files in `sample_notes/` so the app works out-of-the-box on first load.

---

## 6. Sarvam API Facts (checked 25 Dec 2026)
Before writing `sarvam_client.py`, read the current docs (index: https://docs.sarvam.ai/llms.txt). Do not guess request or response fields.
- **STT:** `POST https://api.sarvam.ai/speech-to-text`, multipart, header `api-subscription-key`. Max **30 seconds** per request. Accepts WebM. Model `saaras:v4`; check in the docs that the chosen `mode` (e.g. `codemix`) works with it.
- **Decisions:** `POST https://api.sarvam.ai/v2/systemone`, model `sarvam-prism`. Send a `state` (note chunk + transcript) and a `choice` question; it returns a probability per option and no text.
- **LLM:** model `sarvam-105b`.
- **TTS:** Bulbul. Confirm the current model ID, speakers and text length limit in the docs.

## 7. Product Rules
- Cap each recording at 30 seconds, with a visible countdown.
- "Hinglish" is a UI choice, not a language code: use code-mixed STT and a Hindi (`hi-IN`) voice.
- Generate and store the question and its 3-5 key points when the question is asked; score the answer against those points.
- If Prism fails, still return the LLM feedback.
- Test each Sarvam call with a small script and a real key before building UI on it. Never fake a response.

## 8. Model Choices
- STT: `saaras:v4`, `mode="codemix"`.
- LLM: `sarvam-105b-conversations` for spoken feedback and follow-ups (no reasoning, 32K context). Switch to `sarvam-105b` if grading or question quality is weak in testing.
- TTS: `bulbul:v4-flash` with a v4 persona ID from the voice catalog (v3 speaker names differ). Test English, Hindi and Gujarati first; fall back to `bulbul:v3` if a voice is missing or poor.
- Decisions: `sarvam-prism` through the SDK's decisions method, not chat completions.
- Keep model IDs in `config.py`.
