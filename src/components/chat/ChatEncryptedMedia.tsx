"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  FileText,
  Download,
  Loader2,
  Play,
  Pause,
  AlertCircle,
  Lock,
  Copy,
  Check,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { decryptBinaryBytes } from "@/lib/chat/crypto";
import type { ChatMediaRecord } from "@/lib/chat/types";

interface ChatEncryptedMediaProps {
  media: ChatMediaRecord;
  roomKey: string | null;
  fileName?: string;
}

const WAVE_BAR_COUNT = 34;

function formatDuration(ms?: number | null): string {
  if (!ms || ms <= 0 || !Number.isFinite(ms)) return "0:00";
  const totalSec = Math.floor(ms / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Deterministic symmetric fallback waveform seeded by media ID so bars look crisp immediately. */
function buildSeededBars(seed: string, count = WAVE_BAR_COUNT): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (i + 17), 1664525) + 1013904223;
    const rand = ((h >>> 0) % 1000) / 1000;
    // Gentle organic envelope so ends taper like real speech
    const pos = i / Math.max(1, count - 1);
    const envelope = Math.sin(pos * Math.PI) * 0.55 + 0.45;
    const pct = Math.round(Math.max(18, Math.min(98, (0.25 + rand * 0.75) * envelope * 100)));
    bars.push(pct);
  }
  return bars;
}

