"use client";

import { create } from "zustand";

export type FloatingBubbleSize = "sm" | "md" | "lg";
export type FloatingPositionPreset = "bottom-right" | "bottom-left" | "custom";

export interface FloatingChatPreferences {
  enabled: boolean;
  chatHeadsEnabled: boolean;
  soundsEnabled: boolean;
  previewsEnabled: boolean; // Privacy-first default: false
  incomingAnimations: boolean;
  edgeSnapping: boolean;
  autoMinimizeInactive: boolean;
  doNotDisturb: boolean;
  bubbleSize: FloatingBubbleSize;
  positionPreset: FloatingPositionPreset;
}

export interface BubbleCoordinates {
  x: number;
  y: number;
  edge: "left" | "right";
}

export interface FloatingPreviewNotification {
  id: string;
  conversationId: string;
  title: string;
  isGroup?: boolean;
  image?: string | null;
  text: string;
  createdAt: number;
}

export const DEFAULT_FLOATING_PREFS: FloatingChatPreferences = {
  enabled: true,
  chatHeadsEnabled: true,
  soundsEnabled: true,
  previewsEnabled: false,
  incomingAnimations: true,
  edgeSnapping: true,
  autoMinimizeInactive: false,
  doNotDisturb: false,
  bubbleSize: "md",
  positionPreset: "bottom-right",
};

export const BUBBLE_SIZE_PX: Record<FloatingBubbleSize, number> = {
  sm: 44,
  md: 56,
  lg: 64,
};

const POS_STORAGE_KEY = "floating_chat_positions_v1";

function loadStoredPositions(): { launcher: BubbleCoordinates | null; heads: Record<string, BubbleCoordinates> } {
  if (typeof window === "undefined") return { launcher: null, heads: {} };
  try {
    const raw = window.localStorage.getItem(POS_STORAGE_KEY);
    if (!raw) return { launcher: null, heads: {} };
    const parsed = JSON.parse(raw);
    return {
      launcher: parsed?.launcher || null,
      heads: parsed?.heads && typeof parsed.heads === "object" ? parsed.heads : {},
    };
  } catch {
    return { launcher: null, heads: {} };
  }
}

function saveStoredPositions(launcher: BubbleCoordinates | null, heads: Record<string, BubbleCoordinates>) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(POS_STORAGE_KEY, JSON.stringify({ launcher, heads }));
  } catch {
    // Ignore storage quota errors
  }
}

export interface FloatingChatStoreState {
  prefs: FloatingChatPreferences;
  prefsHydrated: boolean;
  launcherOpen: boolean;
  settingsOpen: boolean;
  openWindows: string[]; // Active floating conversation windows (no duplicates)
  minimizedHeads: string[]; // Minimized conversation chat heads
  lastActiveAt: Record<string, number>;
  scrollPositions: Record<string, number>;
  pulsingIds: Record<string, number>;
  previewToasts: FloatingPreviewNotification[];
  launcherPos: BubbleCoordinates | null;
  headPositions: Record<string, BubbleCoordinates>;
  draggingTarget: string | null; // "launcher" or conversationId
  isOverDropZone: boolean;
  overflowOpen: boolean;

  hydratePrefs: (prefs: Partial<FloatingChatPreferences>) => void;
  updatePrefs: (patch: Partial<FloatingChatPreferences>) => void;
  setLauncherOpen: (open: boolean) => void;
  toggleLauncher: () => void;
  setSettingsOpen: (open: boolean) => void;
  setOverflowOpen: (open: boolean) => void;

  openWindow: (convId: string, maxWindows: number) => void;
  minimizeWindow: (convId: string) => void;
  closeWindow: (convId: string) => void;
  closeHead: (convId: string) => void;
  minimizeAllWindows: () => void;
  touchWindow: (convId: string) => void;
  setScrollPosition: (convId: string, scrollTop: number) => void;

