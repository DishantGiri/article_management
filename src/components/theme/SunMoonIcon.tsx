"use client";

import React, { useId } from "react";

interface SunMoonIconProps {
  isDark: boolean;
  size?: number;
  className?: string;
}

export default function SunMoonIcon({
  isDark,
  size = 20,
  className = "",
}: SunMoonIconProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const maskId = `${uid}-moon-mask`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={`transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${
        isDark ? "rotate-0" : "rotate-90"
      } ${className}`}
      aria-hidden="true"
    >
      <mask id={maskId}>
        <rect x="0" y="0" width="24" height="24" fill="white" />
        <circle
          cx={isDark ? "16" : "24"}
          cy={isDark ? "8" : "2"}
          r={isDark ? "5.5" : "0"}
          fill="black"
          className="transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)]"
        />
      </mask>
      <circle
        cx="12"
        cy="12"
        r={isDark ? "6.2" : "4.8"}
        fill={isDark ? "#CDE8FF" : "#FFB82E"}
        mask={`url(#${maskId})`}
        className="transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)]"
      />
      <g
        stroke="#FFB82E"
        strokeWidth="2"
        strokeLinecap="round"
        className={`origin-center transition-all duration-500 ease-[cubic-bezier(0.65,0,0.35,1)] ${
          isDark ? "scale-0 opacity-0" : "scale-100 opacity-100"
        }`}
      >
        <line x1="12" y1="2" x2="12" y2="4" />
        <line x1="12" y1="20" x2="12" y2="22" />
        <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
        <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
        <line x1="2" y1="12" x2="4" y2="12" />
        <line x1="20" y1="12" x2="22" y2="12" />
        <line x1="6.34" y1="17.66" x2="4.93" y2="19.07" />
        <line x1="19.07" y1="4.93" x2="17.66" y2="6.34" />
      </g>
    </svg>
  );
}
