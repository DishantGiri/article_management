"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import EmojiPicker, { EmojiStyle, SkinTonePickerLocation, Theme } from "emoji-picker-react";
import {
  Clock,
  Smile,
  Film,
  Sticker,
  Image as ImageIcon,
  Star,
  Search,
  X,
  Send,
  ArrowLeft,
  Shield,
  Loader2,
} from "lucide-react";
import {
  loadContentFilter,
  loadFavoriteMedia,
  loadRecentEmojis,
  loadRecentMedia,
  recordRecentEmoji,
  recordRecentMedia,
  saveContentFilter,
  toggleFavoriteMedia,
  type ContentFilterLevel,
  type KlipyMediaItem,
  type KlipyTabKind,
  type PickerTab,
} from "@/lib/chat/klipy-types";

export interface UnifiedMediaPickerProps {
  userId?: string | null;
  initialTab?: PickerTab;
  isDarkTheme: boolean;
  prefersReducedMotion?: boolean;
  onSelectEmoji: (emoji: string) => void;
  onSendKlipyMedia: (item: KlipyMediaItem) => Promise<void> | void;
  onClose: () => void;
}

const TABS: Array<{ id: PickerTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "recent", label: "Recent", icon: Clock },
  { id: "emojis", label: "Emojis", icon: Smile },
  { id: "gifs", label: "GIFs", icon: Film },
  { id: "stickers", label: "Stickers", icon: Sticker },
  { id: "memes", label: "Memes", icon: ImageIcon },
  { id: "favorites", label: "Favorites", icon: Star },
];

const FILTER_LABELS: Record<ContentFilterLevel, string> = {
  high: "Strict",
  medium: "Moderate",
  low: "Low",
  off: "Off",
};

