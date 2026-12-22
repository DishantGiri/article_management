"use client";

import { useCallback, useRef } from "react";
import { clampBubblePosition, snapToNearestEdge } from "./useChatPosition";
import type { BubbleCoordinates } from "@/lib/chat/floating-store";

interface UseChatDragOptions {
  targetId: string;
  size: number;
  position: BubbleCoordinates;
  edgeSnapping: boolean;
  allowDropZone?: boolean;
  onDragStart?: (targetId: string) => void;
  onDropZoneChange?: (over: boolean) => void;
  onDropClose?: (targetId: string) => void;
  onDragEnd?: (targetId: string, finalPos: BubbleCoordinates) => void;
  onClick?: () => void;
}

/**
 * Zero-React-rerender Pointer Events + requestAnimationFrame drag hook.
 * Mutates element transform directly at 60fps, prevents accidental clicks after dragging,
 * detects the magnetic bottom-center close target, and persists coordinates only on drop.
 */
export function useChatDrag({
  targetId,
  size,
  position,
  edgeSnapping,
  allowDropZone = false,
  onDragStart,
  onDropZoneChange,
  onDropClose,
  onDragEnd,
  onClick,
}: UseChatDragOptions) {
  const elRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    curX: number;
    curY: number;
    moved: boolean;
    overClose: boolean;
    rafId: number | null;
  } | null>(null);

  const isPointInDropZone = (cx: number, cy: number): boolean => {
    if (!allowDropZone || typeof window === "undefined") return false;
    const zoneCenterX = window.innerWidth / 2;
    const zoneCenterY = window.innerHeight - 64;
    const dx = cx - zoneCenterX;
    const dy = cy - zoneCenterY;
    return Math.hypot(dx, dy) < 76;
  };

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      // Do not hijack clicks on nested close buttons
      if ((e.target as HTMLElement)?.closest("[data-no-drag='true']")) return;

      const el = elRef.current;
      if (!el) return;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Ignore on synthetic events
      }

      stateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origX: position.x,
        origY: position.y,
        curX: position.x,
        curY: position.y,
        moved: false,
        overClose: false,
        rafId: null,
      };
      el.style.transition = "none";
      el.style.willChange = "transform";
    },
    [position.x, position.y]
  );

  const onPointerMove = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const st = stateRef.current;
      const el = elRef.current;
      if (!st || !el || st.pointerId !== e.pointerId) return;

      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      if (!st.moved && Math.hypot(dx, dy) > 6) {
        st.moved = true;
        onDragStart?.(targetId);
      }
      if (!st.moved) return;

      const clamped = clampBubblePosition(
        st.origX + dx,
        st.origY + dy,
        size,
        window.innerWidth,
        window.innerHeight
      );
      st.curX = clamped.x;
      st.curY = clamped.y;

      const nowOver = isPointInDropZone(st.curX + size / 2, st.curY + size / 2);
      if (nowOver !== st.overClose) {
        st.overClose = nowOver;
        onDropZoneChange?.(nowOver);
      }

      if (st.rafId === null) {
        st.rafId = requestAnimationFrame(() => {
          st.rafId = null;
          if (!el) return;
          const drawX = st.overClose ? window.innerWidth / 2 - size / 2 : st.curX;
          const drawY = st.overClose ? window.innerHeight - 64 - size / 2 : st.curY;
          el.style.transform = `translate3d(${drawX}px, ${drawY}px, 0) ${st.overClose ? "scale(0.86)" : "scale(1.04)"}`;
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [targetId, size, allowDropZone, onDragStart, onDropZoneChange]
  );

  const finishDrag = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      const st = stateRef.current;
      const el = elRef.current;
      if (!st || st.pointerId !== e.pointerId) return;
      stateRef.current = null;

      if (st.rafId !== null) cancelAnimationFrame(st.rafId);

      if (el) {
        el.style.willChange = "auto";
        el.style.transition = "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)";
      }

      if (!st.moved) {
        onDropZoneChange?.(false);
        onClick?.();
        return;
      }

      if (st.overClose && onDropClose) {
        onDropZoneChange?.(false);
        onDropClose(targetId);
        return;
      }

      const finalPos = snapToNearestEdge(
        st.curX,
        st.curY,
        size,
        window.innerWidth,
        window.innerHeight,
        edgeSnapping
      );
      if (el) {
        el.style.transform = `translate3d(${finalPos.x}px, ${finalPos.y}px, 0)`;
      }
      onDropZoneChange?.(false);
      onDragEnd?.(targetId, finalPos);
    },
    [targetId, size, edgeSnapping, onDragEnd, onDropClose, onDropZoneChange, onClick]
  );

  return {
    elRef,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp: finishDrag,
      onPointerCancel: finishDrag,
    },
  };
}
