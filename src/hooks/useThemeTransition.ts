"use client";

import { useCallback, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useTheme, type Theme } from "@/context/ThemeContext";

export interface ThemeTransitionOrigin {
  x: number;
  y: number;
  toDark: boolean;
  seq: number;
}

type TransitionListener = (origin: ThemeTransitionOrigin | null) => void;
const listeners = new Set<TransitionListener>();

function emitTransitionOrigin(origin: ThemeTransitionOrigin | null) {
  listeners.forEach((fn) => fn(origin));
}

export function subscribeThemeTransition(fn: TransitionListener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Plays a very soft, lightweight Web Audio chime when sound effects are enabled.
 */
function playSoftThemeChime(toDark: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (localStorage.getItem("notif_sound_enabled") === "false") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(toDark ? 523.25 : 440, now);
    osc.frequency.exponentialRampToValueAtTime(toDark ? 392 : 659.25, now + 0.16);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.24);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Ignore audio errors if blocked by autoplay policy
  }
}

export function useThemeTransition() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [isTransitioning, setIsTransitioning] = useState(false);
  const lockRef = useRef(false);

  const triggerThemeTransition = useCallback(
    (
      nextThemeOrEvent?: Theme | React.MouseEvent | HTMLElement | null,
      explicitTargetEl?: HTMLElement | null
    ) => {
      if (lockRef.current) return;

      let nextTheme: Theme;
      let targetEl: HTMLElement | null = explicitTargetEl ?? null;

      if (
        nextThemeOrEvent === "light" ||
        nextThemeOrEvent === "dark" ||
        nextThemeOrEvent === "system"
      ) {
        nextTheme = nextThemeOrEvent;
      } else {
        nextTheme = resolvedTheme === "dark" ? "light" : "dark";
        if (nextThemeOrEvent && "currentTarget" in nextThemeOrEvent) {
          targetEl = nextThemeOrEvent.currentTarget as HTMLElement;
        } else if (nextThemeOrEvent instanceof HTMLElement) {
          targetEl = nextThemeOrEvent;
        }
      }

      const willBeDark =
        nextTheme === "system"
          ? typeof window !== "undefined" &&
            window.matchMedia("(prefers-color-scheme: dark)").matches
          : nextTheme === "dark";

      // If no visual mode change, just update preference
      if (willBeDark === (resolvedTheme === "dark")) {
        setTheme(nextTheme);
        return;
      }

      const rect = targetEl?.getBoundingClientRect();
      const x = rect ? rect.left + rect.width / 2 : window.innerWidth / 2;
      const y = rect ? rect.top + rect.height / 2 : window.innerHeight / 2;

      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const isLowEnd =
        typeof navigator !== "undefined" &&
        typeof navigator.hardwareConcurrency === "number" &&
        navigator.hardwareConcurrency <= 2;

      playSoftThemeChime(willBeDark);

      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
          finished: Promise<void>;
        };
      };

      if (prefersReducedMotion || typeof doc.startViewTransition !== "function") {
        setTheme(nextTheme);
        return;
      }

      lockRef.current = true;
      setIsTransitioning(true);

      if (!isLowEnd) {
        emitTransitionOrigin({ x, y, toDark: willBeDark, seq: Date.now() });
      }

      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      document.documentElement.classList.add("theme-transition-active");

      const transition = doc.startViewTransition(() => {
        flushSync(() => {
          setTheme(nextTheme);
        });
      });

      transition.ready
        .then(() => {
          document.documentElement.animate(
            {
              clipPath: [
                `circle(0px at ${x}px ${y}px)`,
                `circle(${maxRadius}px at ${x}px ${y}px)`,
              ],
            },
            {
              duration: 680,
              easing: "cubic-bezier(0.65, 0, 0.35, 1)",
              pseudoElement: "::view-transition-new(root)",
              fill: "both",
            }
          );
        })
        .catch(() => {});

      transition.finished
        .catch(() => {})
        .finally(() => {
          document.documentElement.classList.remove("theme-transition-active");
          emitTransitionOrigin(null);
          lockRef.current = false;
          setIsTransitioning(false);
        });
    },
    [resolvedTheme, setTheme]
  );

  return {
    theme,
    resolvedTheme,
    isDark: resolvedTheme === "dark",
    isTransitioning,
    triggerThemeTransition,
  };
}
