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
  Complete: "border-good/35 bg-good/10 text-emerald-200",
  Partial: "border-warn/35 bg-warn/10 text-amber-200",
  "Missed Key Concept": "border-miss/35 bg-miss/10 text-rose-200",
};

const BAR_STYLES: Record<string, string> = {
  Complete: "bg-good",
  Partial: "bg-warn",
  "Missed Key Concept": "bg-miss",
};

function formatPercent(value: number): string {
  const clamped = Math.max(0, Math.min(1, value));
  return `${Math.round(clamped * 100)}%`;
}

export function getPrismBadgeClass(label: string): string {
  return BADGE_STYLES[label] ?? "border-rule-strong bg-sheet-raised text-muted";
}

export default function PrismScoreCard({
  score,
  prismError,
}: PrismScoreCardProps) {
  if (!score) {
    return (
      <div className="rounded-xl border border-rule bg-desk/60 px-4 py-3 text-xs text-muted">
        {prismError
          ? "Score unavailable for this turn. Written feedback is shown below."
          : "No score recorded for this turn."}
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-rule bg-desk/60 p-4">
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span
            className={`rounded-md border px-2.5 py-0.5 text-xs font-medium ${getPrismBadgeClass(score.label)}`}
          >
            {score.label}
          </span>
          <span className="text-xs text-muted tabular-nums">
            {formatPercent(score.confidence)} confidence
          </span>
        </div>
        <span className="text-xs text-subtle">Mastery breakdown</span>
      </div>

      <div className="space-y-2.5">
        {ORDERED_LABELS.map((label) => {
          const probability = score.probabilities[label] ?? 0;
          const pct = Math.max(0, Math.min(100, probability * 100));
          const isWinner = label === score.label;
          const barClass = BAR_STYLES[label] ?? "bg-muted";

          return (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className={isWinner ? "font-medium text-ink" : "text-muted"}>
                  {label}
                </span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    isWinner ? "font-medium text-ink" : "text-subtle"
                  }`}
                >
                  {pct.toFixed(1)}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${barClass} ${
                    isWinner ? "opacity-100" : "opacity-40"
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
