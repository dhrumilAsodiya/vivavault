We are building **VivaVault**, a Voice-First Markdown Study Viva Coach for the Sarvam Year-End Hackathon (Dec 25–30).

Read `README.md`, `AGENTS.md` and `PLAN.md` first and follow all architectural, stack, and coding rules defined there.

### What We Are Building
A local-first web app (Next.js + TypeScript + Tailwind frontend, FastAPI + SQLite backend) where a user uploads or selects Markdown (`.md`) study notes, picks a language (`English`, `Hindi`, `Gujarati`, or `Hinglish`), and enters a 5-minute spoken viva:
1. The app picks a concept from the Markdown notes and asks the user to explain it.
2. The user speaks their explanation (or types it via a fallback toggle).
3. The backend runs the 4-API Sarvam pipeline:
   - **Saaras (STT):** Transcribes the user's speech and detects language.
   - **Sarvam Prism (Decisions):** Scores the explanation against the source note chunk (`Complete`, `Partial`, `Missed Key Concept`) with probability scores.
   - **Sarvam 105B (LLM):** Generates concise, spoken-friendly examiner feedback, identifies exact missed points, and asks one grounded follow-up question.
   - **Bulbul (TTS):** Synthesises the feedback and follow-up question into audio.
4. The frontend plays the audio, displays live Prism probability bars, shows the transcript, and highlights the exact Markdown snippet from the user's notes as a grounded citation.

### Execution Rules
- Work strictly **one phase at a time**.
- After completing each phase, stop, give me the exact commands to test it locally, and wait for my confirmation before moving to the next phase.
- Commit after each working phase. Tick a README feature only once it works.
- Start with **Phase 1** now.
