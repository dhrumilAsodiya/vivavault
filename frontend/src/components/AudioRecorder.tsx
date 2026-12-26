"use client";

import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

const MAX_RECORDING_SECONDS = 30;

interface AudioRecorderProps {
  disabled: boolean;
  onSubmitAudio: (blob: Blob, filename: string) => Promise<void>;
  onSubmitText: (text: string) => Promise<void>;
  onRecordingChange: (recording: boolean) => void;
}

function pickSupportedMimeType(): { mimeType: string; extension: string } {
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "", extension: "webm" };
  }
  const candidates: ReadonlyArray<{ mimeType: string; extension: string }> = [
    { mimeType: "audio/webm;codecs=opus", extension: "webm" },
    { mimeType: "audio/webm", extension: "webm" },
    { mimeType: "audio/mp4", extension: "m4a" },
    { mimeType: "audio/ogg;codecs=opus", extension: "ogg" },
  ];
  for (const candidate of candidates) {
    if (MediaRecorder.isTypeSupported(candidate.mimeType)) {
      return candidate;
    }
  }
  return { mimeType: "", extension: "webm" };
}

export default function AudioRecorder({
  disabled,
  onSubmitAudio,
  onSubmitText,
  onRecordingChange,
}: AudioRecorderProps) {
  const [mode, setMode] = useState<"voice" | "text">("voice");
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(MAX_RECORDING_SECONDS);
  const [textAnswer, setTextAnswer] = useState<string>("");
  const [localError, setLocalError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const cancelNextStopRef = useRef<boolean>(false);
  const extensionRef = useRef<string>("webm");
  const onSubmitAudioRef = useRef(onSubmitAudio);
  const onRecordingChangeRef = useRef(onRecordingChange);

  useEffect(() => {
    onSubmitAudioRef.current = onSubmitAudio;
  }, [onSubmitAudio]);

  useEffect(() => {
    onRecordingChangeRef.current = onRecordingChange;
  }, [onRecordingChange]);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const stopStreamTracks = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  const finishRecording = useCallback((cancel: boolean) => {
    cancelNextStopRef.current = cancel;
    clearTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      stopStreamTracks();
      setIsRecording(false);
      onRecordingChangeRef.current(false);
      setSecondsLeft(MAX_RECORDING_SECONDS);
    }
  }, [clearTimer, stopStreamTracks]);

  useEffect(() => {
    return () => {
      cancelNextStopRef.current = true;
      clearTimer();
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.stop();
      }
      stopStreamTracks();
    };
  }, [clearTimer, stopStreamTracks]);

  async function startRecording() {
    if (disabled || isRecording) return;
    setLocalError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setLocalError(
        "Microphone recording is not supported in this browser. Switch to text input."
      );
      setMode("text");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const { mimeType, extension } = pickSupportedMimeType();
      extensionRef.current = extension;

      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      cancelNextStopRef.current = false;
      streamRef.current = stream;
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        clearTimer();
        stopStreamTracks();
        mediaRecorderRef.current = null;
        setIsRecording(false);
        onRecordingChangeRef.current(false);
        setSecondsLeft(MAX_RECORDING_SECONDS);

        const shouldCancel = cancelNextStopRef.current;
        cancelNextStopRef.current = false;
        const recordedChunks = chunksRef.current;
        chunksRef.current = [];

        if (shouldCancel) return;

        const blobType = mimeType || "audio/webm";
        const audioBlob = new Blob(recordedChunks, { type: blobType });
        if (audioBlob.size < 500) {
          setLocalError("Recording was too short. Please try again.");
          return;
        }
        void onSubmitAudioRef.current(
          audioBlob,
          `answer.${extensionRef.current}`
        );
      };

      recorder.start();
      setIsRecording(true);
      onRecordingChangeRef.current(true);
      setSecondsLeft(MAX_RECORDING_SECONDS);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        const remaining = Math.max(0, MAX_RECORDING_SECONDS - elapsed);
        setSecondsLeft(remaining);
        if (remaining === 0) {
          finishRecording(false);
        }
      }, 200);
    } catch (err) {
      stopStreamTracks();
      setIsRecording(false);
      onRecordingChangeRef.current(false);
      setLocalError(
        err instanceof Error
          ? `Microphone access failed: ${err.message}. You can use text fallback instead.`
          : "Could not access microphone. You can use text fallback instead."
      );
    }
  }

  async function handleTextSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = textAnswer.trim();
    if (!cleaned || disabled) return;
    setLocalError(null);
    await onSubmitText(cleaned);
    setTextAnswer("");
  }

  const progressPercent =
    ((MAX_RECORDING_SECONDS - secondsLeft) / MAX_RECORDING_SECONDS) * 100;

  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xs font-medium uppercase tracking-wider text-zinc-400">
          Your Answer
        </h2>
        <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950/80 p-0.5 text-xs">
          <button
            type="button"
            disabled={isRecording}
            onClick={() => {
              setMode("voice");
              setLocalError(null);
            }}
            className={`rounded-md px-3 py-1 transition disabled:opacity-50 ${
              mode === "voice"
                ? "bg-amber-500 font-medium text-zinc-950"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Voice (30s max)
          </button>
          <button
            type="button"
            disabled={isRecording}
            onClick={() => {
              setMode("text");
              setLocalError(null);
            }}
            className={`rounded-md px-3 py-1 transition disabled:opacity-50 ${
              mode === "text"
                ? "bg-amber-500 font-medium text-zinc-950"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            Text Fallback
          </button>
        </div>
      </div>

      {localError && (
        <div
          role="alert"
          className="mb-4 rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-200"
        >
          {localError}
        </div>
      )}

      {mode === "voice" ? (
        <div className="flex flex-col items-center gap-4 py-2">
          {isRecording ? (
            <>
              <div className="flex w-full items-center justify-between text-xs">
                <span className="inline-flex items-center gap-2 font-medium text-red-300">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />
                  Listening...
                </span>
                <span
                  className={`font-mono text-sm font-semibold ${
                    secondsLeft <= 5 ? "text-red-300" : "text-amber-300"
                  }`}
                >
                  {secondsLeft}s remaining
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
                <div
                  className={`h-full transition-all duration-200 ${
                    secondsLeft <= 5 ? "bg-red-500" : "bg-amber-500"
                  }`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => finishRecording(false)}
                  className="rounded-xl bg-amber-500 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400"
                >
                  Stop &amp; Submit Answer
                </button>
                <button
                  type="button"
                  onClick={() => finishRecording(true)}
                  className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-2.5 text-sm text-zinc-300 transition hover:border-zinc-500 hover:text-white"
                >
                  Cancel
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => void startRecording()}
                disabled={disabled}
                className="flex items-center gap-2.5 rounded-xl bg-amber-500 px-7 py-3.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span className="h-2.5 w-2.5 rounded-full bg-zinc-950" />
                {disabled ? "Processing..." : "Record Spoken Answer"}
              </button>
              <p className="text-center text-xs text-zinc-500">
                Speak in English, Hindi, Gujarati, or Hinglish. Recording stops
                automatically at 30 seconds.
              </p>
            </>
          )}
        </div>
      ) : (
        <form onSubmit={(e) => void handleTextSubmit(e)} className="flex flex-col gap-3">
          <textarea
            value={textAnswer}
            onChange={(event) => setTextAnswer(event.target.value)}
            disabled={disabled}
            rows={4}
            placeholder="Explain the concept in your own words (English, Hindi, Gujarati, or Hinglish)..."
            className="w-full rounded-xl border border-zinc-800 bg-zinc-950/70 p-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-500/70 focus:outline-none disabled:opacity-50"
          />
          <div className="flex items-center justify-between gap-3">
            <p className="text-[11px] text-zinc-500">
              Uses the same examiner feedback + Bulbul voice pipeline without a mic.
            </p>
            <button
              type="submit"
              disabled={disabled || !textAnswer.trim()}
              className="shrink-0 rounded-xl bg-amber-500 px-5 py-2.5 text-sm font-semibold text-zinc-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {disabled ? "Thinking..." : "Submit Answer"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
