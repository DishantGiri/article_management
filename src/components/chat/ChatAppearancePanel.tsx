"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
  X,
  AlertTriangle,
  Undo2,
  Sparkles,
  ImagePlus,
  Trash2,
  RefreshCw,
  Info,
  ShieldCheck,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useChat } from "@/context/ChatContext";
import {
  ANIMATED_WALLPAPERS,
  CHAT_APPEARANCE_DEFAULTS,
  CHAT_FONTS,
  CHAT_FONT_FAMILIES,
  CHAT_MODES,
  CHAT_STATIC_WALLPAPERS,
  CHAT_THEME_NAMES,
  CHAT_THEME_PALETTES,
  cleanChatAppearance,
  contrastRatio,
  getChatThemeStyleVars,
  getChatWallpaperDataUrl,
  isAnimatedWallpaperId,
  isValidHex,
  type ChatAppearanceConfig,
  type ChatCustomColors,
  type ChatThemeMode,
} from "@/lib/chat/theme";
import ChatWallpaperLayer, { loadPrivateWallpaperPhotoUrl } from "./ChatWallpaperLayer";
import WallpaperPhotoCropper from "./WallpaperPhotoCropper";
import LinkedDevicesPanel from "./LinkedDevicesPanel";
import ConfirmDialog from "@/components/ConfirmDialog";

interface ChatAppearancePanelProps {
  conversationId: string | null;
  conversationTitle?: string;
  compact?: boolean;
  embedded?: boolean;
  onClose?: () => void;
}

function configsEqual(a: ChatAppearanceConfig, b: ChatAppearanceConfig): boolean {
  return JSON.stringify(cleanChatAppearance(a)) === JSON.stringify(cleanChatAppearance(b));
}

function cloneConfig(c: ChatAppearanceConfig): ChatAppearanceConfig {
  return {
    ...c,
    light: { ...c.light },
    dark: { ...c.dark },
  };
}

function PrivatePhotoThumb({
  photoId,
  selected,
  onSelect,
  onReplace,
  onDelete,
}: {
  photoId: string;
  selected: boolean;
  onSelect: () => void;
  onReplace: () => void;
  onDelete: () => void;
}) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadPrivateWallpaperPhotoUrl(photoId, true).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [photoId]);

  return (
    <div className="group relative flex flex-col gap-1">
      <button
        type="button"
        onClick={onSelect}
        className={`relative w-full aspect-[4/3] rounded-2xl border-2 overflow-hidden bg-slate-200 dark:bg-[#1C222B] cursor-pointer transition ${selected
            ? "border-[#8B7CFF] ring-2 ring-[#8B7CFF]/30"
            : "border-slate-200 dark:border-[#2A313B] hover:border-slate-400"
          }`}
        aria-pressed={selected}
        aria-label="Select private background photo"
      >
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt="Private wallpaper"
            loading="lazy"
            className="w-full h-full object-cover"
          />
        )}
        {selected && (
          <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#8B7CFF] text-white flex items-center justify-center shadow">
            <Check className="w-3 h-3" />
          </span>
        )}
      </button>
      <div className="flex items-center justify-between px-0.5 text-[10px]">
        <button
          type="button"
          onClick={onReplace}
          className="inline-flex items-center gap-0.5 text-slate-500 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7] cursor-pointer"
          title="Replace photo"
        >
          <RefreshCw className="w-2.5 h-2.5" />
          <span>Replace</span>
        </button>
        <button
          type="button"
          onClick={onDelete}
          className="inline-flex items-center gap-0.5 text-rose-500 hover:text-rose-600 cursor-pointer"
          title="Remove photo"
          aria-label="Remove private photo"
        >
          <Trash2 className="w-2.5 h-2.5" />
        </button>
      </div>
    </div>
  );
}

