"use client";

import type { BubbleCoordinates, FloatingPositionPreset } from "@/lib/chat/floating-store";

export const EDGE_MARGIN = 16;
export const TOP_SAFE_MARGIN = 72;
export const BOTTOM_SAFE_MARGIN = 20;

export function clampBubblePosition(
  x: number,
  y: number,
  size: number,
  vw: number,
  vh: number
): BubbleCoordinates {
  const maxX = Math.max(EDGE_MARGIN, vw - size - EDGE_MARGIN);
  const maxY = Math.max(TOP_SAFE_MARGIN, vh - size - BOTTOM_SAFE_MARGIN);
  const clampedX = Math.min(maxX, Math.max(EDGE_MARGIN, x));
  const clampedY = Math.min(maxY, Math.max(TOP_SAFE_MARGIN, y));
  const edge: "left" | "right" = clampedX + size / 2 < vw / 2 ? "left" : "right";
  return { x: Math.round(clampedX), y: Math.round(clampedY), edge };
}

export function snapToNearestEdge(
  x: number,
  y: number,
  size: number,
  vw: number,
  vh: number,
  shouldSnap: boolean
): BubbleCoordinates {
  const clamped = clampBubblePosition(x, y, size, vw, vh);
  if (!shouldSnap) return clamped;
  const edge: "left" | "right" = clamped.x + size / 2 < vw / 2 ? "left" : "right";
  const snappedX = edge === "left" ? EDGE_MARGIN : Math.max(EDGE_MARGIN, vw - size - EDGE_MARGIN);
  return { x: Math.round(snappedX), y: clamped.y, edge };
}

export function getDefaultLauncherCoords(
  preset: FloatingPositionPreset,
  customPos: BubbleCoordinates | null,
  size: number,
  vw: number,
  vh: number,
  edgeSnapping = true
): BubbleCoordinates {
  if (preset === "custom" && customPos) {
    const clamped = clampBubblePosition(customPos.x, customPos.y, size, vw, vh);
    if (edgeSnapping) {
      const snappedX =
        customPos.edge === "left"
          ? EDGE_MARGIN
          : Math.max(EDGE_MARGIN, vw - size - EDGE_MARGIN);
      return { x: Math.round(snappedX), y: clamped.y, edge: customPos.edge };
    }
    return clamped;
  }
  const y = Math.max(TOP_SAFE_MARGIN, vh - size - BOTTOM_SAFE_MARGIN);
  if (preset === "bottom-left") {
    return { x: EDGE_MARGIN, y, edge: "left" };
  }
  return { x: Math.max(EDGE_MARGIN, vw - size - EDGE_MARGIN), y, edge: "right" };
}

/**
 * Computes clean non-overlapping right-aligned window slots spaced 14px apart.
 */
export function getFloatingWindowOffsetRight(
  index: number,
  windowWidth: number,
  launcherSize: number,
  edge: "left" | "right"
): { side: "left" | "right"; offsetPx: number } {
  const gap = 14;
  const anchorClearance = EDGE_MARGIN + launcherSize + 14;
  return {
    side: edge,
    offsetPx: anchorClearance + index * (windowWidth + gap),
  };
}
