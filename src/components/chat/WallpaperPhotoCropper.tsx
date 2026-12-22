"use client";

import React, { useEffect, useRef, useState } from "react";
import { Upload, X, ZoomIn, ZoomOut, Move, Loader2, RotateCcw } from "lucide-react";
import { toast } from "react-hot-toast";

const MAX_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MiB
const MAX_PIXELS = 20_000_000; // 20 MP
const MAX_EDGE_PX = 2048;
const THUMB_EDGE_PX = 320;
const ALLOWED_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export interface UploadedWallpaperPhoto {
  id: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
  hasThumb: boolean;
  inUse: boolean;
  createdAt: string;
}

interface WallpaperPhotoCropperProps {
  initialFile: File;
  onCancel: () => void;
  onUploaded: (photo: UploadedWallpaperPhoto, focalX: number, focalY: number) => void;
}

async function detectAnimatedFormat(file: File): Promise<boolean> {
  const slice = await file.slice(0, Math.min(file.size, 128 * 1024)).arrayBuffer();
  const bytes = new Uint8Array(slice);
  // Check PNG acTL chunk
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    for (let i = 8; i + 4 < bytes.length; i++) {
      if (bytes[i] === 0x61 && bytes[i + 1] === 0x63 && bytes[i + 2] === 0x54 && bytes[i + 3] === 0x4c) {
        return true;
      }
    }
  }
  // Check WebP ANIM / VP8X animation flag
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) {
    for (let i = 12; i + 10 < bytes.length; i++) {
      if (
        bytes[i] === 0x41 &&
        bytes[i + 1] === 0x4e &&
        bytes[i + 2] === 0x49 &&
        bytes[i + 3] === 0x4d
      ) {
        return true;
      }
      if (
        bytes[i] === 0x56 &&
        bytes[i + 1] === 0x50 &&
        bytes[i + 2] === 0x38 &&
        bytes[i + 3] === 0x58 &&
        (bytes[i + 8] & 0x02) !== 0
      ) {
        return true;
      }
    }
  }
  return false;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mime, quality);
  });
}

