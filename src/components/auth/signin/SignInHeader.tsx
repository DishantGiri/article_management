"use client";

import React from "react";
import { motion, type MotionValue } from "motion/react";
import ArticleFlowLogo from "@/components/ArticleFlowLogo";
import AnimatedThemeToggle from "@/components/theme/AnimatedThemeToggle";
import GoogleSignInButton from "./GoogleSignInButton";
import styles from "./signin.module.css";

interface SignInHeaderProps {
  scrolled: boolean;
  showStickyCta: boolean;
  loading: boolean;
  scrollProgress?: MotionValue<number>;
  onGoogleSignIn: () => void;
  onFocusPrimaryCta: () => void;
}

export default function SignInHeader({
  scrolled,
  showStickyCta,
  loading,
  scrollProgress,
  onGoogleSignIn,
  onFocusPrimaryCta,
}: SignInHeaderProps) {
  return (
    <header
      className={`sticky top-0 z-40 w-full transition-colors duration-200 ${
        scrolled ? styles.headerScrolled : "bg-transparent border-b border-transparent"
      }`}
    >
      <div className="max-w-[1240px] mx-auto h-[68px] sm:h-[72px] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        {/* Left: Animated ArticleFlow Logo */}
        <a
          href="#top"
          aria-label="ArticleFlow"
          className="inline-flex items-center shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-[#15BE89] focus-visible:outline-offset-2"
        >
          <ArticleFlowLogo
            variant="full"
            decorative
            className="w-[136px] h-[28px] sm:w-[174px] sm:h-[36px]"
          />
        </a>

        {/* Middle: Optional section links */}
        <nav
          aria-label="Page sections"
          className="hidden md:flex items-center gap-7 text-sm font-medium"
          style={{ color: "var(--af-muted)" }}
        >
          <a
            href="#workflow"
            className="hover:opacity-100 opacity-85 transition-opacity py-1.5 focus-visible:outline-2 focus-visible:outline-[#15BE89] rounded"
            style={{ color: "var(--af-text)" }}
          >
            Workflow
          </a>
          <a
            href="#features"
            className="hover:opacity-100 opacity-85 transition-opacity py-1.5 focus-visible:outline-2 focus-visible:outline-[#15BE89] rounded"
            style={{ color: "var(--af-text)" }}
          >
            Features
          </a>
        </nav>

        {/* Right: Theme toggle + reserved-space sticky Sign in CTA */}
        <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
          <AnimatedThemeToggle className="w-[68px] h-[34px] sm:w-[76px] sm:h-[38px]" />

          {/* Desktop sticky Google CTA with reserved width to avoid layout jump */}
          <div
            className={`hidden sm:flex items-center justify-end w-[196px] transition-opacity duration-200 ${
              showStickyCta ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
            }`}
            aria-hidden={!showStickyCta}
          >
            <GoogleSignInButton
              size="compact"
              loading={loading}
              onClick={onGoogleSignIn}
              tabIndex={showStickyCta ? 0 : -1}
              ariaHidden={!showStickyCta}
            />
          </div>

          {/* Mobile compact Sign in anchor returning focus to primary button */}
          <button
            type="button"
            onClick={onFocusPrimaryCta}
            tabIndex={showStickyCta ? 0 : -1}
            aria-hidden={!showStickyCta}
            className={`sm:hidden px-3 py-1.5 rounded-full text-xs font-semibold border transition-opacity duration-200 cursor-pointer ${
              showStickyCta ? "opacity-100 pointer-events-auto" : "opacity-0 pointer-events-none"
            }`}
            style={{
              backgroundColor: "var(--af-surface)",
              borderColor: "var(--af-border)",
              color: "var(--af-text)",
            }}
          >
            Sign in
          </button>
        </div>
      </div>

      {/* Thin emerald scroll progress line under header */}
      {scrollProgress && (
        <motion.div
          className="h-[2px] w-full origin-left pointer-events-none"
          style={{
            scaleX: scrollProgress,
            backgroundColor: "var(--af-stroke)",
          }}
          aria-hidden="true"
        />
      )}
    </header>
  );
}
