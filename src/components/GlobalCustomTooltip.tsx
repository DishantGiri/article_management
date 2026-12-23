"use client";

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

interface TooltipState {
  text: string;
  x: number;
  y: number;
  arrowX: number;
  placement: "top" | "bottom";
}

function findTooltipTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const el = node.closest("[title], [data-custom-tooltip]") as HTMLElement | null;
  if (!el) return null;
  const tag = el.tagName.toUpperCase();
  if (tag === "IFRAME" || tag === "SVG" || tag === "TITLE" || tag === "HTML" || tag === "BODY") {
    return null;
  }
  return el;
}

function readAndSuppressNativeTitle(el: HTMLElement): string {
  const nativeTitle = el.getAttribute("title");
  if (nativeTitle && nativeTitle.trim()) {
    const clean = nativeTitle.trim();
    el.setAttribute("data-custom-tooltip", clean);
    if (!el.getAttribute("aria-label")) {
      el.setAttribute("aria-label", clean);
    }
    el.removeAttribute("title");
    return clean;
  }
  return el.getAttribute("data-custom-tooltip")?.trim() || "";
}

function restoreNativeTitle(el: HTMLElement | null) {
  if (!el) return;
  const saved = el.getAttribute("data-custom-tooltip");
  if (saved && !el.hasAttribute("title")) {
    el.setAttribute("title", saved);
  }
  el.removeAttribute("data-custom-tooltip");
}

export default function GlobalCustomTooltip() {
  const [mounted, setMounted] = useState(false);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const activeElRef = useRef<HTMLElement | null>(null);
  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tooltipBoxRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;

    const clearTimer = () => {
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };

    const hide = () => {
      clearTimer();
      restoreNativeTitle(activeElRef.current);
      activeElRef.current = null;
      setTooltip(null);
    };

    const showForElement = (el: HTMLElement, text: string) => {
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) return;

      const margin = 10;
      const estimatedWidth = Math.min(260, Math.max(80, text.length * 6.8 + 22));
      const estimatedHeight = 32;

      const centerX = rect.left + rect.width / 2;
      const clampedX = Math.max(
        margin + estimatedWidth / 2,
        Math.min(window.innerWidth - margin - estimatedWidth / 2, centerX)
      );

      const spaceBelow = window.innerHeight - rect.bottom;
      const placement: "top" | "bottom" =
        spaceBelow >= estimatedHeight + 12 || rect.top < estimatedHeight + 14 ? "bottom" : "top";

      const y = placement === "bottom" ? rect.bottom + 8 : rect.top - 8;
      const arrowX = Math.max(10, Math.min(estimatedWidth - 10, centerX - (clampedX - estimatedWidth / 2)));

      setTooltip({ text, x: clampedX, y, arrowX, placement });
    };

    const handleMouseOver = (e: MouseEvent) => {
      const target = findTooltipTarget(e.target);
      if (!target) {
        if (activeElRef.current) hide();
        return;
      }
      if (activeElRef.current && activeElRef.current !== target) {
        restoreNativeTitle(activeElRef.current);
      }
      const text = readAndSuppressNativeTitle(target);
      if (!text) return;

      activeElRef.current = target;
      clearTimer();
      showTimerRef.current = setTimeout(() => {
        if (activeElRef.current === target && document.contains(target)) {
          showForElement(target, text);
        }
      }, 160);
    };

    const handleMouseOut = (e: MouseEvent) => {
      const active = activeElRef.current;
      if (!active) return;
      const related = e.relatedTarget as Node | null;
      if (related && active.contains(related)) return;
      hide();
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = findTooltipTarget(e.target);
      if (!target) return;
      if (activeElRef.current && activeElRef.current !== target) {
        restoreNativeTitle(activeElRef.current);
      }
      const text = readAndSuppressNativeTitle(target);
      if (!text) return;
      activeElRef.current = target;
      clearTimer();
      showForElement(target, text);
    };

    const handleFocusOut = () => {
      hide();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") hide();
    };

    document.addEventListener("mouseover", handleMouseOver, true);
    document.addEventListener("mouseout", handleMouseOut, true);
    document.addEventListener("focusin", handleFocusIn, true);
    document.addEventListener("focusout", handleFocusOut, true);
    document.addEventListener("pointerdown", hide, true);
    document.addEventListener("scroll", hide, true);
    document.addEventListener("keydown", handleKeyDown, true);

    return () => {
      clearTimer();
      restoreNativeTitle(activeElRef.current);
      document.removeEventListener("mouseover", handleMouseOver, true);
      document.removeEventListener("mouseout", handleMouseOut, true);
      document.removeEventListener("focusin", handleFocusIn, true);
      document.removeEventListener("focusout", handleFocusOut, true);
      document.removeEventListener("pointerdown", hide, true);
      document.removeEventListener("scroll", hide, true);
      document.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [mounted]);

  // Keep tooltip horizontally clamped to actual rendered width
  useEffect(() => {
    if (!tooltip || !tooltipBoxRef.current) return;
    const box = tooltipBoxRef.current;
    const rect = box.getBoundingClientRect();
    const margin = 8;
    let shiftX = 0;
    if (rect.left < margin) shiftX = margin - rect.left;
    else if (rect.right > window.innerWidth - margin) {
      shiftX = window.innerWidth - margin - rect.right;
    }
    if (shiftX !== 0) {
      box.style.transform = `translate(calc(-50% + ${Math.round(shiftX)}px), ${
        tooltip.placement === "top" ? "-100%" : "0"
      })`;
    }
  }, [tooltip]);

  if (!mounted || !tooltip || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={tooltipBoxRef}
      role="tooltip"
      className="fixed z-[99999] pointer-events-none select-none max-w-[260px] rounded-xl border px-2.5 py-1.5 text-[11.5px] font-medium leading-snug tracking-tight shadow-xl bg-[#1C222B] text-[#F3F5F7] border-[#2A313B] animate-in fade-in duration-150"
      style={{
        left: `${tooltip.x}px`,
        top: `${tooltip.y}px`,
        transform:
          tooltip.placement === "top" ? "translate(-50%, -100%)" : "translate(-50%, 0)",
        boxShadow: "0 10px 25px -5px rgba(0, 0, 0, 0.45), 0 4px 10px -4px rgba(0, 0, 0, 0.3)",
      }}
    >
      <span className="block break-words">{tooltip.text}</span>
    </div>,
    document.body
  );
}
