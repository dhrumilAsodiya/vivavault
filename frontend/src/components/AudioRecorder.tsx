"use client";

import {
  type FormEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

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

function MicIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <line x1="12" y1="18" x2="12" y2="21" />
      <line x1="9" y1="21" x2="15" y2="21" />
    </svg>
  );
}

function StopIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <rect x="6" y="6" width="12" height="12" rx="2.5" />
    </svg>
  );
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

  const finishRecording = useCallback(
    (cancel: boolean) => {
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
    },
    [clearTimer, stopStreamTracks]
  );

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
        "This browser does not support microphone recording. Type your answer instead."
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
          setLocalError(
            "That recording was too short to hear. Try speaking for a few seconds."
          );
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
          ? `Microphone blocked (${err.message}). Allow mic access or switch to typing.`
          : "Microphone permission was denied. Allow mic access or switch to typing."
      );
    }
  }

  async function submitTextValue() {
    const cleaned = textAnswer.trim();
    if (!cleaned || disabled) return;
    setLocalError(null);
    await onSubmitText(cleaned);
    setTextAnswer("");
  }

  async function handleTextSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await submitTextValue();
  }

  function handleTextareaKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      void submitTextValue();
    }
  }

  const progressPercent =
    ((MAX_RECORDING_SECONDS - secondsLeft) / MAX_RECORDING_SECONDS) * 100;
  const ringRadius = 40;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (progressPercent / 100) * ringCircumference;

  return (
    <section
      aria-label="Answer input"
      className="rounded-2xl border border-rule bg-sheet p-5 sm:p-6"
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <span className="text-sm font-medium text-ink">
          {mode === "voice" ? "Speak your answer" : "Write your answer"}
        </span>
        <div
          role="tablist"
          aria-label="Answer mode"
          className="inline-flex rounded-lg border border-rule bg-desk p-0.5 text-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "voice"}
            disabled={isRecording}
            onClick={() => {
              setMode("voice");
              setLocalError(null);
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition disabled:opacity-50 ${
              mode === "voice"
                ? "bg-sheet-raised text-ink"
                : "text-muted hover:text-ink"
            }`}
          >
            Voice
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "text"}
            disabled={isRecording}
            onClick={() => {
              setMode("text");
              setLocalError(null);
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition disabled:opacity-50 ${
              mode === "text"
                ? "bg-sheet-raised text-ink"
                : "text-muted hover:text-ink"
            }`}
          >
            Type instead
          </button>
        </div>
      </div>

      {localError && (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-miss/35 bg-miss/10 px-3.5 py-2.5 text-xs leading-relaxed text-rose-100"
        >
          {localError}
        </div>
      )}

      {mode === "voice" ? (
        <div className="flex flex-col items-center gap-4 py-3">
          <div className="relative flex h-24 w-24 items-center justify-center">
            {isRecording && (
              <>
                <span
                  aria-hidden="true"
                  className="voice-pulse-ring absolute inset-2 rounded-full border border-miss/50"
                />
                <span
                  aria-hidden="true"
                  className="voice-pulse-ring-delayed absolute inset-2 rounded-full border border-miss/35"
                />
              </>
            )}

            <svg
              viewBox="0 0 96 96"
              className="pointer-events-none absolute inset-0 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="48"
                cy="48"
                r={ringRadius}
                fill="none"
                stroke="rgba(236,239,244,0.09)"
                strokeWidth="3"
              />
              {isRecording && (
                <circle
                  cx="48"
                  cy="48"
                  r={ringRadius}
                  fill="none"
                  stroke={secondsLeft <= 5 ? "#fb7185" : "#60a5fa"}
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-[stroke-dashoffset] duration-200"
                />
              )}
            </svg>

            <button
              type="button"
              disabled={disabled}
              onClick={() =>
                isRecording ? finishRecording(false) : void startRecording()
              }
              aria-label={
                isRecording ? "Stop recording and send answer" : "Start recording answer"
              }
              className={`relative z-10 flex h-16 w-16 items-center justify-center rounded-full transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-45 ${
                isRecording
                  ? "bg-miss text-desk hover:bg-rose-300"
                  : "bg-accent text-accent-ink hover:bg-sky-300"
              }`}
            >
              {isRecording ? (
                <StopIcon className="h-6 w-6" />
              ) : (
                <MicIcon className="h-6 w-6" />
              )}
            </button>
          </div>

          {isRecording ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <p className="text-sm text-ink">
                Listening{" "}
                <span
                  className={`ml-1.5 font-mono text-sm font-medium tabular-nums ${
                    secondsLeft <= 5 ? "text-miss" : "text-accent"
                  }`}
                >
                  0:{secondsLeft.toString().padStart(2, "0")}
                </span>
              </p>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => finishRecording(false)}
                  className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-ink transition hover:bg-sky-300"
                >
                  Send answer
                </button>
                <button
                  type="button"
                  onClick={() => finishRecording(true)}
                  className="rounded-lg border border-rule-strong px-3.5 py-2 text-xs font-medium text-muted transition hover:text-ink"
                >
                  Discard
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center">
              <p className="text-sm font-medium text-ink">
                {disabled ? "Checking your answer..." : "Tap the microphone to answer"}
              </p>
              <p className="mt-1 text-xs text-muted">
                Up to 30 seconds in English, Hindi, Gujarati, or Hinglish.
              </p>
            </div>
          )}
        </div>
      ) : (
        <form onSubmit={(e) => void handleTextSubmit(e)} className="flex flex-col gap-3">
          <textarea
            value={textAnswer}
            onChange={(event) => setTextAnswer(event.target.value)}
            onKeyDown={handleTextareaKeyDown}
            disabled={disabled}
            rows={4}
            placeholder="Explain the idea in your own words..."
            className="w-full resize-y rounded-xl border border-rule bg-desk px-4 py-3 text-sm leading-relaxed text-ink placeholder:text-subtle focus:border-accent/70 focus:outline-none disabled:opacity-50"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-subtle">
              Press Ctrl+Enter to send
            </span>
            <button
              type="submit"
              disabled={disabled || !textAnswer.trim()}
              className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-accent-ink transition hover:bg-sky-300 disabled:cursor-not-allowed disabled:opacity-45"
            >
              {disabled ? "Checking..." : "Send answer"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
