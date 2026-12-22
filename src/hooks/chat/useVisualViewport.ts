"use client";

import { useEffect, useState } from "react";

export interface VisualViewportState {
  height: number;
  offsetTop: number;
  keyboardOpen: boolean;
}

/**
 * Tracks `window.visualViewport` accurately across Android Chrome, Brave, Samsung Internet,
 * and iPhone Safari without double-counting keyboard height.
 *
 * Updates `--chat-vv-height` and `--chat-vv-offset-top` on `document.documentElement`
 * batched via `requestAnimationFrame` to avoid React rerender thrashing during animations.
 */
export function useVisualViewport(active: boolean): VisualViewportState {
  const [state, setState] = useState<VisualViewportState>({
    height: typeof window === "undefined" ? 800 : window.visualViewport?.height || window.innerHeight,
    offsetTop: 0,
    keyboardOpen: false,
  });

  useEffect(() => {
    if (!active || typeof window === "undefined") return;

    const root = document.documentElement;
    root.classList.add("chat-viewport-lock");

    let rafId = 0;
    let baselineHeight = Math.max(window.innerHeight, window.visualViewport?.height || 0);

    const apply = () => {
      rafId = 0;
      const vv = window.visualViewport;
      const vvHeight = vv ? vv.height : window.innerHeight;
      const vvOffsetTop = vv ? vv.offsetTop : 0;

      // Update baseline when rotating or when viewport grows larger (keyboard closed)
      if (vvHeight >= baselineHeight - 20 || Math.abs(window.innerWidth - (vv?.width || window.innerWidth)) > 80) {
        baselineHeight = Math.max(vvHeight, window.innerHeight);
      }

      const keyboardInset = Math.max(0, baselineHeight - vvHeight);
      const keyboardOpen = keyboardInset > 120;

      // Set exact CSS vars — never subtract keyboard height twice
      root.style.setProperty("--chat-vv-height", `${Math.round(vvHeight)}px`);
      root.style.setProperty("--chat-vv-offset-top", `${Math.round(vvOffsetTop)}px`);

      // Keep scrolled page locked at top so iOS Safari never leaves a gap under the composer
      if (keyboardOpen && window.scrollY !== 0) {
        window.scrollTo(0, 0);
      }

      setState((prev) => {
        if (
          Math.abs(prev.height - Math.round(vvHeight)) < 2 &&
          Math.abs(prev.offsetTop - Math.round(vvOffsetTop)) < 2 &&
          prev.keyboardOpen === keyboardOpen
        ) {
          return prev;
        }
        return {
          height: Math.round(vvHeight),
          offsetTop: Math.round(vvOffsetTop),
          keyboardOpen,
        };
      });
    };

    const schedule = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(apply);
    };

    apply();

    const vv = window.visualViewport;
    vv?.addEventListener("resize", schedule);
    vv?.addEventListener("scroll", schedule);
    window.addEventListener("resize", schedule);
    window.addEventListener("orientationchange", schedule);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      vv?.removeEventListener("resize", schedule);
      vv?.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("orientationchange", schedule);
      root.classList.remove("chat-viewport-lock");
      root.style.removeProperty("--chat-vv-height");
      root.style.removeProperty("--chat-vv-offset-top");
    };
  }, [active]);

  return state;
}