function ColorSwatchRow({
  label,
  value,
  fallbackHex,
  onChange,
  onClear,
}: {
  label: string;
  value?: string;
  fallbackHex: string;
  onChange: (hex: string) => void;
  onClear: () => void;
}) {
  const displayHex = value && isValidHex(value) ? value : fallbackHex;
  const [text, setText] = useState(displayHex);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    setText(displayHex);
    setInvalid(false);
  }, [displayHex]);

  return (
    <div className="flex items-center justify-between gap-2 py-1.5">
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-700 dark:text-[#F3F5F7] truncate">{label}</p>
        {value && (
          <button
            type="button"
            onClick={onClear}
            className="text-[10px] text-[#8B7CFF] hover:underline cursor-pointer"
          >
            Reset to theme
          </button>
        )}
      </div>
      <div className="flex items-center gap-1.5 shrink-0">
        <label
          className="relative w-8 h-8 rounded-full border border-slate-300 dark:border-[#2A313B] overflow-hidden cursor-pointer shadow-xs shrink-0"
          style={{ backgroundColor: displayHex }}
          title={`Pick ${label.toLowerCase()} color`}
        >
          <input
            type="color"
            value={displayHex}
            onChange={(e) => {
              const v = e.target.value.toLowerCase();
              setText(v);
              setInvalid(false);
              onChange(v);
            }}
            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
            aria-label={`${label} color picker`}
          />
        </label>
        <input
          type="text"
          value={text}
          maxLength={7}
          onChange={(e) => {
            const raw = e.target.value.trim();
            setText(raw);
            if (!raw) {
              setInvalid(false);
            } else if (isValidHex(raw)) {
              setInvalid(false);
              onChange(raw.toLowerCase());
            } else {
              setInvalid(true);
            }
          }}
          onBlur={() => {
            if (!isValidHex(text)) {
              setText(displayHex);
              setInvalid(false);
            }
          }}
          placeholder="#rrggbb"
          aria-label={`${label} hex color`}
          className={`w-[78px] px-2 py-1 rounded-lg text-[11px] font-mono bg-slate-50 dark:bg-[#101318] border ${invalid
              ? "border-rose-500 text-rose-500"
              : "border-slate-200 dark:border-[#2A313B] text-slate-800 dark:text-[#F3F5F7]"
            } focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/50`}
        />
      </div>
    </div>
  );
}

