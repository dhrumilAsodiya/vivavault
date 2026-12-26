"use client";

import { useEffect, useRef, useState } from "react";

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

export default function AudioPlayer({
  playbackKey,
  audioBase64,
  mimeType,
  modelUsed,
  speakerUsed,
  ttsError,
  onSpeakingChange,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const onSpeakingChangeRef = useRef(onSpeakingChange);

  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState<boolean>(false);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);

  useEffect(() => {
    onSpeakingChangeRef.current = onSpeakingChange;
  }, [onSpeakingChange]);

  useEffect(() => {
    if (!audioBase64) {
      setAudioUrl(null);
      setIsPlaying(false);
      onSpeakingChangeRef.current(false);
      return;
    }

    const url = base64ToObjectUrl(audioBase64, mimeType);
    setAudioUrl(url);
    setAutoplayBlocked(false);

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

  if (!audioBase64) {
    return (
      <div className="rounded-xl border border-zinc-800 bg-zinc-950/60 px-4 py-3 text-xs text-zinc-400">
        {ttsError
          ? `Voice playback unavailable (${ttsError}). Read the examiner feedback above.`
          : "No voice audio attached to this turn."}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-xl border border-zinc-800 bg-zinc-950/70 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="inline-flex items-center gap-2 font-medium text-zinc-200">
          <span
            className={`h-2 w-2 rounded-full ${
              isPlaying ? "animate-pulse bg-amber-400" : "bg-zinc-600"
            }`}
          />
          Examiner Voice
          {modelUsed && (
            <span className="font-mono text-[11px] font-normal text-zinc-500">
              {modelUsed}
              {speakerUsed ? ` · ${speakerUsed}` : ""}
            </span>
          )}
        </span>
        {autoplayBlocked && (
          <button
            type="button"
            onClick={() => {
              const element = audioRef.current;
              if (!element) return;
              setAutoplayBlocked(false);
              void element.play();
            }}
            className="rounded-md bg-amber-500 px-3 py-1 text-[11px] font-semibold text-zinc-950 hover:bg-amber-400"
          >
            Play Audio
          </button>
        )}
      </div>

      {audioUrl && (
        <audio
          ref={audioRef}
          src={audioUrl}
          controls
          className="h-9 w-full"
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
            onSpeakingChangeRef.current(false);
          }}
        />
      )}
    </div>
  );
}