function VoiceNotePlayer({
  src,
  mediaId,
  initialDurationMs,
}: {
  src: string;
  mediaId: string;
  initialDurationMs?: number | null;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const fallbackBars = useMemo(() => buildSeededBars(mediaId), [mediaId]);
  const [bars, setBars] = useState<number[]>(fallbackBars);
  const [playing, setPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<1 | 1.5 | 2>(1);
  const [progress, setProgress] = useState(0); // 0..1
  const [currentMs, setCurrentMs] = useState(0);
  const [durationMs, setDurationMs] = useState(initialDurationMs || 0);

  // Compute real waveform peaks directly from the decrypted audio blob
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(src);
        const buf = await res.arrayBuffer();
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const decoded = await ctx.decodeAudioData(buf);
        const raw = decoded.getChannelData(0);
        const blockSize = Math.max(1, Math.floor(raw.length / WAVE_BAR_COUNT));
        const peaks: number[] = [];
        for (let i = 0; i < WAVE_BAR_COUNT; i++) {
          let sum = 0;
          const start = i * blockSize;
          const end = Math.min(raw.length, start + blockSize);
          for (let j = start; j < end; j++) {
            const abs = Math.abs(raw[j]);
            if (abs > sum) sum = abs;
          }
          peaks.push(sum);
        }
        const maxPeak = Math.max(...peaks, 0.05);
        const normalized = peaks.map((p) =>
          Math.round(Math.max(16, Math.min(100, (p / maxPeak) * 100)))
        );
        if (!cancelled) {
          setBars(normalized);
          if (decoded.duration > 0) {
            setDurationMs(Math.round(decoded.duration * 1000));
          }
        }
        ctx.close().catch(() => {});
      } catch {
        // Keep crisp seeded fallback bars if decoding fails
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  const seekToClientX = (clientX: number) => {
    const track = trackRef.current;
    const audio = audioRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    setProgress(ratio);
    if (audio && audio.duration && Number.isFinite(audio.duration)) {
      audio.currentTime = ratio * audio.duration;
      setCurrentMs(Math.round(audio.currentTime * 1000));
    }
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

  const cycleRate = (e: React.MouseEvent) => {
    e.stopPropagation();
    const next: 1 | 1.5 | 2 = playbackRate === 1 ? 1.5 : playbackRate === 1.5 ? 2 : 1;
    setPlaybackRate(next);
    if (audioRef.current) audioRef.current.playbackRate = next;
  };

  return (
    <div className="flex items-center gap-3 min-w-[220px] max-w-[300px] py-1 px-0.5 select-none">
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (d > 0 && Number.isFinite(d)) {
            setDurationMs(Math.round(d * 1000));
          }
        }}
        onEnded={() => {
          setPlaying(false);
          setProgress(0);
          setCurrentMs(0);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          if (el.duration > 0 && Number.isFinite(el.duration)) {
            setProgress(el.currentTime / el.duration);
            setCurrentMs(Math.round(el.currentTime * 1000));
          }
        }}
      />

      {/* Crisp circular Play / Pause button */}
      <button
        type="button"
        onClick={togglePlay}
        aria-label={playing ? "Pause voice note" : "Play voice note"}
        className="w-9 h-9 rounded-full bg-[#007AFF] hover:bg-[#0066D6] active:scale-95 text-white flex items-center justify-center shrink-0 cursor-pointer shadow-xs transition"
      >
        {playing ? (
          <Pause className="w-4 h-4 fill-current" />
        ) : (
          <Play className="w-4 h-4 fill-current ml-0.5" />
        )}
      </button>

      {/* Symmetric vertical waveform scrubber + compact timing */}
      <div className="flex-1 min-w-0 flex flex-col justify-center gap-1">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Seek voice note"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            draggingRef.current = true;
            seekToClientX(e.clientX);
          }}
          onPointerMove={(e) => {
            if (!draggingRef.current) return;
            seekToClientX(e.clientX);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
          onPointerCancel={() => {
            draggingRef.current = false;
          }}
          onKeyDown={(e) => {
            const el = audioRef.current;
            if (!el || !el.duration) return;
            if (e.key === "ArrowRight") {
              e.preventDefault();
              el.currentTime = Math.min(el.duration, el.currentTime + 2);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              el.currentTime = Math.max(0, el.currentTime - 2);
            }
          }}
          className="h-7 flex items-center gap-[2.5px] cursor-pointer touch-none"
        >
          {bars.map((pct, idx) => {
            const barPos = (idx + 0.5) / bars.length;
            const played = progress > 0 && barPos <= progress;
            return (
              <span
                key={idx}
                className={`flex-1 min-w-[2px] max-w-[3.5px] rounded-full bg-current transition-opacity duration-75 ${
                  played ? "opacity-95" : "opacity-30"
                }`}
                style={{ height: `${pct}%` }}
              />
            );
          })}
        </div>

        <div className="flex items-center justify-between text-[10px] leading-none opacity-75 font-medium tabular-nums">
          <span>{playing || currentMs > 0 ? formatDuration(currentMs) : formatDuration(durationMs)}</span>
          <button
            type="button"
            onClick={cycleRate}
            className="px-1.5 py-0.5 rounded-full bg-current/10 hover:bg-current/20 font-semibold cursor-pointer transition"
            title="Change playback speed"
          >
            {playbackRate}×
          </button>
        </div>
      </div>
    </div>
  );
}

async function copyImageUrlToClipboard(src: string): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.clipboard?.write || typeof ClipboardItem === "undefined") {
    toast.error("Image copy is not supported in this browser");
    return false;
  }
  try {
    const res = await fetch(src);
    const blob = await res.blob();
    let pngBlob: Blob;
    if (blob.type === "image/png") {
      pngBlob = blob;
    } else {
      // Convert JPEG/WebP to PNG so browser clipboard accepts it reliably
      const bmp = await createImageBitmap(blob);
      const canvas = document.createElement("canvas");
      canvas.width = bmp.width;
      canvas.height = bmp.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");
      ctx.drawImage(bmp, 0, 0);
      bmp.close();
      pngBlob = await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("PNG encode failed"))), "image/png")
      );
    }
    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
    toast.success("Image copied to clipboard");
    return true;
  } catch {
    toast.error("Could not copy image to clipboard");
    return false;
  }
}

