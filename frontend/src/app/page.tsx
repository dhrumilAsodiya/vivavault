"use client";

import { useRouter } from "next/navigation";
import { type ChangeEvent, useEffect, useRef, useState } from "react";
import {
  fetchHealth,
  fetchNoteDetail,
  fetchNotes,
  type HealthResponse,
  type LanguageChoice,
  type NoteDetail,
  type NoteSummary,
  startVivaSession,
  uploadNote,
} from "@/lib/api";

const LANGUAGE_OPTIONS: ReadonlyArray<{
  value: LanguageChoice;
  label: string;
  sublabel: string;
}> = [
  { value: "english", label: "English", sublabel: "en-IN" },
  { value: "hinglish", label: "Hinglish", sublabel: "Code-mixed · hi-IN voice" },
  { value: "hindi", label: "Hindi", sublabel: "hi-IN" },
  { value: "gujarati", label: "Gujarati", sublabel: "gu-IN" },
];

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<NoteDetail | null>(null);
  const [selectedChunkId, setSelectedChunkId] = useState<number | null>(null);
  const [language, setLanguage] = useState<LanguageChoice>("english");
  const [targetQuestions, setTargetQuestions] = useState<number>(5);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [loadingNotes, setLoadingNotes] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [starting, setStarting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      setLoadingNotes(true);
      setError(null);
      try {
        const [notesData, healthData] = await Promise.all([
          fetchNotes(),
          fetchHealth().catch(() => null),
        ]);
        if (!active) return;
        setNotes(notesData);
        setHealth(healthData);
        if (notesData.length > 0) {
          setSelectedNoteId(notesData[0].id);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not reach the VivaVault backend."
        );
      } finally {
        if (active) setLoadingNotes(false);
      }
    }
    void loadInitial();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (selectedNoteId === null) {
      setSelectedDetail(null);
      return;
    }
    let active = true;
    async function loadDetail(noteId: number) {
      setLoadingDetail(true);
      setSelectedChunkId(null);
      try {
        const detail = await fetchNoteDetail(noteId);
        if (active) setSelectedDetail(detail);
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load note sections."
          );
        }
      } finally {
        if (active) setLoadingDetail(false);
      }
    }
    void loadDetail(selectedNoteId);
    return () => {
      active = false;
    };
  }, [selectedNoteId]);

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadNote(file);
      const updatedNotes = await fetchNotes();
      setNotes(updatedNotes);
      setSelectedNoteId(uploaded.id);
      setSelectedDetail(uploaded);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to upload Markdown note."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleStartViva() {
    if (selectedNoteId === null) return;
    setStarting(true);
    setError(null);
    try {
      const session = await startVivaSession(
        selectedNoteId,
        language,
        selectedChunkId,
        targetQuestions
      );
      router.push(`/viva/${session.session_id}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to start viva session."
      );
      setStarting(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-10">
      <header className="mb-10 flex flex-col gap-4 border-b border-zinc-800/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-amber-500/30 bg-amber-500/10 px-3 py-1 text-xs font-medium text-amber-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
            5-Minute Spoken Viva · Saaras · Prism · 105B · Bulbul
          </div>
          <h1 className="text-3xl font-semibold tracking-tight text-white">
            VivaVault
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-zinc-400">
            Turn Markdown study notes into an active 3–5 question spoken viva
            with <span className="text-zinc-200">Sarvam Prism</span> scoring,
            grounded citations, and weak-spot retries.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 ${
              health?.sarvam_key_configured
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                : "border-zinc-700 bg-zinc-900 text-zinc-400"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                health?.sarvam_key_configured
                  ? "bg-emerald-400"
                  : "bg-zinc-500"
              }`}
            />
            {health?.sarvam_key_configured
              ? `${health.models.llm} ready`
              : "Backend status unknown"}
          </span>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="shrink-0 rounded-md border border-red-400/30 px-2.5 py-1 text-xs font-medium text-red-100 hover:bg-red-500/20"
          >
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium uppercase tracking-wider text-zinc-400">
              1. Study Notes
            </h2>
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,text/markdown"
                className="hidden"
                onChange={handleFileUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-amber-500/60 hover:text-white disabled:opacity-50"
              >
                {uploading ? "Uploading..." : "+ Upload .md"}
              </button>
            </div>
          </div>

          {loadingNotes ? (
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-6 text-sm text-zinc-400">
              Loading study notes from FastAPI backend...
            </div>
          ) : notes.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-900/40 p-8 text-center text-sm text-zinc-400">
              No notes found. Upload a Markdown file to begin.
            </div>
          ) : (
            <div className="grid gap-3">
              {notes.map((note) => {
                const isSelected = note.id === selectedNoteId;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedNoteId(note.id)}
                    className={`group flex w-full items-start justify-between rounded-xl border p-4 text-left transition ${
                      isSelected
                        ? "border-amber-500/70 bg-amber-500/10"
                        : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700 hover:bg-zinc-900"
                    }`}
                  >
                    <div className="min-w-0 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-zinc-100">
                          {note.title}
                        </span>
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide ${
                            note.source === "sample"
                              ? "bg-zinc-800 text-zinc-400"
                              : "bg-sky-500/15 text-sky-300"
                          }`}
                        >
                          {note.source}
                        </span>
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-zinc-500">
                        {note.filename}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-zinc-800 bg-zinc-950/70 px-2.5 py-1 text-xs text-zinc-300">
                      {note.chunk_count}{" "}
                      {note.chunk_count === 1 ? "section" : "sections"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {selectedDetail && (
            <div className="mt-2 rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Optional: Target a specific section
                </h3>
                {selectedChunkId !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedChunkId(null)}
                    className="text-xs text-amber-300 hover:text-amber-200"
                  >
                    Pick randomly
                  </button>
                )}
              </div>
              {loadingDetail ? (
                <p className="text-xs text-zinc-500">Loading sections...</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {selectedDetail.chunks.map((chunk) => {
                    const active = chunk.id === selectedChunkId;
                    return (
                      <button
                        key={chunk.id}
                        type="button"
                        onClick={() =>
                          setSelectedChunkId(active ? null : chunk.id)
                        }
                        className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                          active
                            ? "border-amber-500/70 bg-amber-500/15 text-amber-200"
                            : "border-zinc-800 bg-zinc-950/60 text-zinc-300 hover:border-zinc-700"
                        }`}
                      >
                        {chunk.heading}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </section>

        <aside className="flex flex-col gap-6">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
            <h2 className="mb-4 text-sm font-medium uppercase tracking-wider text-zinc-400">
              2. Viva Language
            </h2>
            <div className="grid grid-cols-2 gap-2.5">
              {LANGUAGE_OPTIONS.map((option) => {
                const isActive = language === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLanguage(option.value)}
                    className={`rounded-xl border p-3 text-left transition ${
                      isActive
                        ? "border-amber-500/80 bg-amber-500/10"
                        : "border-zinc-800 bg-zinc-950/60 hover:border-zinc-700"
                    }`}
                  >
                    <div className="text-sm font-medium text-zinc-100">
                      {option.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-zinc-500">
                      {option.sublabel}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-6 border-t border-zinc-800 pt-5">
              <h3 className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-400">
                3. Session Length (5-min timer)
              </h3>
              <div className="grid grid-cols-3 gap-2">
                {[3, 4, 5].map((count) => {
                  const active = targetQuestions === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setTargetQuestions(count)}
                      className={`rounded-lg border py-2 text-xs font-medium transition ${
                        active
                          ? "border-amber-500/80 bg-amber-500/10 text-amber-200"
                          : "border-zinc-800 bg-zinc-950/60 text-zinc-400 hover:border-zinc-700 hover:text-zinc-200"
                      }`}
                    >
                      {count} Qs
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="mt-6 border-t border-zinc-800 pt-5">
              <div className="mb-4 flex items-center justify-between text-xs text-zinc-400">
                <span>Selected note</span>
                <span className="max-w-[200px] truncate text-zinc-200">
                  {selectedDetail?.title ?? "None"}
                </span>
              </div>
              <button
                type="button"
                onClick={handleStartViva}
                disabled={selectedNoteId === null || starting}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-5 py-3 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {starting
                  ? "Generating first question..."
                  : "Start 5-Minute Viva"}
              </button>
              <p className="mt-3 text-center text-[11px] text-zinc-500">
                Voice recording capped at 30s per answer. Text fallback included.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
