"use client";

import { useEffect, useState } from "react";

export interface ChatVisibilityState {
  documentVisible: boolean;
  prefersReducedMotion: boolean;
  viewportWidth: number;
  viewportHeight: number;
  isMobile: boolean;
  maxWindows: number;
  maxHeads: number;
}

/**
 * Tracks browser tab visibility, live prefers-reduced-motion changes, and responsive
 * capacity breakpoints (up to 3 floating windows on wide desktop, 1 on mobile;
 * up to 4 chat heads on desktop, 3 on mobile).
 */
export function useChatVisibility(): ChatVisibilityState {
  const [documentVisible, setDocumentVisible] = useState(
    typeof document === "undefined" ? true : document.visibilityState === "visible"
  );
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [viewport, setViewport] = useState<{ w: number; h: number }>({
    w: typeof window === "undefined" ? 1280 : window.innerWidth,
    h: typeof window === "undefined" ? 800 : window.innerHeight,
  });

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onVis = () => setDocumentVisible(document.visibilityState === "visible");
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    let raf: number | null = null;
    const onResize = () => {
      if (raf !== null) return;
      raf = requestAnimationFrame(() => {
        raf = null;
        setViewport({ w: window.innerWidth, h: window.innerHeight });
      });
    };
    window.addEventListener("resize", onResize, { passive: true });
    window.visualViewport?.addEventListener("resize", onResize, { passive: true });
    return () => {
      window.removeEventListener("resize", onResize);
      window.visualViewport?.removeEventListener("resize", onResize);
      if (raf !== null) cancelAnimationFrame(raf);
    };
  }, []);

  const isMobile = viewport.w < 768;
  // Each floating window needs ~380px + 14px gap plus right edge clearance (~96px for launcher/heads)
  const usableForWindows = Math.max(0, viewport.w - 108);
  const maxWindows = isMobile
    ? 1
    : Math.max(1, Math.min(3, Math.floor(usableForWindows / 394)));
  const maxHeads = isMobile ? 3 : 4;

  return {
    documentVisible,
    prefersReducedMotion,
    viewportWidth: viewport.w,
    viewportHeight: viewport.h,
    isMobile,
    maxWindows,
    maxHeads,
  };
}
