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
  if (score >= 80) return "text-good";
  if (score >= 50) return "text-warn";
  return "text-miss";
}

export default function ReportCard({
  summary,
  retrying,
  onRetryWeakSpots,
  onOpenCitation,
}: ReportCardProps) {
  const hasWeakSpots = summary.weak_chunk_ids.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <section className="rounded-2xl border border-rule bg-sheet p-6 sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium text-accent">
              {summary.source_session_id ? "Weak-spot retry complete" : "Session report"}
            </p>
            <h1 className="mt-1.5 font-serif text-3xl font-medium tracking-tight text-ink">
              {summary.note_title}
            </h1>
            <p className="mt-2 text-sm text-muted">
              Answered {summary.answered_count} of {summary.target_questions} questions
              in {summary.language_label}, taking {formatDuration(summary.duration_used_seconds)}.
            </p>
          </div>

          <div className="shrink-0 sm:text-right">
            <p className="text-xs text-muted">Overall mastery</p>
            <p
              className={`mt-1 font-mono text-5xl font-medium tracking-tight tabular-nums ${scoreColorClass(summary.mastery_score)}`}
            >
              {Math.round(summary.mastery_score)}%
            </p>
          </div>
        </div>

        <div className="mt-7 grid grid-cols-3 divide-x divide-rule rounded-xl border border-rule bg-desk/60">
          <div className="px-4 py-3.5 text-center sm:text-left">
            <p className="text-xs text-muted">Complete</p>
            <p className="mt-0.5 font-mono text-2xl font-medium text-good tabular-nums">
              {summary.counts.complete}
            </p>
          </div>
          <div className="px-4 py-3.5 text-center sm:text-left">
            <p className="text-xs text-muted">Partial</p>
            <p className="mt-0.5 font-mono text-2xl font-medium text-warn tabular-nums">
              {summary.counts.partial}
            </p>
          </div>
          <div className="px-4 py-3.5 text-center sm:text-left">
            <p className="text-xs text-muted">Missed</p>
            <p className="mt-0.5 font-mono text-2xl font-medium text-miss tabular-nums">
              {summary.counts.missed}
            </p>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          {hasWeakSpots ? (
            <button
              type="button"
              onClick={onRetryWeakSpots}
              disabled={retrying}
              className="rounded-xl bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {retrying
                ? "Preparing retry session..."
                : `Retry weak spots (${summary.weak_chunk_ids.length} ${
                    summary.weak_chunk_ids.length === 1 ? "section" : "sections"
                  })`}
            </button>
          ) : summary.answered_count > 0 ? (
            <span className="rounded-xl border border-good/30 bg-good/10 px-4 py-2 text-xs font-medium text-emerald-200">
              Strong recall across every answered section.
            </span>
          ) : null}

          <Link
            href="/"
            className="rounded-xl border border-rule-strong px-4 py-2.5 text-sm font-medium text-ink transition hover:bg-white/5"
          >
            Choose another note
          </Link>
        </div>
      </section>

      {summary.weak_spots.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-ink">
            Sections to revisit ({summary.weak_spots.length})
          </h2>
          <div className="divide-y divide-rule rounded-2xl border border-rule bg-sheet">
            {summary.weak_spots.map((turn) => (
              <div key={turn.id} className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">
                      Question {turn.turn_index + 1}, {turn.heading_path}
                    </p>
                    <p className="mt-1 font-serif text-lg leading-snug text-ink">
                      {turn.question}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {turn.prism_label && (
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-medium ${getPrismBadgeClass(turn.prism_label)}`}
                      >
                        {turn.prism_label}
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onOpenCitation({
                          title: `Question ${turn.turn_index + 1}`,
                          noteTitle: summary.note_title,
                          headingPath: turn.heading_path,
                          sourceSnippet: turn.source_snippet,
                          question: turn.question,
                          missedPoints: turn.missed_points,
                          keyPoints: turn.key_points,
                        })
                      }
                      className="rounded-md border border-rule-strong px-2.5 py-1 text-xs font-medium text-ink transition hover:bg-white/5"
                    >
                      View source
                    </button>
                  </div>
                </div>
                {turn.missed_points.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted">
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
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-ink">
            Sections answered completely ({summary.strengths.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            {summary.strengths.map((turn) => (
              <span
                key={turn.id}
                className="rounded-lg border border-good/25 bg-good/10 px-3 py-1.5 text-xs font-medium text-emerald-200"
              >
                {turn.heading}
              </span>
            ))}
          </div>
        </section>
      )}

      {summary.turns.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-ink">Turn-by-turn transcript</h2>
          <div className="divide-y divide-rule rounded-2xl border border-rule bg-sheet">
            {summary.turns.map((turn) => (
              <article key={turn.id} className="space-y-4 p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-muted">
                      Question {turn.turn_index + 1}, {turn.heading_path}
                    </p>
                    <p className="mt-1 font-serif text-lg leading-snug text-ink">
                      {turn.question}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenCitation({
                        title: `Question ${turn.turn_index + 1}`,
                        noteTitle: summary.note_title,
                        headingPath: turn.heading_path,
                        sourceSnippet: turn.source_snippet,
                        question: turn.question,
                        missedPoints: turn.missed_points,
                        keyPoints: turn.key_points,
                      })
                    }
                    className="rounded-md border border-rule-strong px-2.5 py-1 text-xs font-medium text-ink transition hover:bg-white/5"
                  >
                    View source
                  </button>
                </div>

                <PrismScoreCard score={turn.prism_scores} />

                <div className="space-y-2 text-sm leading-relaxed">
                  <p className="text-muted">
                    <span className="font-medium text-ink">Your answer: </span>
                    {turn.user_transcript}
                  </p>
                  {turn.feedback && (
                    <p className="text-muted">
                      <span className="font-medium text-ink">Feedback: </span>
                      {turn.feedback}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
