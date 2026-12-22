"use client";

import React, { useEffect, useState, useRef } from "react";
import { FileText, Download, Loader2, Play, Pause, AlertCircle, Lock } from "lucide-react";
import { decryptBinaryBytes } from "@/lib/chat/crypto";
import type { ChatMediaRecord } from "@/lib/chat/types";

interface ChatEncryptedMediaProps {
  media: ChatMediaRecord;
  roomKey: string | null;
  fileName?: string;
}

function formatDuration(ms?: number | null): string {
  if (!ms || ms <= 0) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export default function ChatEncryptedMedia({ media, roomKey, fileName }: ChatEncryptedMediaProps) {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [progress, setProgress] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const isImage = media.mimeType.startsWith("image/");
  const isVideo = media.mimeType.startsWith("video/");
  const isAudio = media.mimeType.startsWith("audio/");

  useEffect(() => {
    if (!roomKey) return;
    let cancelled = false;
    let createdUrl: string | null = null;

    setLoading(true);
    setError(null);

    fetch(`/api/chat/media/${media.id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Unable to download encrypted media");
        return res.arrayBuffer();
      })
      .then((bytes) => decryptBinaryBytes(roomKey, bytes, media.iv, media.mimeType))
      .then((blob) => {
        if (cancelled) return;
        createdUrl = URL.createObjectURL(blob);
        setObjectUrl(createdUrl);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Decryption failed");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [media.id, media.iv, media.mimeType, roomKey]);

  if (!roomKey) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/10 dark:bg-white/5 text-xs">
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>Encrypted attachment (key unavailable)</span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs text-slate-500 dark:text-[#A3ACB8]">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>Decrypting media...</span>
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-500/10 text-rose-600 dark:text-[#F06A78] text-xs">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        <span>{error || "Attachment unavailable"}</span>
      </div>
    );
  }

  if (isImage) {
    return (
      <a href={objectUrl} target="_blank" rel="noreferrer" className="block rounded-xl overflow-hidden max-w-[260px]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={objectUrl}
          alt={fileName || "Encrypted image"}
          className="w-full max-h-[260px] object-cover rounded-xl"
          loading="lazy"
        />
      </a>
    );
  }

  if (isVideo) {
    return (
      <video
        src={objectUrl}
        controls
        preload="metadata"
        className="w-full max-w-[280px] max-h-[240px] rounded-xl bg-black"
      />
    );
  }

  if (isAudio) {
    const cycleRate = () => {
      const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
      setPlaybackRate(next);
      if (audioRef.current) audioRef.current.playbackRate = next;
    };

    const togglePlay = () => {
      const el = audioRef.current;
      if (!el) return;
      if (playing) {
        el.pause();
      } else {
        el.playbackRate = playbackRate;
        el.play().catch(() => {});
      }
    };

    return (
      <div className="flex items-center gap-2.5 min-w-[200px] max-w-[280px] px-2.5 py-2 rounded-xl bg-black/5 dark:bg-white/10">
        <audio
          ref={audioRef}
          src={objectUrl}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => {
            setPlaying(false);
            setProgress(0);
          }}
          onTimeUpdate={(e) => {
            const el = e.currentTarget;
            if (el.duration > 0) setProgress((el.currentTime / el.duration) * 100);
          }}
        />
        <button
          type="button"
          onClick={togglePlay}
          aria-label={playing ? "Pause voice note" : "Play voice note"}
          className="w-8 h-8 rounded-full bg-[#6D8196] dark:bg-[#8EAAC4] text-white dark:text-[#0B0D10] flex items-center justify-center shrink-0 cursor-pointer"
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
        </button>
        <div className="flex-1 min-w-0 space-y-1">
          <input
            type="range"
            min={0}
            max={100}
            value={progress}
            onChange={(e) => {
              const pct = Number(e.target.value);
              setProgress(pct);
              if (audioRef.current && audioRef.current.duration) {
                audioRef.current.currentTime = (pct / 100) * audioRef.current.duration;
              }
            }}
            aria-label="Seek voice message"
            className="w-full h-1.5 accent-[#8B7CFF] cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] opacity-80">
            <span>{formatDuration(media.durationMs)}</span>
            <button
              type="button"
              onClick={cycleRate}
              className="px-1.5 py-0.5 rounded bg-black/10 dark:bg-white/10 font-bold cursor-pointer"
              title="Change playback speed"
            >
              {playbackRate}×
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <a
      href={objectUrl}
      download={fileName || "attachment"}
      className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 transition text-xs"
    >
      <FileText className="w-4 h-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold truncate">{fileName || "Document"}</p>
        <p className="text-[10px] opacity-75">{(media.sizeBytes / 1024).toFixed(1)} KB</p>
      </div>
      <Download className="w-3.5 h-3.5 shrink-0" />
    </a>
  );
}
