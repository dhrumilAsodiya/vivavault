"use client";

import { useEffect } from "react";

export interface CitationPayload {
  title: string;
  noteTitle: string;
  headingPath: string;
  sourceSnippet: string;
  question: string;
  missedPoints: string[];
  keyPoints: string[];
  hideKeyPoints?: boolean;
}

interface CitationDrawerProps {
  citation: CitationPayload | null;
  onClose: () => void;
}

export default function CitationDrawer({
  citation,
  onClose,
}: CitationDrawerProps) {
  useEffect(() => {
    if (!citation) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [citation, onClose]);

  if (!citation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Grounded Note Citation"
    >
      <button
        type="button"
        aria-label="Close citation drawer"
        onClick={onClose}
        className="absolute inset-0 bg-black/70 backdrop-blur-[1px]"
      />

      <aside className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-zinc-800 bg-[#0d1017] shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-zinc-800 px-6 py-5">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-wider text-amber-300">
              Grounded Citation · {citation.title}
            </p>
            <h2 className="mt-1 truncate text-base font-semibold text-white">
              {citation.noteTitle}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {citation.headingPath}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-500/60 hover:text-white"
          >
            Close
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <div>
            <h3 className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
              Question
            </h3>
            <p className="text-sm leading-relaxed text-zinc-200">
              {citation.question}
            </p>
          </div>

          {citation.missedPoints.length > 0 && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
              <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-amber-300">
                What You Missed ({citation.missedPoints.length})
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-amber-50">
                {citation.missedPoints.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          {!citation.hideKeyPoints && citation.keyPoints.length > 0 && (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
              <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                Expected Key Points ({citation.keyPoints.length})
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-zinc-300">
                {citation.keyPoints.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="mb-2 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              Exact Markdown Note Snippet
            </h3>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-zinc-800 bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200">
              {citation.sourceSnippet}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