function downloadObjectUrl(src: string, fileName: string) {
  const a = document.createElement("a");
  a.href = src;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function MediaFallbackCard({
  kind,
  fileName,
  onRetry,
}: {
  kind: "image" | "video" | "file";
  fileName?: string;
  onRetry?: () => void;
}) {
  return (
    <div
      className="w-[220px] sm:w-[240px] h-[148px] rounded-2xl border flex flex-col items-center justify-center gap-2.5 p-4 select-none"
      style={{
        backgroundColor: "var(--chat-soft, rgba(15, 23, 42, 0.08))",
        borderColor: "var(--chat-line, rgba(148, 163, 184, 0.2))",
      }}
      title={fileName || (kind === "image" ? "Image unavailable" : kind === "video" ? "Video unavailable" : "File unavailable")}
    >
      {kind === "image" ? (
        <svg viewBox="0 0 36 36" className="w-10 h-10 shrink-0" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="5" fill="#D93025" />
          <path d="M8 25l6.5-8 5 6 3.5-4.5L28 25H8z" fill="#FFFFFF" />
          <circle cx="13" cy="12" r="2.3" fill="#FFFFFF" />
        </svg>
      ) : kind === "video" ? (
        <svg viewBox="0 0 36 36" className="w-10 h-10 shrink-0" aria-hidden="true">
          <rect x="2" y="2" width="32" height="32" rx="5" fill="#D93025" />
          <path d="M14 11.5v13l11-6.5-11-6.5z" fill="#FFFFFF" />
        </svg>
      ) : (
        <svg viewBox="0 0 36 36" className="w-10 h-10 shrink-0" aria-hidden="true">
          <path
            d="M8 4h13l9 9v19a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"
            fill="#4285F4"
          />
          <path d="M21 4v9h9l-9-9z" fill="#A8C7FA" />
        </svg>
      )}
      <div className="text-center max-w-full px-2">
        <p
          className="text-[11px] font-medium truncate"
          style={{ color: "var(--chat-muted, #64748b)" }}
        >
          {fileName || (kind === "image" ? "Image failed to load" : kind === "video" ? "Video failed to load" : "File unavailable")}
        </p>
        {onRetry && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRetry();
            }}
            className="mt-1 text-[10.5px] font-semibold hover:underline cursor-pointer"
            style={{ color: "var(--chat-accent, #8B7CFF)" }}
          >
            Tap to retry
          </button>
        )}
      </div>
    </div>
  );
}

function EncryptedImageView({
  src,
  fileName,
  mimeType,
}: {
  src: string;
  fileName?: string;
  mimeType: string;
}) {
  const [open, setOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const ext = mimeType.includes("png") ? "png" : mimeType.includes("webp") ? "webp" : "jpg";
  const resolvedName = fileName || `image.${ext}`;

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        setZoomed(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const handleCopy = async (e?: React.MouseEvent) => {
    e?.stopPropagation();
    const ok = await copyImageUrlToClipboard(src);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleDownload = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    downloadObjectUrl(src, resolvedName);
  };

  const resolvedSrc = retryKey > 0 ? `${src}${src.includes("?") ? "&" : "?"}r=${retryKey}` : src;

  if (imgError) {
    return (
      <MediaFallbackCard
        kind="image"
        fileName={resolvedName}
        onRetry={() => {
          setImgError(false);
          setRetryKey((k) => k + 1);
        }}
      />
    );
  }

  return (
    <>
      <div className="relative group/img inline-block rounded-xl overflow-hidden max-w-[260px]">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="block w-full cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]"
          aria-label={`Preview ${resolvedName}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={resolvedSrc}
            alt={resolvedName}
            onError={() => setImgError(true)}
            className="w-full max-h-[260px] object-cover rounded-xl block"
            loading="lazy"
          />
        </button>

        {/* Quick hover Copy & Download pills */}
        <div className="absolute top-2 right-2 flex items-center gap-1 opacity-0 group-hover/img:opacity-100 focus-within:opacity-100 transition-opacity">
          <button
            type="button"
            onClick={handleCopy}
            className="w-7 h-7 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer transition"
            title="Copy image"
            aria-label="Copy image"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#35C98A]" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="w-7 h-7 rounded-full bg-black/65 hover:bg-black/80 text-white flex items-center justify-center backdrop-blur-xs cursor-pointer transition"
            title="Download image"
            aria-label="Download image"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Fullscreen Lightbox Popup */}
      {open &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Image preview: ${resolvedName}`}
            onClick={() => {
              setOpen(false);
              setZoomed(false);
            }}
            className="fixed inset-0 z-[120] bg-black/90 backdrop-blur-md flex flex-col animate-fadeIn"
          >
            {/* Top Action Bar */}
            <div
              onClick={(e) => e.stopPropagation()}
              className="px-4 py-3 flex items-center justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent text-white shrink-0"
            >
              <p className="text-xs sm:text-sm font-medium truncate opacity-90">{resolvedName}</p>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setZoomed((z) => !z)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer transition"
                  title={zoomed ? "Zoom out" : "Zoom in"}
                  aria-label={zoomed ? "Zoom out" : "Zoom in"}
                >
                  {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
                  <span className="hidden sm:inline">{zoomed ? "Fit" : "Zoom"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer transition"
                  title="Copy image"
                  aria-label="Copy image"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#35C98A]" />
                      <span className="hidden sm:inline">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Copy</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#007AFF] hover:bg-[#0066D6] text-xs font-semibold cursor-pointer transition"
                  title="Download image"
                  aria-label="Download image"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Download</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    setZoomed(false);
                  }}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer transition ml-1"
                  title="Close (Esc)"
                  aria-label="Close image preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Center Image Stage */}
            <div className="flex-1 flex items-center justify-center p-4 overflow-auto">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={resolvedName}
                onClick={(e) => {
                  e.stopPropagation();
                  setZoomed((z) => !z);
                }}
                className={`rounded-xl shadow-2xl transition-transform duration-200 ${
                  zoomed
                    ? "max-w-none max-h-none cursor-zoom-out scale-125 sm:scale-150"
                    : "max-w-full max-h-[84dvh] object-contain cursor-zoom-in"
                }`}
              />
            </div>
          </div>,
          document.body
        )}
    </>
  );
}

