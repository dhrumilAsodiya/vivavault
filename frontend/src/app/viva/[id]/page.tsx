"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import AudioPlayer from "@/components/AudioPlayer";
import AudioRecorder from "@/components/AudioRecorder";
import {
  fetchVivaSession,
  submitVivaAnswer,
  type VivaAnswerResponse,
  type VivaSessionResponse,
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

export default function VivaRoomPage() {
  const params = useParams<{ id: string }>();
  const sessionId = Number(params.id);

  const [session, setSession] = useState<VivaSessionResponse | null>(null);
  const [latestAnswer, setLatestAnswer] = useState<VivaAnswerResponse | null>(
    null
  );
  const [loading, setLoading] = useState<boolean>(true);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [showKeyPoints, setShowKeyPoints] = useState<boolean>(false);
  const [showSource, setShowSource] = useState<boolean>(false);

  useEffect(() => {
    if (!Number.isInteger(sessionId) || sessionId <= 0) {
      setError("Invalid viva session ID.");
      setLoading(false);
      return;
    }

    let active = true;
    async function loadSession() {
      setLoading(true);
      setError(null);
      try {
        const data = await fetchVivaSession(sessionId);
        if (active) setSession(data);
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
        setSession(result.session);
        setLatestAnswer(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to submit voice answer."
        );
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId]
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
        setSession(result.session);
        setLatestAnswer(result);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Failed to submit text answer."
        );
      } finally {
        setSubmitting(false);
      }
    },
    [sessionId]
  );

  const micState: MicState = submitting
    ? "Thinking"
    : isRecording
      ? "Listening"
      : isSpeaking
        ? "Speaking"
        : "Idle";

  const turns = session?.turns ?? [];
  const currentTurn = turns.length > 0 ? turns[turns.length - 1] : null;
  const completedTurns = turns.filter((turn) => turn.user_transcript !== null);
  const lastCompletedTurn =
    completedTurns.length > 0
      ? completedTurns[completedTurns.length - 1]
      : null;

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
          <span
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium ${MIC_BADGE_CLASSES[micState]}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${MIC_DOT_CLASSES[micState]}`} />
            {micState}
          </span>
          {session && (
            <>
              <span className="rounded-md border border-zinc-800 bg-zinc-900 px-2.5 py-1 text-zinc-300">
                Turn {completedTurns.length + 1}
              </span>
              <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-300">
                {session.language_label}
              </span>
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
          className="mb-6 rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200"
        >
          {error}
        </div>
      )}

      {!loading && session && currentTurn && (
        <div className="flex flex-col gap-6">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-500">
              {session.note_title}
            </p>
            <h1 className="mt-1 text-lg font-medium text-zinc-200">
              {currentTurn.heading_path}
            </h1>
          </div>

          {lastCompletedTurn && (
            <section className="flex flex-col gap-4 rounded-2xl border border-zinc-800 bg-zinc-900/40 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                <span>Previous Answer (Q{lastCompletedTurn.turn_index + 1})</span>
                <div className="flex items-center gap-2">
                  {latestAnswer?.answered_turn.id === lastCompletedTurn.id &&
                    latestAnswer.input_mode === "audio" && (
                      <span className="rounded border border-zinc-700 bg-zinc-950 px-2 py-0.5 text-[11px] text-zinc-300">
                        Saaras STT
                        {latestAnswer.detected_language
                          ? ` · ${latestAnswer.detected_language}`
                          : ""}
                      </span>
                    )}
                </div>
              </div>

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
              <span>Question {currentTurn.turn_index + 1}</span>
              <span>Session #{session.session_id}</span>
            </div>
            <p className="text-2xl font-medium leading-relaxed text-white">
              {currentTurn.question}
            </p>
          </section>

          <AudioRecorder
            disabled={submitting}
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
                  Hidden to avoid spoiling your answer. Used to guide feedback
                  now and Prism scoring in Phase 3.
                </p>
              )}
            </div>

            <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
                  Source Note Snippet
                </h2>
                <button
                  type="button"
                  onClick={() => setShowSource((prev) => !prev)}
                  className="text-xs text-amber-300 hover:text-amber-200"
                >
                  {showSource ? "Hide" : "Inspect"}
                </button>
              </div>
              {showSource ? (
                <pre className="mt-3 max-h-60 overflow-y-auto whitespace-pre-wrap rounded-lg bg-zinc-950/70 p-3 font-mono text-xs leading-relaxed text-zinc-300">
                  {currentTurn.source_snippet}
                </pre>
              ) : (
                <p className="mt-3 text-xs text-zinc-500">
                  Expand to verify that the question is grounded in your
                  Markdown section.
                </p>
              )}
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
                    <p className="text-xs font-medium text-zinc-300">
                      Q{turn.turn_index + 1}: {turn.question}
                    </p>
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
    </main>
  );
}
