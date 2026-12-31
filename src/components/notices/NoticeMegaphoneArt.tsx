"use client";

import React, { useId } from "react";
import { motion, useReducedMotion } from "motion/react";

export function NoticeMegaphoneIllustration({
  className = "",
  accentHex = "#4655DB",
}: {
  className?: string;
  accentHex?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const uid = useId().replace(/:/g, "");
  const bodyGradId = `nb-mega-body-${uid}`;
  const bellGradId = `nb-mega-bell-${uid}`;

  return (
    <motion.svg
      aria-hidden="true"
      width="84"
      height="72"
      viewBox="0 0 84 72"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      initial={prefersReducedMotion ? false : { rotate: -14, scale: 0.9, opacity: 0 }}
      animate={{ rotate: 0, scale: 1, opacity: 1 }}
      transition={
        prefersReducedMotion
          ? { duration: 0 }
          : { duration: 0.34, ease: [0.22, 1, 0.36, 1] }
      }
    >
      <defs>
        <linearGradient id={bodyGradId} x1="12" y1="22" x2="54" y2="52" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6B7BFF" />
          <stop offset="0.55" stopColor="#4655DB" />
          <stop offset="1" stopColor="#313EB5" />
        </linearGradient>
        <linearGradient id={bellGradId} x1="48" y1="14" x2="62" y2="54" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A5B4FC" />
          <stop offset="0.5" stopColor="#4655DB" />
          <stop offset="1" stopColor="#263196" />
        </linearGradient>
      </defs>

      {/* Handle */}
      <path
        d="M23 44L17.5 57.5C16.8 59.2 18 61 19.9 61H24.2C25.6 61 26.8 60.1 27.3 58.8L31.5 47"
        fill="#313EB5"
      />
      {/* Mouthpiece */}
      <rect x="11" y="31" width="7" height="12" rx="3.5" fill="#1E293B" />
      {/* Main Cone */}
      <path
        d="M16 30C16 27.8 17.8 26 20 26L52 15.5C54.2 14.8 56.5 16.4 56.5 18.7V49.3C56.5 51.6 54.2 53.2 52 52.5L20 42C17.8 42 16 40.2 16 38V30Z"
        fill={`url(#${bodyGradId})`}
      />
      {/* Specular highlight */}
      <path
        d="M20 30.5L50.5 20.2C51.8 19.8 53 20.7 53 22V25.5L20 35.5V30.5Z"
        fill="#FFFFFF"
        fillOpacity="0.28"
      />
      {/* Bell Rim */}
      <ellipse
        cx="56.5"
        cy="34"
        rx="4.8"
        ry="18.5"
        fill={`url(#${bellGradId})`}
        stroke="#E0E7FF"
        strokeWidth="1.5"
      />

      {/* Animated Sound Rays */}
      <motion.g
        initial={prefersReducedMotion ? false : { opacity: 0, x: -4, scale: 0.88 }}
        animate={{ opacity: 1, x: 0, scale: 1 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { delay: 0.16, duration: 0.28, ease: [0.22, 1, 0.36, 1] }
        }
      >
        <path
          d="M66 25.5C68.8 28.2 70.2 31.1 70.2 34C70.2 36.9 68.8 39.8 66 42.5"
          stroke={accentHex}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M72 20C76.2 24.2 78.2 28.9 78.2 34C78.2 39.1 76.2 43.8 72 48"
          stroke="#6366F1"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeOpacity="0.65"
        />
        <path
          d="M66.5 17.5L70.5 14"
          stroke="#818CF8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeOpacity="0.7"
        />
      </motion.g>
    </motion.svg>
  );
}

export function EmptyMegaphoneIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      width="56"
      height="56"
      viewBox="0 0 56 56"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
    >
      <rect width="56" height="56" rx="16" className="fill-indigo-50 dark:fill-indigo-950/40" />
      <path
        d="M19 32.5L15.5 41.5C15.1 42.5 15.8 43.5 16.9 43.5H19.4C20.2 43.5 21 43 21.3 42.2L24 35"
        className="fill-indigo-300 dark:fill-indigo-700"
      />
      <path
        d="M14 24.5C14 23.1 15.1 22 16.5 22L36 15.5C37.4 15 39 16 39 17.5V36.5C39 38 37.4 39 36 38.5L16.5 32C15.1 32 14 30.9 14 29.5V24.5Z"
        fill="#4655DB"
      />
      <ellipse cx="39" cy="27" rx="3" ry="11.5" fill="#818CF8" stroke="#E0E7FF" strokeWidth="1.2" />
      <path
        d="M44.5 22C46 23.5 46.8 25.2 46.8 27C46.8 28.8 46 30.5 44.5 32"
        stroke="#4655DB"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
