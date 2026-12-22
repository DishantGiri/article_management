"use client";

import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Pause, Play, Trash2, Send, Upload } from "lucide-react";

interface VoiceRecorderProps {
  onSend: (audioBlob: Blob, mimeType: string, durationMs: number) => void;
  onCancel: () => void;
}

export default function VoiceRecorder({ onSend, onCancel }: VoiceRecorderProps) {
  const [phase, setPhase] = useState<"recording" | "paused" | "preview" | "blocked">("recording");
  const [elapsedMs, setElapsedMs] = useState(0);
  const [levels, setLevels] = useState<number[]>(Array(20).fill(12));
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
  const [mimeType, setMimeType] = useState("audio/webm");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const rafRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);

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
      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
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

        // Live waveform visualizer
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
            const bars = Array.from({ length: 20 }, (_, i) => {
              const v = buf[i % buf.length] || 0;
              return Math.max(10, Math.round((v / 255) * 100));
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
          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] font-semibold cursor-pointer">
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
            className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-[#2A313B] text-slate-500 cursor-pointer"
            aria-label="Cancel voice message"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-2xl bg-slate-100 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B]">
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
        className="p-1.5 rounded-full text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
        title="Discard voice note"
        aria-label="Discard voice note"
      >
        <Trash2 className="w-4 h-4" />
      </button>

      {phase === "preview" && previewUrl ? (
        <audio src={previewUrl} controls className="flex-1 h-8 max-w-[200px]" />
      ) : (
        <div className="flex-1 flex items-center gap-2 min-w-0">
          <Mic className={`w-4 h-4 shrink-0 ${phase === "recording" ? "text-rose-500 animate-pulse" : "text-slate-400"}`} />
          <div className="flex items-center gap-0.5 flex-1 h-6 overflow-hidden">
            {levels.map((lvl, idx) => (
              <span
                key={idx}
                className="flex-1 max-w-[4px] rounded-full bg-[#6D8196] dark:bg-[#8EAAC4] transition-all duration-100"
                style={{ height: `${Math.max(15, lvl)}%` }}
              />
            ))}
          </div>
          <span className="text-[11px] font-mono font-bold text-slate-700 dark:text-[#F3F5F7] shrink-0">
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
          className="p-1.5 rounded-full bg-white dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] text-slate-700 dark:text-[#F3F5F7] cursor-pointer shrink-0"
          aria-label={phase === "paused" ? "Resume recording" : "Pause recording"}
        >
          {phase === "paused" ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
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
          className="p-1.5 rounded-full bg-rose-500 text-white cursor-pointer shrink-0"
          aria-label="Stop and preview"
          title="Stop & preview"
        >
          <Square className="w-3.5 h-3.5 fill-current" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            if (recordedBlob) onSend(recordedBlob, mimeType, elapsedMs);
          }}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] text-xs font-bold cursor-pointer shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Send</span>
        </button>
      )}
    </div>
  );
}
