"use client";

import React, { useEffect, useMemo, useState } from "react";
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
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useChat } from "@/context/ChatContext";
import {
  CHAT_APPEARANCE_DEFAULTS,
  CHAT_FONTS,
  CHAT_FONT_FAMILIES,
  CHAT_MODES,
  CHAT_THEME_NAMES,
  CHAT_THEME_PALETTES,
  CHAT_WALLPAPERS,
  cleanChatAppearance,
  contrastRatio,
  getChatThemeStyleVars,
  getChatWallpaperDataUrl,
  isValidHex,
  type ChatAppearanceConfig,
  type ChatCustomColors,
  type ChatThemeMode,
} from "@/lib/chat/theme";

interface ChatAppearancePanelProps {
  conversationId: string | null;
  conversationTitle?: string;
  compact?: boolean;
  onClose: () => void;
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
          className={`w-[78px] px-2 py-1 rounded-lg text-[11px] font-mono bg-slate-50 dark:bg-[#101318] border ${
            invalid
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
  onClose,
}: ChatAppearancePanelProps) {
  const {
    defaultAppearance,
    appearanceOverrides,
    systemDark,
    setPreviewAppearance,
    saveAppearance,
    resetAppearanceOverride,
  } = useChat();

  const initialScope: "default" | "conversation" = conversationId ? "conversation" : "default";
  const [scope, setScope] = useState<"default" | "conversation">(initialScope);
  const [removeOverrideOnSave, setRemoveOverrideOnSave] = useState(false);
  const [saving, setSaving] = useState(false);
  const [showCustomColors, setShowCustomColors] = useState(false);

  const hasSavedOverride = Boolean(conversationId && appearanceOverrides[conversationId]);

  const savedForScope = useMemo(() => {
    if (scope === "conversation" && conversationId && appearanceOverrides[conversationId]) {
      return cloneConfig(appearanceOverrides[conversationId]);
    }
    return cloneConfig(defaultAppearance);
  }, [scope, conversationId, appearanceOverrides, defaultAppearance]);

  const [draft, setDraft] = useState<ChatAppearanceConfig>(savedForScope);

  // Sync draft when switching scope tabs
  useEffect(() => {
    setDraft(cloneConfig(savedForScope));
    setRemoveOverrideOnSave(false);
  }, [scope, conversationId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Push live preview into ChatContext so the active thread updates immediately in memory
  useEffect(() => {
    setPreviewAppearance({
      scope,
      conversationId: scope === "conversation" ? conversationId : null,
      config: removeOverrideOnSave ? defaultAppearance : draft,
    });
  }, [draft, scope, conversationId, removeOverrideOnSave, defaultAppearance, setPreviewAppearance]);

  // Clean up preview if unmounted without saving
  useEffect(() => {
    return () => {
      setPreviewAppearance(null);
    };
  }, [setPreviewAppearance]);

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

  const handleCancel = () => {
    if (isDirty && !window.confirm("Discard unsaved chat appearance changes?")) {
      return;
    }
    setPreviewAppearance(null);
    onClose();
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      if (scope === "conversation" && conversationId && removeOverrideOnSave) {
        const ok = await resetAppearanceOverride(conversationId);
        if (ok) {
          toast.success("Chat now uses your default appearance");
          onClose();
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
        onClose();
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

  return (
    <div
      className="h-full flex flex-col bg-white dark:bg-[#101318] border-l border-slate-200 dark:border-[#2A313B] text-slate-900 dark:text-[#F3F5F7]"
      role="dialog"
      aria-label="Chat appearance"
    >
      {/* Sticky Header */}
      <div className="px-4 py-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center justify-between gap-2 shrink-0 bg-white dark:bg-[#101318]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-full bg-[#8B7CFF]/15 text-[#8B7CFF] flex items-center justify-center shrink-0">
            <Palette className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold leading-tight truncate">Chat appearance</h3>
            <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8] truncate">
              Only you can see these changes.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCancel}
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] text-slate-500 dark:text-[#A3ACB8] cursor-pointer transition"
          aria-label="Close chat appearance"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Segmented Scope Switch (All chats / This chat) */}
      {conversationId && (
        <div className="px-4 pt-3 pb-2 shrink-0">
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
              className={`py-1.5 px-3 rounded-full text-xs font-semibold transition cursor-pointer ${
                scope === "default"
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
              className={`py-1.5 px-3 rounded-full text-xs font-semibold transition cursor-pointer truncate ${
                scope === "conversation"
                  ? "bg-white dark:bg-[#15191F] text-slate-900 dark:text-[#F3F5F7] shadow-xs"
                  : "text-slate-500 dark:text-[#A3ACB8] hover:text-slate-800 dark:hover:text-[#F3F5F7]"
              }`}
            >
              This chat{hasSavedOverride ? " •" : ""}
            </button>
          </div>
          {scope === "conversation" && conversationTitle && (
            <p className="mt-1.5 text-[10px] text-slate-500 dark:text-[#77818E] text-center truncate">
              Customizing only <span className="font-semibold">{conversationTitle}</span>
              {removeOverrideOnSave ? " (will revert to default on save)" : ""}
            </p>
          )}
        </div>
      )}

