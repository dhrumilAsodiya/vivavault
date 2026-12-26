"use client";

import { useRouter } from "next/navigation";
import {
  type ChangeEvent,
  type DragEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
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
  hint: string;
}> = [
  { value: "english", label: "English", hint: "en-IN" },
  { value: "hinglish", label: "Hinglish", hint: "Mixed with Hindi voice" },
  { value: "hindi", label: "Hindi", hint: "Devanagari" },
  { value: "gujarati", label: "Gujarati", hint: "Gujarati script" },
];

export default function HomePage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [notes, setNotes] = useState<NoteSummary[]>([]);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [selectedNoteId, setSelectedNoteId] = useState<number | null>(null);
  const [detailsById, setDetailsById] = useState<Record<number, NoteDetail>>({});
  const [selectedChunkId, setSelectedChunkId] = useState<number | null>(null);
  const [language, setLanguage] = useState<LanguageChoice>("english");
  const [targetQuestions, setTargetQuestions] = useState<number>(5);
  const [health, setHealth] = useState<HealthResponse | null>(null);

  const [loadingNotes, setLoadingNotes] = useState<boolean>(true);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [isDragging, setIsDragging] = useState<boolean>(false);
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
          // Preload section lists so switching books is instant with zero flicker.
          const toPreload = notesData.slice(0, 12);
          const preloaded = await Promise.all(
            toPreload.map((note) =>
              fetchNoteDetail(note.id).catch(() => null)
            )
          );
          if (!active) return;
          const cache: Record<number, NoteDetail> = {};
          for (const item of preloaded) {
            if (item) cache[item.id] = item;
          }
          setDetailsById(cache);
        }
      } catch (err) {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : "Could not connect to the backend. Start FastAPI on port 8000 and retry."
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

  const selectedDetail =
    selectedNoteId !== null ? detailsById[selectedNoteId] ?? null : null;

  useEffect(() => {
    setSelectedChunkId(null);
  }, [selectedNoteId]);

  useEffect(() => {
    if (selectedNoteId === null || detailsById[selectedNoteId]) {
      setLoadingDetail(false);
      return;
    }
    let active = true;
    async function loadDetail(noteId: number) {
      setLoadingDetail(true);
      try {
        const detail = await fetchNoteDetail(noteId);
        if (active) {
          setDetailsById((prev) => ({ ...prev, [noteId]: detail }));
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load sections for this note."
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
  }, [selectedNoteId, detailsById]);

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return notes;
    return notes.filter(
      (note) =>
        note.title.toLowerCase().includes(query) ||
        note.filename.toLowerCase().includes(query)
    );
  }, [notes, searchQuery]);

  async function processUpload(file: File | undefined) {
    if (!file) return;
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith(".md") && !lowerName.endsWith(".markdown")) {
      setError("Upload a Markdown file ending in .md or .markdown.");
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const uploaded = await uploadNote(file);
      const updatedNotes = await fetchNotes();
      setNotes(updatedNotes);
      setSearchQuery("");
      setDetailsById((prev) => ({ ...prev, [uploaded.id]: uploaded }));
      setSelectedNoteId(uploaded.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Upload failed. Check that the file is UTF-8 Markdown."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    await processUpload(file);
  }

  function handleDragOver(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    if (!isDragging) setIsDragging(true);
  }

  function handleDragLeave(event: DragEvent<HTMLElement>) {
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  }

  async function handleDrop(event: DragEvent<HTMLElement>) {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    await processUpload(file);
  }

  async function handleStartViva() {
    if (selectedNoteId === null || starting) return;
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
        err instanceof Error
          ? err.message
          : "Could not start the viva session. Check your API connection and try again."
      );
      setStarting(false);
    }
  }

  const backendReady = health?.sarvam_key_configured === true;

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-5 py-8 sm:px-8 sm:py-12">
      <header className="flex items-center justify-between gap-4 border-b border-rule pb-5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-7 w-7 items-center justify-center rounded-lg bg-accent/15 text-accent ring-1 ring-accent/30"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4">
              <path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3Z" />
              <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
              <line x1="12" y1="18" x2="12" y2="21" />
            </svg>
          </span>
          <span className="text-base font-semibold tracking-tight text-ink">
            VivaVault
          </span>
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <span
            aria-hidden="true"
            className={`h-2 w-2 rounded-full ${
              backendReady ? "bg-good" : "bg-subtle"
            }`}
          />
          <span>
            {backendReady
              ? "Ready for voice sessions"
              : health
                ? "API key missing on server"
                : "Connecting to backend"}
          </span>
        </div>
      </header>

      <section className="max-w-2xl pb-10 pt-10 sm:pb-12 sm:pt-14">
        <h1 className="font-serif text-4xl font-medium leading-[1.12] tracking-tight text-ink sm:text-5xl">
          Explain what you know out loud.
        </h1>
        <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted">
          Choose a Markdown study note and defend the ideas by voice. Each answer
          is graded against your own headings, followed up with spoken coaching,
          and summarized into weak spots to practice again.
        </p>
      </section>

      {error && (
        <div
          role="alert"
          className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-miss/35 bg-miss/10 px-4 py-3 text-sm text-rose-100"
        >
          <span>{error}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-md border border-rose-300/30 px-2.5 py-1 text-xs font-medium text-rose-100 hover:bg-miss/20"
            >
              Reload
            </button>
            <button
              type="button"
              onClick={() => setError(null)}
              className="rounded-md px-2 py-1 text-xs text-rose-200/80 hover:text-white"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <div className="grid items-start gap-10 lg:grid-cols-[1.25fr_0.75fr] lg:gap-12">
        <section
          aria-label="Study notes"
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={(e) => void handleDrop(e)}
          className={`rounded-2xl transition ${
            isDragging ? "ring-2 ring-accent/70 ring-offset-4 ring-offset-desk" : ""
          }`}
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-ink">
              Your notes
              {!loadingNotes && (
                <span className="ml-2 font-normal text-subtle">
                  {notes.length}
                </span>
              )}
            </h2>

            <div className="flex items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".md,.markdown,text/markdown"
                className="hidden"
                onChange={(e) => void handleFileChange(e)}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rule-strong bg-sheet px-3 py-1.5 text-xs font-medium text-ink transition hover:border-accent/60 hover:bg-sheet-raised disabled:opacity-50"
              >
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-3.5 w-3.5 text-accent" aria-hidden="true">
                  <path d="M12 5v14M5 12h14" />
                </svg>
                {uploading ? "Uploading..." : "Upload .md"}
              </button>
            </div>
          </div>

          {notes.length > 3 && (
            <div className="mb-3">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter notes by title or filename"
                aria-label="Filter study notes"
                className="w-full rounded-xl border border-rule bg-sheet px-3.5 py-2 text-sm text-ink placeholder:text-subtle focus:border-accent/70 focus:outline-none"
              />
            </div>
          )}

          {loadingNotes ? (
            <div className="divide-y divide-rule rounded-2xl border border-rule bg-sheet">
              {[0, 1, 2].map((item) => (
                <div key={item} className="space-y-2.5 p-5">
                  <div className="h-5 w-2/3 rounded bg-white/[0.06]" />
                  <div className="h-3.5 w-1/3 rounded bg-white/[0.04]" />
                </div>
              ))}
            </div>
          ) : filteredNotes.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-rule-strong bg-sheet/50 px-6 py-12 text-center">
              <p className="text-sm font-medium text-ink">
                {notes.length === 0
                  ? "No Markdown notes yet"
                  : "No notes match your filter"}
              </p>
              <p className="mt-1.5 text-xs text-muted">
                {notes.length === 0
                  ? "Drop a .md file here or click Upload .md to add your first topic."
                  : "Clear the search box or upload another .md file."}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-rule rounded-2xl border border-rule bg-sheet">
              {filteredNotes.map((note) => {
                const isSelected = note.id === selectedNoteId;
                return (
                  <div
                    key={note.id}
                    className={`transition-colors ${
                      isSelected ? "bg-accent/[0.06]" : "hover:bg-white/[0.02]"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedNoteId(note.id)}
                      aria-pressed={isSelected}
                      className="flex w-full items-start justify-between gap-4 px-5 py-4 text-left sm:py-5"
                    >
                      <div className="flex min-w-0 items-start gap-3.5">
                        <span
                          aria-hidden="true"
                          className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full border transition ${
                            isSelected
                              ? "border-accent bg-accent"
                              : "border-rule-strong bg-transparent"
                          }`}
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-serif text-lg font-medium leading-snug text-ink">
                              {note.title}
                            </span>
                            {note.source === "upload" && (
                              <span className="rounded-md border border-accent/30 bg-accent/10 px-1.5 py-0.5 text-[11px] font-medium text-sky-200">
                                Uploaded
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 truncate text-xs text-subtle">
                            {note.filename}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 pt-1 text-xs text-muted tabular-nums">
                        {note.chunk_count}{" "}
                        {note.chunk_count === 1 ? "section" : "sections"}
                      </span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {selectedNoteId !== null && (
            <div className="mt-4 min-h-[88px] rounded-2xl border border-rule bg-sheet/70 p-4 sm:p-5">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-xs font-medium text-ink">
                    Starting section
                    {selectedDetail ? (
                      <span className="ml-2 font-normal text-subtle">
                        {selectedDetail.title}
                      </span>
                    ) : null}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted">
                    {selectedChunkId === null
                      ? "Leave unselected to start on a random section."
                      : "Session opens on the highlighted section."}
                  </p>
                </div>
                {selectedChunkId !== null && (
                  <button
                    type="button"
                    onClick={() => setSelectedChunkId(null)}
                    className="text-xs font-medium text-accent hover:text-sky-300"
                  >
                    Reset to random
                  </button>
                )}
              </div>

              {loadingDetail && !selectedDetail ? (
                <div className="flex flex-wrap gap-1.5">
                  <span className="h-7 w-28 rounded-md bg-white/[0.05]" />
                  <span className="h-7 w-36 rounded-md bg-white/[0.05]" />
                  <span className="h-7 w-24 rounded-md bg-white/[0.05]" />
                </div>
              ) : selectedDetail ? (
                <div className="flex flex-wrap gap-1.5">
                  {selectedDetail.chunks.map((chunk) => {
                    const active = chunk.id === selectedChunkId;
                    return (
                      <button
                        key={chunk.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setSelectedChunkId(active ? null : chunk.id)
                        }
                        className={`rounded-md border px-2.5 py-1.5 text-xs transition ${
                          active
                            ? "border-accent/70 bg-accent/15 text-ink"
                            : "border-rule bg-desk/70 text-muted hover:border-rule-strong hover:text-ink"
                        }`}
                      >
                        {chunk.heading}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>
          )}

          <p className="mt-3 text-xs text-subtle">
            Drag and drop any UTF-8 .md file onto this list to add your own notes
            (up to 2 MB).
          </p>
        </section>

        <aside
          aria-label="Session setup"
          className="rounded-2xl border border-rule bg-sheet p-6 lg:sticky lg:top-8"
        >
          <h2 className="text-sm font-medium text-ink">Session setup</h2>

          <div className="mt-5 space-y-2.5">
            <p className="text-xs text-muted">Language</p>
            <div className="grid grid-cols-2 gap-2">
              {LANGUAGE_OPTIONS.map((option) => {
                const isActive = language === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setLanguage(option.value)}
                    aria-pressed={isActive}
                    className={`rounded-xl border px-3 py-2.5 text-left transition ${
                      isActive
                        ? "border-accent/70 bg-accent/12 text-ink"
                        : "border-rule bg-desk/60 text-muted hover:border-rule-strong hover:text-ink"
                    }`}
                  >
                    <div className="text-sm font-medium text-ink">
                      {option.label}
                    </div>
                    <div className="mt-0.5 text-[11px] text-subtle">
                      {option.hint}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 space-y-2.5 border-t border-rule pt-5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted">Questions</span>
              <span className="text-subtle">5-minute timer</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {[3, 4, 5].map((count) => {
                const active = targetQuestions === count;
                return (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setTargetQuestions(count)}
                    aria-pressed={active}
                    className={`rounded-lg border py-2 text-sm font-medium transition tabular-nums ${
                      active
                        ? "border-accent/70 bg-accent/12 text-ink"
                        : "border-rule bg-desk/60 text-muted hover:border-rule-strong hover:text-ink"
                    }`}
                  >
                    {count}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-rule pt-5">
            <div className="mb-3.5 flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted">Selected</span>
              <span className="truncate font-medium text-ink">
                {selectedDetail?.title ?? "None"}
              </span>
            </div>

            <button
              type="button"
              onClick={() => void handleStartViva()}
              disabled={selectedNoteId === null || starting || loadingNotes}
              className="w-full rounded-xl bg-accent px-5 py-3 text-sm font-semibold text-accent-ink transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {starting ? "Preparing first question..." : "Start viva session"}
            </button>

            <p className="mt-3 text-center text-xs text-subtle">
              No mic handy? You can type answers inside the session.
            </p>
          </div>
        </aside>
      </div>
    </main>
  );
}
