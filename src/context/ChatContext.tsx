"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import {
  cacheRoomKey,
  clearChatCryptoStore,
  decryptMessagePayload,
  encryptBinaryBytes,
  encryptMessagePayload,
  generateRoomKeyBase64,
  getCachedRoomKey,
  getOrCreateLocalDeviceKeys,
  saveRegisteredDeviceId,
  unwrapRoomKeyForLocalDevice,
  wrapRoomKeyForDevice,
} from "@/lib/chat/crypto";
import type {
  ChatConversationSummary,
  ChatMediaRecord,
  ChatMessageRecord,
  ChatMessageType,
  DecryptedMessagePayload,
  ScheduledChatMessage,
} from "@/lib/chat/types";
import {
  CHAT_APPEARANCE_DEFAULTS,
  cleanChatAppearance,
  type ChatAppearanceConfig,
} from "@/lib/chat/theme";
import {
  clearPrivateWallpaperPhotoCache,
  evictPrivateWallpaperPhoto,
} from "@/components/chat/ChatWallpaperLayer";
import { useFloatingChatStore } from "@/lib/chat/floating-store";
import type { UploadedWallpaperPhoto } from "@/components/chat/WallpaperPhotoCropper";

export interface PreviewChatAppearance {
  scope: "default" | "conversation";
  conversationId: string | null;
  config: ChatAppearanceConfig;
}

export interface ShareArticleDraft {
  id: string;
  title: string;
  siteName?: string;
  status?: string;
}

export interface ChatDirectoryUser {
  id: string;
  name: string;
  email: string;
  role: string | null;
  image?: string | null;
}

export interface ChatContextValue {
  isOpen: boolean;
  isMinimized: boolean;
  isExpanded: boolean;
  activeConversationId: string | null;
  conversations: ChatConversationSummary[];
  messagesByConv: Record<string, ChatMessageRecord[]>;
  hasMoreByConv: Record<string, boolean>;
  nextCursorByConv: Record<string, string | null>;
  loadingConversations: boolean;
  loadingMessages: boolean;
  totalUnread: number;
  deviceId: string | null;
  cryptoReady: boolean;
  cryptoError: string | null;
  drafts: Record<string, string>;
  replyToByConv: Record<string, ChatMessageRecord | null>;
  pendingArticleShare: ShareArticleDraft | null;
  typingByConv: Record<string, { userId: string; userName: string; expiresAt: number }[]>;
  connectionState: "connected" | "reconnecting" | "offline";
  onlineUserIds: string[];
  isUserOnline: (userId?: string | null) => boolean;
  chatUsers: ChatDirectoryUser[];
  loadingChatUsers: boolean;
  refreshChatUsers: () => Promise<void>;
  openPanel: (convId?: string | null) => void;
  closePanel: () => void;
  minimizePanel: () => void;
  togglePanel: () => void;
  setActiveConversation: (convId: string | null) => void;
  setDraft: (convId: string, text: string) => void;
  setReplyTo: (convId: string, msg: ChatMessageRecord | null) => void;
  setPendingArticleShare: (article: ShareArticleDraft | null) => void;
  openShareInChat: (article: ShareArticleDraft) => void;
  refreshConversations: () => Promise<void>;
  loadOlderMessages: (convId: string) => Promise<void>;
  createDirectChat: (peerUserId: string) => Promise<string | null>;
  createGroupChat: (title: string, description: string, memberIds: string[]) => Promise<string | null>;
  sendMessage: (
    convId: string,
    payload: DecryptedMessagePayload,
    options?: {
      type?: ChatMessageType;
      replyToId?: string | null;
      articleId?: string | null;
      attachment?: { file: Blob; mimeType: string; fileName: string; durationMs?: number };
      attachments?: Array<{ file: Blob; mimeType: string; fileName: string; durationMs?: number }>;
      retryTxnId?: string;
    }
  ) => Promise<boolean>;
  scheduledMessagesByConv: Record<string, ScheduledChatMessage[]>;
  loadScheduledMessages: (convId: string) => Promise<void>;
  scheduleMessage: (
    convId: string,
    payload: DecryptedMessagePayload,
    scheduledFor: Date,
    options?: {
      type?: ChatMessageType;
      replyToId?: string | null;
      articleId?: string | null;
      attachment?: { file: Blob; mimeType: string; fileName: string; durationMs?: number };
      attachments?: Array<{ file: Blob; mimeType: string; fileName: string; durationMs?: number }>;
    }
  ) => Promise<boolean>;
  cancelScheduledMessage: (convId: string, scheduledId: string) => Promise<void>;
  sendScheduledNow: (convId: string, scheduledId: string) => Promise<void>;
  editMessage: (convId: string, messageId: string, newText: string) => Promise<boolean>;
  togglePinMessage: (convId: string, messageId: string, nextPinned?: boolean) => Promise<void>;
  toggleReaction: (convId: string, messageId: string, emoji: string) => Promise<void>;
  deleteMessage: (convId: string, messageId: string, mode: "me" | "everyone") => Promise<boolean>;
  bulkDeleteMessages: (
    convId: string,
    messageIds: string[],
    mode: "me" | "everyone"
  ) => Promise<{ succeeded: string[]; failed: Array<{ id: string; reason: string }> }>;
  updateConversationPrefs: (
    convId: string,
    prefs: { isPinned?: boolean; isArchived?: boolean; isMuted?: boolean; mutedUntil?: string | null; mentionsOnly?: boolean }
  ) => Promise<void>;
  clearChatForMe: (convId: string) => Promise<void>;
  deleteChatForMe: (convId: string) => Promise<void>;
  markVisibleSeen: (convId: string, messageIds: string[]) => Promise<void>;
  sendTyping: (convId: string, isTyping: boolean) => void;
  getRoomKey: (convId: string, keyVersion?: number) => Promise<string | null>;
  retryDecryptAll: () => Promise<number>;
  setIsExpanded: (expanded: boolean) => void;
  // Chat appearance preferences (per-user, per-conversation override -> workspace default -> app default)
  defaultAppearance: ChatAppearanceConfig;
  appearanceOverrides: Record<string, ChatAppearanceConfig>;
  previewAppearance: PreviewChatAppearance | null;
  systemDark: boolean;
  // Separate master motion preference (per-chat overrides can NEVER bypass this)
  animateWallpapers: boolean | null;
  prefersReducedMotion: boolean;
  dataSaverEnabled: boolean;
  effectiveAllowMotion: boolean;
  saveAnimateWallpapers: (enabled: boolean) => Promise<boolean>;
  // Private custom background photos
  chatPhotos: UploadedWallpaperPhoto[];
  loadingChatPhotos: boolean;
  refreshChatPhotos: () => Promise<void>;
  deleteChatPhoto: (photoId: string) => Promise<boolean>;
  getResolvedAppearance: (convId?: string | null) => ChatAppearanceConfig;
  hasAppearanceOverride: (convId: string) => boolean;
  setPreviewAppearance: (preview: PreviewChatAppearance | null) => void;
  saveAppearance: (
    scope: "default" | "conversation",
    convId: string | null,
    config: ChatAppearanceConfig
  ) => Promise<boolean>;
  resetAppearanceOverride: (convId: string) => Promise<boolean>;
  refreshAppearance: () => Promise<void>;
}

const ChatContext = createContext<ChatContextValue | null>(null);

export function useChat() {
  const ctx = useContext(ChatContext);
  if (!ctx) {
    throw new Error("useChat must be used within ChatProvider");
  }
  return ctx;
}

