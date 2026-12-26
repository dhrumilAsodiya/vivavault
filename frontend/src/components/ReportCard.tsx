"use client";

import Link from "next/link";
import type { CitationPayload } from "@/components/CitationDrawer";
import PrismScoreCard, {
  getPrismBadgeClass,
} from "@/components/PrismScoreCard";
import type { VivaSummaryResponse } from "@/lib/api";

interface ReportCardProps {
  summary: VivaSummaryResponse;
  retrying: boolean;
  onRetryWeakSpots: () => void;
  onOpenCitation: (citation: CitationPayload) => void;
}

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function scoreColorClass(score: number): string {
  if (score >= 80) return "text-emerald-300";
  if (score >= 50) return "text-amber-300";
  return "text-rose-300";
}

export default function ReportCard({
  summary,
  retrying,
  onRetryWeakSpots,
  onOpenCitation,
}: ReportCardProps) {
  const hasWeakSpots = summary.weak_chunk_ids.length > 0;

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-amber-300">
              Viva Report Card
              {summary.source_session_id ? " · Weak-Spot Retry" : ""}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-white">
              {summary.note_title}
            </h1>
            <p className="mt-1 text-sm text-zinc-400">
              {summary.answered_count} of {summary.target_questions} questions
              answered · {summary.language_label} ·{" "}
              {formatDuration(summary.duration_used_seconds)} elapsed
            </p>
          </div>

          <div className="flex flex-col items-start rounded-2xl border border-zinc-800 bg-zinc-950/80 px-6 py-4 sm:items-end">
            <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Mastery Score
            </span>
            <span
              className={`mt-1 font-mono text-4xl font-semibold ${scoreColorClass(summary.mastery_score)}`}
            >
              {Math.round(summary.mastery_score)}%
            </span>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-emerald-300">
              Complete
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-100">
              {summary.counts.complete}
            </p>
          </div>
          <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-amber-300">
              Partial
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-amber-100">
              {summary.counts.partial}
            </p>
          </div>
          <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 p-4">
            <p className="text-[11px] font-medium uppercase tracking-wider text-rose-300">
              Missed
            </p>
            <p className="mt-1 font-mono text-2xl font-semibold text-rose-100">
              {summary.counts.missed}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-zinc-800 pt-5">
          {hasWeakSpots ? (
            <button
              type="button"
              onClick={onRetryWeakSpots}
              disabled={retrying}
              className="rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {retrying
                ? "Building retry session..."
                : `Retry Weak Spots (${summary.weak_chunk_ids.length} ${
                    summary.weak_chunk_ids.length === 1 ? "section" : "sections"
                  })`}
            </button>
          ) : summary.answered_count > 0 ? (
            <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2 text-xs font-medium text-emerald-200">
              No weak spots flagged — strong recall across this viva.
            </span>
          ) : null}

          <Link
            href="/"
            className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm font-medium text-zinc-200 transition hover:border-amber-500/60 hover:text-white"
          >
            Start New Viva
          </Link>
        </div>
      </section>

      {summary.weak_spots.length > 0 && (
        <section className="flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-6">
          <h2 className="text-xs font-medium uppercase tracking-wider text-amber-300">
            Weak Spots to Revisit ({summary.weak_spots.length})
          </h2>
          <div className="space-y-3">
            {summary.weak_spots.map((turn) => (
              <div
                key={turn.id}
                className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-medium text-zinc-300">
                      Q{turn.turn_index + 1} · {turn.heading_path}
                    </p>
                    <p className="mt-1 text-sm text-white">{turn.question}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {turn.prism_label && (
                      <span
                        className={`rounded border px-2 py-0.5 text-[11px] font-medium ${getPrismBadgeClass(turn.prism_label)}`}
                      >
                        {turn.prism_label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenCitation({
                          title: `Q${turn.turn_index + 1}`,
                          noteTitle: summary.note_title,
                          headingPath: turn.heading_path,
                          sourceSnippet: turn.source_snippet,
                          question: turn.question,
                          missedPoints: turn.missed_points,
                          keyPoints: turn.key_points,
                        })
                      }
                      className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] font-medium text-amber-300 hover:border-amber-500/60"
                    >
                      Citation
                    </button>
                  </div>
                </div>
                {turn.missed_points.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-zinc-300">
                    {turn.missed_points.map((point, idx) => (
                      <li key={idx}>{point}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {summary.strengths.length > 0 && (
        <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-6">
          <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-emerald-300">
            Strong Sections ({summary.strengths.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {summary.strengths.map((turn) => (
              <span
                key={turn.id}
                className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs text-emerald-100"
              >
                Q{turn.turn_index + 1}: {turn.heading}
              </span>
            ))}
          </div>
        </section>
      )}

      {summary.turns.length > 0 && (
        <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
          <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
            Full Session Breakdown
          </h2>
          <div className="space-y-4">
            {summary.turns.map((turn) => (
              <article
                key={turn.id}
                className="flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                      Q{turn.turn_index + 1} · {turn.heading_path}
                    </p>
                    <p className="mt-1 text-sm font-medium text-white">
                      {turn.question}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCitation({
                        title: `Q${turn.turn_index + 1}`,
                        noteTitle: summary.note_title,
                        headingPath: turn.heading_path,
                        sourceSnippet: turn.source_snippet,
                        question: turn.question,
                        missedPoints: turn.missed_points,
                        keyPoints: turn.key_points,
                      })
                    }
                    className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-[11px] text-amber-300 hover:border-amber-500/60"
                  >
                    View Citation
                  </button>
                </div>

                <PrismScoreCard score={turn.prism_scores} />

                <p className="text-xs text-zinc-400">
                  <span className="font-medium text-zinc-300">You said:</span>{" "}
                  {turn.user_transcript}
                </p>
                {turn.feedback && (
                  <p className="text-xs text-zinc-300">
                    <span className="font-medium text-amber-300">
                      Examiner:
                    </span>{" "}
                    {turn.feedback}
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
