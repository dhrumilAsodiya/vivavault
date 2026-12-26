"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import AudioPlayer from "@/components/AudioPlayer";
import AudioRecorder from "@/components/AudioRecorder";
import CitationDrawer, {
  type CitationPayload,
} from "@/components/CitationDrawer";
import PrismScoreCard, {
  getPrismBadgeClass,
} from "@/components/PrismScoreCard";
import ReportCard from "@/components/ReportCard";
import {
  completeVivaSession,
  fetchVivaSession,
  fetchVivaSummary,
  retryWeakSpots,
  submitVivaAnswer,
  type VivaAnswerResponse,
  type VivaSessionResponse,
  type VivaSummaryResponse,
} from "@/lib/api";

type MicState = "Idle" | "Listening" | "Thinking" | "Speaking";

const MIC_PILL_CLASSES: Record<MicState, string> = {
  Idle: "border-rule bg-sheet text-muted",
  Listening: "border-miss/45 bg-miss/15 text-rose-100",
  Thinking: "border-accent/45 bg-accent/15 text-sky-100",
  Speaking: "border-good/40 bg-good/15 text-emerald-100",
};

const MIC_DOT_CLASSES: Record<MicState, string> = {
  Idle: "bg-subtle",
  Listening: "animate-pulse bg-miss",
  Thinking: "animate-pulse bg-accent",
  Speaking: "animate-pulse bg-good",
};

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function VivaRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const sessionId = Number(params.id);

  const [session, setSession] = useState<VivaSessionResponse | null>(null);
  const [summary, setSummary] = useState<VivaSummaryResponse | null>(null);
  const [latestAnswer, setLatestAnswer] = useState<VivaAnswerResponse | null>(
    null
  );
  const [remainingSeconds, setRemainingSeconds] = useState<number>(300);
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [finishing, setFinishing] = useState<boolean>(false);
  const [retrying, setRetrying] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showKeyPoints, setShowKeyPoints] = useState<boolean>(false);
  const [activeCitation, setActiveCitation] = useState<CitationPayload | null>(
    null
  );

  const autoCompletedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      setError("Invalid session ID.");
      setLoading(false);
      return;
    }

    autoCompletedRef.current = false;
    let active = true;

    async function loadSession() {
      setLoading(true);
      setError(null);
      setSummary(null);
      setLatestAnswer(null);
      try {
        const data = await fetchVivaSession(sessionId);
        if (!active) return;
        setSession(data);
        setRemainingSeconds(data.remaining_seconds);
        if (data.status === "completed") {
          const report = await fetchVivaSummary(sessionId);
          if (active) setSummary(report);
        }
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load this viva session."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadSession();
    return () => {
      active = false;
    };
  }, [sessionId]);

  const handleFinishSession = useCallback(async () => {
    if (!session || session.status === "completed" || finishing) return;
    setFinishing(true);
    setError(null);
    try {
      const report = await completeVivaSession(session.session_id);
      setSummary(report);
      setSession((prev) =>
        prev
          ? {
              ...prev,
              status: "completed",
              remaining_seconds: 0,
              completed_at: report.completed_at,
            }
          : prev
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not finish this session."
      );
    } finally {
      setFinishing(false);
    }
  }, [session, finishing]);

  useEffect(() => {
    if (!session || session.status !== "active") return;
    const intervalId = window.setInterval(() => {
      setRemainingSeconds((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => {
      window.clearInterval(intervalId);
    };
  }, [session]);

  useEffect(() => {
    if (
      session &&
      session.status === "active" &&
      remainingSeconds === 0 &&
      !submitting &&
      !isRecording &&
      !autoCompletedRef.current
    ) {
      autoCompletedRef.current = true;
      void handleFinishSession();
    }
  }, [session, remainingSeconds, submitting, isRecording, handleFinishSession]);

  const handleAnswerResult = useCallback(async (result: VivaAnswerResponse) => {
    setSession(result.session);
    setLatestAnswer(result);
    setRemainingSeconds(result.session.remaining_seconds);
    if (result.session_completed || result.session.status === "completed") {
      const report = await fetchVivaSummary(result.session.session_id);
      setSummary(report);
    }
  }, []);

  const handleSubmitAudio = useCallback(
    async (blob: Blob, filename: string) => {
      setSubmitting(true);
      setError(null);
      setShowKeyPoints(false);
      try {
        const result = await submitVivaAnswer({
          sessionId,
          audioBlob: blob,
          audioFilename: filename,
        });
        await handleAnswerResult(result);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Could not process your recording. Try again or type your answer."
        );
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId, handleAnswerResult]
  );

  const handleSubmitText = useCallback(
    async (text: string) => {
      setSubmitting(true);
      setError(null);
      setShowKeyPoints(false);
      try {
        const result = await submitVivaAnswer({
          sessionId,
          textAnswer: text,
        });
        await handleAnswerResult(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not send your answer. Try again."
        );
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId, handleAnswerResult]
  );

  const handleRetryWeakSpots = useCallback(async () => {
    if (!session || retrying) return;
    setRetrying(true);
    setError(null);
    try {
      const retrySession = await retryWeakSpots(session.session_id);
      router.push(`/viva/${retrySession.session_id}`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not start the weak-spot retry session."
      );
      setRetrying(false);
    }
  }, [session, retrying, router]);

  const micState: MicState = submitting
    ? "Thinking"
    : isRecording
      ? "Listening"
      : isSpeaking
        ? "Speaking"
        : "Idle";

  const turns = session?.turns ?? [];
  const completedTurns = turns.filter((turn) => turn.user_transcript !== null);
  const currentTurn =
    session?.status === "active" && turns.length > 0
      ? turns[turns.length - 1]
      : null;
  const lastCompletedTurn =
    completedTurns.length > 0
      ? completedTurns[completedTurns.length - 1]
      : null;
  const isCompleted = session?.status === "completed" && summary !== null;

  const timerToneClass =
    remainingSeconds <= 20
      ? "border-miss/45 bg-miss/15 text-rose-100"
      : remainingSeconds <= 60
        ? "border-warn/40 bg-warn/10 text-amber-200"
        : "border-rule bg-sheet text-ink";

  return (
    <main className="mx-auto min-h-screen max-w-3xl px-5 py-6 sm:px-6 sm:py-10">
      <header className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-rule pb-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition hover:text-ink"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="h-4 w-4" aria-hidden="true">
            <path d="M15 18l-6-6 6-6" />
          </svg>
          All notes
        </Link>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!isCompleted && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium ${MIC_PILL_CLASSES[micState]}`}
            >
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${MIC_DOT_CLASSES[micState]}`}
              />
              {micState}
            </span>
          )}
          {session && (
            <>
              {session.status === "active" && (
                <span
                  aria-label="Session time remaining"
                  className={`rounded-md border px-2.5 py-1 font-mono font-medium tabular-nums ${timerToneClass}`}
                >
                  {formatTimer(remainingSeconds)}
                </span>
              )}
              <span className="rounded-md border border-rule bg-sheet px-2.5 py-1 text-muted">
                {session.language_label}
              </span>
              {session.status === "active" && completedTurns.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleFinishSession()}
                  disabled={finishing || submitting || isRecording}
                  className="rounded-md border border-rule-strong bg-sheet px-2.5 py-1 font-medium text-ink transition hover:border-accent/60 hover:bg-sheet-raised disabled:opacity-45"
                >
                  {finishing ? "Finishing..." : "Finish viva"}
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {loading && (
        <div className="space-y-4 rounded-2xl border border-rule bg-sheet p-8">
          <div className="h-4 w-40 rounded bg-white/[0.06]" />
          <div className="h-8 w-full rounded bg-white/[0.06]" />
          <div className="h-8 w-3/4 rounded bg-white/[0.05]" />
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-miss/35 bg-miss/10 px-4 py-3 text-sm text-rose-100"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 rounded-md border border-rose-300/30 px-2 py-0.5 text-xs text-rose-100 hover:bg-miss/20"
          >
            Dismiss
          </button>
        </div>
      )}

      {!loading && isCompleted && summary && (
        <div className="flex flex-col gap-6">
          {latestAnswer && (
            <AudioPlayer
              playbackKey={latestAnswer.answered_turn.id}
              audioBase64={latestAnswer.audio_base64}
              mimeType={latestAnswer.audio_mime_type}
              modelUsed={latestAnswer.tts_model_used}
              speakerUsed={latestAnswer.tts_speaker_used}
              ttsError={latestAnswer.tts_error}
              onSpeakingChange={setIsSpeaking}
            />
          )}
          <ReportCard
            summary={summary}
            retrying={retrying}
            onRetryWeakSpots={() => void handleRetryWeakSpots()}
            onOpenCitation={setActiveCitation}
          />
        </div>
      )}

      {!loading && !isCompleted && session && currentTurn && (
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="truncate text-xs text-muted">
                {session.note_title}
                {session.source_session_id ? " (weak-spot retry)" : ""}
              </p>
              <p className="mt-0.5 truncate text-sm font-medium text-ink">
                {currentTurn.heading_path}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5" aria-label={`Question ${completedTurns.length + 1} of ${session.target_questions}`}>
              {Array.from({ length: session.target_questions }).map((_, idx) => {
                const completedTurn = completedTurns[idx];
                let segmentClass = "bg-white/10";
                if (completedTurn) {
                  if (completedTurn.prism_label === "Complete") {
                    segmentClass = "bg-good";
                  } else if (completedTurn.prism_label === "Partial") {
                    segmentClass = "bg-warn";
                  } else if (
                    completedTurn.prism_label === "Missed Key Concept"
                  ) {
                    segmentClass = "bg-miss";
                  } else {
                    segmentClass = "bg-muted";
                  }
                } else if (idx === completedTurns.length) {
                  segmentClass = "bg-accent";
                }
                return (
                  <span
                    key={idx}
                    className={`h-1.5 w-7 rounded-full transition-colors ${segmentClass}`}
                  />
                );
              })}
              <span className="ml-2 text-xs text-muted tabular-nums">
                {completedTurns.length + 1} of {session.target_questions}
              </span>
            </div>
          </div>

          <section
            aria-label="Current viva question"
            className="rounded-2xl border border-rule-strong bg-sheet p-7 shadow-lg shadow-black/25 sm:p-10"
          >
            <p className="font-serif text-[1.6rem] font-normal leading-[1.35] tracking-[-0.01em] text-ink sm:text-[2.05rem]">
              {currentTurn.question}
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule pt-4 text-xs">
              <button
                type="button"
                onClick={() =>
                  setActiveCitation({
                    title: `Question ${currentTurn.turn_index + 1}`,
                    noteTitle: session.note_title,
                    headingPath: currentTurn.heading_path,
                    sourceSnippet: currentTurn.source_snippet,
                    question: currentTurn.question,
                    missedPoints: [],
                    keyPoints: currentTurn.key_points,
                    hideKeyPoints: !showKeyPoints,
                  })
                }
                className="font-medium text-accent transition hover:text-sky-300"
              >
                Inspect source note
              </button>
              <button
                type="button"
                onClick={() => setShowKeyPoints((prev) => !prev)}
                className="font-medium text-muted transition hover:text-ink"
              >
                {showKeyPoints
                  ? "Hide key points"
                  : `Peek key points (${currentTurn.key_points.length})`}
              </button>
            </div>

            {showKeyPoints && (
              <ul className="mt-4 list-disc space-y-1.5 border-t border-rule pt-4 pl-5 text-sm leading-relaxed text-muted">
                {currentTurn.key_points.map((point, index) => (
                  <li key={index}>{point}</li>
                ))}
              </ul>
            )}
          </section>

          <AudioRecorder
            disabled={submitting || finishing}
            onSubmitAudio={handleSubmitAudio}
            onSubmitText={handleSubmitText}
            onRecordingChange={setIsRecording}
          />

          {lastCompletedTurn && (
            <section
              aria-label="Feedback on previous answer"
              className="space-y-4 rounded-2xl border border-rule bg-sheet/70 p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-medium text-ink">
                  Last answer review (Question {lastCompletedTurn.turn_index + 1})
                </h2>
                <div className="flex items-center gap-3 text-xs">
                  {latestAnswer?.answered_turn.id === lastCompletedTurn.id &&
                    latestAnswer.input_mode === "audio" &&
                    latestAnswer.detected_language && (
                      <span className="text-subtle">
                        Heard {latestAnswer.detected_language}
                      </span>
                    )}
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCitation({
                        title: `Question ${lastCompletedTurn.turn_index + 1}`,
                        noteTitle: session.note_title,
                        headingPath: lastCompletedTurn.heading_path,
                        sourceSnippet: lastCompletedTurn.source_snippet,
                        question: lastCompletedTurn.question,
                        missedPoints: lastCompletedTurn.missed_points,
                        keyPoints: lastCompletedTurn.key_points,
                      })
                    }
                    className="font-medium text-accent transition hover:text-sky-300"
                  >
                    View source
                  </button>
                </div>
              </div>

              {latestAnswer?.answered_turn.id === lastCompletedTurn.id && (
                <AudioPlayer
                  playbackKey={latestAnswer.answered_turn.id}
                  audioBase64={latestAnswer.audio_base64}
                  mimeType={latestAnswer.audio_mime_type}
                  modelUsed={latestAnswer.tts_model_used}
                  speakerUsed={latestAnswer.tts_speaker_used}
                  ttsError={latestAnswer.tts_error}
                  onSpeakingChange={setIsSpeaking}
                />
              )}

              <PrismScoreCard
                score={lastCompletedTurn.prism_scores}
                prismError={
                  latestAnswer?.answered_turn.id === lastCompletedTurn.id
                    ? latestAnswer.prism_error
                    : null
                }
              />

              {lastCompletedTurn.feedback && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted">
                    Examiner feedback
                  </p>
                  <p className="max-w-[68ch] text-sm leading-relaxed text-ink">
                    {lastCompletedTurn.feedback}
                  </p>
                </div>
              )}

              {lastCompletedTurn.missed_points.length > 0 && (
                <div className="rounded-xl border border-warn/25 bg-warn/10 p-4">
                  <p className="mb-2 text-xs font-medium text-amber-200">
                    Missed or unclear
                  </p>
                  <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-amber-50/90">
                    {lastCompletedTurn.missed_points.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="border-t border-rule pt-3.5 text-sm">
                <p className="mb-1 text-xs font-medium text-muted">
                  Your transcript
                </p>
                <p className="max-w-[68ch] leading-relaxed text-muted">
                  {lastCompletedTurn.user_transcript}
                </p>
              </div>
            </section>
          )}

          {completedTurns.length > 1 && (
            <details className="rounded-2xl border border-rule bg-sheet/40">
              <summary className="cursor-pointer select-none px-5 py-3.5 text-sm font-medium text-muted transition hover:text-ink">
                Earlier turns ({completedTurns.length - 1})
              </summary>
              <div className="divide-y divide-rule border-t border-rule px-5">
                {completedTurns.slice(0, -1).map((turn) => (
                  <div key={turn.id} className="space-y-1.5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-medium text-ink">
                        Q{turn.turn_index + 1}: {turn.question}
                      </p>
                      <div className="flex items-center gap-2.5">
                        {turn.prism_label && (
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${getPrismBadgeClass(turn.prism_label)}`}
                          >
                            {turn.prism_label}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveCitation({
                              title: `Question ${turn.turn_index + 1}`,
                              noteTitle: session.note_title,
                              headingPath: turn.heading_path,
                              sourceSnippet: turn.source_snippet,
                              question: turn.question,
                              missedPoints: turn.missed_points,
                              keyPoints: turn.key_points,
                            })
                          }
                          className="text-xs font-medium text-accent hover:text-sky-300"
                        >
                          Source
                        </button>
                      </div>
                    </div>
                    <p className="text-xs leading-relaxed text-muted">
                      Your answer: {turn.user_transcript}
                    </p>
                    {turn.feedback && (
                      <p className="text-xs leading-relaxed text-subtle">
                        Feedback: {turn.feedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </details>
          )}
        </div>
      )}

      <CitationDrawer
        citation={activeCitation}
        onClose={() => setActiveCitation(null)}
      />
    </main>
  );
}
