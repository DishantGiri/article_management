"use client";

import React from "react";

interface GoogleSignInButtonProps {
  loading: boolean;
  onClick: () => void;
  size?: "default" | "compact";
  className?: string;
  tabIndex?: number;
  ariaHidden?: boolean;
  buttonRef?: React.Ref<HTMLButtonElement>;
}

export default function GoogleSignInButton({
  loading,
  onClick,
  size = "default",
  className = "",
  tabIndex,
  ariaHidden,
  buttonRef,
}: GoogleSignInButtonProps) {
  const isCompact = size === "compact";

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={onClick}
      disabled={loading}
      tabIndex={tabIndex}
      aria-hidden={ariaHidden}
      className={`inline-flex items-center justify-center gap-2.5 rounded-full font-semibold border transition-all duration-200 cursor-pointer disabled:opacity-70 disabled:cursor-wait select-none focus-visible:outline-2 focus-visible:outline-[#15BE89] focus-visible:outline-offset-2 active:scale-[0.985] ${
        isCompact
          ? "h-10 px-4 text-xs"
          : "h-[50px] px-6 text-sm shadow-sm hover:shadow-md"
      } bg-white text-[#14181F] border-slate-300/90 hover:bg-slate-50 dark:bg-[#F4F7F8] dark:text-[#0B0D10] dark:border-white/20 dark:hover:bg-white ${className}`}
    >
      {loading ? (
        <>
          <span
            className="w-4 h-4 border-2 border-slate-300 border-t-[#059669] rounded-full animate-spin shrink-0"
            aria-hidden="true"
          />
          <span>Connecting to Google…</span>
        </>
      ) : (
        <>
          <svg
            className={isCompact ? "w-4 h-4 shrink-0" : "w-5 h-5 shrink-0"}
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              fill="#4285F4"
            />
            <path
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              fill="#34A853"
            />
            <path
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              fill="#FBBC05"
            />
            <path
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              fill="#EA4335"
            />
          </svg>
          <span>Sign in with Google</span>
        </>
      )}
    </button>
  );
}