export default function UnifiedMediaPicker({
  userId,
  initialTab = "emojis",
  isDarkTheme,
  prefersReducedMotion = false,
  onSelectEmoji,
  onSendKlipyMedia,
  onClose,
}: UnifiedMediaPickerProps) {
  const [tab, setTab] = useState<PickerTab>(initialTab);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [contentFilter, setContentFilter] = useState<ContentFilterLevel>(() => loadContentFilter(userId));
  const [showFilterMenu, setShowFilterMenu] = useState(false);

  const [recentEmojis, setRecentEmojis] = useState<string[]>(() => loadRecentEmojis(userId));
  const [recentMedia, setRecentMedia] = useState<KlipyMediaItem[]>(() => loadRecentMedia(userId));
  const [favorites, setFavorites] = useState<KlipyMediaItem[]>(() => loadFavoriteMedia(userId));

  // KLIPY feed state
  const [items, setItems] = useState<KlipyMediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preview before sending
  const [previewItem, setPreviewItem] = useState<KlipyMediaItem | null>(null);
  const [sendingPreview, setSendingPreview] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);

  const isKlipyTab = tab === "gifs" || tab === "stickers" || tab === "memes";

  // Sync tab if parent opens picker on a different tab
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  // Escape closes preview first, then picker
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        if (previewItem) setPreviewItem(null);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewItem, onClose]);

  // Debounce KLIPY search query by 350ms
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedQuery(searchQuery.trim());
    }, 350);
    return () => clearTimeout(t);
  }, [searchQuery]);

  // Focus search input when switching to a KLIPY tab
  useEffect(() => {
    if (isKlipyTab && !previewItem) {
      requestAnimationFrame(() => searchInputRef.current?.focus());
    }
  }, [isKlipyTab, previewItem]);

  const fetchKlipyPage = useCallback(
    async (kind: KlipyTabKind, query: string, targetPage: number, append: boolean) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      if (append) setLoadingMore(true);
      else {
        setLoading(true);
        setError(null);
      }

      try {
        const params = new URLSearchParams({
          kind,
          page: String(targetPage),
          per_page: "24",
          content_filter: contentFilter,
        });
        if (query) params.set("q", query);

        const res = await fetch(`/api/chat/klipy?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data?.error || "Failed to load media");
        }
        const fetched: KlipyMediaItem[] = Array.isArray(data?.items) ? data.items : [];
        setItems((prev) => {
          if (!append) return fetched;
          const seen = new Set(prev.map((p) => `${p.kind}:${p.id}`));
          return [...prev, ...fetched.filter((f) => !seen.has(`${f.kind}:${f.id}`))];
        });
        setPage(targetPage);
        setHasMore(Boolean(data?.hasMore));
      } catch (err) {
        if (err instanceof Error && err.name === "AbortError") return;
        setError(err instanceof Error ? err.message : "Could not load KLIPY content");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [contentFilter]
  );

  // Fetch page 1 whenever KLIPY tab, debounced query, or content filter changes
  useEffect(() => {
    if (!isKlipyTab) return;
    setItems([]);
    setPage(1);
    setHasMore(false);
    fetchKlipyPage(tab as KlipyTabKind, debouncedQuery, 1, false);
    return () => {
      abortRef.current?.abort();
    };
  }, [tab, debouncedQuery, isKlipyTab, fetchKlipyPage]);

  // Infinite scroll sentinel via IntersectionObserver
  useEffect(() => {
    if (!isKlipyTab || !hasMore || loading || loadingMore || previewItem) return;
    const node = sentinelRef.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          fetchKlipyPage(tab as KlipyTabKind, debouncedQuery, page + 1, true);
        }
      },
      { rootMargin: "120px" }
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isKlipyTab, hasMore, loading, loadingMore, page, tab, debouncedQuery, previewItem, fetchKlipyPage]);

  const favKeySet = useMemo(() => new Set(favorites.map((f) => `${f.kind}:${f.id}`)), [favorites]);

  const handleEmojiPick = (emoji: string) => {
    setRecentEmojis(recordRecentEmoji(emoji, userId));
    onSelectEmoji(emoji);
  };

  const handleToggleFav = (item: KlipyMediaItem, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const { list } = toggleFavoriteMedia(item, userId);
    setFavorites(list);
  };

  const handleConfirmSend = async (item: KlipyMediaItem) => {
    if (sendingPreview) return;
    setSendingPreview(true);
    try {
      setRecentMedia(recordRecentMedia(item, userId));
      await onSendKlipyMedia(item);
      setPreviewItem(null);
      onClose();
    } finally {
      setSendingPreview(false);
    }
  };

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      setPreviewItem(null);
      setTab(TABS[(idx + 1) % TABS.length].id);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      setPreviewItem(null);
      setTab(TABS[(idx - 1 + TABS.length) % TABS.length].id);
    }
  };

  const renderMediaGrid = (list: KlipyMediaItem[], isStickerGrid = false) => {
    if (isStickerGrid) {
      return (
        <div className="grid grid-cols-3 gap-2">
          {list.map((item) => {
            const starred = favKeySet.has(`${item.kind}:${item.id}`);
            const src = prefersReducedMotion && item.stillUrl ? item.stillUrl : item.previewUrl;
            return (
              <div
                key={`${item.kind}:${item.id}`}
                className="group relative aspect-square rounded-2xl overflow-hidden border transition hover:scale-[1.03] cursor-pointer flex items-center justify-center p-1.5"
                style={{
                  backgroundColor: "var(--chat-soft)",
                  borderColor: "var(--chat-line)",
                }}
                onClick={() => setPreviewItem(item)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === "Enter" && setPreviewItem(item)}
                aria-label={item.title}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={item.title}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-contain"
                />
                <button
                  type="button"
                  onClick={(e) => handleToggleFav(item, e)}
                  className={`absolute top-1 right-1 w-6 h-6 rounded-full flex items-center justify-center transition cursor-pointer ${
                    starred
                      ? "bg-amber-400 text-slate-950 opacity-100"
                      : "bg-black/55 text-white opacity-0 group-hover:opacity-100"
                  }`}
                  aria-label={starred ? "Remove from favorites" : "Add to favorites"}
                >
                  <Star className={`w-3 h-3 ${starred ? "fill-current" : ""}`} />
                </button>
              </div>
            );
          })}
        </div>
      );
    }

    // Masonry 2-column grid for GIFs & Memes
    return (
      <div className="columns-2 gap-2 space-y-2">
        {list.map((item) => {
          const starred = favKeySet.has(`${item.kind}:${item.id}`);
          const src = prefersReducedMotion && item.stillUrl ? item.stillUrl : item.previewUrl;
          return (
            <div
              key={`${item.kind}:${item.id}`}
              className="group relative break-inside-avoid rounded-2xl overflow-hidden border cursor-pointer transition hover:opacity-95"
              style={{
                backgroundColor: "var(--chat-soft)",
                borderColor: "var(--chat-line)",
              }}
              onClick={() => setPreviewItem(item)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => e.key === "Enter" && setPreviewItem(item)}
              aria-label={item.title}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt={item.title}
                loading="lazy"
                decoding="async"
                className="w-full h-auto block object-cover"
              />
              <button
                type="button"
                onClick={(e) => handleToggleFav(item, e)}
                className={`absolute top-1.5 right-1.5 w-6 h-6 rounded-full flex items-center justify-center transition cursor-pointer ${
                  starred
                    ? "bg-amber-400 text-slate-950 opacity-100"
                    : "bg-black/55 text-white opacity-0 group-hover:opacity-100"
                }`}
                aria-label={starred ? "Remove from favorites" : "Add to favorites"}
              >
                <Star className={`w-3 h-3 ${starred ? "fill-current" : ""}`} />
              </button>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <>
      {/* Mobile dim backdrop */}
      <div
        className="sm:hidden fixed inset-0 z-[90] bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-label="Emoji, GIF, sticker, and meme picker"
        className="chat-picker-reveal fixed inset-x-0 bottom-0 h-[72dvh] rounded-t-3xl z-[95] sm:absolute sm:inset-auto sm:bottom-full sm:left-2.5 sm:mb-2 sm:w-[376px] sm:h-[468px] sm:rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--chat-panel)",
          borderColor: "var(--chat-line)",
          color: "var(--chat-text)",
        }}
      >
        {/* Mobile grab handle */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span className="w-10 h-1 rounded-full opacity-30 bg-current" />
        </div>

        {/* Tab Strip */}
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Media picker tabs"
          className="px-2 pt-2 pb-1.5 border-b flex items-center justify-between gap-1 shrink-0"
          style={{ borderColor: "var(--chat-line)" }}
        >
          <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar flex-1 min-w-0">
            {TABS.map((t, idx) => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  onClick={() => {
                    setPreviewItem(null);
                    setTab(t.id);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-[11px] font-semibold whitespace-nowrap transition cursor-pointer shrink-0"
                  style={{
                    backgroundColor: active ? "var(--chat-accent)" : "transparent",
                    color: active ? "var(--chat-on-accent)" : "var(--chat-muted)",
                  }}
                  title={t.label}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className={active ? "inline" : "hidden sm:inline"}>{t.label}</span>
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 shrink-0 cursor-pointer"
            style={{ color: "var(--chat-muted)" }}
            aria-label="Close picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sticky Search Bar for KLIPY Tabs */}
        {isKlipyTab && !previewItem && (
          <div
            className="px-3 py-2 border-b flex items-center gap-2 shrink-0 relative"
            style={{ borderColor: "var(--chat-line)" }}
          >
            <div
              className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-full border focus-within:ring-2 focus-within:ring-[var(--chat-accent,#8B7CFF)]/40"
              style={{
                backgroundColor: "var(--chat-soft)",
                borderColor: "var(--chat-line)",
              }}
            >
              <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--chat-muted)" }} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search KLIPY"
                className="flex-1 min-w-0 text-xs bg-transparent border-0 outline-none focus:outline-none focus:ring-0"
                style={{ color: "var(--chat-text)" }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="p-0.5 rounded-full hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                  aria-label="Clear search"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            {/* Content Filter Toggle */}
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setShowFilterMenu((v) => !v)}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-full border text-[10px] font-semibold cursor-pointer hover:opacity-85"
                style={{
                  backgroundColor: "var(--chat-soft)",
                  borderColor: "var(--chat-line)",
                  color: "var(--chat-muted)",
                }}
                title={`Content filter: ${FILTER_LABELS[contentFilter]}`}
                aria-label="Content filter"
              >
                <Shield className="w-3 h-3" />
                <span className="hidden sm:inline">{FILTER_LABELS[contentFilter]}</span>
              </button>
              {showFilterMenu && (
                <div
                  className="absolute right-0 top-full mt-1 w-32 rounded-2xl border shadow-xl p-1 z-40 text-[11px]"
                  style={{
                    backgroundColor: "var(--chat-panel)",
                    borderColor: "var(--chat-line)",
                  }}
                >
                  {(["high", "medium", "low", "off"] as ContentFilterLevel[]).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setContentFilter(lvl);
                        saveContentFilter(lvl, userId);
                        setShowFilterMenu(false);
                      }}
                      className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer flex items-center justify-between"
                      style={{
                        color: contentFilter === lvl ? "var(--chat-accent)" : "var(--chat-text)",
                        fontWeight: contentFilter === lvl ? 700 : 500,
                      }}
                    >
                      <span>{FILTER_LABELS[lvl]}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Main Body */}
        <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
          {previewItem ? (
            /* Inline Preview Before Sending */
            <div className="flex-1 flex flex-col p-3 gap-3 overflow-y-auto">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer hover:opacity-80"
                  style={{ color: "var(--chat-muted)" }}
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => handleToggleFav(previewItem, e)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[11px] font-semibold cursor-pointer"
                  style={{
                    borderColor: "var(--chat-line)",
                    color: favKeySet.has(`${previewItem.kind}:${previewItem.id}`)
                      ? "#f59e0b"
                      : "var(--chat-muted)",
                  }}
                >
                  <Star
                    className={`w-3.5 h-3.5 ${
                      favKeySet.has(`${previewItem.kind}:${previewItem.id}`) ? "fill-current" : ""
                    }`}
                  />
                  <span>
                    {favKeySet.has(`${previewItem.kind}:${previewItem.id}`) ? "Favorited" : "Favorite"}
                  </span>
                </button>
              </div>

              <div
                className="flex-1 rounded-2xl border flex items-center justify-center p-3 overflow-hidden min-h-[180px]"
                style={{
                  backgroundColor: "var(--chat-soft)",
                  borderColor: "var(--chat-line)",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={previewItem.fullUrl}
                  alt={previewItem.title}
                  className="max-w-full max-h-[240px] object-contain rounded-xl"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium truncate opacity-80">{previewItem.title}</p>
                <button
                  type="button"
                  disabled={sendingPreview}
                  onClick={() => handleConfirmSend(previewItem)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-bold cursor-pointer disabled:opacity-50 shrink-0 shadow-xs transition hover:opacity-90"
                  style={{
                    backgroundColor: "var(--chat-accent)",
                    color: "var(--chat-on-accent)",
                  }}
                >
                  {sendingPreview ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                  <span>Send</span>
                </button>
              </div>
            </div>
          ) : tab === "emojis" ? (
            <div className="flex-1 min-h-0 w-full [&_.EmojiPickerReact]:!border-0 [&_.EmojiPickerReact]:!bg-transparent [&_.EmojiPickerReact]:!rounded-none">
              <EmojiPicker
                onEmojiClick={(emojiData) => handleEmojiPick(emojiData.emoji)}
                theme={isDarkTheme ? Theme.DARK : Theme.LIGHT}
                emojiStyle={EmojiStyle.NATIVE}
                skinTonePickerLocation={SkinTonePickerLocation.SEARCH}
                lazyLoadEmojis={true}
                searchPlaceHolder="Search emojis..."
                width="100%"
                height="100%"
                previewConfig={{ showPreview: false }}
              />
            </div>
          ) : tab === "recent" ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-4">
              {recentEmojis.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--chat-muted)" }}>
                    Recent Emojis
                  </p>
                  <div className="grid grid-cols-8 gap-1">
                    {recentEmojis.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => handleEmojiPick(em)}
                        className="w-9 h-9 rounded-xl hover:bg-black/10 dark:hover:bg-white/10 text-xl flex items-center justify-center cursor-pointer transition hover:scale-110"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {recentMedia.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: "var(--chat-muted)" }}>
                    Recent GIFs, Stickers &amp; Memes
                  </p>
                  {renderMediaGrid(recentMedia, false)}
                </div>
              )}

              {recentEmojis.length === 0 && recentMedia.length === 0 && (
                <div className="py-16 text-center space-y-1.5" style={{ color: "var(--chat-muted)" }}>
                  <Clock className="w-6 h-6 mx-auto opacity-45" />
                  <p className="text-xs font-semibold">Nothing here yet</p>
                  <p className="text-[11px] opacity-75">Emojis, GIFs, stickers, and memes you send appear here.</p>
                </div>
              )}
            </div>
          ) : tab === "favorites" ? (
            <div className="flex-1 overflow-y-auto p-3">
              {favorites.length === 0 ? (
                <div className="py-16 text-center space-y-1.5" style={{ color: "var(--chat-muted)" }}>
                  <Star className="w-6 h-6 mx-auto opacity-45" />
                  <p className="text-xs font-semibold">No favorites saved</p>
                  <p className="text-[11px] opacity-75">Click the star icon on any GIF, sticker, or meme to save it here.</p>
                </div>
              ) : (
                renderMediaGrid(favorites, false)
              )}
            </div>
          ) : (
            /* KLIPY GIFs / Stickers / Memes Feed */
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {error ? (
                <div className="py-12 text-center space-y-2 text-xs">
                  <p className="text-rose-500 font-medium">{error}</p>
                  <button
                    type="button"
                    onClick={() => fetchKlipyPage(tab as KlipyTabKind, debouncedQuery, 1, false)}
                    className="px-3.5 py-1.5 rounded-full font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--chat-accent)",
                      color: "var(--chat-on-accent)",
                    }}
                  >
                    Retry
                  </button>
                </div>
              ) : loading ? (
                <div className={tab === "stickers" ? "grid grid-cols-3 gap-2" : "grid grid-cols-2 gap-2"}>
                  {Array.from({ length: tab === "stickers" ? 9 : 8 }).map((_, i) => (
                    <div
                      key={i}
                      className={`rounded-2xl animate-pulse ${tab === "stickers" ? "aspect-square" : i % 2 === 0 ? "h-28" : "h-36"}`}
                      style={{ backgroundColor: "var(--chat-soft)" }}
                    />
                  ))}
                </div>
              ) : items.length === 0 ? (
                <div className="py-16 text-center space-y-1 text-xs" style={{ color: "var(--chat-muted)" }}>
                  <p className="font-semibold">No results found</p>
                  <p className="text-[11px] opacity-75">Try another search term or adjust your content filter.</p>
                </div>
              ) : (
                <>
                  {renderMediaGrid(items, tab === "stickers")}
                  {loadingMore && (
                    <div className="py-3 flex items-center justify-center gap-1.5 text-[11px]" style={{ color: "var(--chat-muted)" }}>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Loading more...</span>
                    </div>
                  )}
                  <div ref={sentinelRef} className="h-3" />
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer: Privacy notice & required KLIPY attribution */}
        {isKlipyTab && (
          <div
            className="px-3 py-1.5 border-t flex items-center justify-between text-[10px] shrink-0"
            style={{
              borderColor: "var(--chat-line)",
              color: "var(--chat-muted)",
              backgroundColor: "var(--chat-panel)",
            }}
          >
            <span className="truncate opacity-80">Only your search query is sent externally.</span>
            <a
              href="https://klipy.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold tracking-tight shrink-0 ml-2 hover:opacity-80"
              style={{ color: "var(--chat-text)" }}
            >
              Powered by KLIPY
            </a>
          </div>
        )}
      </div>
    </>
  );
}
