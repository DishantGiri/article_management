"use client";

import React from "react";
import { ArrowLeft, RotateCcw, BellOff, Sparkles, Sliders } from "lucide-react";
import { toast } from "react-hot-toast";
import {
  useFloatingChatStore,
  type FloatingBubbleSize,
  type FloatingChatPreferences,
  type FloatingPositionPreset,
} from "@/lib/chat/floating-store";

interface FloatingChatSettingsProps {
  onBack: () => void;
  onSavePrefs: (patch: Partial<FloatingChatPreferences>) => Promise<void>;
  animateWallpapers: boolean | null;
  prefersReducedMotion: boolean;
  onSaveAnimateWallpapers: (enabled: boolean) => Promise<boolean>;
}

function ToggleRow({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-2">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-900 dark:text-[#F3F5F7]">{label}</p>
        <p className="text-[10.5px] text-slate-500 dark:text-[#A3ACB8] leading-snug">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0 ${
          checked ? "bg-[#8B7CFF]" : "bg-slate-300 dark:bg-[#2A313B]"
        }`}
      >
        <span
          className={`block w-4.5 h-4.5 rounded-full bg-white shadow transition-transform ${
            checked ? "translate-x-[20px]" : "translate-x-[2px]"
          }`}
        />
      </button>
    </div>
  );
}

export default function FloatingChatSettings({
  onBack,
  onSavePrefs,
  animateWallpapers,
  prefersReducedMotion,
  onSaveAnimateWallpapers,
}: FloatingChatSettingsProps) {
  const prefs = useFloatingChatStore((s) => s.prefs);
  const resetPositions = useFloatingChatStore((s) => s.resetPositions);

  const bgAnimChecked = animateWallpapers === null ? !prefersReducedMotion : animateWallpapers;

  return (
    <div className="flex flex-col h-full bg-white dark:bg-[#101318] text-slate-900 dark:text-[#F3F5F7]">
      <div className="px-3.5 py-3 border-b border-slate-200 dark:border-[#2A313B] flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C222B] cursor-pointer"
          aria-label="Back to messages"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div className="min-w-0">
          <h3 className="text-sm font-bold leading-tight">Floating Chat Settings</h3>
          <p className="text-[10.5px] text-slate-500 dark:text-[#A3ACB8]">Saved to your account</p>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4">
        {/* General toggles */}
        <section className="p-3 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] divide-y divide-slate-200/70 dark:divide-[#2A313B]">
          <ToggleRow
            label="Enable floating chat"
            description="Show the floating chat bubble across all pages"
            checked={prefs.enabled}
            onChange={(v) => onSavePrefs({ enabled: v })}
          />
          <ToggleRow
            label="Enable floating chat heads"
            description="Show circular avatars when conversations are minimized"
            checked={prefs.chatHeadsEnabled}
            onChange={(v) => onSavePrefs({ chatHeadsEnabled: v })}
          />
          <ToggleRow
            label="Notification sounds"
            description="Play the pop chime on incoming messages"
            checked={prefs.soundsEnabled}
            onChange={(v) => onSavePrefs({ soundsEnabled: v })}
          />
          <ToggleRow
            label="Message previews"
            description="Show message text in floating alerts & tooltips"
            checked={prefs.previewsEnabled}
            onChange={(v) => onSavePrefs({ previewsEnabled: v })}
          />
          <ToggleRow
            label="Do Not Disturb"
            description="Silence floating alerts and sound pops"
            checked={prefs.doNotDisturb}
            onChange={(v) => onSavePrefs({ doNotDisturb: v })}
          />
        </section>

        {/* Behavior & Motion */}
        <section className="p-3 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] divide-y divide-slate-200/70 dark:divide-[#2A313B]">
          <div className="pb-1.5 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
            <Sparkles className="w-3 h-3 text-[#8B7CFF]" />
            <span>Motion &amp; Behavior</span>
          </div>
          <ToggleRow
            label="Incoming message animations"
            description="Brief pulse on chat heads and unread badge pop"
            checked={prefs.incomingAnimations}
            onChange={(v) => onSavePrefs({ incomingAnimations: v })}
          />
          <ToggleRow
            label="Background animations"
            description={
              prefersReducedMotion
                ? "Paused by your device's reduced-motion setting"
                : "Allow animated SVG chat wallpapers"
            }
            checked={bgAnimChecked && !prefersReducedMotion}
            onChange={(v) => onSaveAnimateWallpapers(v)}
          />
          <ToggleRow
            label="Edge snapping"
            description="Snap dragged bubbles neatly to the nearest screen edge"
            checked={prefs.edgeSnapping}
            onChange={(v) => onSavePrefs({ edgeSnapping: v })}
          />
          <ToggleRow
            label="Auto-minimize inactive chats"
            description="Minimize floating windows after 5 minutes idle"
            checked={prefs.autoMinimizeInactive}
            onChange={(v) => onSavePrefs({ autoMinimizeInactive: v })}
          />
        </section>

        {/* Bubble Size & Position */}
        <section className="p-3 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-3">
          <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
            <Sliders className="w-3 h-3 text-[#8B7CFF]" />
            <span>Bubble Size &amp; Position</span>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold">Bubble size</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: "sm", label: "Small", sub: "44px" },
                { id: "md", label: "Medium", sub: "56px" },
                { id: "lg", label: "Large", sub: "64px" },
              ] as Array<{ id: FloatingBubbleSize; label: string; sub: string }>).map((opt) => {
                const active = prefs.bubbleSize === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSavePrefs({ bubbleSize: opt.id })}
                    className={`py-2 rounded-xl border text-center transition cursor-pointer ${
                      active
                        ? "border-[#8B7CFF] bg-[#8B7CFF]/12 text-slate-900 dark:text-[#F3F5F7]"
                        : "border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] text-slate-600 dark:text-[#A3ACB8]"
                    }`}
                  >
                    <p className="text-xs font-bold">{opt.label}</p>
                    <p className="text-[10px] opacity-75">{opt.sub}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold">Default position</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { id: "bottom-right", label: "Bottom Right" },
                { id: "bottom-left", label: "Bottom Left" },
                { id: "custom", label: "Custom" },
              ] as Array<{ id: FloatingPositionPreset; label: string }>).map((opt) => {
                const active = prefs.positionPreset === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSavePrefs({ positionPreset: opt.id })}
                    className={`py-2 px-1 rounded-xl border text-[11px] font-semibold transition cursor-pointer ${
                      active
                        ? "border-[#8B7CFF] bg-[#8B7CFF]/12 text-slate-900 dark:text-[#F3F5F7]"
                        : "border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] text-slate-600 dark:text-[#A3ACB8]"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              resetPositions();
              onSavePrefs({ positionPreset: "bottom-right" });
              toast.success("Bubble position reset");
            }}
            className="w-full py-2 rounded-xl border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#101318] hover:bg-slate-100 dark:hover:bg-[#1C222B] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset bubble position</span>
          </button>
        </section>

        {prefs.doNotDisturb && (
          <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-[#F4B740] flex items-center gap-2">
            <BellOff className="w-3.5 h-3.5 shrink-0" />
            <span>Do Not Disturb is active. Mentions still pulse quietly.</span>
          </div>
        )}
      </div>
    </div>
  );
}
