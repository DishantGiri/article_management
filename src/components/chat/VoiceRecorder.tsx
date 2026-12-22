"use client";

import React, { useEffect, useRef, useState } from "react";
import { Square, Pause, Play, Trash2, Send, Upload } from "lucide-react";

interface VoiceRecorderProps {
  onSend: (audioBlob: Blob, mimeType: string, durationMs: number) => void;
  onCancel: () => void;
}

const REC_BAR_COUNT = 28;

export default function VoiceRecorder({ onSend, onCancel }: VoiceRecorderProps) {
  const [phase, setPhase] = useState<"recording" | "paused" | "preview" | "blocked">("recording");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(REC_BAR_COUNT).fill(20));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewProgress, setPreviewProgress] = useState(0);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [mimeType, setMimeType] = useState("audio/webm");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const cleanupMedia = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  };

  useEffect(() => {
    let active = true;

    const startRecording = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia ||
        typeof MediaRecorder === "undefined"
      ) {
        setPhase("blocked");
        setErrorMsg("Recording isn't supported in this browser. You can upload an audio file instead.");
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;

        const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
          ? "audio/webm;codecs=opus"
          : MediaRecorder.isTypeSupported("audio/mp4")
          ? "audio/mp4"
          : "audio/webm";
        setMimeType(preferredMime);

        const recorder = new MediaRecorder(stream, { mimeType: preferredMime });
        recorderRef.current = recorder;
        chunksRef.current = [];

        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunksRef.current.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunksRef.current, { type: preferredMime });
          setRecordedBlob(blob);
          setPreviewUrl(URL.createObjectURL(blob));
          cleanupMedia();
          setPhase("preview");
        };

        recorder.start(100);

        // Live symmetric waveform visualizer
        try {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const buf = new Uint8Array(analyser.frequencyBinCount);
          const tick = () => {
            if (!active) return;
            analyser.getByteFrequencyData(buf);
            const bars = Array.from({ length: REC_BAR_COUNT }, (_, i) => {
              const v = buf[i % buf.length] || 0;
              return Math.max(18, Math.round((v / 255) * 100));
            });
            setLevels(bars);
            rafRef.current = requestAnimationFrame(tick);
          };
          rafRef.current = requestAnimationFrame(tick);
        } catch {
          // Non-fatal fallback
        }

        timerRef.current = setInterval(() => {
          if (recorderRef.current?.state === "recording") {
            setElapsedMs((prev) => prev + 200);
          }
        }, 200);
      } catch {
        if (!active) return;
        setPhase("blocked");
        setErrorMsg("Microphone permission blocked. Allow mic access or upload an audio file.");
      }
    };

    startRecording();
    return () => {
      active = false;
      if (recorderRef.current && recorderRef.current.state !== "inactive") {
        recorderRef.current.stop();
      }
      cleanupMedia();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000);
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
  };

  if (phase === "blocked") {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-2xl bg-amber-50 dark:bg-[#1C222B] border border-amber-200 dark:border-[#2A313B] text-xs">
        <span className="text-amber-700 dark:text-[#F4B740] font-medium flex-1 min-w-[160px]">
          {errorMsg}
        </span>
        <div className="flex items-center gap-1.5">
          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[#007AFF] text-white font-semibold cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>Upload audio</span>
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onSend(file, file.type || "audio/mpeg", 0);
              }}
            />
          </label>
          <button
            type="button"
            onClick={onCancel}
            className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-[#2A313B] text-slate-500 cursor-pointer"
            aria-label="Cancel voice message"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="flex items-center gap-2.5 px-3 py-2 rounded-full border"
      style={{
        backgroundColor: "var(--chat-soft, #f1f5f9)",
        borderColor: "var(--chat-line, #e2e8f0)",
        color: "var(--chat-text, #1e1d29)",
      }}
    >
      <button
        type="button"
        onClick={() => {
          if (recorderRef.current && recorderRef.current.state !== "inactive") {
            recorderRef.current.onstop = null;
            recorderRef.current.stop();
          }
          cleanupMedia();
          onCancel();
        }}
        className="w-8 h-8 rounded-full flex items-center justify-center text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0 transition"
        title="Discard voice note"
        aria-label="Discard voice note"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      {phase === "preview" && previewUrl ? (
        <div className="flex-1 flex items-center gap-2.5 min-w-0">
          <audio
            ref={previewAudioRef}
            src={previewUrl}
            onPlay={() => setPreviewPlaying(true)}
            onPause={() => setPreviewPlaying(false)}
            onEnded={() => {
              setPreviewPlaying(false);
              setPreviewProgress(0);
            }}
            onTimeUpdate={(e) => {
              const el = e.currentTarget;
              if (el.duration > 0) setPreviewProgress(el.currentTime / el.duration);
            }}
          />
          <button
            type="button"
            onClick={() => {
              const el = previewAudioRef.current;
              if (!el) return;
              if (previewPlaying) el.pause();
              else el.play().catch(() => {});
            }}
            className="w-8 h-8 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center shrink-0 cursor-pointer transition"
            aria-label={previewPlaying ? "Pause preview" : "Play preview"}
          >
            {previewPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>
          <div className="flex items-center gap-[2.5px] flex-1 h-7 overflow-hidden">
            {levels.map((lvl, idx) => {
              const played = previewProgress > 0 && (idx + 0.5) / levels.length <= previewProgress;
              return (
                <span
                  key={idx}
                  className={`flex-1 min-w-[2px] max-w-[3.5px] rounded-full bg-current transition-opacity duration-75 ${
                    played ? "opacity-95" : "opacity-30"
                  }`}
                  style={{ height: `${Math.max(18, lvl)}%` }}
                />
              );
            })}
          </div>
          <span className="text-[11px] font-mono font-semibold tabular-nums shrink-0 opacity-80">
            {formatTime(elapsedMs)}
          </span>
        </div>
      ) : (
        <div className="flex-1 flex items-center gap-2.5 min-w-0">
          <span
            className={`w-2.5 h-2.5 rounded-full shrink-0 ${
              phase === "recording" ? "bg-rose-500 animate-pulse" : "bg-amber-400"
            }`}
          />
          <div className="flex items-center gap-[2.5px] flex-1 h-7 overflow-hidden">
            {levels.map((lvl, idx) => (
              <span
                key={idx}
                className="flex-1 min-w-[2px] max-w-[3.5px] rounded-full bg-current opacity-75 transition-all duration-100"
                style={{ height: `${Math.max(18, lvl)}%` }}
              />
            ))}
          </div>
          <span className="text-[11px] font-mono font-semibold tabular-nums shrink-0 opacity-85">
            {formatTime(elapsedMs)}
          </span>
        </div>
      )}

      {phase !== "preview" && (
        <button
          type="button"
          onClick={() => {
            const rec = recorderRef.current;
            if (!rec) return;
            if (rec.state === "recording") {
              rec.pause();
              setPhase("paused");
            } else if (rec.state === "paused") {
              rec.resume();
              setPhase("recording");
            }
          }}
          className="w-8 h-8 rounded-full bg-black/10 dark:bg-white/10 flex items-center justify-center cursor-pointer shrink-0 transition"
          aria-label={phase === "paused" ? "Resume recording" : "Pause recording"}
        >
          {phase === "paused" ? <Play className="w-3.5 h-3.5 fill-current ml-0.5" /> : <Pause className="w-3.5 h-3.5 fill-current" />}
        </button>
      )}

      {phase !== "preview" ? (
        <button
          type="button"
          onClick={() => {
            if (recorderRef.current && recorderRef.current.state !== "inactive") {
              recorderRef.current.stop();
            }
          }}
          className="w-8 h-8 rounded-full bg-rose-500 hover:bg-rose-600 text-white flex items-center justify-center cursor-pointer shrink-0 transition"
          aria-label="Stop and preview"
          title="Stop & preview"
        >
          <Square className="w-3 h-3 fill-current" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (recordedBlob) onSend(recordedBlob, mimeType, elapsedMs);
          }}
          className="w-8 h-8 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-white flex items-center justify-center cursor-pointer shrink-0 transition shadow-xs"
          aria-label="Send voice note"
          title="Send voice note"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
}
