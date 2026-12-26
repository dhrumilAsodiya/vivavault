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

const MIC_BADGE_CLASSES: Record<MicState, string> = {
  Idle: "border-zinc-800 bg-zinc-900 text-zinc-300",
  Listening: "border-red-500/40 bg-red-500/15 text-red-200",
  Thinking: "border-sky-500/40 bg-sky-500/15 text-sky-200",
  Speaking: "border-amber-500/40 bg-amber-500/15 text-amber-200",
};

const MIC_DOT_CLASSES: Record<MicState, string> = {
  Idle: "bg-zinc-500",
  Listening: "animate-pulse bg-red-400",
  Thinking: "animate-pulse bg-sky-400",
  Speaking: "animate-pulse bg-amber-400",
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
      setError("Invalid viva session ID.");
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
            err instanceof Error ? err.message : "Could not load viva session."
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
        err instanceof Error ? err.message : "Failed to finish viva session."
      );
    } finally {
      setFinishing(false);
    }
  }, [session, finishing]);

  // 5-minute session countdown while active.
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

  const handleAnswerResult = useCallback(
    async (result: VivaAnswerResponse) => {
      setSession(result.session);
      setLatestAnswer(result);
      setRemainingSeconds(result.session.remaining_seconds);
      if (result.session_completed || result.session.status === "completed") {
        const report = await fetchVivaSummary(result.session.session_id);
        setSummary(report);
      }
    },
    []
  );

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
          err instanceof Error ? err.message : "Failed to submit voice answer."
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
          err instanceof Error ? err.message : "Failed to submit text answer."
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
          : "Failed to start weak-spot retry session."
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
      ? "border-red-500/40 bg-red-500/15 text-red-200"
      : remainingSeconds <= 60
        ? "border-amber-500/40 bg-amber-500/15 text-amber-200"
        : "border-zinc-800 bg-zinc-900 text-zinc-200";

  return (
    <main className="mx-auto flex min-h-screen max-w-4xl flex-col px-6 py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800/80 pb-5">
        <Link
          href="/"
          className="text-sm text-zinc-400 transition hover:text-zinc-100"
        >
          ← Back to Notes
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {!isCompleted && (
            <span
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium ${MIC_BADGE_CLASSES[micState]}`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${MIC_DOT_CLASSES[micState]}`}
              />
              {micState}
            </span>
          )}
          {session && (
            <>
              {session.status === "active" && (
                <span
                  className={`rounded-md border px-2.5 py-1 font-mono font-medium ${timerToneClass}`}
                  aria-label="Session timer"
                >
                  {formatTimer(remainingSeconds)}
                </span>
              )}
              <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-300">
                {Math.min(
                  completedTurns.length + (session.status === "active" ? 1 : 0),
                  session.target_questions
                )}{" "}
                / {session.target_questions} Qs
              </span>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-300">
                {session.language_label}
              </span>
              {session.status === "active" && completedTurns.length > 0 && (
                <button
                  type="button"
                  onClick={() => void handleFinishSession()}
                  disabled={finishing || submitting || isRecording}
                  className="rounded-md border border-zinc-700 bg-zinc-900 px-2.5 py-1 font-medium text-zinc-200 transition hover:border-amber-500/60 hover:text-white disabled:opacity-50"
                >
                  {finishing ? "Finishing..." : "Finish & Report"}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-10 text-center text-sm text-zinc-400">
          Loading viva session...
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="mb-6 flex items-start justify-between gap-3 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="shrink-0 rounded-md border border-red-400/30 px-2 py-0.5 text-xs text-red-100 hover:bg-red-500/20"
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
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
                {session.note_title}
                {session.source_session_id ? " · Retry Weak Spots" : ""}
              </p>
              <h1 className="mt-1 text-lg font-medium text-zinc-200">
                {currentTurn.heading_path}
              </h1>
            </div>

            <div className="flex items-center gap-1.5" aria-label="Question progress">
              {Array.from({ length: session.target_questions }).map((_, idx) => {
                const completedTurn = completedTurns[idx];
                let dotClass = "bg-zinc-800";
                if (completedTurn) {
                  if (completedTurn.prism_label === "Complete") {
                    dotClass = "bg-emerald-400";
                  } else if (completedTurn.prism_label === "Partial") {
                    dotClass = "bg-amber-400";
                  } else if (
                    completedTurn.prism_label === "Missed Key Concept"
                  ) {
                    dotClass = "bg-rose-400";
                  } else {
                    dotClass = "bg-zinc-400";
                  }
                } else if (idx === completedTurns.length) {
                  dotClass = "bg-white ring-2 ring-amber-500/60";
                }
                return (
                  <span
                    key={idx}
                    className={`h-2.5 w-6 rounded-full transition-colors ${dotClass}`}
                  />
                );
              })}
            </div>
          </div>

          {lastCompletedTurn && (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>Previous Answer (Q{lastCompletedTurn.turn_index + 1})</span>
                <div className="flex flex-wrap items-center gap-2">
                  {latestAnswer?.answered_turn.id === lastCompletedTurn.id &&
                    latestAnswer.input_mode === "audio" && (
                      <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300">
                        Saaras STT
                        {latestAnswer.detected_language
                          ? ` · ${latestAnswer.detected_language}`
                          : ""}
                      </span>
                    )}
                  <button
                    type="button"
                    onClick={() =>
                      setActiveCitation({
                        title: `Q${lastCompletedTurn.turn_index + 1}`,
                        noteTitle: session.note_title,
                        headingPath: lastCompletedTurn.heading_path,
                        sourceSnippet: lastCompletedTurn.source_snippet,
                        question: lastCompletedTurn.question,
                        missedPoints: lastCompletedTurn.missed_points,
                        keyPoints: lastCompletedTurn.key_points,
                      })
                    }
                    className="rounded-md border border-zinc-700 bg-zinc-950 px-2.5 py-1 text-[11px] font-medium text-amber-300 transition hover:border-amber-500/60 hover:text-amber-200"
                  >
                    View Citation
                  </button>
                </div>
              </div>

              <PrismScoreCard
                score={lastCompletedTurn.prism_scores}
                prismError={
                  latestAnswer?.answered_turn.id === lastCompletedTurn.id
                    ? latestAnswer.prism_error
                    : null
                }
              />

              <div className="rounded-xl border border-zinc-800/80 bg-zinc-950/60 p-4">
                <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  You said
                </p>
                <p className="text-sm leading-relaxed text-zinc-200">
                  {lastCompletedTurn.user_transcript}
                </p>
              </div>

              {lastCompletedTurn.feedback && (
                <div>
                  <p className="mb-1 text-[11px] font-medium uppercase tracking-wider text-amber-300/90">
                    Examiner Feedback
                  </p>
                  <p className="text-sm leading-relaxed text-zinc-100">
                    {lastCompletedTurn.feedback}
                  </p>
                </div>
              )}

              {lastCompletedTurn.missed_points.length > 0 && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
                  <p className="mb-2 text-[11px] font-medium uppercase tracking-wider text-amber-300">
                    Missed or Unclear Points
                  </p>
                  <ul className="list-disc space-y-1.5 pl-5 text-xs leading-relaxed text-zinc-200">
                    {lastCompletedTurn.missed_points.map((point, index) => (
                      <li key={index}>{point}</li>
                    ))}
                  </ul>
                </div>
              )}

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
            </section>
          )}

          <section className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-8 shadow-lg shadow-black/20">
            <div className="mb-4 flex items-center justify-between text-xs text-zinc-500">
              <span>
                Question {currentTurn.turn_index + 1} of{" "}
                {session.target_questions}
              </span>
              <span>Session #{session.session_id}</span>
            </div>
            <p className="text-2xl font-medium leading-relaxed text-white">
              {currentTurn.question}
            </p>
          </section>

          <AudioRecorder
            disabled={submitting || finishing}
            onSubmitAudio={handleSubmitAudio}
            onSubmitText={handleSubmitText}
            onRecordingChange={setIsRecording}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Stored Key Points ({currentTurn.key_points.length})
                </h2>
                <button
                  type="button"
                  onClick={() => setShowKeyPoints((prev) => !prev)}
                  className="text-xs text-amber-300 hover:text-amber-200"
                >
                  {showKeyPoints ? "Hide" : "Reveal"}
                </button>
              </div>
              {showKeyPoints ? (
                <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-zinc-300">
                  {currentTurn.key_points.map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-xs text-zinc-500">
                  Hidden to avoid spoiling your answer. Graded automatically by
                  Sarvam Prism when you submit.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Source Note Citation
                </h2>
                <button
                  type="button"
                  onClick={() =>
                    setActiveCitation({
                      title: `Q${currentTurn.turn_index + 1}`,
                      noteTitle: session.note_title,
                      headingPath: currentTurn.heading_path,
                      sourceSnippet: currentTurn.source_snippet,
                      question: currentTurn.question,
                      missedPoints: [],
                      keyPoints: currentTurn.key_points,
                      hideKeyPoints: !showKeyPoints,
                    })
                  }
                  className="text-xs text-amber-300 hover:text-amber-200"
                >
                  Open Drawer
                </button>
              </div>
              <p className="mt-3 text-xs text-zinc-500">
                Inspect the exact Markdown section from your notes that grounds
                this question.
              </p>
            </div>
          </div>

          {completedTurns.length > 1 && (
            <section className="rounded-xl border border-zinc-800 bg-zinc-900/30 p-5">
              <h2 className="mb-3 text-xs font-medium uppercase tracking-wider text-zinc-400">
                Earlier Turns
              </h2>
              <div className="space-y-4">
                {completedTurns.slice(0, -1).map((turn) => (
                  <div
                    key={turn.id}
                    className="border-t border-zinc-800/80 pt-3 first:border-t-0 first:pt-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-medium text-zinc-300">
                        Q{turn.turn_index + 1}: {turn.question}
                      </p>
                      <div className="flex items-center gap-2">
                        {turn.prism_label && (
                          <span
                            className={`rounded border px-2 py-0.5 text-[10px] font-medium ${getPrismBadgeClass(turn.prism_label)}`}
                          >
                            {turn.prism_label}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setActiveCitation({
                              title: `Q${turn.turn_index + 1}`,
                              noteTitle: session.note_title,
                              headingPath: turn.heading_path,
                              sourceSnippet: turn.source_snippet,
                              question: turn.question,
                              missedPoints: turn.missed_points,
                              keyPoints: turn.key_points,
                            })
                          }
                          className="text-[11px] text-amber-300 hover:text-amber-200"
                        >
                          Citation
                        </button>
                      </div>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500">
                      You: {turn.user_transcript}
                    </p>
                    {turn.feedback && (
                      <p className="mt-1 text-xs text-zinc-400">
                        Feedback: {turn.feedback}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </section>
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
