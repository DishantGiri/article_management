"use client";

import React, { useId, useRef } from "react";
import { useThemeTransition } from "@/hooks/useThemeTransition";

interface AnimatedThemeToggleProps {
  className?: string;
}

export default function AnimatedThemeToggle({
  className = "w-[76px] h-[38px]",
}: AnimatedThemeToggleProps) {
  const { isDark, triggerThemeTransition } = useThemeTransition();
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const rawId = useId();
  const uid = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = {
    day: `${uid}-hm-day`,
    night: `${uid}-hm-night`,
    peaks: `${uid}-hm-peaks`,
    shadow: `${uid}-hm-shadow`,
    pearl: `${uid}-hm-pearl`,
    indigo: `${uid}-hm-indigo`,
    gold: `${uid}-hm-gold`,
    moon: `${uid}-hm-moon`,
    track: `${uid}-hm-track`,
    phase: `${uid}-hm-phase`,
  };

  const label = isDark ? "Switch to Light theme" : "Switch to Dark theme";

  return (
    <button
      ref={btnRef}
      type="button"
      role="switch"
      aria-checked={isDark}
      aria-label={label}
      title={label}
      onClick={(e) => triggerThemeTransition(e, btnRef.current)}
      className={`inline-flex items-center justify-center shrink-0 rounded-full cursor-pointer select-none transition-transform duration-200 ease-out hover:scale-[1.04] active:scale-[0.94] focus-visible:outline-2 focus-visible:outline-[#3595ff] focus-visible:outline-offset-2 ${className}`}
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 240 112"
        className="himal-switch w-full h-full"
        data-night={isDark ? "true" : "false"}
        aria-hidden="true"
      >
        <style>{`
          .himal-switch{display:block;overflow:visible}
          .himal-switch .hm-stars{transform:translate(0px,8px);opacity:0;transition:all 0.55s cubic-bezier(.35,0,.18,1) 0.14s}
          .himal-switch[data-night="true"] .hm-stars{transform:translate(0px,0px);opacity:1;}
          .himal-switch .hm-clouds{transform:translate(0px,0px);opacity:1;transition:all 0.45s cubic-bezier(.35,0,.18,1) 0s}
          .himal-switch[data-night="true"] .hm-clouds{transform:translate(27px,0px);opacity:0;}
          .himal-switch .hm-sky{opacity:0;transition:all 0.65s cubic-bezier(.35,0,.18,1) 0s}
          .himal-switch[data-night="true"] .hm-sky{opacity:1;}
          .himal-switch .hm-far{transform:translate(0px,0px);transition:all 0.79s cubic-bezier(.35,0,.18,1) 0s}
          .himal-switch[data-night="true"] .hm-far{transform:translate(-14px,0px);}
          .himal-switch .hm-near{transform:translate(0px,0px);transition:all 0.73s cubic-bezier(.35,0,.18,1) 0s}
          .himal-switch[data-night="true"] .hm-near{transform:translate(-29px,0px);}
          .himal-switch .hm-knob{transform:translate(0px,0px);transition:transform 0.72s cubic-bezier(.34,1.25,.64,1) 0s}
          .himal-switch[data-night="true"] .hm-knob{transform:translate(128px,0px);}
          .himal-switch .hm-rays{transform:rotate(0deg) scale(1);opacity:1;transform-origin:56px 56px;transition:all 0.56s cubic-bezier(.35,0,.18,1) 0s}
          .himal-switch[data-night="true"] .hm-rays{transform:rotate(75deg) scale(0.52);opacity:0;}
          .himal-switch .hm-cut{transform:translate(35px,-13px);transition:all 0.6s cubic-bezier(.35,0,.18,1) 0.05s}
          .himal-switch[data-night="true"] .hm-cut{transform:translate(0px,0px);}
          .himal-switch .hm-ice{opacity:0;transition:all 0.5s cubic-bezier(.35,0,.18,1) 0.04s}
          .himal-switch[data-night="true"] .hm-ice{opacity:1;}
          .himal-switch .hm-glints{transform:rotate(0deg) scale(0.2);opacity:0;transform-origin:56px 56px;transition:all 0.4s cubic-bezier(.35,0,.18,1) 0s}
          .himal-switch[data-night="true"] .hm-glints{transform:rotate(0deg) scale(1);opacity:1;transition-delay:.26s;}
          .himal-switch .hm-orb{transform:rotate(0deg) scale(1);transform-origin:56px 56px;transition:all 0.62s cubic-bezier(.35,0,.18,1) 0.04s}
          .himal-switch[data-night="true"] .hm-orb{transform:rotate(12deg) scale(1.23);}
          .himal-switch .hm-shoot{opacity:0;transform:translate(0,0)}
          .himal-switch[data-night="true"] .hm-shoot{animation:hm-shooting-star 0.9s ease-out 0.2s 1}
          @keyframes hm-shooting-star{
            0%{opacity:0;transform:translate(0,0) scale(0.6)}
            30%{opacity:0.95}
            100%{opacity:0;transform:translate(-56px,28px) scale(1)}
          }
          @media(prefers-reduced-motion:reduce){.himal-switch *{transition:none!important;animation:none!important}}
        `}</style>
        <defs>
          <linearGradient id={ids.day} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#309af4" />
            <stop offset="0.5" stopColor="#72dafa" />
            <stop offset="1" stopColor="#fff1ba" />
          </linearGradient>
          <linearGradient id={ids.night} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#100f40" />
            <stop offset="0.5" stopColor="#38348b" />
            <stop offset="1" stopColor="#c684dc" />
          </linearGradient>
          <linearGradient id={ids.peaks} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b1eafd" />
            <stop offset="1" stopColor="#589adf" />
          </linearGradient>
          <linearGradient id={ids.shadow} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#767ed8" />
            <stop offset="1" stopColor="#34317c" />
          </linearGradient>
          <linearGradient id={ids.pearl} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="1" stopColor="#fff1c6" />
          </linearGradient>
          <linearGradient id={ids.indigo} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#5156a6" />
            <stop offset="1" stopColor="#212451" />
          </linearGradient>
          <linearGradient id={ids.gold} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffce33" />
            <stop offset="1" stopColor="#ff8a14" />
          </linearGradient>
          <linearGradient id={ids.moon} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fffffc" />
            <stop offset="1" stopColor="#bde6ff" />
          </linearGradient>
          <clipPath id={ids.track}>
            <rect x="4" y="4" width="232" height="104" rx="52" />
          </clipPath>
          <mask id={ids.phase} maskUnits="userSpaceOnUse" x="25" y="25" width="62" height="62">
            <rect x="25" y="25" width="62" height="62" fill="white" />
            <circle className="hm-cut" cx="64.5" cy="48" r="17.7" fill="black" />
          </mask>
        </defs>
        <g clipPath={`url(#${ids.track})`}>
          <path d="M0 0H240V112H0Z" fill={`url(#${ids.day})`} />
          <path className="hm-sky" d="M0 0H240V112H0Z" fill={`url(#${ids.night})`} />
          <g className="hm-stars" fill="#fff">
            <path transform="translate(32 32) scale(5)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
            <path transform="translate(72 22) scale(6)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
            <path transform="translate(113 37) scale(4.8)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
            <path transform="translate(132 19) scale(3.5)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
            <path transform="translate(48 48) scale(2.7)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
            <path transform="translate(96 17) scale(2.5)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
            <circle cx="16" cy="46" r="1.7" />
            <circle cx="47" cy="22" r="1.1" />
            <circle cx="86" cy="32" r="1.1" />
            <circle cx="58" cy="36" r="1.7" />
            <circle cx="107" cy="25" r="1.1" />
            <circle cx="124" cy="48" r="1.1" />
            <circle cx="139" cy="33" r="1.7" />
            <circle cx="30" cy="54" r="1.1" />
            <circle cx="69" cy="42" r="1.1" />
            <circle cx="96" cy="46" r="1.7" />
            <circle cx="119" cy="15" r="1.1" />
            <circle cx="20" cy="64" r="1.1" />
          </g>
          {/* Shooting star during transition to night */}
          <g className="hm-shoot">
            <line x1="128" y1="22" x2="148" y2="12" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" opacity="0.9" />
            <circle cx="128" cy="22" r="2" fill="#ffffff" />
          </g>
          <g className="hm-clouds" fill="#ffffff">
            <path d="M101 42a7 7 0 0 1 7-7 12 12 0 0 1 23 1 6 6 0 0 1 7 6Z" opacity=".94" />
            <path d="M172 29a6 6 0 0 1 6-5 8 8 0 0 1 15 1 5 5 0 0 1 6 4Z" opacity=".77" />
            <path d="M199 58a9 9 0 0 1 9-8 13 13 0 0 1 25 1 9 9 0 0 1 10 7Z" opacity=".9" />
          </g>
          <g className="hm-far">
            <path fill={`url(#${ids.peaks})`} d="M-5 86 39 52 57 65 86 36 116 67 133 53 144 60 163 35 193 65 207 55 262 91V120H-5Z" />
            <path className="hm-sky" fill={`url(#${ids.shadow})`} d="M-5 86 39 52 57 65 86 36 116 67 133 53 144 60 163 35 193 65 207 55 262 91V120H-5Z" />
            <path fill="#5794db" d="M86 36 79 62 90 59 108 84 124 74ZM163 35 156 63 170 58 189 84 198 70Z" />
            <path className="hm-sky" fill="#39377e" d="M86 36 79 62 90 59 108 84 124 74ZM163 35 156 63 170 58 189 84 198 70Z" />
            <path fill="#fff" d="M67 55 86 36 106 57 91 51 87 56 81 49 76 55 75 52ZM144 60 163 35 184 56 169 50 166 54 160 48 154 56 153 53Z" />
            <path className="hm-sky" fill="#cbcaff" d="M67 55 86 36 106 57 91 51 87 56 81 49 76 55 75 52ZM144 60 163 35 184 56 169 50 166 54 160 48 154 56 153 53Z" />
          </g>
          <g className="hm-near">
            <path fill="#3eb8b5" d="M-5 78Q28 52 69 74T144 78Q191 55 219 72T282 66V115H-5Z" />
            <path className="hm-sky" fill="#373890" d="M-5 78Q28 52 69 74T144 78Q191 55 219 72T282 66V115H-5Z" />
            <path fill="#187e93" d="M-5 78Q32 91 74 81T151 87Q196 99 238 77T286 75V120H-5Z" />
            <path className="hm-sky" fill="#252368" d="M-5 78Q32 91 74 81T151 87Q196 99 238 77T286 75V120H-5Z" />
            <path fill="#115a77" d="M-5 95Q44 75 97 95T204 96Q246 79 282 89V120H-5Z" />
            <path className="hm-sky" fill="#141442" d="M-5 95Q44 75 97 95T204 96Q246 79 282 89V120H-5Z" />
          </g>
          <rect x="5.5" y="5.5" width="229" height="101" rx="50.5" fill="none" stroke="#0c1846" strokeOpacity=".22" strokeWidth="3" />
          <g className="hm-knob">
            <circle cx="56" cy="59" r="46" fill="#091130" opacity=".13" />
            <circle cx="56" cy="60" r="44" fill="#091130" opacity=".2" />
            <circle cx="56" cy="56" r="44" fill={`url(#${ids.pearl})`} />
            <circle className="hm-ice" cx="56" cy="56" r="44" fill={`url(#${ids.indigo})`} />
            <circle cx="56" cy="56" r="43" fill="none" stroke="#fff" strokeWidth="2" strokeOpacity=".43" />
            <g className="hm-rays" stroke="#ffaf19" strokeWidth="4.6" strokeLinecap="round">
              <path transform="rotate(0 56 56)" d="M56 30v-5" />
              <path transform="rotate(36 56 56)" d="M56 30v-5" />
              <path transform="rotate(72 56 56)" d="M56 30v-5" />
              <path transform="rotate(108 56 56)" d="M56 30v-5" />
              <path transform="rotate(144 56 56)" d="M56 30v-5" />
              <path transform="rotate(180 56 56)" d="M56 30v-5" />
              <path transform="rotate(216 56 56)" d="M56 30v-5" />
              <path transform="rotate(252 56 56)" d="M56 30v-5" />
              <path transform="rotate(288 56 56)" d="M56 30v-5" />
              <path transform="rotate(324 56 56)" d="M56 30v-5" />
            </g>
            <g className="hm-orb">
              <g mask={`url(#${ids.phase})`}>
                <circle cx="56" cy="56" r="19.6" fill={`url(#${ids.gold})`} />
                <circle className="hm-ice" cx="56" cy="56" r="19.6" fill={`url(#${ids.moon})`} />
              </g>
            </g>
            <g className="hm-glints" fill="white">
              <path transform="translate(66 44) scale(7)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
              <path transform="translate(78 53) scale(4)" d="M0-1Q.1-.1.85 0Q.1.1 0 1Q-.1.1-.85 0Q-.1-.1 0-1Z" />
              <circle cx="75" cy="34" r="1.7" />
            </g>
          </g>
        </g>
      </svg>
    </button>
  );
}
