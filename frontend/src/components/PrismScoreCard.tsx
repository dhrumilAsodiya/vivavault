"use client";

import type { PrismScoreOut } from "@/lib/api";

interface PrismScoreCardProps {
  score: PrismScoreOut | null;
  prismError?: string | null;
}

const ORDERED_LABELS: ReadonlyArray<string> = [
  "Complete",
  "Partial",
  "Missed Key Concept",
];

const BADGE_STYLES: Record<string, string> = {
  Complete: "border-emerald-500/40 bg-emerald-500/15 text-emerald-200",
  Partial: "border-amber-500/40 bg-amber-500/15 text-amber-200",
  "Missed Key Concept": "border-rose-500/40 bg-rose-500/15 text-rose-200",
};

const BAR_STYLES: Record<string, string> = {
  Complete: "bg-emerald-500",
  Partial: "bg-amber-500",
  "Missed Key Concept": "bg-rose-500",
};

function formatPercent(value: number): string {
  const clamped = Math.max(0, Math.min(1, value));
  return `${Math.round(clamped * 100)}%`;
}

export function getPrismBadgeClass(label: string): string {
  return (
    BADGE_STYLES[label] ??
    "border-zinc-700 bg-zinc-900 text-zinc-300"
  );
}

export default function PrismScoreCard({
  score,
  prismError,
}: PrismScoreCardProps) {
  if (!score) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-4 py-3 text-xs text-zinc-400">
        {prismError
          ? `Sarvam Prism score unavailable (${prismError}). Examiner feedback is still shown below.`
          : "No mastery score recorded for this turn."}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
            Mastery Breakdown
          </span>
          <span className="rounded bg-zinc-900 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
            {score.model_used}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className={`rounded-md border px-2.5 py-0.5 text-xs font-medium ${getPrismBadgeClass(score.label)}`}
          >
            {score.label}
          </span>
          <span className="font-mono text-[11px] text-zinc-400">
            {formatPercent(score.confidence)} conf
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        {ORDERED_LABELS.map((label) => {
          const probability = score.probabilities[label] ?? 0;
          const pct = Math.max(0, Math.min(100, probability * 100));
          const isWinner = label === score.label;
          const barClass =
            BAR_STYLES[label] ?? "bg-zinc-500";

          return (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span
                  className={
                    isWinner ? "font-medium text-zinc-100" : "text-zinc-400"
                  }
                >
                  {label}
                </span>
                <span
                  className={`font-mono ${
                    isWinner ? "font-medium text-zinc-100" : "text-zinc-500"
                  }`}
                >
                  {pct.toFixed(1)}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800/90">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${barClass} ${
                    isWinner ? "opacity-100" : "opacity-45"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
