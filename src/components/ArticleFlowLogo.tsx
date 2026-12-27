import React from "react";
import styles from "./ArticleFlowLogo.module.css";

export type ArticleFlowLogoSize = "xs" | "sm" | "md" | "lg" | "xl";

export type ArticleFlowLogoProps = {
  variant?: "full" | "icon";
  collapsed?: boolean;
  size?: ArticleFlowLogoSize;
  className?: string;
  width?: number;
  height?: number;
  decorative?: boolean;
  forceTheme?: "light" | "dark";
};

const FULL_SIZE_DIMENSIONS: Record<ArticleFlowLogoSize, { w: number; h: number }> = {
  xs: { w: 124, h: 26 },
  sm: { w: 148, h: 31 },
  md: { w: 184, h: 38 },
  lg: { w: 212, h: 44 },
  xl: { w: 248, h: 52 },
};

const ICON_SIZE_DIMENSIONS: Record<ArticleFlowLogoSize, { w: number; h: number }> = {
  xs: { w: 28, h: 28 },
  sm: { w: 34, h: 34 },
  md: { w: 40, h: 40 },
  lg: { w: 56, h: 56 },
  xl: { w: 72, h: 72 },
};

export default function ArticleFlowLogo({
  variant,
  collapsed = false,
  size = "md",
  className = "",
  width,
  height,
  decorative = false,
  forceTheme,
}: ArticleFlowLogoProps) {
  const isIconMode = variant === "icon" || (variant !== "full" && collapsed);
  const fullDim = FULL_SIZE_DIMENSIONS[size];
  const iconDim = ICON_SIZE_DIMENSIONS[size];

  const resolvedW = width ?? (isIconMode ? iconDim.w : fullDim.w);
  const resolvedH = height ?? (isIconMode ? iconDim.h : fullDim.h);

  const altText = decorative ? "" : "ArticleFlow";

  const renderThemedPair = (lightSrc: string, darkSrc: string, w: number, h: number) => {
    if (forceTheme === "light") {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={lightSrc}
          alt={altText}
          width={w}
          height={h}
          className={styles.img}
          aria-hidden={decorative || undefined}
          decoding="async"
        />
      );
    }
    if (forceTheme === "dark") {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={darkSrc}
          alt={altText}
          width={w}
          height={h}
          className={styles.img}
          aria-hidden={decorative || undefined}
          decoding="async"
        />
      );
    }
    return (
      <>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={lightSrc}
          alt={altText}
          width={w}
          height={h}
          className={`${styles.img} ${styles.themeLight}`}
          aria-hidden={decorative || undefined}
          decoding="async"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={darkSrc}
          alt={altText}
          width={w}
          height={h}
          className={`${styles.img} ${styles.themeDark}`}
          aria-hidden={decorative || undefined}
          decoding="async"
        />
      </>
    );
  };

  // Pure icon-only mode (for loading screens, compact badges, etc.)
  if (variant === "icon") {
    return (
      <span
        className={`${styles.root} ${styles.interactive} ${className}`}
        style={{ width: resolvedW, height: resolvedH }}
        aria-hidden={decorative || undefined}
      >
        {renderThemedPair(
          "/articleflow/ArticleFlow-Mark-Light.svg",
          "/articleflow/ArticleFlow-Mark-Dark.svg",
          resolvedW,
          resolvedH
        )}
      </span>
    );
  }

  // Layered sidebar-compatible mode: smoothly cross-fades & slides between full wordmark and compact mark
  return (
    <span
      className={`${styles.root} ${styles.interactive} ${className}`}
      style={{ width: resolvedW, height: resolvedH }}
      aria-hidden={decorative || undefined}
    >
      <span className={styles.layer}>
        <span
          className={`${styles.wordmarkWrap} ${
            isIconMode ? styles.hiddenWordmark : styles.visible
          }`}
        >
          {renderThemedPair(
            "/articleflow/ArticleFlow-Animated-Light.svg",
            "/articleflow/ArticleFlow-Animated-Dark.svg",
            fullDim.w,
            fullDim.h
          )}
        </span>
        <span
          className={`${styles.markWrap} ${
            isIconMode ? styles.visible : styles.hiddenMark
          }`}
          style={{ width: iconDim.w, height: iconDim.h }}
        >
          {renderThemedPair(
            "/articleflow/ArticleFlow-Mark-Light.svg",
            "/articleflow/ArticleFlow-Mark-Dark.svg",
            iconDim.w,
            iconDim.h
          )}
        </span>
      </span>
    </span>
  );
}
