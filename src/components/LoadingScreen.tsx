"use client";

import React from "react";
import ArticleFlowLogo from "./ArticleFlowLogo";

interface LoadingProps {
  message?: string;
  subtext?: string;
  size?: "sm" | "md" | "lg" | "xl";
  fullScreen?: boolean;
  className?: string;
}

export default function LoadingScreen({
  message = "Loading...",
  subtext,
  size = "md",
  fullScreen = false,
  className = "",
}: LoadingProps) {
  const iconSizes = {
    sm: "sm" as const,
    md: "lg" as const,
    lg: "xl" as const,
    xl: "xl" as const,
  };

  const content = (
    <div
      className={`flex flex-col items-center justify-center text-center p-6 select-none animate-fadeIn ${className}`}
      suppressHydrationWarning
    >
      <div className="relative flex items-center justify-center" suppressHydrationWarning>
        <ArticleFlowLogo variant="icon" size={iconSizes[size]} />
      </div>

      {message && (
        <div className="mt-3 space-y-1" suppressHydrationWarning>
          <p className="text-xs font-bold text-[#4A4A4A] tracking-wider uppercase" suppressHydrationWarning>
            {message}
          </p>
          {subtext && (
            <p className="text-[11px] font-medium text-slate-400 max-w-xs mx-auto" suppressHydrationWarning>
              {subtext}
            </p>
          )}
        </div>
      )}
    </div>
  );

  if (fullScreen) {
    return (
      <div
        className="fixed inset-0 z-50 bg-[#FAF9F5]/90 backdrop-blur-xs flex items-center justify-center"
        suppressHydrationWarning
      >
        {content}
      </div>
    );
  }

  return content;
}