export default function ChatEncryptedMedia({ media, roomKey, fileName }: ChatEncryptedMediaProps) {
  const isPlain = media.iv === "PLAIN";
  const [objectUrl, setObjectUrl] = useState<string | null>(
    isPlain ? `/api/chat/media/${media.id}` : null
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [videoError, setVideoError] = useState(false);

  const isImage = media.mimeType.startsWith("image/");
  const isVideo = media.mimeType.startsWith("video/");
  const isAudio = media.mimeType.startsWith("audio/");

  useEffect(() => {
    if (isPlain) {
      setObjectUrl(`/api/chat/media/${media.id}`);
      setLoading(false);
      setError(null);
      return;
    }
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
  }, [media.id, media.iv, media.mimeType, roomKey, isPlain]);

  if (!isPlain && !roomKey) {
    return (
      <div
        className="flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs"
        style={{
          backgroundColor: "var(--chat-soft, rgba(0,0,0,0.06))",
          borderColor: "var(--chat-line, rgba(148,163,184,0.25))",
          color: "var(--chat-muted, #64748b)",
        }}
      >
        <Lock className="w-3.5 h-3.5 shrink-0" />
        <span>Encrypted attachment (key unavailable)</span>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-black/5 dark:bg-white/5 text-xs opacity-75">
        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
        <span>Decrypting media...</span>
      </div>
    );
  }

  if (error || !objectUrl) {
    return (
      <MediaFallbackCard
        kind={isImage ? "image" : isVideo ? "video" : "file"}
        fileName={fileName || error || undefined}
      />
    );
  }

  if (isImage) {
    return (
      <EncryptedImageView
        src={objectUrl}
        fileName={fileName}
        mimeType={media.mimeType}
      />
    );
  }

  if (isVideo) {
    if (videoError) {
      return (
        <MediaFallbackCard
          kind="video"
          fileName={fileName}
          onRetry={() => setVideoError(false)}
        />
      );
    }
    return (
      <video
        src={objectUrl}
        controls
        preload="metadata"
        onError={() => setVideoError(true)}
        className="w-full max-w-[280px] max-h-[240px] rounded-xl bg-black"
      />
    );
  }

  if (isAudio) {
    return (
      <VoiceNotePlayer
        src={objectUrl}
        mediaId={media.id}
        initialDurationMs={media.durationMs}
      />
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
