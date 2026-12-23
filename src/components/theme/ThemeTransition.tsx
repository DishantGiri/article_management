"use client";

import React, { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  subscribeThemeTransition,
  type ThemeTransitionOrigin,
} from "@/hooks/useThemeTransition";

const SPARKLE_ANGLES = [0, 60, 120, 180, 240, 300];

export default function ThemeTransition() {
  const [mounted, setMounted] = useState(false);
  const [origin, setOrigin] = useState<ThemeTransitionOrigin | null>(null);

  useEffect(() => {
    setMounted(true);
    return subscribeThemeTransition((next) => {
      setOrigin(next);
    });
  }, []);

  if (!mounted || !origin || typeof document === "undefined") return null;

  return createPortal(
    <div
      key={origin.seq}
      className="fixed inset-0 z-[99998] pointer-events-none overflow-hidden"
      aria-hidden="true"
    >
      {/* Crisp micro-sparkles around the toggle without any blurry/muddy aura blob */}
      {SPARKLE_ANGLES.map((deg, idx) => {
        const rad = (deg * Math.PI) / 180;
        const dist = idx % 2 === 0 ? 38 : 28;
        const tx = Math.round(Math.cos(rad) * dist);
        const ty = Math.round(Math.sin(rad) * dist);
        return (
          <span
            key={deg}
            className="absolute w-1 h-1 rounded-full theme-sparkle-particle"
            style={
              {
                left: `${origin.x}px`,
                top: `${origin.y}px`,
                backgroundColor: origin.toDark ? "#DCEBFF" : "#FFD24C",
                "--tx": `${tx}px`,
                "--ty": `${ty}px`,
              } as React.CSSProperties
            }
          />
        );
      })}
    </div>,
    document.body
  );
}
