"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion, MotionConfig, useReducedMotion, useScroll, useSpring, useTransform } from "motion/react";
import SignInHeader from "@/components/auth/signin/SignInHeader";
import GoogleSignInButton from "@/components/auth/signin/GoogleSignInButton";
import ScrollStoryStage from "@/components/auth/signin/ScrollStoryStage";
import FeatureDetails from "@/components/auth/signin/FeatureDetails";
import styles from "@/components/auth/signin/signin.module.css";

function sanitizeCallbackUrl(raw: string | null): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  return "/";
}

function getAuthErrorMessage(error: string | null): string | null {
  if (!error) return null;
  if (error === "AccessDenied") {
    return "Only @fishtailinfosolutions.com Google accounts can sign in, or Google access was declined.";
  }
  if (error === "AccountDeactivated") {
    return "This account has been deactivated. Contact an administrator if you need access restored.";
  }
  if (error === "DatabaseError") {
    return "We could not verify your account right now. Please try again or contact an administrator.";
  }
  return "Sign-in could not be completed. Please try again with your corporate Google account.";
}

function SignInExperience() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const { status } = useSession();

  const callbackUrl = useMemo(
    () => sanitizeCallbackUrl(searchParams.get("callbackUrl")),
    [searchParams]
  );
  const errorMessage = useMemo(
    () => getAuthErrorMessage(searchParams.get("error")),
    [searchParams]
  );

  const [loading, setLoading] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const [showStickyCta, setShowStickyCta] = useState(false);

  const primaryCtaRef = useRef<HTMLButtonElement | null>(null);
  const storyRef = useRef<HTMLDivElement | null>(null);
  const closingRef = useRef<HTMLElement | null>(null);
  const prefersReducedMotion = Boolean(useReducedMotion());

  const { scrollYProgress: storyProgress } = useScroll({
    target: storyRef,
    offset: ["start start", "end end"],
  });
  const headerProgress = useSpring(storyProgress, {
    stiffness: 180,
    damping: 28,
    mass: 0.3,
  });

  const { scrollYProgress: closingProgress } = useScroll({
    target: closingRef,
    offset: ["start 95%", "center 70%"],
  });
  const closingSmooth = useSpring(closingProgress, {
    stiffness: 160,
    damping: 26,
    mass: 0.35,
  });
  const closingOpacity = useTransform(closingSmooth, [0, 0.85], [0.25, 1]);
  const closingY = useTransform(closingSmooth, [0, 1], [32, 0]);
  const closingScale = useTransform(closingSmooth, [0, 1], [0.955, 1]);

  useEffect(() => {
    if (status === "authenticated") {
      router.replace(callbackUrl);
    }
  }, [status, router, callbackUrl]);

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 18);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Fallback IntersectionObserver for compact/reduced-motion layout where sticky stage is off
  useEffect(() => {
    const btn = primaryCtaRef.current;
    if (!btn || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (window.innerWidth < 960 || window.innerHeight < 660) {
          setShowStickyCta(!entry.isIntersecting && entry.boundingClientRect.top < 80);
        }
      },
      { threshold: 0.1 }
    );
    obs.observe(btn);
    return () => obs.disconnect();
  }, []);

  const handleGoogleSignIn = useCallback(async () => {
    if (loading) return;
    setLocalError(null);
    setLoading(true);
    try {
      await signIn("google", { callbackUrl });
    } catch {
      setLocalError("Unable to reach Google sign-in. Please check your connection and try again.");
      setLoading(false);
    }
  }, [loading, callbackUrl]);

  const handleFocusPrimaryCta = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => {
      primaryCtaRef.current?.focus({ preventScroll: true });
    }, 350);
  };

  const displayedError = localError || errorMessage;

  return (
    <MotionConfig reducedMotion="user">
      <div id="top" className={styles.page}>
        <SignInHeader
          scrolled={scrolled}
          showStickyCta={showStickyCta}
          loading={loading}
          scrollProgress={headerProgress}
          onGoogleSignIn={handleGoogleSignIn}
          onFocusPrimaryCta={handleFocusPrimaryCta}
        />

        <main>
          <div ref={storyRef}>
            <ScrollStoryStage
              storyRef={storyRef}
              primaryCtaRef={primaryCtaRef}
              loading={loading}
              displayedError={displayedError}
              onGoogleSignIn={handleGoogleSignIn}
              onStickyCtaChange={setShowStickyCta}
            />
          </div>

          <FeatureDetails />

          <section
            ref={closingRef}
            className="max-w-[1240px] mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-16 sm:pb-24 text-center"
          >
            <motion.div
              style={
                prefersReducedMotion
                  ? {
                    backgroundColor: "var(--af-surface)",
                    borderColor: "var(--af-border)",
                  }
                  : {
                    opacity: closingOpacity,
                    y: closingY,
                    scale: closingScale,
                    backgroundColor: "var(--af-surface)",
                    borderColor: "var(--af-border)",
                    willChange: "transform, opacity",
                  }
              }
              className="relative overflow-hidden rounded-3xl border px-6 py-12 sm:py-16"
            >
              {/* Soft emerald bottom reflection */}
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 h-28 opacity-60"
                style={{
                  background:
                    "radial-gradient(60% 100% at 50% 100%, rgba(21, 190, 137, 0.14) 0%, transparent 100%)",
                }}
                aria-hidden="true"
              />
              <h2 className="relative text-2xl sm:text-4xl font-bold tracking-tight">
                Ready to get back to work?
              </h2>

              <div className="mt-6 flex justify-center">
                <GoogleSignInButton loading={loading} onClick={handleGoogleSignIn} />
              </div>

              <p
                className="mt-3.5 text-xs font-medium"
                style={{ color: "var(--af-muted)" }}
              >
                Use your <strong style={{ color: "var(--af-text)" }}>@fishtailinfosolutions.com</strong> Google account.
              </p>

              {displayedError && (
                <p
                  role="alert"
                  className="mt-3 text-xs font-medium text-rose-600 dark:text-rose-300"
                >
                  {displayedError}
                </p>
              )}
            </motion.div>
          </section>
        </main>

        <footer
          className="border-t py-6 px-4 sm:px-6 lg:px-8"
          style={{ borderColor: "var(--af-border)" }}
        >
          <div
            className="max-w-[1240px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs"
            style={{ color: "var(--af-muted)" }}
          >
            <span>ArticleFlow - Internal Publishing &amp; Workflow System</span>
            <span>&copy; {new Date().getFullYear()} ArticleFlow</span>
          </div>
        </footer>
      </div>
    </MotionConfig>
  );
}

export default function SignInPage() {
  return (
    <Suspense
      fallback={
        <div className={`${styles.page} flex items-center justify-center px-4`}>
          <div className="text-sm font-medium opacity-75">Loading ArticleFlow…</div>
        </div>
      }
    >
      <SignInExperience />
    </Suspense>
  );
}
