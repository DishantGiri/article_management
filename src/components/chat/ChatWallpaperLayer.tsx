"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  ANIMATED_WALLPAPER_MAP,
  generateChatWallpaperSvg,
  isAnimatedWallpaperId,
  type ChatWallpaperName,
  type ChatThemeName,
} from "@/lib/chat/theme";

// Module-level blob URL cache for private photos, cleared on sign-out / account switch.
const privatePhotoBlobCache = new Map<string, string>();
const privatePhotoInflight = new Map<string, Promise<string | null>>();

export function clearPrivateWallpaperPhotoCache() {
  privatePhotoBlobCache.forEach((url) => {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // Ignore
    }
  });
  privatePhotoBlobCache.clear();
  privatePhotoInflight.clear();
}

export async function loadPrivateWallpaperPhotoUrl(
  photoId: string,
  thumb = false
): Promise<string | null> {
  if (!photoId) return null;
  const cacheKey = `${photoId}:${thumb ? "t" : "f"}`;
  const hit = privatePhotoBlobCache.get(cacheKey);
  if (hit) return hit;

  const inflight = privatePhotoInflight.get(cacheKey);
  if (inflight) return inflight;

  const promise = (async () => {
    try {
      const url = `/api/chat/wallpapers/photos/${encodeURIComponent(photoId)}${thumb ? "?thumb=1" : ""}`;
      const res = await fetch(url, { credentials: "same-origin" });
      if (!res.ok) return null;
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      privatePhotoBlobCache.set(cacheKey, objUrl);
      return objUrl;
    } catch {
      return null;
    } finally {
      privatePhotoInflight.delete(cacheKey);
    }
  })();

  privatePhotoInflight.set(cacheKey, promise);
  return promise;
}

export function evictPrivateWallpaperPhoto(photoId: string) {
  for (const suffix of ["t", "f"]) {
    const k = `${photoId}:${suffix}`;
    const url = privatePhotoBlobCache.get(k);
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore
      }
      privatePhotoBlobCache.delete(k);
    }
  }
}

export interface ChatWallpaperLayerProps {
  wall: ChatWallpaperName;
  theme: ChatThemeName;
  bg: string;
  dark: boolean;
  intensity: number; // 0..100
  dim: number; // 0..80
  brightness: number; // 50..130
  photoId?: string | null;
  focalX?: number; // 0..1
  focalY?: number; // 0..1
  allowMotion: boolean; // Effective master motion allowed (user pref + OS + data saver)
  isVisible: boolean; // False when chat panel closed/minimized or occluded by preview
  className?: string;
}

/**
 * Isolated, memoized decorative wallpaper layer rendered strictly behind the scrolling timeline.
 * - Typing, receiving messages, reactions, and scrolling NEVER re-render this component.
 * - Uses ONLY still SVG URLs when motion is disabled, tab is hidden, chat is closed/minimized,
 *   OS prefers-reduced-motion, data-saver is on, or intensity === 0.
 * - Never hides a running animation under another layer.
 * - Zero JS animation loops, zero full-screen blur, pointer-events: none.
 */
const ChatWallpaperLayer = React.memo(function ChatWallpaperLayer({
  wall,
  theme,
  bg,
  dark,
  intensity,
  dim,
  brightness,
  photoId,
  focalX = 0.5,
  focalY = 0.5,
  allowMotion,
  isVisible,
  className = "",
}: ChatWallpaperLayerProps) {
  const [docVisible, setDocVisible] = useState(
    typeof document === "undefined" ? true : document.visibilityState === "visible"
  );
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setDocVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Load private photo asynchronously via authenticated blob cache
  useEffect(() => {
    if (wall !== "photo" || !photoId) {
      setPhotoUrl(null);
      return;
    }
    let cancelled = false;
    loadPrivateWallpaperPhotoUrl(photoId, false).then((url) => {
      if (!cancelled) setPhotoUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [wall, photoId]);

  const shouldAnimate =
    isAnimatedWallpaperId(wall) &&
    allowMotion &&
    isVisible &&
    docVisible &&
    intensity > 0;

  const imgSrc = useMemo(() => {
    if (intensity <= 0 || wall === "Plain") return null;
    if (wall === "photo") return photoUrl;
    if (isAnimatedWallpaperId(wall)) {
      const entry = ANIMATED_WALLPAPER_MAP.get(wall);
      if (!entry) return null;
      return shouldAnimate ? entry.animatedUrl : entry.stillUrl;
    }
    // Classic procedural static SVG themes (Peaks, Waves, Bloom, Orbit)
    const svg = generateChatWallpaperSvg({ wall, theme, light: { bg }, dark: { bg }, mode: dark ? "Dark" : "Light" }, dark);
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
  }, [wall, theme, bg, dark, intensity, photoUrl, shouldAnimate]);

  // Fallback to still URL if an animated asset fails to load
  const effectiveSrc = useMemo(() => {
    if (!imgSrc) return null;
    if (failedSrc === imgSrc && isAnimatedWallpaperId(wall)) {
      const still = ANIMATED_WALLPAPER_MAP.get(wall)?.stillUrl || null;
      return still && still !== failedSrc ? still : null;
    }
    if (failedSrc === imgSrc) return null;
    return imgSrc;
  }, [imgSrc, failedSrc, wall]);

  const objectPosition = `${Math.round(focalX * 1000) / 10}% ${Math.round(focalY * 1000) / 10}%`;
  const filterStyle = brightness !== 100 ? `brightness(${brightness}%)` : undefined;

  return (
    <div
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        backgroundColor: bg,
      }}
      aria-hidden="true"
    >
      {effectiveSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={effectiveSrc}
          alt=""
          draggable={false}
          decoding="async"
          onError={() => setFailedSrc(imgSrc)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            objectPosition,
            opacity: intensity / 100,
            filter: filterStyle,
            display: "block",
            transition: "opacity 180ms ease",
          }}
        />
      )}
      {dim > 0 && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: `rgba(0, 0, 0, ${dim / 100})`,
          }}
        />
      )}
    </div>
  );
});

export default ChatWallpaperLayer;
