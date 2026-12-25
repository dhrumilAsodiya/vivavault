# Build Plan

Leaderboard updates and social posts close at **12 AM IST on 30 Dec** (the night of the 29th). Commit every day.

## Phase 1 (25 Dec): Scaffold + first Sarvam call
FastAPI + SQLite backend, Next.js + Tailwind frontend, 2-3 files in `sample_notes/`, heading-based `markdown_parser.py`, Sarvam 105B asks the first question from a note. Public repo and first commit.

## Phase 2 (26 Dec): Voice in and out
`AudioRecorder.tsx` (30 s cap, text fallback), `POST /api/viva/answer` with Saaras, Sarvam 105B feedback, Bulbul audio in `AudioPlayer.tsx`.

## Phase 3 (27 Dec): Scoring and citations
Sarvam Prism in `viva_engine.py`, `PrismScoreCard.tsx`, `CitationDrawer.tsx`. First social post.

## Phase 4 (28 Dec): Full viva
5-minute timer, 3-5 questions, report card, "Retry Weak Spots". Second social post with a demo clip.

## Phase 5 (29 Dec, finish before midnight): Ship
UI polish, error fallbacks, deploy a live link, README screenshots, 60-90 s demo video, final update and product feedback.

## 30 Dec
Final submission only (details are to be shared on Discord).