  ensureHeadForIncoming: (convId: string, maxHeads: number) => void;
  pulseConversation: (convId: string) => void;
  clearPulse: (convId: string) => void;
  pushPreviewToast: (toast: FloatingPreviewNotification) => void;
  dismissPreviewToast: (id: string) => void;

  hydratePositions: () => void;
  setLauncherPos: (pos: BubbleCoordinates | null) => void;
  setHeadPos: (convId: string, pos: BubbleCoordinates) => void;
  resetPositions: () => void;

  setDragging: (target: string | null) => void;
  setOverDropZone: (over: boolean) => void;
  resetOnLogout: () => void;
}

export const useFloatingChatStore = create<FloatingChatStoreState>((set, get) => ({
  prefs: { ...DEFAULT_FLOATING_PREFS },
  prefsHydrated: false,
  launcherOpen: false,
  settingsOpen: false,
  openWindows: [],
  minimizedHeads: [],
  lastActiveAt: {},
  scrollPositions: {},
  pulsingIds: {},
  previewToasts: [],
  launcherPos: null,
  headPositions: {},
  draggingTarget: null,
  isOverDropZone: false,
  overflowOpen: false,

  hydratePrefs: (incoming) =>
    set((state) => ({
      prefs: { ...state.prefs, ...incoming },
      prefsHydrated: true,
    })),

  updatePrefs: (patch) =>
    set((state) => ({
      prefs: { ...state.prefs, ...patch },
    })),

  setLauncherOpen: (open) => set({ launcherOpen: open, ...(open ? { overflowOpen: false } : { settingsOpen: false }) }),

  toggleLauncher: () =>
    set((state) => ({
      launcherOpen: !state.launcherOpen,
      overflowOpen: false,
      ...(state.launcherOpen ? { settingsOpen: false } : {}),
    })),

  setSettingsOpen: (open) => set({ settingsOpen: open, ...(open ? { launcherOpen: true, overflowOpen: false } : {}) }),

  setOverflowOpen: (open) => set({ overflowOpen: open, ...(open ? { launcherOpen: false } : {}) }),

  openWindow: (convId, maxWindows) =>
    set((state) => {
      const now = Date.now();
      const nextHeads = state.minimizedHeads.filter((id) => id !== convId);
      const alreadyOpen = state.openWindows.includes(convId);
      let nextOpen = alreadyOpen ? [...state.openWindows] : [...state.openWindows, convId];

      // Evict (minimize to chat head) least recently used window if over capacity
      if (nextOpen.length > Math.max(1, maxWindows)) {
        const candidates = nextOpen.filter((id) => id !== convId);
        candidates.sort((a, b) => (state.lastActiveAt[a] || 0) - (state.lastActiveAt[b] || 0));
        while (nextOpen.length > Math.max(1, maxWindows) && candidates.length > 0) {
          const evictId = candidates.shift()!;
          nextOpen = nextOpen.filter((id) => id !== evictId);
          if (state.prefs.chatHeadsEnabled && !nextHeads.includes(evictId)) {
            nextHeads.unshift(evictId);
          }
        }
      }

      return {
        openWindows: nextOpen,
        minimizedHeads: nextHeads,
        launcherOpen: false,
        settingsOpen: false,
        overflowOpen: false,
        lastActiveAt: { ...state.lastActiveAt, [convId]: now },
        pulsingIds: Object.fromEntries(Object.entries(state.pulsingIds).filter(([k]) => k !== convId)),
        previewToasts: state.previewToasts.filter((t) => t.conversationId !== convId),
      };
    }),

  minimizeWindow: (convId) =>
    set((state) => {
      const nextOpen = state.openWindows.filter((id) => id !== convId);
      const shouldAddHead = state.prefs.chatHeadsEnabled && !state.minimizedHeads.includes(convId);
      const nextHeads = shouldAddHead ? [convId, ...state.minimizedHeads] : state.minimizedHeads;
      return {
        openWindows: nextOpen,
        minimizedHeads: nextHeads,
      };
    }),

  closeWindow: (convId) =>
    set((state) => ({
      openWindows: state.openWindows.filter((id) => id !== convId),
    })),

  closeHead: (convId) =>
    set((state) => {
      const nextHeads = state.minimizedHeads.filter((id) => id !== convId);
      const nextHeadPos = { ...state.headPositions };
      delete nextHeadPos[convId];
      saveStoredPositions(state.launcherPos, nextHeadPos);
      return {
        minimizedHeads: nextHeads,
        headPositions: nextHeadPos,
      };
    }),

  minimizeAllWindows: () =>
    set((state) => {
      const merged = state.prefs.chatHeadsEnabled
        ? Array.from(new Set([...state.openWindows, ...state.minimizedHeads]))
        : state.minimizedHeads;
      return {
        openWindows: [],
        minimizedHeads: merged,
      };
    }),

  touchWindow: (convId) =>
    set((state) => ({
      lastActiveAt: { ...state.lastActiveAt, [convId]: Date.now() },
    })),

  setScrollPosition: (convId, scrollTop) =>
    set((state) => ({
      scrollPositions: { ...state.scrollPositions, [convId]: scrollTop },
    })),

  ensureHeadForIncoming: (convId, maxHeads) =>
    set((state) => {
      if (!state.prefs.enabled || !state.prefs.chatHeadsEnabled) return state;
      if (state.openWindows.includes(convId)) return state;
      if (state.minimizedHeads.includes(convId)) {
        // Move to top of stack without duplicating
        return {
          minimizedHeads: [convId, ...state.minimizedHeads.filter((id) => id !== convId)],
        };
      }
      // Keep list bounded cleanly (max 16 stored heads; UI shows maxHeads + "+N" overflow)
      const next = [convId, ...state.minimizedHeads].slice(0, Math.max(16, maxHeads + 8));
      return { minimizedHeads: next };
    }),

  pulseConversation: (convId) =>
    set((state) => {
      if (!state.prefs.incomingAnimations) return state;
      return { pulsingIds: { ...state.pulsingIds, [convId]: Date.now() } };
    }),

  clearPulse: (convId) =>
    set((state) => {
      if (!(convId in state.pulsingIds)) return state;
      const next = { ...state.pulsingIds };
      delete next[convId];
      return { pulsingIds: next };
    }),

  pushPreviewToast: (toast) =>
    set((state) => {
      if (state.prefs.doNotDisturb) return state;
      const dedup = state.previewToasts.filter((t) => t.conversationId !== toast.conversationId);
      return { previewToasts: [toast, ...dedup].slice(0, 3) };
    }),

  dismissPreviewToast: (id) =>
    set((state) => ({
      previewToasts: state.previewToasts.filter((t) => t.id !== id),
    })),

  hydratePositions: () => {
    const stored = loadStoredPositions();
    set({ launcherPos: stored.launcher, headPositions: stored.heads });
  },

  setLauncherPos: (pos) => {
    set({ launcherPos: pos });
    saveStoredPositions(pos, get().headPositions);
  },

  setHeadPos: (convId, pos) => {
    const nextHeads = { ...get().headPositions, [convId]: pos };
    set({ headPositions: nextHeads });
    saveStoredPositions(get().launcherPos, nextHeads);
  },

  resetPositions: () => {
    set({ launcherPos: null, headPositions: {} });
    saveStoredPositions(null, {});
  },

  setDragging: (target) => set({ draggingTarget: target, ...(target ? {} : { isOverDropZone: false }) }),

  setOverDropZone: (over) => set({ isOverDropZone: over }),

  resetOnLogout: () =>
    set({
      launcherOpen: false,
      settingsOpen: false,
      overflowOpen: false,
      openWindows: [],
      minimizedHeads: [],
      pulsingIds: {},
      previewToasts: [],
      draggingTarget: null,
      isOverDropZone: false,
      prefs: { ...DEFAULT_FLOATING_PREFS },
      prefsHydrated: false,
    }),
}));