export function ChatProvider({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id ? String(session.user.id) : null;
  const userName = session?.user?.name || "User";

  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [conversations, setConversations] = useState<ChatConversationSummary[]>([]);
  const [messagesByConv, setMessagesByConv] = useState<Record<string, ChatMessageRecord[]>>({});
  const [scheduledMessagesByConv, setScheduledMessagesByConv] = useState<Record<string, ScheduledChatMessage[]>>({});
  const [hasMoreByConv, setHasMoreByConv] = useState<Record<string, boolean>>({});
  const [nextCursorByConv, setNextCursorByConv] = useState<Record<string, string | null>>({});
  const [loadingConversations, setLoadingConversations] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [cryptoReady, setCryptoReady] = useState(false);
  const [cryptoError, setCryptoError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [replyToByConv, setReplyToByConv] = useState<Record<string, ChatMessageRecord | null>>({});
  const [pendingArticleShare, setPendingArticleShare] = useState<ShareArticleDraft | null>(null);
  const [typingByConv, setTypingByConv] = useState<
    Record<string, { userId: string; userName: string; expiresAt: number }[]>
  >({});
  const [connectionState, setConnectionState] = useState<"connected" | "reconnecting" | "offline">("connected");
  const [defaultAppearance, setDefaultAppearance] = useState<ChatAppearanceConfig>(() => ({
    ...CHAT_APPEARANCE_DEFAULTS,
  }));
  const [appearanceOverrides, setAppearanceOverrides] = useState<Record<string, ChatAppearanceConfig>>({});
  const [previewAppearance, setPreviewAppearance] = useState<PreviewChatAppearance | null>(null);
  const [systemDark, setSystemDark] = useState(false);
  const [animateWallpapers, setAnimateWallpapers] = useState<boolean | null>(null);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [dataSaverEnabled, setDataSaverEnabled] = useState(false);
  const [chatPhotos, setChatPhotos] = useState<UploadedWallpaperPhoto[]>([]);
  const [loadingChatPhotos, setLoadingChatPhotos] = useState(false);
  const [onlineUserIds, setOnlineUserIds] = useState<string[]>([]);
  const [chatUsers, setChatUsers] = useState<ChatDirectoryUser[]>([]);
  const [loadingChatUsers, setLoadingChatUsers] = useState(false);

  const roomKeyMemRef = useRef<Map<string, string>>(new Map());
  const lastFocusedRef = useRef<HTMLElement | null>(null);
  const prevUserIdRef = useRef<string | null>(null);
  const typingLastSentRef = useRef<Map<string, number>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);
  const messageAudioRef = useRef<HTMLAudioElement | null>(null);

  // Preload & unlock the real-time chat message pop sound on first user gesture
  useEffect(() => {
    if (typeof window === "undefined") return;
    const audio = new Audio("/chisper-message-pop-638350.mp3");
    audio.preload = "auto";
    messageAudioRef.current = audio;

    const unlock = () => {
      audio
        .play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          window.removeEventListener("click", unlock);
          window.removeEventListener("keydown", unlock);
          window.removeEventListener("pointerdown", unlock);
        })
        .catch(() => {
          // Will retry on next user gesture
        });
    };

    window.addEventListener("click", unlock);
    window.addEventListener("keydown", unlock);
    window.addEventListener("pointerdown", unlock);
    return () => {
      window.removeEventListener("click", unlock);
      window.removeEventListener("keydown", unlock);
      window.removeEventListener("pointerdown", unlock);
      messageAudioRef.current = null;
    };
  }, []);

  const playMessagePopSound = useCallback(() => {
    if (typeof window === "undefined") return;
    const soundEnabled = localStorage.getItem("notif_sound_enabled") !== "false";
    if (!soundEnabled) return;
    const rawVol = localStorage.getItem("notif_sound_volume");
    const vol = rawVol !== null ? parseFloat(rawVol) : 0.8;
    const safeVol = Number.isFinite(vol) ? Math.max(0, Math.min(1, vol)) : 0.8;

    const audio = messageAudioRef.current || new Audio("/chisper-message-pop-638350.mp3");
    audio.volume = safeVol;
    audio.currentTime = 0;
    audio.play().catch(() => {});
  }, []);

  // Clear local crypto store and appearance preferences on sign-out / account switch
  useEffect(() => {
    if (prevUserIdRef.current && prevUserIdRef.current !== userId) {
      roomKeyMemRef.current.clear();
      setConversations([]);
      setMessagesByConv({});
      setScheduledMessagesByConv({});
      setActiveConversationId(null);
      setDeviceId(null);
      setCryptoReady(false);
      setDefaultAppearance({ ...CHAT_APPEARANCE_DEFAULTS });
      setAppearanceOverrides({});
      setPreviewAppearance(null);
      setAnimateWallpapers(null);
      setChatPhotos([]);
      setOnlineUserIds([]);
      setChatUsers([]);
      clearPrivateWallpaperPhotoCache();
      // Only wipe IndexedDB crypto keys when switching to a DIFFERENT authenticated account,
      // never on transient session loss so the same user keeps access to their own encrypted history.
      if (userId) {
        clearChatCryptoStore();
      }
    }
    prevUserIdRef.current = userId;
  }, [userId]);

  // Listen to live OS prefers-reduced-motion changes & Network Information Save-Data flag
  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (mq) {
      setPrefersReducedMotion(mq.matches);
      const onChange = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined") return;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean; addEventListener?: (t: string, cb: () => void) => void; removeEventListener?: (t: string, cb: () => void) => void } }).connection;
    if (!conn) return;
    setDataSaverEnabled(Boolean(conn.saveData));
    const onChange = () => setDataSaverEnabled(Boolean(conn.saveData));
    conn.addEventListener?.("change", onChange);
    return () => conn.removeEventListener?.("change", onChange);
  }, []);

  const refreshChatPhotos = useCallback(async () => {
    if (!userId) return;
    setLoadingChatPhotos(true);
    try {
      const res = await fetch("/api/chat/wallpapers/photos");
      if (!res.ok) return;
      const data = await res.json();
      setChatPhotos(Array.isArray(data?.photos) ? data.photos : []);
    } catch {
      // Silent fallback
    } finally {
      setLoadingChatPhotos(false);
    }
  }, [userId]);

  useEffect(() => {
    if (status === "authenticated" && userId) {
      refreshChatPhotos();
    }
  }, [status, userId, refreshChatPhotos]);

  const refreshChatUsers = useCallback(async () => {
    if (!userId) return;
    setLoadingChatUsers(true);
    try {
      const res = await fetch("/api/chat/users");
      if (!res.ok) return;
      const data = await res.json();
      const list: ChatDirectoryUser[] = Array.isArray(data?.users) ? data.users : [];
      setChatUsers(list.filter((u) => u.id !== userId));
    } catch {
      // Silent fallback
    } finally {
      setLoadingChatUsers(false);
    }
  }, [userId]);

  useEffect(() => {
    if (status === "authenticated" && userId) {
      refreshChatUsers();
    }
  }, [status, userId, refreshChatUsers]);

  // Auto-sync chat dark/light mode with the site's active theme (`html.dark`)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const root = document.documentElement;
    let mountedOnce = false;
    let lastIsDark = root.classList.contains("dark");
    setSystemDark(lastIsDark);

    const syncFromSiteTheme = () => {
      const nextIsDark = root.classList.contains("dark");
      setSystemDark(nextIsDark);
      if (mountedOnce && nextIsDark !== lastIsDark) {
        // When user explicitly toggles site Light/Dark mode, sync chat default & active overrides immediately
        setDefaultAppearance((prev) => (prev.mode === "System" ? prev : { ...prev, mode: "System" }));
        setAppearanceOverrides((prev) => {
          let changed = false;
          const next: Record<string, ChatAppearanceConfig> = {};
          for (const [k, v] of Object.entries(prev)) {
            if (v.mode !== "System") {
              changed = true;
              next[k] = { ...v, mode: "System" };
            } else {
              next[k] = v;
            }
          }
          return changed ? next : prev;
        });
      }
      lastIsDark = nextIsDark;
      mountedOnce = true;
    };

    mountedOnce = true;
    const observer = new MutationObserver(syncFromSiteTheme);
    observer.observe(root, { attributes: true, attributeFilter: ["class", "data-theme"] });

    return () => observer.disconnect();
  }, []);

  const refreshAppearance = useCallback(async () => {
    if (!userId) return;
    try {
      const res = await fetch("/api/chat/appearance");
      if (!res.ok) return;
      const data = await res.json();
      if (data?.defaultConfig) {
        setDefaultAppearance(cleanChatAppearance(data.defaultConfig));
      }
      if (typeof data?.animateWallpapers === "boolean" || data?.animateWallpapers === null) {
        setAnimateWallpapers(data.animateWallpapers);
      }
      if (data?.overrides && typeof data.overrides === "object") {
        const next: Record<string, ChatAppearanceConfig> = {};
        for (const [k, v] of Object.entries(data.overrides as Record<string, { config?: unknown }>)) {
          next[k] = cleanChatAppearance(v?.config ?? v);
        }
        setAppearanceOverrides(next);
      }
    } catch {
      // Fall back to existing defaults silently
    }
  }, [userId]);

  useEffect(() => {
    if (status === "authenticated" && userId) {
      refreshAppearance();
    }
  }, [status, userId, refreshAppearance]);

  // Initialize local ECDH P-256 device identity key and register public key with server
  useEffect(() => {
    if (status !== "authenticated" || !userId || typeof window === "undefined") return;
    if (!window.crypto?.subtle) {
      setCryptoError("Web Crypto API unavailable. Use HTTPS or a supported modern browser.");
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const local = await getOrCreateLocalDeviceKeys(userId);
        const res = await fetch("/api/chat/devices", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            deviceId: local.deviceId || undefined,
            deviceLabel: navigator.userAgent.includes("Mobile") ? "Mobile Browser" : "Desktop Browser",
            publicKeyJwk: local.publicKeyJwk,
          }),
        });
        if (!res.ok) throw new Error("Failed to register encryption device");
        const data = await res.json();
        const assignedId = data?.device?.id;
        if (!cancelled && assignedId) {
          await saveRegisteredDeviceId(userId, assignedId);
          setDeviceId(assignedId);
          setCryptoReady(true);
          setCryptoError(null);
        }
      } catch (err) {
        if (!cancelled) {
          setCryptoError(err instanceof Error ? err.message : "Encryption keys unavailable");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [status, userId]);

  // Track browser online/offline state
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onOnline = () => setConnectionState("connected");
    const onOffline = () => setConnectionState("offline");
    setConnectionState(navigator.onLine ? "connected" : "offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  const getRoomKey = useCallback(
    async (convId: string, keyVersion = 1): Promise<string | null> => {
      const memKey = `${convId}:v${keyVersion}`;
      const hit = roomKeyMemRef.current.get(memKey);
      if (hit) return hit;

      const idbHit = await getCachedRoomKey(convId, keyVersion);
      if (idbHit) {
        roomKeyMemRef.current.set(memKey, idbHit);
        return idbHit;
      }

      const conv = conversations.find((c) => c.id === convId);
      if (conv?.keyEnvelope && userId && conv.keyEnvelope.keyVersion === keyVersion) {
        try {
          const raw = await unwrapRoomKeyForLocalDevice(userId, conv.keyEnvelope);
          roomKeyMemRef.current.set(`${convId}:v${conv.keyEnvelope.keyVersion}`, raw);
          await cacheRoomKey(convId, conv.keyEnvelope.keyVersion, raw);
          return raw;
        } catch {
          // Fall through to direct server envelope lookup
        }
      }

      // Direct envelope lookup by (conversationId, deviceId, keyVersion) avoids reload/state races
      if (userId && deviceId) {
        try {
          const res = await fetch(
            `/api/chat/conversations/${encodeURIComponent(convId)}/keys?deviceId=${encodeURIComponent(deviceId)}`
          );
          if (res.ok) {
            const data = await res.json();
            const envelopes: Array<{
              keyVersion: number;
              wrappedKey: string;
              wrapIv: string;
              senderPubJwk: string;
            }> = Array.isArray(data?.myEnvelopes) ? data.myEnvelopes : [];
            for (const env of envelopes) {
              try {
                const raw = await unwrapRoomKeyForLocalDevice(userId, env);
                roomKeyMemRef.current.set(`${convId}:v${env.keyVersion}`, raw);
                await cacheRoomKey(convId, env.keyVersion, raw);
              } catch {
                // Skip mismatched envelope
              }
            }
            return roomKeyMemRef.current.get(memKey) || null;
          }
        } catch {
          // Ignore network fallback errors
        }
      }
      return null;
    },
    [conversations, userId, deviceId]
  );

  const decryptOne = useCallback(
    async (msg: ChatMessageRecord): Promise<ChatMessageRecord> => {
      if (msg.unsentAt || !msg.ciphertext || !msg.iv) {
        return { ...msg, decrypted: null, decryptError: false };
      }
      // Cross-device plain mode: immediately readable on any device after email login
      if (msg.iv === "PLAIN") {
        try {
          const parsed = JSON.parse(msg.ciphertext) as DecryptedMessagePayload;
          return { ...msg, decrypted: parsed, decryptError: false };
        } catch {
          return { ...msg, decrypted: { text: msg.ciphertext }, decryptError: false };
        }
      }
      // Backward compatibility for legacy encrypted messages on browsers that still hold the key
      const key = await getRoomKey(msg.conversationId, msg.keyVersion);
      if (!key) {
        return { ...msg, decrypted: null, decryptError: true };
      }
      try {
        const decrypted = await decryptMessagePayload(key, msg.ciphertext, msg.iv);
        return { ...msg, decrypted, decryptError: false };
      } catch {
        return { ...msg, decrypted: null, decryptError: true };
      }
    },
    [getRoomKey]
  );

  const refreshConversations = useCallback(async () => {
    if (!userId) return;
    setLoadingConversations(true);
    try {
      const qs = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : "";
      const res = await fetch(`/api/chat/conversations${qs}`);
      if (!res.ok) return;
      const data = await res.json();
      const rawList: ChatConversationSummary[] = Array.isArray(data?.conversations)
        ? data.conversations
        : [];

      // Unwrap room key envelopes and decrypt latest message preview locally
      const hydrated = await Promise.all(
        rawList.map(async (conv) => {
          if (conv.keyEnvelope && userId) {
            const memKey = `${conv.id}:v${conv.keyEnvelope.keyVersion}`;
            if (!roomKeyMemRef.current.has(memKey)) {
              try {
                const raw = await unwrapRoomKeyForLocalDevice(userId, conv.keyEnvelope);
                roomKeyMemRef.current.set(memKey, raw);
                await cacheRoomKey(conv.id, conv.keyEnvelope.keyVersion, raw);
              } catch {
                // Ignore if device key mismatch
              }
            }
          }
          if (conv.latestMessage && !conv.latestMessage.unsentAt && conv.latestMessage.ciphertext) {
            if (conv.latestMessage.iv === "PLAIN") {
              try {
                const dec = JSON.parse(conv.latestMessage.ciphertext) as DecryptedMessagePayload;
                return {
                  ...conv,
                  latestMessage: { ...conv.latestMessage, decrypted: dec, decryptError: false },
                };
              } catch {
                return {
                  ...conv,
                  latestMessage: {
                    ...conv.latestMessage,
                    decrypted: { text: conv.latestMessage.ciphertext },
                    decryptError: false,
                  },
                };
              }
            }
            const key =
              roomKeyMemRef.current.get(`${conv.id}:v${conv.latestMessage.keyVersion}`) ||
              (await getCachedRoomKey(conv.id, conv.latestMessage.keyVersion));
            if (key) {
              try {
                const dec = await decryptMessagePayload(
                  key,
                  conv.latestMessage.ciphertext,
                  conv.latestMessage.iv
                );
                return {
                  ...conv,
                  latestMessage: { ...conv.latestMessage, decrypted: dec, decryptError: false },
                };
              } catch {
                return {
                  ...conv,
                  latestMessage: { ...conv.latestMessage, decrypted: null, decryptError: true },
                };
              }
            }
          }
          return conv;
        })
      );

      setConversations(hydrated);
    } finally {
      setLoadingConversations(false);
    }
  }, [userId, deviceId]);

  useEffect(() => {
    if (status === "authenticated" && userId && deviceId) {
      refreshConversations();
    }
  }, [status, userId, deviceId, refreshConversations]);

  const fetchMessages = useCallback(
    async (convId: string, before?: string | null) => {
      if (!userId || !convId) return;
      if (!before) setLoadingMessages(true);
      try {
        const params = new URLSearchParams({ limit: "40" });
        if (before) params.set("before", before);
        const res = await fetch(`/api/chat/conversations/${convId}/messages?${params.toString()}`);
        if (!res.ok) return;
        const data = await res.json();
        const incoming: ChatMessageRecord[] = Array.isArray(data?.messages) ? data.messages : [];
        const decrypted = await Promise.all(incoming.map((m) => decryptOne(m)));

        setMessagesByConv((prev) => {
          const existing = prev[convId] || [];
          if (!before) return { ...prev, [convId]: decrypted };
          const seenIds = new Set(existing.map((m) => m.id));
          const merged = [...decrypted.filter((m) => !seenIds.has(m.id)), ...existing];
          return { ...prev, [convId]: merged };
        });
        setHasMoreByConv((prev) => ({ ...prev, [convId]: Boolean(data?.hasMore) }));
        setNextCursorByConv((prev) => ({ ...prev, [convId]: data?.nextCursor || null }));

        // Acknowledge Delivered for incoming messages from other users
        const toDeliver = incoming
          .filter((m) => m.senderId !== userId)
          .map((m) => m.id);
        if (toDeliver.length > 0) {
          fetch(`/api/chat/conversations/${convId}/receipts`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ messageIds: toDeliver, kind: "DELIVERED" }),
          }).catch(() => {});
        }
      } finally {
        if (!before) setLoadingMessages(false);
      }
    },
    [userId, decryptOne]
  );

  const parseScheduledRow = useCallback((row: ScheduledChatMessage): ScheduledChatMessage => {
    let decrypted: DecryptedMessagePayload | null = null;
    if (row.iv === "PLAIN" && row.ciphertext) {
      try {
        decrypted = JSON.parse(row.ciphertext) as DecryptedMessagePayload;
      } catch {
        decrypted = null;
      }
    }
    return { ...row, decrypted };
  }, []);

  const loadScheduledMessages = useCallback(
    async (convId: string) => {
      if (!userId || !convId) return;
      try {
        const res = await fetch(`/api/chat/conversations/${convId}/scheduled`);
        if (!res.ok) return;
        const data = await res.json();
        const list: ScheduledChatMessage[] = Array.isArray(data?.scheduled)
          ? data.scheduled.map((r: ScheduledChatMessage) => parseScheduledRow(r))
          : [];
        setScheduledMessagesByConv((prev) => ({ ...prev, [convId]: list }));
        if (Number(data?.dispatchedCount) > 0) {
          fetchMessages(convId);
        }
      } catch {
        // ignore network errors for background scheduled poll
      }
    },
    [userId, parseScheduledRow, fetchMessages]
  );

  useEffect(() => {
    if (activeConversationId) {
      fetchMessages(activeConversationId);
      loadScheduledMessages(activeConversationId);
    }
  }, [activeConversationId, fetchMessages, loadScheduledMessages]);

  // Client-side timer to trigger dispatch right when the earliest scheduled message is due
  useEffect(() => {
    const entries: Array<{ convId: string; at: number }> = [];
    for (const [convId, list] of Object.entries(scheduledMessagesByConv)) {
      for (const item of list) {
        if (item.status === "PENDING") {
          const ts = new Date(item.scheduledFor).getTime();
          if (Number.isFinite(ts)) entries.push({ convId, at: ts });
        }
      }
    }
    if (entries.length === 0) return;
    entries.sort((a, b) => a.at - b.at);
    const earliest = entries[0];
    const delay = Math.min(24 * 60 * 60 * 1000, Math.max(1000, earliest.at - Date.now() + 500));
    const timer = setTimeout(() => {
      loadScheduledMessages(earliest.convId);
    }, delay);
    return () => clearTimeout(timer);
  }, [scheduledMessagesByConv, loadScheduledMessages]);

  const loadOlderMessages = useCallback(
    async (convId: string) => {
      const cursor = nextCursorByConv[convId];
      if (!cursor) return;
      await fetchMessages(convId, cursor);
    },
    [nextCursorByConv, fetchMessages]
  );

  // Real-time WebSocket listener reusing existing /ws endpoint in server.ts
  useEffect(() => {
    if (status !== "authenticated" || !userId || typeof window === "undefined") return;

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
      ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        setConnectionState("connected");
        ws?.send(JSON.stringify({ type: "register", userId }));
      };

      ws.onmessage = async (event) => {
        try {
          const payload = JSON.parse(event.data);
          const type = String(payload?.type || "");
          if (!type.startsWith("CHAT_")) return;
          const convId = String(payload?.data?.conversationId || "");

          if (type === "CHAT_MESSAGE_CREATED" && payload?.data?.message) {
            const rawMsg = payload.data.message as ChatMessageRecord;
            const dec = await decryptOne(rawMsg);
            setMessagesByConv((prev) => {
              const list = prev[convId] || [];
              if (list.some((m) => m.id === dec.id || m.clientTxnId === dec.clientTxnId)) {
                return {
                  ...prev,
                  [convId]: list.map((m) =>
                    m.id === dec.id || m.clientTxnId === dec.clientTxnId ? { ...dec, localStatus: "SENT" } : m
                  ),
                };
              }
              return { ...prev, [convId]: [...list, dec] };
            });

            // Acknowledge delivered immediately for incoming messages from others
            if (rawMsg.senderId !== userId) {
              fetch(`/api/chat/conversations/${convId}/receipts`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ messageIds: [rawMsg.id], kind: "DELIVERED" }),
              }).catch(() => {});

              const isSystemEvent = Boolean(dec.decrypted?.systemEvent);
              const convMeta = conversations.find((c) => c.id === convId);
              const isMuted = convMeta?.me?.isMuted;
              const isMentioned = Boolean(
                dec.decrypted?.mentions?.some((m) => m === userId || m === "everyone")
              );

              // Play real-time message pop sound for non-muted incoming messages (skip subtle theme change notices)
              if (!isSystemEvent && (!isMuted || isMentioned)) {
                playMessagePopSound();
              }

              // Suppress toast alerts for messages already visible in focused active thread
              const isVisibleHere =
                (isOpen && !isMinimized && activeConversationId === convId) &&
                document.visibilityState === "visible";

              // Immediately bump unread count optimistically for instant badge feedback
              if (!isVisibleHere && !isSystemEvent) {
                setConversations((prev) =>
                  prev.map((c) =>
                    c.id === convId
                      ? { ...c, unreadCount: (c.unreadCount || 0) + 1, lastMessageAt: rawMsg.createdAt }
                      : c
                  )
                );
              }

              if (!isVisibleHere && !isSystemEvent && (!isMuted || isMentioned)) {
                toast(isMentioned ? `${rawMsg.senderName || "Someone"} mentioned you` : "New message", {
                  icon: isMentioned ? "@" : "💬",
                });
              }
            }
            refreshConversations();
          } else if (type === "CHAT_MESSAGE_UPDATED" && convId) {
            const { messageId, ciphertext, iv, editedAt, isPinned, pinnedAt } = payload.data || {};
            setMessagesByConv((prev) => {
              const list = prev[convId];
              if (!list) return prev;
              return {
                ...prev,
                [convId]: list.map((m) =>
                  m.id === messageId
                    ? {
                        ...m,
                        ...(ciphertext !== undefined ? { ciphertext } : {}),
                        ...(iv !== undefined ? { iv } : {}),
                        ...(editedAt !== undefined ? { editedAt } : {}),
                        ...(isPinned !== undefined ? { isPinned } : {}),
                        ...(pinnedAt !== undefined ? { pinnedAt } : {}),
                      }
                    : m
                ),
              };
            });
            if (ciphertext && iv) {
              if (iv === "PLAIN") {
                try {
                  const dec = JSON.parse(ciphertext) as DecryptedMessagePayload;
                  setMessagesByConv((prev) => ({
                    ...prev,
                    [convId]: (prev[convId] || []).map((m) =>
                      m.id === messageId ? { ...m, decrypted: dec, decryptError: false } : m
                    ),
                  }));
                } catch {
                  // Ignore malformed payload
                }
              } else {
                const key = await getRoomKey(convId);
                if (key) {
                  try {
                    const dec = await decryptMessagePayload(key, ciphertext, iv);
                    setMessagesByConv((prev) => ({
                      ...prev,
                      [convId]: (prev[convId] || []).map((m) =>
                        m.id === messageId ? { ...m, decrypted: dec, decryptError: false } : m
                      ),
                    }));
                  } catch {
                    // Ignore
                  }
                }
              }
            }
          } else if (type === "CHAT_MESSAGE_UNSENT" && convId) {
            const { messageId, unsentAt } = payload.data || {};
            setMessagesByConv((prev) => ({
              ...prev,
              [convId]: (prev[convId] || []).map((m) =>
                m.id === messageId
                  ? { ...m, unsentAt: unsentAt || new Date().toISOString(), ciphertext: "", iv: "", decrypted: null, reactions: [], media: [], isPinned: false }
                  : m
              ),
            }));
            refreshConversations();
          } else if (type === "CHAT_REACTION_UPDATED" && convId) {
            const { messageId, reactions } = payload.data || {};
            setMessagesByConv((prev) => ({
              ...prev,
              [convId]: (prev[convId] || []).map((m) =>
                m.id === messageId ? { ...m, reactions: reactions || [] } : m
              ),
            }));
          } else if (type === "CHAT_RECEIPT_UPDATED" && convId) {
            const { userId: rUid, kind, messageIds, at } = payload.data || {};
            const idSet = new Set<string>(Array.isArray(messageIds) ? messageIds : []);
            setMessagesByConv((prev) => ({
              ...prev,
              [convId]: (prev[convId] || []).map((m) => {
                if (!idSet.has(m.id)) return m;
                const existing = m.receipts.find((rc) => rc.userId === rUid);
                const updated = existing
                  ? m.receipts.map((rc) =>
                      rc.userId === rUid
                        ? { ...rc, deliveredAt: at, ...(kind === "SEEN" ? { seenAt: at } : {}) }
                        : rc
                    )
                  : [
                      ...m.receipts,
                      { userId: rUid, deliveredAt: at, seenAt: kind === "SEEN" ? at : null },
                    ];
                return { ...m, receipts: updated };
              }),
            }));
          } else if (type === "CHAT_PRESENCE_SNAPSHOT") {
            const ids = Array.isArray(payload?.data?.onlineUserIds)
              ? payload.data.onlineUserIds.map((x: unknown) => String(x)).filter(Boolean)
              : [];
            setOnlineUserIds(Array.from(new Set(ids)));
          } else if (type === "CHAT_PRESENCE_UPDATE") {
            const targetId = String(payload?.data?.userId || "");
            const online = Boolean(payload?.data?.online);
            if (targetId) {
              setOnlineUserIds((prev) => {
                const set = new Set(prev);
                if (online) set.add(targetId);
                else set.delete(targetId);
                return Array.from(set);
              });
            }
          } else if (type === "CHAT_TYPING" && convId) {
            const { userId: tUid, userName: tName, isTyping, expiresAt } = payload.data || {};
            if (tUid === userId) return;
            setTypingByConv((prev) => {
              const cur = (prev[convId] || []).filter((t) => t.userId !== tUid && t.expiresAt > Date.now());
              const next = isTyping ? [...cur, { userId: tUid, userName: tName, expiresAt }] : cur;
              return { ...prev, [convId]: next };
            });
          } else if (type === "CHAT_CONVERSATION_UPDATED" || type === "CHAT_MEMBER_UPDATED") {
            refreshConversations();
          } else if (type === "CHAT_DEVICE_LINKED") {
            const devLabel = String(payload?.data?.deviceLabel || "New device");
            const devId = String(payload?.data?.deviceId || "");
            if (devId && devId !== deviceId) {
              toast(`New device signed in: ${devLabel}`, { icon: "🔐" });
            }
            refreshConversations();
          } else if (type === "CHAT_DEVICE_UPDATED") {
            refreshConversations();
          } else if (type === "CHAT_APPEARANCE_UPDATED") {
            const { scopeKey, config, animateWallpapers: nextMotion, floatingPrefs: nextFloating } = payload?.data || {};
            if (scopeKey === "FLOATING_PREFS" && nextFloating) {
              useFloatingChatStore.getState().hydratePrefs(nextFloating);
            } else if (scopeKey === "GLOBAL_MOTION" && typeof nextMotion === "boolean") {
              setAnimateWallpapers(nextMotion);
            } else if (scopeKey === "DEFAULT" && config) {
              setDefaultAppearance(cleanChatAppearance(config));
            } else if (typeof scopeKey === "string" && scopeKey.startsWith("CONV:")) {
              const targetConvId = scopeKey.slice(5);
              if (targetConvId) {
                setAppearanceOverrides((prev) => {
                  const next = { ...prev };
                  if (config) {
                    next[targetConvId] = cleanChatAppearance(config);
                  } else {
                    delete next[targetConvId];
                  }
                  return next;
                });
              }
            }
          }
        } catch {
          // Ignore non-JSON or unrelated frames
        }
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnectionState(navigator.onLine ? "reconnecting" : "offline");
        reconnectTimer = setTimeout(connect, 2500);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [status, userId, activeConversationId, isOpen, isMinimized, conversations, decryptOne, getRoomKey, refreshConversations, playMessagePopSound]);

  // Clean up expired typing indicators
  useEffect(() => {
    const interval = setInterval(() => {
      const now = Date.now();
      setTypingByConv((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [k, list] of Object.entries(prev)) {
          const alive = list.filter((t) => t.expiresAt > now);
          if (alive.length !== list.length) changed = true;
          if (alive.length > 0) next[k] = alive;
        }
        return changed ? next : prev;
      });
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  // Automatically retry decryption for messages that initially lacked keys before deviceId/envelopes hydrated
  useEffect(() => {
    if (!activeConversationId || !deviceId) return;
    const list = messagesByConv[activeConversationId];
    if (!list || !list.some((m) => m.decryptError && !m.unsentAt)) return;
    let cancelled = false;
    (async () => {
      const updated = await Promise.all(
        list.map(async (m) => (m.decryptError && !m.unsentAt ? decryptOne(m) : m))
      );
      if (cancelled) return;
      const fixedAny = updated.some((u, idx) => !u.decryptError && list[idx].decryptError);
      if (fixedAny) {
        setMessagesByConv((prev) => ({
          ...prev,
          [activeConversationId]: updated,
        }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeConversationId, deviceId, conversations, messagesByConv, decryptOne]);

  // Automatically share any cached room keys with newly registered devices (e.g. mobile login) missing envelopes
  useEffect(() => {
    if (!activeConversationId || !deviceId || !userId) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(
          `/api/chat/conversations/${encodeURIComponent(activeConversationId)}/keys?deviceId=${encodeURIComponent(deviceId)}`
        );
        if (!res.ok || cancelled) return;
        const data = await res.json();
        const devices: Array<{ id: string; userId: string; publicKeyJwk: string }> = Array.isArray(data?.devices)
          ? data.devices
          : [];
        const existingPairs: Array<{ deviceId: string; keyVersion: number }> = Array.isArray(data?.existingKeyPairs)
          ? data.existingKeyPairs
          : [];
        const myEnvelopes: Array<{
          keyVersion: number;
          wrappedKey: string;
          wrapIv: string;
          senderPubJwk: string;
        }> = Array.isArray(data?.myEnvelopes) ? data.myEnvelopes : [];
        const existingSet = new Set(existingPairs.map((p) => `${p.deviceId}:v${p.keyVersion}`));

        // Collect all keyVersions this device holds locally (from memory/IDB or myEnvelopes)
        const myVersions = new Set<number>(myEnvelopes.map((e) => e.keyVersion));
        roomKeyMemRef.current.forEach((_v, k) => {
          const prefix = `${activeConversationId}:v`;
          if (k.startsWith(prefix)) {
            const ver = Number(k.slice(prefix.length));
            if (Number.isFinite(ver) && ver > 0) myVersions.add(ver);
          }
        });

        const toUpload: Array<{
          deviceId: string;
          userId: string;
          keyVersion: number;
          wrappedKey: string;
          wrapIv: string;
          senderPubJwk: string;
        }> = [];

        for (const ver of myVersions) {
          const missing = devices.filter((d) => !existingSet.has(`${d.id}:v${ver}`));
          if (missing.length === 0) continue;
          const roomKey = await getRoomKey(activeConversationId, ver);
          if (!roomKey || cancelled) continue;
          for (const d of missing) {
            const wrapped = await wrapRoomKeyForDevice(roomKey, d.publicKeyJwk);
            toUpload.push({
              deviceId: d.id,
              userId: d.userId,
              keyVersion: ver,
              ...wrapped,
            });
          }
        }

        if (toUpload.length > 0 && !cancelled) {
          await fetch(`/api/chat/conversations/${encodeURIComponent(activeConversationId)}/keys`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ keyEnvelopes: toUpload }),
          });
        }
      } catch {
        // Non-fatal background sync
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [activeConversationId, deviceId, userId, getRoomKey]);

  const ensureWrappedKeysForConversation = useCallback(
    async (convId: string): Promise<{ roomKey: string; keyVersion: number } | null> => {
      const qs = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : "";
      const res = await fetch(`/api/chat/conversations/${encodeURIComponent(convId)}/keys${qs}`);
      if (!res.ok) {
        const existing = await getRoomKey(convId, 1);
        return existing ? { roomKey: existing, keyVersion: 1 } : null;
      }
      const data = await res.json();
      const devices: Array<{ id: string; userId: string; publicKeyJwk: string }> =
        Array.isArray(data?.devices) ? data.devices : [];
      const myEnvelopes: Array<{
        keyVersion: number;
        wrappedKey: string;
        wrapIv: string;
        senderPubJwk: string;
      }> = Array.isArray(data?.myEnvelopes) ? data.myEnvelopes : [];
      const existingPairs: Array<{ deviceId: string; keyVersion: number }> = Array.isArray(
        data?.existingKeyPairs
      )
        ? data.existingKeyPairs
        : [];
      const existingPairSet = new Set(existingPairs.map((p) => `${p.deviceId}:v${p.keyVersion}`));
      const serverLatestVersion = Number(data?.latestKeyVersion) || 0;

      // Always unwrap and cache any envelopes meant for this device first
      if (userId && myEnvelopes.length > 0) {
        for (const env of myEnvelopes) {
          const mk = `${convId}:v${env.keyVersion}`;
          if (!roomKeyMemRef.current.has(mk)) {
            try {
              const raw = await unwrapRoomKeyForLocalDevice(userId, env);
              roomKeyMemRef.current.set(mk, raw);
              await cacheRoomKey(convId, env.keyVersion, raw);
            } catch {
              // Skip if incompatible
            }
          }
        }
      }

      // Reuse the latest room key this device already holds, AND backfill any newly registered device missing that key!
      if (serverLatestVersion > 0) {
        const cachedLatest = await getRoomKey(convId, serverLatestVersion);
        if (cachedLatest) {
          const missingDevices = devices.filter(
            (d) => !existingPairSet.has(`${d.id}:v${serverLatestVersion}`)
          );
          if (missingDevices.length > 0) {
            const backfill = await Promise.all(
              missingDevices.map(async (d) => ({
                deviceId: d.id,
                userId: d.userId,
                keyVersion: serverLatestVersion,
                ...(await wrapRoomKeyForDevice(cachedLatest, d.publicKeyJwk)),
              }))
            );
            fetch(`/api/chat/conversations/${encodeURIComponent(convId)}/keys`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ keyEnvelopes: backfill }),
            }).catch(() => {});
          }
          return { roomKey: cachedLatest, keyVersion: serverLatestVersion };
        }
      }

      // Otherwise, generate a brand-new version (v1 only when no keys exist; latest + 1 if this device joined later)
      const nextVersion = serverLatestVersion === 0 ? 1 : serverLatestVersion + 1;
      const roomKey = await generateRoomKeyBase64();
      roomKeyMemRef.current.set(`${convId}:v${nextVersion}`, roomKey);
      await cacheRoomKey(convId, nextVersion, roomKey);

      if (devices.length > 0) {
        const envelopes = await Promise.all(
          devices.map(async (d) => {
            const wrapped = await wrapRoomKeyForDevice(roomKey, d.publicKeyJwk);
            return {
              deviceId: d.id,
              userId: d.userId,
              keyVersion: nextVersion,
              ...wrapped,
            };
          })
        );
        await fetch(`/api/chat/conversations/${encodeURIComponent(convId)}/keys`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ keyEnvelopes: envelopes }),
        });
      }
      return { roomKey, keyVersion: nextVersion };
    },
    [getRoomKey, deviceId, userId]
  );

  const createDirectChat = useCallback(
    async (peerUserId: string): Promise<string | null> => {
      if (!userId) return null;
      try {
        const usersRes = await fetch("/api/chat/users");
        const usersData = usersRes.ok ? await usersRes.json() : { users: [] };
        const users: Array<{ id: string; devices: Array<{ id: string; publicKeyJwk: string }> }> =
          usersData.users || [];
        const targetDevices = users
          .filter((u) => u.id === userId || u.id === peerUserId)
          .flatMap((u) => u.devices.map((d) => ({ ...d, userId: u.id })));

        const roomKey = await generateRoomKeyBase64();
        const keyEnvelopes = await Promise.all(
          targetDevices.map(async (d) => ({
            deviceId: d.id,
            userId: d.userId,
            keyVersion: 1,
            ...(await wrapRoomKeyForDevice(roomKey, d.publicKeyJwk)),
          }))
        );

        const res = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "DIRECT",
            memberIds: [peerUserId],
            keyEnvelopes,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to start chat");

        const convId = String(data.conversationId);
        if (!data.reused) {
          roomKeyMemRef.current.set(`${convId}:v1`, roomKey);
          await cacheRoomKey(convId, 1, roomKey);
        }
        await refreshConversations();
        setActiveConversationId(convId);
        setIsOpen(true);
        setIsMinimized(false);
        return convId;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to start chat");
        return null;
      }
    },
    [userId, refreshConversations]
  );

  const createGroupChat = useCallback(
    async (title: string, description: string, memberIds: string[]): Promise<string | null> => {
      if (!userId) return null;
      try {
        const usersRes = await fetch("/api/chat/users");
        const usersData = usersRes.ok ? await usersRes.json() : { users: [] };
        const users: Array<{ id: string; devices: Array<{ id: string; publicKeyJwk: string }> }> =
          usersData.users || [];
        const allIds = new Set([userId, ...memberIds]);
        const targetDevices = users
          .filter((u) => allIds.has(u.id))
          .flatMap((u) => u.devices.map((d) => ({ ...d, userId: u.id })));

        const roomKey = await generateRoomKeyBase64();
        const keyEnvelopes = await Promise.all(
          targetDevices.map(async (d) => ({
            deviceId: d.id,
            userId: d.userId,
            keyVersion: 1,
            ...(await wrapRoomKeyForDevice(roomKey, d.publicKeyJwk)),
          }))
        );

        const res = await fetch("/api/chat/conversations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: "GROUP",
            title,
            description,
            memberIds,
            keyEnvelopes,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to create group");

        const convId = String(data.conversationId);
        roomKeyMemRef.current.set(`${convId}:v1`, roomKey);
        await cacheRoomKey(convId, 1, roomKey);
        await refreshConversations();
        setActiveConversationId(convId);
        setIsOpen(true);
        setIsMinimized(false);
        return convId;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to create group");
        return null;
      }
    },
    [userId, refreshConversations]
  );

  const sendMessage = useCallback(
    async (
      convId: string,
      payload: DecryptedMessagePayload,
      options?: {
        type?: ChatMessageType;
        replyToId?: string | null;
        articleId?: string | null;
        attachment?: { file: Blob; mimeType: string; fileName: string; durationMs?: number };
        attachments?: Array<{ file: Blob; mimeType: string; fileName: string; durationMs?: number }>;
        retryTxnId?: string;
      }
    ): Promise<boolean> => {
      if (!userId || !convId) return false;
      const clientTxnId = options?.retryTxnId || `txn_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      const type: ChatMessageType = options?.type || "TEXT";

      // Plain cross-device storage (no per-device encryption): visible on every device after email login
      const keyVersion = 1;

      const optimistic: ChatMessageRecord = {
        id: clientTxnId,
        conversationId: convId,
        senderId: userId,
        senderName: userName,
        clientTxnId,
        type,
        keyVersion,
        ciphertext: "",
        iv: "",
        replyToId: options?.replyToId || null,
        articleId: options?.articleId || payload.articleId || null,
        isPinned: false,
        createdAt: new Date().toISOString(),
        reactions: [],
        receipts: [],
        media: [],
        decrypted: payload,
        localStatus: "SENDING",
      };

      setMessagesByConv((prev) => {
        const list = prev[convId] || [];
        if (options?.retryTxnId) {
          return {
            ...prev,
            [convId]: list.map((m) => (m.clientTxnId === clientTxnId ? { ...m, localStatus: "SENDING", localError: undefined } : m)),
          };
        }
        return { ...prev, [convId]: [...list, optimistic] };
      });

      try {
        const mediaIds: string[] = [];
        const uploadedMedia: ChatMediaRecord[] = [];
        const allAttachments = [
          ...(options?.attachment ? [options.attachment] : []),
          ...(options?.attachments || []),
        ];
        if (allAttachments.length > 0) {
          const uploadResults = await Promise.all(
            allAttachments.map(async (att) => {
              const form = new FormData();
              form.append("conversationId", convId);
              form.append("mimeType", att.mimeType);
              form.append("iv", "PLAIN");
              form.append("keyVersion", "1");
              if (att.durationMs !== undefined) {
                form.append("durationMs", String(att.durationMs));
              }
              form.append("file", att.file, att.fileName || "attachment");

              const upRes = await fetch("/api/chat/media", { method: "POST", body: form });
              if (!upRes.ok) {
                const err = await upRes.json().catch(() => ({}));
                throw new Error(err.error || `Failed to upload ${att.fileName || "attachment"}`);
              }
              return upRes.json();
            })
          );
          for (const upData of uploadResults) {
            if (upData?.media?.id) {
              mediaIds.push(upData.media.id);
              uploadedMedia.push(upData.media);
            }
          }
        }

        const ciphertext = JSON.stringify(payload);
        const iv = "PLAIN";
        const res = await fetch(`/api/chat/conversations/${convId}/messages`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            clientTxnId,
            type,
            keyVersion,
            ciphertext,
            iv,
            replyToId: options?.replyToId || null,
            articleId: options?.articleId || payload.articleId || null,
            mediaIds,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Failed to send message");

        const saved: ChatMessageRecord = {
          ...data.message,
          media: data.message.media?.length ? data.message.media : uploadedMedia,
          decrypted: payload,
          localStatus: "SENT",
        };
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).map((m) =>
            m.clientTxnId === clientTxnId ? saved : m
          ),
        }));
        refreshConversations();
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to send";
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).map((m) =>
            m.clientTxnId === clientTxnId ? { ...m, localStatus: "FAILED", localError: msg } : m
          ),
        }));
        return false;
      }
    },
    [userId, userName, refreshConversations]
  );

  const editMessage = useCallback(
    async (convId: string, messageId: string, newText: string): Promise<boolean> => {
      const existing = (messagesByConv[convId] || []).find((m) => m.id === messageId);
      const nextPayload: DecryptedMessagePayload = {
        ...(existing?.decrypted || {}),
        text: newText,
      };
      const ciphertext = JSON.stringify(nextPayload);
      const iv = "PLAIN";
      const res = await fetch(`/api/chat/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "EDIT", ciphertext, iv }),
      });
      if (!res.ok) return false;
      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: (prev[convId] || []).map((m) =>
          m.id === messageId
            ? { ...m, ciphertext, iv, decrypted: nextPayload, editedAt: new Date().toISOString() }
            : m
        ),
      }));
      return true;
    },
    [messagesByConv]
  );

  const togglePinMessage = useCallback(
    async (convId: string, messageId: string, nextPinned?: boolean) => {
      const res = await fetch(`/api/chat/messages/${messageId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "PIN", isPinned: nextPinned }),
      });
      if (!res.ok) return;
      const data = await res.json();
      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: (prev[convId] || []).map((m) =>
          m.id === messageId
            ? { ...m, isPinned: Boolean(data?.message?.isPinned), pinnedAt: data?.message?.pinnedAt || null }
            : m
        ),
      }));
    },
    []
  );

  const toggleReaction = useCallback(async (convId: string, messageId: string, emoji: string) => {
    const res = await fetch(`/api/chat/messages/${messageId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REACT", emoji }),
    });
    if (!res.ok) return;
    const data = await res.json();
    setMessagesByConv((prev) => ({
      ...prev,
      [convId]: (prev[convId] || []).map((m) =>
        m.id === messageId ? { ...m, reactions: data.reactions || [] } : m
      ),
    }));
  }, []);

  const deleteMessage = useCallback(
    async (convId: string, messageId: string, mode: "me" | "everyone"): Promise<boolean> => {
      const res = await fetch(`/api/chat/messages/${messageId}?mode=${mode}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "Failed to delete message");
        return false;
      }
      if (mode === "me") {
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).filter((m) => m.id !== messageId),
        }));
      } else {
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).map((m) =>
            m.id === messageId
              ? { ...m, unsentAt: new Date().toISOString(), ciphertext: "", iv: "", decrypted: null, reactions: [], media: [], isPinned: false }
              : m
          ),
        }));
      }
      refreshConversations();
      return true;
    },
    [refreshConversations]
  );

  const bulkDeleteMessages = useCallback(
    async (convId: string, messageIds: string[], mode: "me" | "everyone") => {
      const res = await fetch("/api/chat/messages/bulk-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageIds, mode }),
      });
      const data = await res.json();
      const succeeded: string[] = Array.isArray(data?.succeeded) ? data.succeeded : [];
      const failed: Array<{ id: string; reason: string }> = Array.isArray(data?.failed) ? data.failed : [];
      const okSet = new Set(succeeded);

      if (mode === "me") {
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).filter((m) => !okSet.has(m.id)),
        }));
      } else {
        setMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).map((m) =>
            okSet.has(m.id)
              ? { ...m, unsentAt: new Date().toISOString(), ciphertext: "", iv: "", decrypted: null, reactions: [], media: [], isPinned: false }
              : m
          ),
        }));
      }
      refreshConversations();
      return { succeeded, failed };
    },
    [refreshConversations]
  );

  const updateConversationPrefs = useCallback(
    async (
      convId: string,
      prefs: { isPinned?: boolean; isArchived?: boolean; isMuted?: boolean; mutedUntil?: string | null; mentionsOnly?: boolean }
    ) => {
      const res = await fetch(`/api/chat/conversations/${convId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "PREFS", ...prefs }),
      });
      if (!res.ok) return;
      await refreshConversations();
    },
    [refreshConversations]
  );

  const clearChatForMe = useCallback(
    async (convId: string) => {
      const res = await fetch(`/api/chat/conversations/${convId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "CLEAR_CHAT" }),
      });
      if (!res.ok) return;
      setMessagesByConv((prev) => ({ ...prev, [convId]: [] }));
      await refreshConversations();
      toast.success("Chat history cleared for you");
    },
    [refreshConversations]
  );

  const deleteChatForMe = useCallback(
    async (convId: string) => {
      const res = await fetch(`/api/chat/conversations/${convId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "DELETE_CHAT" }),
      });
      if (!res.ok) return;
      setMessagesByConv((prev) => ({ ...prev, [convId]: [] }));
      if (activeConversationId === convId) setActiveConversationId(null);
      await refreshConversations();
      toast.success("Conversation removed from your inbox");
    },
    [activeConversationId, refreshConversations]
  );

  const markVisibleSeen = useCallback(
    async (convId: string, messageIds: string[]) => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      if (messageIds.length === 0) return;
      await fetch(`/api/chat/conversations/${convId}/receipts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageIds, kind: "SEEN" }),
      }).catch(() => {});
      setConversations((prev) =>
        prev.map((c) => (c.id === convId ? { ...c, unreadCount: 0 } : c))
      );
    },
    []
  );

  const sendTyping = useCallback((convId: string, isTyping: boolean) => {
    const now = Date.now();
    const last = typingLastSentRef.current.get(convId) || 0;
    if (isTyping && now - last < 1800) return;
    if (isTyping) {
      typingLastSentRef.current.set(convId, now);
    } else {
      typingLastSentRef.current.delete(convId);
    }
    fetch(`/api/chat/conversations/${convId}/typing`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isTyping }),
    }).catch(() => {});
  }, []);

  const isUserOnline = useCallback(
    (targetUserId?: string | null) => Boolean(targetUserId && onlineUserIds.includes(targetUserId)),
    [onlineUserIds]
  );

  const openPanel = useCallback((convId?: string | null) => {
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      lastFocusedRef.current = document.activeElement;
    }
    setIsOpen(true);
    setIsMinimized(false);
    if (convId !== undefined) setActiveConversationId(convId);
  }, []);

  const closePanel = useCallback(() => {
    setIsOpen(false);
    setIsMinimized(false);
    if (lastFocusedRef.current) {
      try {
        lastFocusedRef.current.focus();
      } catch {
        // Ignore
      }
      lastFocusedRef.current = null;
    }
  }, []);

  const minimizePanel = useCallback(() => {
    setIsMinimized(true);
  }, []);

  const togglePanel = useCallback(() => {
    if (!isOpen || isMinimized) {
      openPanel();
    } else {
      closePanel();
    }
  }, [isOpen, isMinimized, openPanel, closePanel]);

  const openShareInChat = useCallback((article: ShareArticleDraft) => {
    setPendingArticleShare(article);
    openPanel();
  }, [openPanel]);

  const setDraft = useCallback((convId: string, text: string) => {
    setDrafts((prev) => ({ ...prev, [convId]: text }));
  }, []);

  const setReplyTo = useCallback((convId: string, msg: ChatMessageRecord | null) => {
    setReplyToByConv((prev) => ({ ...prev, [convId]: msg }));
  }, []);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, c) => sum + (c.unreadCount || 0), 0),
    [conversations]
  );

  // Re-attempt decryption across all loaded conversations after device approval or recovery key restore
  const retryDecryptAll = useCallback(async (): Promise<number> => {
    let recoveredCount = 0;
    const entries = Object.entries(messagesByConv);
    for (const [convId, list] of entries) {
      if (!list.some((m) => m.decryptError && !m.unsentAt)) continue;
      const updated = await Promise.all(
        list.map(async (m) => {
          if (!m.decryptError || m.unsentAt) return m;
          const next = await decryptOne(m);
          if (!next.decryptError) recoveredCount += 1;
          return next;
        })
      );
      setMessagesByConv((prev) => ({
        ...prev,
        [convId]: updated,
      }));
    }
    return recoveredCount;
  }, [messagesByConv, decryptOne]);

  const hasAppearanceOverride = useCallback(
    (convId: string) => Boolean(convId && appearanceOverrides[convId]),
    [appearanceOverrides]
  );

  const getResolvedAppearance = useCallback(
    (convId?: string | null): ChatAppearanceConfig => {
      if (previewAppearance) {
        if (previewAppearance.scope === "conversation") {
          if (convId && previewAppearance.conversationId === convId) {
            return previewAppearance.config;
          }
        } else {
          // Previewing "All chats" applies unless the conversation has its own saved override
          if (convId && appearanceOverrides[convId]) {
            return appearanceOverrides[convId];
          }
          return previewAppearance.config;
        }
      }
      if (convId && appearanceOverrides[convId]) {
        return appearanceOverrides[convId];
      }
      return defaultAppearance;
    },
    [previewAppearance, appearanceOverrides, defaultAppearance]
  );

  const saveAppearance = useCallback(
    async (
      scope: "default" | "conversation",
      convId: string | null,
      config: ChatAppearanceConfig
    ): Promise<boolean> => {
      const clean = cleanChatAppearance(config);
      try {
        const res = await fetch("/api/chat/appearance", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scope,
            conversationId: scope === "conversation" ? convId : undefined,
            config: clean,
          }),
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          toast.error(d.error || "Failed to save chat appearance");
          return false;
        }
        if (scope === "conversation" && convId) {
          setAppearanceOverrides((prev) => ({ ...prev, [convId]: clean }));
        } else {
          setDefaultAppearance(clean);
        }
        setPreviewAppearance(null);
        return true;
      } catch {
        toast.error("Network error while saving chat appearance");
        return false;
      }
    },
    []
  );

  const resetAppearanceOverride = useCallback(async (convId: string): Promise<boolean> => {
    try {
      const res = await fetch(`/api/chat/appearance?conversationId=${encodeURIComponent(convId)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        toast.error(d.error || "Failed to reset chat appearance");
        return false;
      }
      setAppearanceOverrides((prev) => {
        const next = { ...prev };
        delete next[convId];
        return next;
      });
      setPreviewAppearance(null);
      return true;
    } catch {
      toast.error("Network error while resetting chat appearance");
      return false;
    }
  }, []);

  const effectiveAllowMotion = useMemo(() => {
    if (prefersReducedMotion || dataSaverEnabled) return false;
    if (animateWallpapers === null) return true; // Default on when OS permits
    return animateWallpapers;
  }, [animateWallpapers, prefersReducedMotion, dataSaverEnabled]);

  const saveAnimateWallpapers = useCallback(async (enabled: boolean): Promise<boolean> => {
    const prev = animateWallpapers;
    setAnimateWallpapers(enabled);
    try {
      const res = await fetch("/api/chat/appearance", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope: "motion", animateWallpapers: enabled }),
      });
      if (!res.ok) {
        setAnimateWallpapers(prev);
        toast.error("Failed to save animation setting");
        return false;
      }
      return true;
    } catch {
      setAnimateWallpapers(prev);
      toast.error("Network error while saving animation setting");
      return false;
    }
  }, [animateWallpapers]);

  const deleteChatPhoto = useCallback(
    async (photoId: string): Promise<boolean> => {
      try {
        const res = await fetch(`/api/chat/wallpapers/photos/${encodeURIComponent(photoId)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const d = await res.json().catch(() => ({}));
          toast.error(d.error || "Failed to remove photo");
          return false;
        }
        evictPrivateWallpaperPhoto(photoId);
        setChatPhotos((prev) => prev.filter((p) => p.id !== photoId));
        setDefaultAppearance((prev) =>
          prev.photoId === photoId ? { ...prev, wall: "Plain", photoId: null } : prev
        );
        setAppearanceOverrides((prev) => {
          const next = { ...prev };
          for (const [k, v] of Object.entries(next)) {
            if (v.photoId === photoId) {
              next[k] = { ...v, wall: "Plain", photoId: null };
            }
          }
          return next;
        });
        toast.success("Private photo removed");
        return true;
      } catch {
        toast.error("Network error while removing photo");
        return false;
      }
    },
    []
  );

  const scheduleMessage = useCallback(
    async (
      convId: string,
      payload: DecryptedMessagePayload,
      scheduledFor: Date,
      options?: {
        type?: ChatMessageType;
        replyToId?: string | null;
        articleId?: string | null;
        attachment?: { file: Blob; mimeType: string; fileName: string; durationMs?: number };
        attachments?: Array<{ file: Blob; mimeType: string; fileName: string; durationMs?: number }>;
      }
    ): Promise<boolean> => {
      if (!userId) return false;
      try {
        const mediaIds: string[] = [];
        const allAttachments = [
          ...(options?.attachment ? [options.attachment] : []),
          ...(options?.attachments || []),
        ];
        if (allAttachments.length > 0) {
          const uploadResults = await Promise.all(
            allAttachments.map(async (att) => {
              const form = new FormData();
              form.append("conversationId", convId);
              form.append("mimeType", att.mimeType);
              form.append("iv", "PLAIN");
              form.append("keyVersion", "1");
              if (att.durationMs !== undefined) {
                form.append("durationMs", String(att.durationMs));
              }
              form.append("file", att.file, att.fileName || "attachment");
              const upRes = await fetch("/api/chat/media", { method: "POST", body: form });
              if (!upRes.ok) {
                const err = await upRes.json().catch(() => ({}));
                throw new Error(err.error || `Failed to upload ${att.fileName || "attachment"}`);
              }
              return upRes.json();
            })
          );
          for (const upData of uploadResults) {
            if (upData?.media?.id) mediaIds.push(upData.media.id);
          }
        }

        const res = await fetch(`/api/chat/conversations/${convId}/scheduled`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            type: options?.type || "TEXT",
            keyVersion: 1,
            ciphertext: JSON.stringify(payload),
            iv: "PLAIN",
            replyToId: options?.replyToId || null,
            articleId: options?.articleId || payload.articleId || null,
            mediaIds,
            scheduledFor: scheduledFor.toISOString(),
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          throw new Error(err.error || "Failed to schedule message");
        }
        const data = await res.json();
        if (data?.scheduled) {
          const parsed = parseScheduledRow(data.scheduled);
          setScheduledMessagesByConv((prev) => ({
            ...prev,
            [convId]: [...(prev[convId] || []), parsed].sort(
              (a, b) => new Date(a.scheduledFor).getTime() - new Date(b.scheduledFor).getTime()
            ),
          }));
        }
        return true;
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to schedule message");
        return false;
      }
    },
    [userId, parseScheduledRow]
  );

  const cancelScheduledMessage = useCallback(async (convId: string, scheduledId: string) => {
    setScheduledMessagesByConv((prev) => ({
      ...prev,
      [convId]: (prev[convId] || []).filter((item) => item.id !== scheduledId),
    }));
    await fetch(
      `/api/chat/conversations/${convId}/scheduled?scheduledId=${encodeURIComponent(scheduledId)}`,
      { method: "DELETE" }
    ).catch(() => {});
    toast.success("Scheduled message cancelled");
  }, []);

  const sendScheduledNow = useCallback(
    async (convId: string, scheduledId: string) => {
      try {
        const res = await fetch(`/api/chat/conversations/${convId}/scheduled`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: scheduledId, action: "SEND_NOW" }),
        });
        if (!res.ok) throw new Error("Failed to send scheduled message");
        setScheduledMessagesByConv((prev) => ({
          ...prev,
          [convId]: (prev[convId] || []).filter((item) => item.id !== scheduledId),
        }));
        fetchMessages(convId);
        toast.success("Message sent");
      } catch {
        toast.error("Failed to send scheduled message");
      }
    },
    [fetchMessages]
  );

  const value: ChatContextValue = {
    isOpen,
    isMinimized,
    isExpanded,
    activeConversationId,
    conversations,
    messagesByConv,
    hasMoreByConv,
    nextCursorByConv,
    loadingConversations,
    loadingMessages,
    totalUnread,
    deviceId,
    cryptoReady,
    cryptoError,
    drafts,
    replyToByConv,
    pendingArticleShare,
    typingByConv,
    connectionState,
    onlineUserIds,
    isUserOnline,
    chatUsers,
    loadingChatUsers,
    refreshChatUsers,
    openPanel,
    closePanel,
    minimizePanel,
    togglePanel,
    setActiveConversation: setActiveConversationId,
    setDraft,
    setReplyTo,
    setPendingArticleShare,
    openShareInChat,
    refreshConversations,
    loadOlderMessages,
    createDirectChat,
    createGroupChat,
    sendMessage,
    scheduledMessagesByConv,
    loadScheduledMessages,
    scheduleMessage,
    cancelScheduledMessage,
    sendScheduledNow,
    editMessage,
    togglePinMessage,
    toggleReaction,
    deleteMessage,
    bulkDeleteMessages,
    updateConversationPrefs,
    clearChatForMe,
    deleteChatForMe,
    markVisibleSeen,
    sendTyping,
    getRoomKey,
    retryDecryptAll,
    setIsExpanded,
    defaultAppearance,
    appearanceOverrides,
    previewAppearance,
    systemDark,
    animateWallpapers,
    prefersReducedMotion,
    dataSaverEnabled,
    effectiveAllowMotion,
    saveAnimateWallpapers,
    chatPhotos,
    loadingChatPhotos,
    refreshChatPhotos,
    deleteChatPhoto,
    getResolvedAppearance,
    hasAppearanceOverride,
    setPreviewAppearance,
    saveAppearance,
    resetAppearanceOverride,
    refreshAppearance,
  };

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}
