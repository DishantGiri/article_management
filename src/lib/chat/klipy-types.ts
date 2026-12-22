export type KlipyMediaKind = "gif" | "sticker" | "meme";
export type KlipyTabKind = "gifs" | "stickers" | "memes";
export type PickerTab = "recent" | "emojis" | "gifs" | "stickers" | "memes" | "favorites";
export type ContentFilterLevel = "high" | "medium" | "low" | "off";

export interface KlipyMediaItem {
  id: string;
  slug: string;
  title: string;
  kind: KlipyMediaKind;
  previewUrl: string;
  fullUrl: string;
  stillUrl?: string;
  width: number;
  height: number;
  provider: "KLIPY";
}

const MAX_RECENT_EMOJIS = 32;
const MAX_RECENT_MEDIA = 24;
const MAX_FAVORITE_MEDIA = 60;

function keyFor(prefix: string, userId?: string | null): string {
  return `${prefix}:${userId || "anon"}`;
}

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRecentEmojis(userId?: string | null): string[] {
  const list = readJson<unknown>(keyFor("chat_recent_emojis_v1", userId), []);
  return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
}

export function recordRecentEmoji(emoji: string, userId?: string | null): string[] {
  const next = [emoji, ...loadRecentEmojis(userId).filter((e) => e !== emoji)].slice(0, MAX_RECENT_EMOJIS);
  writeJson(keyFor("chat_recent_emojis_v1", userId), next);
  return next;
}

export function loadRecentMedia(userId?: string | null): KlipyMediaItem[] {
  const list = readJson<unknown>(keyFor("chat_recent_media_v1", userId), []);
  return Array.isArray(list) ? (list as KlipyMediaItem[]).filter((x) => x && x.id && x.previewUrl) : [];
}

export function recordRecentMedia(item: KlipyMediaItem, userId?: string | null): KlipyMediaItem[] {
  const next = [item, ...loadRecentMedia(userId).filter((m) => !(m.id === item.id && m.kind === item.kind))].slice(
    0,
    MAX_RECENT_MEDIA
  );
  writeJson(keyFor("chat_recent_media_v1", userId), next);
  return next;
}

export function loadFavoriteMedia(userId?: string | null): KlipyMediaItem[] {
  const list = readJson<unknown>(keyFor("chat_fav_media_v1", userId), []);
  return Array.isArray(list) ? (list as KlipyMediaItem[]).filter((x) => x && x.id && x.previewUrl) : [];
}

export function toggleFavoriteMedia(item: KlipyMediaItem, userId?: string | null): { list: KlipyMediaItem[]; added: boolean } {
  const existing = loadFavoriteMedia(userId);
  const exists = existing.some((m) => m.id === item.id && m.kind === item.kind);
  const next = exists
    ? existing.filter((m) => !(m.id === item.id && m.kind === item.kind))
    : [item, ...existing].slice(0, MAX_FAVORITE_MEDIA);
  writeJson(keyFor("chat_fav_media_v1", userId), next);
  return { list: next, added: !exists };
}

export function loadContentFilter(userId?: string | null): ContentFilterLevel {
  const v = readJson<string>(keyFor("chat_klipy_filter_v1", userId), "medium");
  return v === "high" || v === "medium" || v === "low" || v === "off" ? v : "medium";
}

export function saveContentFilter(level: ContentFilterLevel, userId?: string | null) {
  writeJson(keyFor("chat_klipy_filter_v1", userId), level);
}

/**
 * Returns true if the message contains only 1–3 standalone emoji graphemes (and whitespace),
 * allowing chat bubbles to render standalone emojis larger like Messenger/iMessage.
 */
export function isStandaloneEmoji(text?: string | null): boolean {
  if (!text) return false;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 24) return false;
  // Strip whitespace and verify every remaining grapheme contains Extended_Pictographic
  const compact = trimmed.replace(/\s+/g, "");
  if (!compact) return false;

  try {
    const Seg = (Intl as unknown as { Segmenter?: new (l?: string, o?: { granularity: string }) => { segment: (s: string) => Iterable<{ segment: string }> } }).Segmenter;
    if (Seg) {
      const segs = Array.from(new Seg(undefined, { granularity: "grapheme" }).segment(compact));
      if (segs.length === 0 || segs.length > 3) return false;
      const emojiRe = /\p{Extended_Pictographic}/u;
      return segs.every((s) => emojiRe.test(s.segment));
    }
  } catch {
    // Fallback regex below
  }

  return /^(?:\p{Extended_Pictographic}|\u200d|\ufe0f|\p{Emoji_Modifier}){1,12}$/u.test(compact);
}