export default function ChatAppearancePanel({
  conversationId,
  conversationTitle,
  compact = false,
  embedded = false,
  onClose,
}: ChatAppearancePanelProps) {
  const {
    defaultAppearance,
    appearanceOverrides,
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
    setPreviewAppearance,
    saveAppearance,
    resetAppearanceOverride,
  } = useChat();

  const initialScope: "default" | "conversation" = conversationId ? "conversation" : "default";
  const [scope, setScope] = useState<"default" | "conversation">(initialScope);
  const [wallTab, setWallTab] = useState<"builtin" | "photos">("builtin");
  const [removeOverrideOnSave, setRemoveOverrideOnSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [panelTab, setPanelTab] = useState<"appearance" | "devices">("appearance");
  const [confirmState, setConfirmState] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    variant: "danger" | "warning";
    onConfirm: () => void;
  } | null>(null);
  const [showCustomColors, setShowCustomColors] = useState(false);
  const [cropFile, setCropFile] = useState<File | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const replacePhotoIdRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const hasSavedOverride = Boolean(conversationId && appearanceOverrides[conversationId]);

  const savedForScope = useMemo(() => {
    if (scope === "conversation" && conversationId && appearanceOverrides[conversationId]) {
      return cloneConfig(appearanceOverrides[conversationId]);
    }
    return cloneConfig(defaultAppearance);
  }, [scope, conversationId, appearanceOverrides, defaultAppearance]);

  const [draft, setDraft] = useState<ChatAppearanceConfig>(savedForScope);

  useEffect(() => {
    setDraft(cloneConfig(savedForScope));
    setRemoveOverrideOnSave(false);
    if (savedForScope.wall === "photo") {
      setWallTab("photos");
    }
  }, [scope, conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Push live preview into ChatContext only when inside chat drawer/sheet
  useEffect(() => {
    if (embedded) return;
    setPreviewAppearance({
      scope,
      conversationId: scope === "conversation" ? conversationId : null,
      config: removeOverrideOnSave ? defaultAppearance : draft,
    });
  }, [draft, scope, conversationId, removeOverrideOnSave, defaultAppearance, setPreviewAppearance, embedded]);

  useEffect(() => {
    if (embedded) return;
    return () => {
      setPreviewAppearance(null);
    };
  }, [setPreviewAppearance, embedded]);

  const isDirty = useMemo(() => {
    if (removeOverrideOnSave) return hasSavedOverride;
    return !configsEqual(draft, savedForScope);
  }, [draft, savedForScope, removeOverrideOnSave, hasSavedOverride]);

  const effectivePreviewConfig = removeOverrideOnSave ? defaultAppearance : draft;
  const { style: previewVars, resolved: previewResolved } = useMemo(
    () => getChatThemeStyleVars(effectivePreviewConfig, systemDark),
    [effectivePreviewConfig, systemDark]
  );

  const activeColorKey: "light" | "dark" = previewResolved.dark ? "dark" : "light";
  const currentOverrides = draft[activeColorKey] || {};

  const outContrast = contrastRatio(previewResolved.outgoing, previewResolved.vars["--chat-on-out"]);
  const inContrast = contrastRatio(previewResolved.incoming, previewResolved.vars["--chat-on-in"]);
  const lowContrast = outContrast < 4.5 || inContrast < 4.5;

  const masterMotionChecked =
    animateWallpapers === null ? !prefersReducedMotion : animateWallpapers;

  const updateDraft = (patch: Partial<ChatAppearanceConfig>) => {
    setRemoveOverrideOnSave(false);
    setDraft((prev) => cleanChatAppearance({ ...prev, ...patch }));
  };

  const updateCustomColor = (field: keyof ChatCustomColors, hex: string | undefined) => {
    setRemoveOverrideOnSave(false);
    setDraft((prev) => {
      const nextPalette: ChatCustomColors = { ...prev[activeColorKey] };
      if (hex) {
        nextPalette[field] = hex;
      } else {
        delete nextPalette[field];
      }
      return cleanChatAppearance({
        ...prev,
        [activeColorKey]: nextPalette,
      });
    });
  };

  const discardAndClose = () => {
    setDraft(cloneConfig(savedForScope));
    setRemoveOverrideOnSave(false);
    setPreviewAppearance(null);
    onClose?.();
  };

  const handleCancel = () => {
    if (isDirty) {
      setConfirmState({
        title: "Discard Unsaved Changes",
        message: "Discard unsaved chat appearance changes?",
        confirmLabel: "Discard",
        variant: "warning",
        onConfirm: () => {
          setConfirmState(null);
          discardAndClose();
        },
      });
      return;
    }
    discardAndClose();
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (scope === "conversation" && conversationId && removeOverrideOnSave) {
        const ok = await resetAppearanceOverride(conversationId);
        if (ok) {
          toast.success("Chat now uses your default appearance");
          onClose?.();
        }
        return;
      }
      const ok = await saveAppearance(scope, scope === "conversation" ? conversationId : null, draft);
      if (ok) {
        toast.success(
          scope === "conversation"
            ? "Appearance saved for this chat"
            : "Default chat appearance saved"
        );
        onClose?.();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleStageResetDefaults = () => {
    setScope("default");
    setRemoveOverrideOnSave(false);
    setDraft(cloneConfig(CHAT_APPEARANCE_DEFAULTS));
  };

  const handleStageUseDefault = () => {
    if (!conversationId) return;
    setRemoveOverrideOnSave(true);
    setDraft(cloneConfig(defaultAppearance));
  };

  const handleFileChosen = (file?: File | null) => {
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Only static JPEG, PNG, and WebP images are allowed.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Image must be 8 MiB or smaller.");
      return;
    }
    setCropFile(file);
  };

  const isAnimatedSelected = isAnimatedWallpaperId(draft.wall);
  const gridColsClass = compact ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3";

  return (
    <div
      className={`${embedded
          ? "rounded-2xl border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#15191F]"
          : "h-full flex flex-col bg-white dark:bg-[#101318] border-l border-slate-200 dark:border-[#2A313B]"
        } text-slate-900 dark:text-[#F3F5F7] overflow-hidden`}
      role={embedded ? undefined : "dialog"}
      aria-label="Chat appearance"
    >
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#101318]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#8B7CFF]/15 text-[#8B7CFF] flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-tight truncate">
              {panelTab === "devices" ? "Linked devices & backup" : "Chat appearance"}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8] truncate">
              {panelTab === "devices"
                ? "Manage authorized browsers and encrypted recovery keys."
                : scope === "conversation"
                  ? "Shared with everyone in this chat."
                  : "Only you can see your default theme."}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={handleCancel}
            className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer transition"
            aria-label="Close chat appearance"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Section switcher: Appearance / Linked Devices */}
      <div className="px-4 pt-2.5 pb-1 shrink-0">
        <div className="grid grid-cols-2 p-1 rounded-full bg-slate-100 dark:bg-[#1C222B] border border-slate-200/80 dark:border-[#2A313B]">
          <button
            type="button"
            onClick={() => setPanelTab("appearance")}
            className={`py-1.5 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${panelTab === "appearance"
                ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
              }`}
          >
            <Palette className="w-3.5 h-3.5" />
            <span>Appearance</span>
          </button>
          <button
            type="button"
            onClick={() => setPanelTab("devices")}
            className={`py-1.5 px-3 rounded-full text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${panelTab === "devices"
                ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
              }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Linked Devices</span>
          </button>
        </div>
      </div>

      {panelTab === "devices" ? (
        <div className="flex-1 overflow-y-auto px-4 py-3">
          <LinkedDevicesPanel />
        </div>
      ) : (
        <>

          {/* All chats / This chat segmented switch */}
          {conversationId && (
            <div className="px-4 pt-3 pb-1.5 shrink-0">
              <div
                className="grid grid-cols-2 p-1 rounded-full bg-slate-100 dark:bg-[#1C222B] border border-slate-200/80 dark:border-[#2A313B]"
                role="tablist"
                aria-label="Appearance scope"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === "default"}
                  onClick={() => setScope("default")}
                  className={`py-1.5 px-3 rounded-full text-xs font-semibold transition cursor-pointer ${scope === "default"
                      ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                      : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
                    }`}
                >
                  All chats
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={scope === "conversation"}
                  onClick={() => setScope("conversation")}
                  className={`py-1.5 px-3 rounded-full text-xs font-semibold transition cursor-pointer truncate ${scope === "conversation"
                      ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                      : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
                    }`}
                >
                  This chat{hasSavedOverride ? " •" : ""}
                </button>
              </div>
              {scope === "conversation" && conversationTitle && (
                <p className="mt-1 text-[10px] text-slate-500 dark:text-[#77818E] text-center truncate">
                  Customizing only <span className="font-semibold">{conversationTitle}</span>
                  {removeOverrideOnSave ? " (will revert to default on save)" : ""}
                </p>
              )}
            </div>
          )}

          {/* Pinned Live Preview (uses memoized ChatWallpaperLayer - animates only this active preview!) */}
          <div className="px-4 py-2 shrink-0">
            <div
              className="chat-root rounded-2xl overflow-hidden border border-slate-200 dark:border-[#2A313B] shadow-xs"
              data-chat-mode={previewResolved.dark ? "dark" : "light"}
              style={previewVars}
            >
              <div className={`relative overflow-hidden px-3 ${compact ? "py-3" : "py-4"} space-y-2`}>
                <ChatWallpaperLayer
                  wall={effectivePreviewConfig.wall}
                  theme={effectivePreviewConfig.theme}
                  bg={previewResolved.bg}
                  dark={previewResolved.dark}
                  intensity={effectivePreviewConfig.intensity}
                  dim={effectivePreviewConfig.dim}
                  brightness={effectivePreviewConfig.brightness}
                  photoId={effectivePreviewConfig.photoId}
                  focalX={effectivePreviewConfig.focalX}
                  focalY={effectivePreviewConfig.focalY}
                  allowMotion={effectiveAllowMotion}
                  isVisible={true}
                />
                <div className="relative z-10 flex flex-col items-start">
                  <div className="chat-message max-w-[85%] text-[12px]">
                    Can you review the updated article?
                  </div>
                </div>
                <div className="relative z-10 flex flex-col items-end">
                  <div className="chat-message outgoing max-w-[85%] text-[12px]">
                    On it! Looks crisp &amp; readable.
                  </div>
                </div>
              </div>
            </div>
            {lowContrast && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-amber-600 dark:text-[#F4B740]">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>
                  Low text contrast detected (in {inContrast.toFixed(1)}:1, out {outContrast.toFixed(1)}:1).
                </span>
              </div>
            )}
          </div>

          {/* Scrollable Controls */}
          <div className={`${embedded ? "p-4" : "flex-1 overflow-y-auto px-4 py-2"} space-y-5`}>
            {/* Animate Wallpapers Master Switch */}
            <section className="p-3 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#8B7CFF]" />
                    Animate wallpapers
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-[#A3ACB8]">
                    Master switch across all chats (only affects your view)
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={masterMotionChecked && !prefersReducedMotion && !dataSaverEnabled}
                  aria-label="Animate wallpapers"
                  onClick={() => saveAnimateWallpapers(!masterMotionChecked)}
                  className={`relative w-11 h-6 rounded-full transition-colors cursor-pointer shrink-0 ${masterMotionChecked && !prefersReducedMotion && !dataSaverEnabled
                      ? "bg-[#8B7CFF]"
                      : "bg-slate-300 dark:bg-[#2A313B]"
                    }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${masterMotionChecked && !prefersReducedMotion && !dataSaverEnabled
                        ? "translate-x-[22px]"
                        : "translate-x-[2px]"
                      }`}
                  />
                </button>
              </div>
              {(prefersReducedMotion || dataSaverEnabled) && (
                <p className="text-[10px] text-amber-600 dark:text-[#F4B740] flex items-center gap-1 pt-0.5">
                  <Info className="w-3 h-3 shrink-0" />
                  <span>
                    {prefersReducedMotion
                      ? "Your device's reduced motion setting has paused wallpaper animations."
                      : "Data Saver mode is enabled, so still wallpapers are shown."}
                  </span>
                </p>
              )}
            </section>

            {/* Wallpaper Picker (Built-in / My photos) */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
                  Wallpaper
                </h4>
                <div className="inline-flex p-0.5 rounded-full bg-slate-100 dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B]">
                  <button
                    type="button"
                    onClick={() => setWallTab("builtin")}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${wallTab === "builtin"
                        ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                        : "text-slate-500 dark:text-[#A3ACB8]"
                      }`}
                  >
                    Built-in
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setWallTab("photos");
                      refreshChatPhotos();
                    }}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition cursor-pointer ${wallTab === "photos"
                        ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                        : "text-slate-500 dark:text-[#A3ACB8]"
                      }`}
                  >
                    My photos {chatPhotos.length > 0 ? `(${chatPhotos.length})` : ""}
                  </button>
                </div>
              </div>

              {wallTab === "builtin" ? (
                <div className="space-y-4">
                  {/* 12 Animated SVG Wallpapers (still thumbnails, lazy-loaded!) */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-semibold text-slate-500 dark:text-[#77818E] flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-[#8B7CFF]" />
                      Animated scenes (12) - only the active wallpaper animates
                    </p>
                    <div className={`grid ${gridColsClass} gap-2`}>
                      {ANIMATED_WALLPAPERS.map((entry) => {
                        const active = draft.wall === entry.id;
                        return (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={() =>
                              updateDraft({
                                wall: entry.id,
                                photoId: null,
                                theme: entry.colorTheme,
                                mode: entry.theme === "dark" ? "Dark" : "Light",
                                light: {},
                                dark: {},
                              })
                            }
                            className="flex flex-col gap-1 text-left cursor-pointer group focus:outline-none"
                            aria-pressed={active}
                            title={`${entry.description} (matches ${entry.colorTheme} colors)`}
                          >
                            <div
                              className={`relative w-full aspect-[4/3] rounded-2xl border-2 overflow-hidden transition bg-slate-200 dark:bg-[#1C222B] ${active
                                  ? "shadow-sm"
                                  : "border-slate-200 dark:border-[#2A313B] group-hover:border-slate-400"
                                }`}
                              style={
                                active
                                  ? { borderColor: previewResolved.accent, boxShadow: `0 0 0 2px ${previewResolved.accent}44` }
                                  : undefined
                              }
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={entry.stillUrl}
                                alt={entry.title}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover"
                              />
                              <span
                                className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-full bg-black/55 text-white text-[9px] font-semibold inline-flex items-center gap-0.5"
                                title="Supports gentle SVG motion"
                              >
                                <Sparkles className="w-2.5 h-2.5" />
                              </span>
                              {active && (
                                <span
                                  className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full flex items-center justify-center shadow"
                                  style={{ backgroundColor: previewResolved.accent, color: previewResolved.vars["--chat-on-accent"] || "#FFFFFF" }}
                                >
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-[10px] font-semibold truncate px-0.5 ${active ? "" : "text-slate-700 dark:text-[#A3ACB8]"
                                }`}
                              style={active ? { color: previewResolved.accent } : undefined}
                            >
                              {entry.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Original Static/Procedural Themes */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-semibold text-slate-500 dark:text-[#77818E]">
                      Classic static
                    </p>
                    <div className={`grid ${gridColsClass} gap-2`}>
                      {CHAT_STATIC_WALLPAPERS.map((wall) => {
                        const active = draft.wall === wall;
                        const thumbUrl =
                          wall === "Plain"
                            ? "none"
                            : getChatWallpaperDataUrl({ ...draft, wall }, systemDark);
                        return (
                          <button
                            key={wall}
                            type="button"
                            onClick={() => updateDraft({ wall, photoId: null })}
                            className="flex flex-col gap-1 text-left cursor-pointer group focus:outline-none"
                            aria-pressed={active}
                          >
                            <div
                              className={`relative w-full aspect-[4/3] rounded-2xl border-2 overflow-hidden transition ${active
                                  ? "border-[#8B7CFF] ring-2 ring-[#8B7CFF]/30"
                                  : "border-slate-200 dark:border-[#2A313B] group-hover:border-slate-400"
                                }`}
                              style={{
                                backgroundColor: previewResolved.bg,
                                backgroundImage: thumbUrl,
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                              }}
                            >
                              {active && (
                                <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#8B7CFF] text-white flex items-center justify-center shadow">
                                  <Check className="w-3 h-3" />
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-[10px] font-semibold truncate px-0.5 ${active ? "text-[#8B7CFF]" : "text-slate-700 dark:text-[#A3ACB8]"
                                }`}
                            >
                              {wall}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = "";
                      handleFileChosen(file);
                    }}
                  />

                  {cropFile ? (
                    <WallpaperPhotoCropper
                      initialFile={cropFile}
                      onCancel={() => {
                        replacePhotoIdRef.current = null;
                        setCropFile(null);
                      }}
                      onUploaded={async (photo, fx, fy) => {
                        const replaceId = replacePhotoIdRef.current;
                        replacePhotoIdRef.current = null;
                        setCropFile(null);
                        await refreshChatPhotos();
                        updateDraft({ wall: "photo", photoId: photo.id, focalX: fx, focalY: fy });
                        if (replaceId && replaceId !== photo.id) {
                          await deleteChatPhoto(replaceId);
                        }
                      }}
                    />
                  ) : (
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(true);
                      }}
                      onDragLeave={() => setIsDraggingFile(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDraggingFile(false);
                        handleFileChosen(e.dataTransfer.files?.[0]);
                      }}
                      className={`grid ${gridColsClass} gap-2`}
                    >
                      {/* Upload image tile */}
                      <button
                        type="button"
                        onClick={() => {
                          replacePhotoIdRef.current = null;
                          fileInputRef.current?.click();
                        }}
                        className={`aspect-[4/3] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center gap-1 p-2 text-center transition cursor-pointer ${isDraggingFile
                            ? "border-[#8B7CFF] bg-[#8B7CFF]/10 text-[#8B7CFF]"
                            : "border-slate-300 dark:border-[#2A313B] hover:border-[#8B7CFF]/60 text-slate-500 dark:text-[#A3ACB8] bg-slate-50 dark:bg-[#15191F]"
                          }`}
                      >
                        <ImagePlus className="w-5 h-5" />
                        <span className="text-[10px] font-bold">Upload image</span>
                        <span className="text-[9px] opacity-75">JPG · PNG · WebP</span>
                      </button>

                      {chatPhotos.map((ph) => (
                        <PrivatePhotoThumb
                          key={ph.id}
                          photoId={ph.id}
                          selected={draft.wall === "photo" && draft.photoId === ph.id}
                          onSelect={() => updateDraft({ wall: "photo", photoId: ph.id })}
                          onReplace={() => {
                            replacePhotoIdRef.current = ph.id;
                            fileInputRef.current?.click();
                          }}
                          onDelete={() => {
                            setConfirmState({
                              title: "Remove Private Photo",
                              message: "Remove this private background photo?",
                              confirmLabel: "Remove",
                              variant: "danger",
                              onConfirm: async () => {
                                setConfirmState(null);
                                const ok = await deleteChatPhoto(ph.id);
                                if (ok && draft.photoId === ph.id) {
                                  updateDraft({ wall: "Plain", photoId: null });
                                }
                              },
                            });
                          }}
                        />
                      ))}
                    </div>
                  )}

                  {loadingChatPhotos && chatPhotos.length === 0 && (
                    <p className="text-[11px] text-slate-400 text-center py-2">Loading your photos...</p>
                  )}
                  <p className="text-[10px] text-slate-500 dark:text-[#77818E]">
                    Photos are stored privately for your account only (max 8 MiB, 20 MP, static JPEG/PNG/WebP).
                    They are never shared in group chats.
                  </p>
                </div>
              )}

              {/* Intensity / Brightness / Dimming Sliders */}
              <div className="space-y-3 pt-1">
                {draft.wall !== "Plain" && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="chat-wall-intensity" className="text-slate-600 dark:text-[#A3ACB8]">
                        Wallpaper intensity
                      </label>
                      <span className="font-mono text-[11px] font-semibold">{draft.intensity}%</span>
                    </div>
                    <input
                      id="chat-wall-intensity"
                      type="range"
                      min={0}
                      max={100}
                      value={draft.intensity}
                      onChange={(e) => updateDraft({ intensity: Number(e.target.value) })}
                      style={{ accentColor: previewResolved.accent }}
                      className="w-full cursor-pointer"
                    />
                  </div>
                )}

                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="chat-wall-dim" className="text-slate-600 dark:text-[#A3ACB8]">
                      Background dimming
                    </label>
                    <span className="font-mono text-[11px] font-semibold">{draft.dim}%</span>
                  </div>
                  <input
                    id="chat-wall-dim"
                    type="range"
                    min={0}
                    max={80}
                    value={draft.dim}
                    onChange={(e) => updateDraft({ dim: Number(e.target.value) })}
                    style={{ accentColor: previewResolved.accent }}
                    className="w-full cursor-pointer"
                  />
                </div>

                {draft.wall !== "Plain" && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="chat-wall-brightness" className="text-slate-600 dark:text-[#A3ACB8]">
                        Background brightness
                      </label>
                      <span className="font-mono text-[11px] font-semibold">{draft.brightness}%</span>
                    </div>
                    <input
                      id="chat-wall-brightness"
                      type="range"
                      min={50}
                      max={130}
                      value={draft.brightness}
                      onChange={(e) => updateDraft({ brightness: Number(e.target.value) })}
                      style={{ accentColor: previewResolved.accent }}
                      className="w-full cursor-pointer"
                    />
                  </div>
                )}

                {isAnimatedSelected && !effectiveAllowMotion && (
                  <p className="text-[10px] text-slate-500 dark:text-[#77818E]">
                    Showing matching still version while animation is paused.
                  </p>
                )}
              </div>
            </section>

            {/* Mode */}
            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
                Mode
              </h4>
              <div className="grid grid-cols-3 gap-1.5">
                {CHAT_MODES.map((m: ChatThemeMode) => {
                  const Icon = m === "Light" ? Sun : m === "Dark" ? Moon : Monitor;
                  const active = draft.mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => updateDraft({ mode: m })}
                      style={
                        active
                          ? {
                            borderColor: previewResolved.accent,
                            backgroundColor: `${previewResolved.accent}20`,
                          }
                          : undefined
                      }
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${active
                          ? "text-slate-900 dark:text-[#F3F5F7]"
                          : "bg-slate-50 dark:bg-[#15191F] border-slate-200 dark:border-[#2A313B] text-slate-600 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]"
                        }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span>{m}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Color Theme Swatches */}
            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
                Color theme
              </h4>
              <div className="grid grid-cols-3 gap-2">
                {CHAT_THEME_NAMES.map((name) => {
                  const [main, sky, , , darkBg, light] = CHAT_THEME_PALETTES[name];
                  const active = draft.theme === name;
                  return (
                    <button
                      key={name}
                      type="button"
                      onClick={() => updateDraft({ theme: name, light: {}, dark: {} })}
                      style={
                        active
                          ? {
                            borderColor: previewResolved.dark ? light : main,
                            backgroundColor: `${previewResolved.dark ? light : main}22`,
                          }
                          : undefined
                      }
                      className={`flex items-center gap-2 p-2 rounded-xl border text-left transition cursor-pointer focus:outline-none ${active
                          ? ""
                          : "border-slate-200 dark:border-[#2A313B] bg-slate-50 dark:bg-[#15191F] hover:bg-slate-100 dark:hover:bg-[#1C222B]"
                        }`}
                      aria-pressed={active}
                    >
                      <span
                        className="w-6 h-6 rounded-full flex items-center justify-center shrink-0 border border-black/10"
                        style={{
                          background: `linear-gradient(135deg, ${previewResolved.dark ? darkBg : sky} 45%, ${previewResolved.dark ? light : main} 55%)`,
                        }}
                      >
                        {active && <Check className="w-3 h-3 text-white drop-shadow" />}
                      </span>
                      <span className="text-[11px] font-semibold truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Custom Colors */}
            <section className="space-y-2">
              <button
                type="button"
                onClick={() => setShowCustomColors((v) => !v)}
                className="w-full flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8] cursor-pointer"
              >
                <span>Custom colors ({activeColorKey})</span>
                <span className="text-[10px] font-semibold text-[#8B7CFF] normal-case">
                  {showCustomColors ? "Hide" : "Customize"}
                </span>
              </button>
              {showCustomColors && (
                <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] divide-y divide-slate-200/70 dark:divide-[#2A313B]">
                  <ColorSwatchRow
                    label="Background"
                    value={currentOverrides.bg}
                    fallbackHex={previewResolved.bg}
                    onChange={(hex) => updateCustomColor("bg", hex)}
                    onClear={() => updateCustomColor("bg", undefined)}
                  />
                  <ColorSwatchRow
                    label="Outgoing bubble"
                    value={currentOverrides.outgoing}
                    fallbackHex={previewResolved.outgoing}
                    onChange={(hex) => updateCustomColor("outgoing", hex)}
                    onClear={() => updateCustomColor("outgoing", undefined)}
                  />
                  <ColorSwatchRow
                    label="Incoming bubble"
                    value={currentOverrides.incoming}
                    fallbackHex={previewResolved.incoming}
                    onChange={(hex) => updateCustomColor("incoming", hex)}
                    onClear={() => updateCustomColor("incoming", undefined)}
                  />
                  <ColorSwatchRow
                    label="Accent"
                    value={currentOverrides.accent}
                    fallbackHex={previewResolved.accent}
                    onChange={(hex) => updateCustomColor("accent", hex)}
                    onClear={() => updateCustomColor("accent", undefined)}
                  />
                </div>
              )}
            </section>

            {/* Font */}
            <section className="space-y-2">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
                Font
              </h4>
              <div className="grid grid-cols-2 gap-1.5">
                {CHAT_FONTS.map((font) => {
                  const active = draft.font === font;
                  return (
                    <button
                      key={font}
                      type="button"
                      onClick={() => updateDraft({ font })}
                      style={{ fontFamily: CHAT_FONT_FAMILIES[font] }}
                      className={`py-2 px-3 rounded-xl border text-xs text-left flex items-center justify-between transition cursor-pointer ${active
                          ? "bg-[#8B7CFF]/12 border-[#8B7CFF] text-slate-900 dark:text-[#F3F5F7] font-semibold"
                          : "bg-slate-50 dark:bg-[#15191F] border-slate-200 dark:border-[#2A313B] text-slate-700 dark:text-[#A3ACB8] hover:bg-slate-100 dark:hover:bg-[#1C222B]"
                        }`}
                    >
                      <span className="truncate">{font}</span>
                      {active && <Check className="w-3.5 h-3.5 text-[#8B7CFF] shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Text Size & Bubble Shape */}
            <section className="space-y-3 pb-2">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="chat-font-size" className="text-slate-600 dark:text-[#A3ACB8]">
                    Text size
                  </label>
                  <span className="font-mono text-[11px] font-semibold">{draft.size} px</span>
                </div>
                <input
                  id="chat-font-size"
                  type="range"
                  min={13}
                  max={24}
                  value={draft.size}
                  onChange={(e) => updateDraft({ size: Number(e.target.value) })}
                  style={{ accentColor: previewResolved.accent }}
                  className="w-full cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="chat-bubble-radius" className="text-slate-600 dark:text-[#A3ACB8]">
                    Bubble shape
                  </label>
                  <span className="font-mono text-[11px] font-semibold">{draft.radius} px</span>
                </div>
                <input
                  id="chat-bubble-radius"
                  type="range"
                  min={4}
                  max={26}
                  value={draft.radius}
                  onChange={(e) => updateDraft({ radius: Number(e.target.value) })}
                  style={{ accentColor: previewResolved.accent }}
                  className="w-full cursor-pointer"
                />
              </div>
            </section>
          </div>

          {/* Sticky Footer Actions */}
          <div className="px-4 py-3 border-t border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] shrink-0">
            <div className="flex items-center justify-between gap-2">
              {scope === "conversation" && conversationId && (hasSavedOverride || !removeOverrideOnSave) ? (
                <button
                  type="button"
                  onClick={handleStageUseDefault}
                  disabled={!hasSavedOverride && !isDirty}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7] disabled:opacity-40 cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Use default
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStageResetDefaults}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset to default
                </button>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-3.5 py-2 rounded-full border border-slate-200 dark:border-[#2A313B] text-xs font-semibold text-slate-700 dark:text-[#F3F5F7] hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={saving || (!isDirty && !removeOverrideOnSave)}
                  style={{
                    backgroundColor: previewResolved.accent,
                    color: previewResolved.vars["--chat-on-accent"] || "#FFFFFF",
                  }}
                  className="px-4 py-2 rounded-full text-xs font-bold disabled:opacity-45 cursor-pointer transition shadow-xs hover:opacity-90"
                >
                  {saving ? "Saving..." : "Save changes"}
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      <ConfirmDialog
        isOpen={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message || ""}
        confirmLabel={confirmState?.confirmLabel || "Confirm"}
        variant={confirmState?.variant || "danger"}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
