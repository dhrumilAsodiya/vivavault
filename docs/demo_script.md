# VivaVault — 60–90 Second Demo Video Script

Target length: **75 seconds**. Record at 1080p with mic enabled (or use Text Fallback if screen-recording audio is noisy).

## Shot List & Timing

| Time | On Screen | Narration / Action |
| :--- | :--- | :--- |
| **0:00–0:10** | Dashboard (`/`), showing 3 pre-loaded Markdown notes (`OS`, `CN`, `Atomic Habits`). | "Students reread Markdown notes and think they know the topic. **VivaVault** turns any `.md` note into an active 5-minute spoken viva powered by 4 Sarvam APIs." |
| **0:10–0:20** | Select **Operating Systems: Virtual Memory**, switch language to **Hinglish** (or **Gujarati**), pick **3 Qs**, click **Start 5-Minute Viva**. | "I pick my notes, choose English, Hindi, Gujarati, or Hinglish, and start a timed session." |
| **0:20–0:38** | Active Viva Room (`/viva/[id]`). Hit **Record Spoken Answer** (show live 30s countdown + *Listening* badge) and give a **partial** answer on purpose (e.g., explain paging/TLB, skip thrashing). Click **Stop & Submit**. | Speak a natural 10–15 s code-mixed answer. State pill moves *Listening → Thinking*. |
| **0:38–0:55** | **PrismScoreCard** renders `Partial` with real probability bars (`sarvam-prism`), **Examiner Feedback** + **Missed Points**, and **Bulbul** auto-plays the spoken reply (*Speaking* pill). | Let Bulbul speak 3–5 seconds aloud so judges hear the voice quality. |
| **0:55–1:05** | Click **View Citation** → slide-over `CitationDrawer` showing exact Markdown snippet + missed points. Press `Esc`. | "Every score and follow-up is grounded in the exact Markdown snippet from your own notes." |
| **1:05–1:18** | Click **Finish & Report** → **ReportCard** (Mastery %, Complete/Partial/Missed counts, Weak Spots) → click **Retry Weak Spots**. | "At the end, VivaVault builds a weak-spot report card and lets you drill only the sections you missed." |

## Screenshots to Capture for `README.md`
Save under `docs/screenshots/` and link in `README.md`:
1. `dashboard.png` — Note picker + upload button + language selector + 3/4/5 Qs selector.
2. `viva-room.png` — Active viva showing `PrismScoreCard`, transcript, examiner feedback, missed points, `AudioPlayer`, and 5:00 timer.
3. `citation-drawer.png` — Open `CitationDrawer` showing the exact Markdown snippet and missed points.
4. `report-card.png` — Completed session `ReportCard` with **Retry Weak Spots** CTA.
