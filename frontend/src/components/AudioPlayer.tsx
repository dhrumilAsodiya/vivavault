"use client";

import { type MouseEvent, useEffect, useRef, useState } from "react";

interface AudioPlayerProps {
  playbackKey: number;
  audioBase64: string | null;
  mimeType: string;
  modelUsed: string | null;
  speakerUsed: string | null;
  ttsError: string | null;
  onSpeakingChange: (speaking: boolean) => void;
}

function base64ToObjectUrl(base64: string, mimeType: string): string {
  const binary = window.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: mimeType || "audio/wav" });
  return URL.createObjectURL(blob);
}

function formatAudioTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function AudioPlayer({
  playbackKey,
  audioBase64,
  mimeType,
  speakerUsed,
  ttsError,
  onSpeakingChange,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onSpeakingChangeRef = useRef(onSpeakingChange);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [duration, setDuration] = useState<number>(0);

  useEffect(() => {
    onSpeakingChangeRef.current = onSpeakingChange;
  }, [onSpeakingChange]);

  useEffect(() => {
    if (!audioBase64) {
      setAudioUrl(null);
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      onSpeakingChangeRef.current(false);
      return;
    }

    const url = base64ToObjectUrl(audioBase64, mimeType);
    setAudioUrl(url);
    setAutoplayBlocked(false);
    setCurrentTime(0);
    setDuration(0);

    return () => {
      onSpeakingChangeRef.current(false);
      URL.revokeObjectURL(url);
    };
  }, [audioBase64, mimeType, playbackKey]);

  useEffect(() => {
    const element = audioRef.current;
    if (!audioUrl || !element) return;

    element.currentTime = 0;
    const playPromise = element.play();
    if (playPromise !== undefined) {
      playPromise.catch(() => {
        setAutoplayBlocked(true);
        setIsPlaying(false);
        onSpeakingChangeRef.current(false);
      });
    }
  }, [audioUrl]);

  function togglePlayback() {
    const element = audioRef.current;
    if (!element) return;
    if (isPlaying) {
      element.pause();
    } else {
      setAutoplayBlocked(false);
      void element.play().catch(() => {
        setAutoplayBlocked(true);
      });
    }
  }

  function handleSeek(event: MouseEvent<HTMLDivElement>) {
    const element = audioRef.current;
    if (!element || !duration) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    element.currentTime = ratio * duration;
    setCurrentTime(element.currentTime);
  }

  if (!audioBase64) {
    return (
      <div className="rounded-xl border border-rule bg-desk/60 px-4 py-3 text-xs text-muted">
        {ttsError
          ? "Voice playback could not load for this reply. Read the feedback text instead."
          : "No voice clip attached to this turn."}
      </div>
    );
  }

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-rule bg-desk/80 px-4 py-3">
      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          preload="metadata"
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
          onPlay={() => {
            setAutoplayBlocked(false);
            setIsPlaying(true);
            onSpeakingChangeRef.current(true);
          }}
          onPause={() => {
            setIsPlaying(false);
            onSpeakingChangeRef.current(false);
          }}
          onEnded={() => {
            setIsPlaying(false);
            setCurrentTime(duration);
            onSpeakingChangeRef.current(false);
          }}
        />
      )}

      <div className="flex items-center gap-3.5">
        <button
          type="button"
          onClick={togglePlayback}
          aria-label={isPlaying ? "Pause examiner voice" : "Play examiner voice"}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-accent-ink transition hover:bg-sky-300"
        >
          {isPlaying ? (
            <svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
              <rect x="6" y="5" width="4" height="14" rx="1" />
              <rect x="14" y="5" width="4" height="14" rx="1" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" fill="currentColor" className="ml-0.5 h-4 w-4" aria-hidden="true">
              <path d="M7 5.5v13l11-6.5z" />
            </svg>
          )}
        </button>

        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-medium text-ink">
              {autoplayBlocked ? "Press play to hear examiner" : "Examiner voice"}
              {speakerUsed && (
                <span className="ml-2 font-normal text-subtle">
                  {speakerUsed.replace(/_/g, " ")}
                </span>
              )}
            </span>
            <span className="shrink-0 font-mono text-[11px] text-muted tabular-nums">
              {formatAudioTime(currentTime)} / {formatAudioTime(duration)}
            </span>
          </div>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Audio playback progress"
            aria-valuemin={0}
            aria-valuemax={Math.round(duration)}
            aria-valuenow={Math.round(currentTime)}
            onClick={handleSeek}
            onKeyDown={(e) => {
              const el = audioRef.current;
              if (!el || !duration) return;
              if (e.key === "ArrowRight") {
                el.currentTime = Math.min(duration, el.currentTime + 3);
              } else if (e.key === "ArrowLeft") {
                el.currentTime = Math.max(0, el.currentTime - 3);
              }
            }}
            className="group relative flex h-4 w-full cursor-pointer items-center"
          >
            <div className="relative h-1.5 w-full rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-100 group-hover:bg-sky-300"
                style={{ width: `${progressPct}%` }}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink opacity-0 shadow transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                style={{ left: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
