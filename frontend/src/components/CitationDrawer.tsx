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

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [citation, onClose]);

  if (!citation) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label="Source note citation"
    >
      <button
        type="button"
        aria-label="Close source panel"
        onClick={onClose}
        className="absolute inset-0 bg-black/65 backdrop-blur-[2px]"
      />

      <aside className="drawer-enter relative z-10 flex h-full w-full max-w-xl flex-col border-l border-rule-strong bg-sheet shadow-2xl">
        <header className="flex items-start justify-between gap-4 border-b border-rule px-6 py-5">
          <div className="min-w-0">
            <p className="text-xs font-medium text-accent">
              From your notes ({citation.title})
            </p>
            <h2 className="mt-1 truncate font-serif text-xl font-medium text-ink">
              {citation.noteTitle}
            </h2>
            <p className="mt-0.5 text-xs text-muted">{citation.headingPath}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-rule-strong px-3 py-1.5 text-xs font-medium text-ink transition hover:bg-white/5"
          >
            Close
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-6">
          <div>
            <h3 className="mb-1.5 text-xs font-medium text-muted">
              Question asked
            </h3>
            <p className="font-serif text-lg leading-relaxed text-ink">
              {citation.question}
            </p>
          </div>

          {citation.missedPoints.length > 0 && (
            <div className="rounded-xl border border-warn/30 bg-warn/10 p-4">
              <h3 className="mb-2 text-xs font-medium text-amber-200">
                Points missed ({citation.missedPoints.length})
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-amber-50/90">
                {citation.missedPoints.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          {!citation.hideKeyPoints && citation.keyPoints.length > 0 && (
            <div className="border-t border-rule pt-5">
              <h3 className="mb-2.5 text-xs font-medium text-muted">
                Expected key points ({citation.keyPoints.length})
              </h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-ink/90">
                {citation.keyPoints.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="border-t border-rule pt-5">
            <h3 className="mb-2.5 text-xs font-medium text-muted">
              Source Markdown excerpt
            </h3>
            <pre className="overflow-x-auto whitespace-pre-wrap rounded-xl border border-rule bg-desk p-4 font-mono text-xs leading-relaxed text-ink/90">
              {citation.sourceSnippet}
            </pre>
          </div>
        </div>
      </aside>
    </div>
  );
}