export default function WallpaperPhotoCropper({
  initialFile,
  onCancel,
  onUploaded,
}: WallpaperPhotoCropperProps) {
  const [validating, setValidating] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [naturalDims, setNaturalDims] = useState<{ width: number; height: number } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [focalX, setFocalX] = useState(0.5);
  const [focalY, setFocalY] = useState(0.5);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);

  const dragStateRef = useRef<{ startX: number; startY: number; fx: number; fy: number } | null>(null);
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    let cancelled = false;
    let createdObjUrl: string | null = null;

    (async () => {
      setValidating(true);
      setError(null);
      try {
        if (!ALLOWED_TYPES.has(initialFile.type)) {
          throw new Error("Only static JPEG, PNG, and WebP images are supported.");
        }
        if (initialFile.size === 0 || initialFile.size > MAX_UPLOAD_BYTES) {
          throw new Error("Image must be 8 MiB or smaller.");
        }
        const isAnimated = await detectAnimatedFormat(initialFile);
        if (isAnimated) {
          throw new Error("Animated PNG and WebP images are not supported.");
        }

        // Normalize EXIF orientation off layout path
        const bitmap = await createImageBitmap(initialFile, {
          imageOrientation: "from-image",
        });

        if (bitmap.width <= 0 || bitmap.height <= 0 || bitmap.width * bitmap.height > MAX_PIXELS) {
          bitmap.close();
          throw new Error("Image exceeds the 20 megapixel limit.");
        }

        if (cancelled) {
          bitmap.close();
          return;
        }

        bitmapRef.current = bitmap;
        setNaturalDims({ width: bitmap.width, height: bitmap.height });
        createdObjUrl = URL.createObjectURL(initialFile);
        setPreviewUrl(createdObjUrl);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Could not read this image file.");
        }
      } finally {
        if (!cancelled) setValidating(false);
      }
    })();

    return () => {
      cancelled = true;
      xhrRef.current?.abort();
      if (createdObjUrl) URL.revokeObjectURL(createdObjUrl);
      bitmapRef.current?.close();
      bitmapRef.current = null;
    };
  }, [initialFile]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = { startX: e.clientX, startY: e.clientY, fx: focalX, fy: focalY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!st) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - st.startX) / Math.max(1, rect.width * zoom);
    const dy = (e.clientY - st.startY) / Math.max(1, rect.height * zoom);
    setFocalX(Math.min(1, Math.max(0, st.fx - dx)));
    setFocalY(Math.min(1, Math.max(0, st.fy - dy)));
  };

  const handlePointerUp = () => {
    dragStateRef.current = null;
  };

  const handleUpload = async () => {
    const bitmap = bitmapRef.current;
    if (!bitmap || uploading) return;

    setUploading(true);
    setProgress(5);
    setError(null);

    try {
      // Crop around focal point when zoom > 1, then downscale without upscaling to max 2048px edge.
      // Re-encoding via <canvas> strips all EXIF/metadata automatically.
      const cropW = Math.max(1, Math.round(bitmap.width / zoom));
      const cropH = Math.max(1, Math.round(bitmap.height / zoom));
      const sx = Math.min(bitmap.width - cropW, Math.max(0, Math.round(focalX * bitmap.width - cropW / 2)));
      const sy = Math.min(bitmap.height - cropH, Math.max(0, Math.round(focalY * bitmap.height - cropH / 2)));

      const scale = Math.min(1, MAX_EDGE_PX / Math.max(cropW, cropH));
      const outW = Math.max(1, Math.round(cropW * scale));
      const outH = Math.max(1, Math.round(cropH * scale));

      const fullCanvas = document.createElement("canvas");
      fullCanvas.width = outW;
      fullCanvas.height = outH;
      const ctx = fullCanvas.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable in this browser.");
      ctx.drawImage(bitmap, sx, sy, cropW, cropH, 0, 0, outW, outH);

      let outMime = "image/webp";
      let fullBlob = await canvasToBlob(fullCanvas, outMime, 0.86);
      if (!fullBlob || fullBlob.type !== "image/webp") {
        outMime = "image/jpeg";
        fullBlob = await canvasToBlob(fullCanvas, outMime, 0.88);
      }
      if (!fullBlob) throw new Error("Failed to optimize image.");
      setProgress(25);

      // Generate small thumbnail (max 320px long edge)
      const tScale = Math.min(1, THUMB_EDGE_PX / Math.max(outW, outH));
      const tCanvas = document.createElement("canvas");
      tCanvas.width = Math.max(1, Math.round(outW * tScale));
      tCanvas.height = Math.max(1, Math.round(outH * tScale));
      const tCtx = tCanvas.getContext("2d");
      tCtx?.drawImage(fullCanvas, 0, 0, tCanvas.width, tCanvas.height);
      const thumbBlob = await canvasToBlob(tCanvas, outMime, 0.78);
      setProgress(40);

      const form = new FormData();
      form.append("file", fullBlob, `wallpaper.${outMime === "image/webp" ? "webp" : "jpg"}`);
      if (thumbBlob) {
        form.append("thumb", thumbBlob, `thumb.${outMime === "image/webp" ? "webp" : "jpg"}`);
      }

      const result = await new Promise<{ photo: UploadedWallpaperPhoto }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open("POST", "/api/chat/wallpapers/photos");
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) {
            setProgress(40 + Math.round((ev.loaded / ev.total) * 58));
          }
        };
        xhr.onload = () => {
          xhrRef.current = null;
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch {
              reject(new Error("Invalid server response"));
            }
          } else {
            try {
              const d = JSON.parse(xhr.responseText);
              reject(new Error(d.error || "Upload failed"));
            } catch {
              reject(new Error(`Upload failed (${xhr.status})`));
            }
          }
        };
        xhr.onerror = () => {
          xhrRef.current = null;
          reject(new Error("Network error during upload"));
        };
        xhr.onabort = () => {
          xhrRef.current = null;
          reject(new Error("Upload cancelled"));
        };
        xhr.send(form);
      });

      setProgress(100);
      toast.success("Private background uploaded");
      // Focal point is already baked into the cropped output -> center (0.5, 0.5)
      onUploaded(result.photo, 0.5, 0.5);
    } catch (err) {
      if (err instanceof Error && err.message === "Upload cancelled") return;
      setError(err instanceof Error ? err.message : "Upload failed");
      setUploading(false);
    }
  };

  const posStyle = `${Math.round(focalX * 100)}% ${Math.round(focalY * 100)}%`;

  return (
    <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h5 className="text-xs font-bold text-slate-900 dark:text-[#F3F5F7]">
            Crop &amp; position private photo
          </h5>
          <p className="text-[10px] text-slate-500 dark:text-[#A3ACB8]">
            Stored privately · Metadata stripped · Max 2048 px
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            xhrRef.current?.abort();
            onCancel();
          }}
          className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-[#1C222B] text-slate-500 cursor-pointer"
          aria-label="Cancel upload"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {validating ? (
        <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Validating image...
        </div>
      ) : error ? (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 text-xs text-rose-700 dark:text-[#F06A78] space-y-2">
          <p>{error}</p>
          <div className="flex gap-2">
            {previewUrl && (
              <button
                type="button"
                onClick={handleUpload}
                className="px-3 py-1 rounded-full bg-rose-600 text-white font-semibold cursor-pointer"
              >
                Retry
              </button>
            )}
            <button
              type="button"
              onClick={onCancel}
              className="px-3 py-1 rounded-full border border-rose-300 dark:border-rose-500/40 font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      ) : previewUrl ? (
        <>
          {/* Drag-to-position wide + narrow framing preview */}
          <div className="grid grid-cols-3 gap-2 items-stretch">
            <div
              className="col-span-2 relative h-36 rounded-xl overflow-hidden border border-slate-300 dark:border-[#2A313B] cursor-grab active:cursor-grabbing touch-none select-none bg-slate-900"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Crop preview wide"
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
                style={{
                  objectPosition: posStyle,
                  transform: `scale(${zoom})`,
                  transformOrigin: posStyle,
                }}
              />
              <span className="absolute bottom-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-semibold">
                <Move className="w-2.5 h-2.5" /> Drag · Desktop
              </span>
            </div>

            <div className="relative h-36 rounded-xl overflow-hidden border border-slate-300 dark:border-[#2A313B] select-none bg-slate-900">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={previewUrl}
                alt="Crop preview mobile"
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
                style={{
                  objectPosition: posStyle,
                  transform: `scale(${zoom})`,
                  transformOrigin: posStyle,
                }}
              />
              <span className="absolute bottom-1.5 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-black/60 text-white text-[9px] font-semibold whitespace-nowrap">
                Mobile
              </span>
            </div>
          </div>

          {/* Zoom slider */}
          <div className="flex items-center gap-2">
            <ZoomOut className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <input
              type="range"
              min={1}
              max={3}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(Number(e.target.value))}
              className="flex-1 accent-[#8B7CFF] cursor-pointer"
              aria-label="Zoom level"
            />
            <ZoomIn className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="text-[11px] font-mono w-9 text-right">{zoom.toFixed(1)}×</span>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setFocalX(0.5);
                setFocalY(0.5);
              }}
              className="p-1 rounded-full hover:bg-slate-200 dark:hover:bg-[#1C222B] text-slate-500 cursor-pointer"
              title="Reset framing"
              aria-label="Reset framing"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>

          {naturalDims && (
            <p className="text-[10px] text-slate-500 dark:text-[#77818E]">
              Original: {naturalDims.width} × {naturalDims.height} px ·{" "}
              {(initialFile.size / (1024 * 1024)).toFixed(2)} MiB
            </p>
          )}

          {uploading && (
            <div className="space-y-1">
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-[#2A313B] overflow-hidden">
                <div
                  className="h-full bg-[#8B7CFF] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-[10px] text-slate-500 text-right">{progress}%</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                xhrRef.current?.abort();
                onCancel();
              }}
              className="px-3 py-1.5 rounded-full border border-slate-200 dark:border-[#2A313B] text-xs font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={handleUpload}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#8B7CFF] hover:bg-[#7A6AF5] text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              <span>{uploading ? "Uploading..." : "Use photo"}</span>
            </button>
          </div>
        </>
      ) : null}
    </div>
  );
}