      {/* Live Preview (sticky above controls in compact / mobile views) */}
      <div className="px-4 py-2 shrink-0">
        <div
          className="chat-root rounded-2xl overflow-hidden border border-slate-200 dark:border-[#2A313B] shadow-xs"
          data-chat-mode={previewResolved.dark ? "dark" : "light"}
          style={previewVars}
        >
          <div className={`chat-timeline px-3 ${compact ? "py-3" : "py-4"} space-y-2`}>
            <div className="flex flex-col items-start">
              <div className="chat-message max-w-[85%] text-[12px]">
                Can you check the latest draft?
              </div>
            </div>
            <div className="flex flex-col items-end">
              <div className="chat-message outgoing max-w-[85%] text-[12px]">
                Looks great! Publishing it now.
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
      <div className="flex-1 overflow-y-auto px-4 py-2 space-y-5">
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
                  className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                    active
                      ? "bg-[#8B7CFF]/12 border-[#8B7CFF] text-slate-900 dark:text-[#F3F5F7]"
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
                  onClick={() => updateDraft({ theme: name })}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#8B7CFF] ${
                    active
                      ? "border-[#8B7CFF] bg-[#8B7CFF]/10"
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

        {/* SVG Wallpaper Thumbnails */}
        <section className="space-y-2">
          <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
            Wallpaper
          </h4>
          <div className="grid grid-cols-5 gap-1.5">
            {CHAT_WALLPAPERS.map((wall) => {
              const active = draft.wall === wall;
              const thumbUrl =
                wall === "Plain"
                  ? "none"
                  : getChatWallpaperDataUrl({ ...draft, wall }, systemDark);
              return (
                <button
                  key={wall}
                  type="button"
                  onClick={() => updateDraft({ wall })}
                  className="flex flex-col items-center gap-1 cursor-pointer group focus:outline-none"
                  aria-pressed={active}
                >
                  <span
                    className={`w-full aspect-[4/3] rounded-xl border-2 overflow-hidden transition ${
                      active
                        ? "border-[#8B7CFF] ring-2 ring-[#8B7CFF]/30"
                        : "border-slate-200 dark:border-[#2A313B] group-hover:border-slate-400"
                    }`}
                    style={{
                      backgroundColor: previewResolved.bg,
                      backgroundImage: thumbUrl,
                      backgroundSize: "cover",
                      backgroundPosition: "center",
                    }}
                  />
                  <span
                    className={`text-[10px] font-semibold ${
                      active ? "text-[#8B7CFF]" : "text-slate-500 dark:text-[#A3ACB8]"
                    }`}
                  >
                    {wall}
                  </span>
                </button>
              );
            })}
          </div>

          {draft.wall !== "Plain" && (
            <div className="pt-2 space-y-1">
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
                className="w-full accent-[#8B7CFF] cursor-pointer"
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
                  className={`py-2 px-3 rounded-xl border text-xs text-left flex items-center justify-between transition cursor-pointer ${
                    active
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
              className="w-full accent-[#8B7CFF] cursor-pointer"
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
              className="w-full accent-[#8B7CFF] cursor-pointer"
            />
          </div>
        </section>
      </div>

      {/* Sticky Footer Actions */}
      <div className="px-4 py-3 border-t border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] space-y-2 shrink-0">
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
              Reset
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
              className="px-4 py-2 rounded-full bg-[#8B7CFF] hover:bg-[#7A6AF5] text-white text-xs font-bold disabled:opacity-45 cursor-pointer transition shadow-xs"
            >
              {saving ? "Saving..." : "Save changes"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
