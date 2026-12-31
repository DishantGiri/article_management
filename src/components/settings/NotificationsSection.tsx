"use client";

import React, { useState } from "react";
import {
  Bell,
  FileText,
  Link2,
  Megaphone,
  Monitor,
  Package,
  Play,
  Radio,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { toast } from "react-hot-toast";

export interface NotificationsSectionProps {
  soundEnabled: boolean;
  soundVolume: number;
  toastEnabled: boolean;
  desktopEnabled: boolean;
  desktopPermission: NotificationPermission | "unavailable";
  notifArticleStatus: boolean;
  notifLinkIssues: boolean;
  notifProductAdded: boolean;
  notifAnnouncements: boolean;
  onChangeSoundEnabled: (v: boolean) => void;
  onChangeSoundVolume: (v: number) => void;
  onChangeToastEnabled: (v: boolean) => void;
  onChangeDesktopEnabled: (v: boolean) => void;
  onRequestDesktopPermission: () => Promise<void>;
  onChangeArticleStatus: (v: boolean) => void;
  onChangeLinkIssues: (v: boolean) => void;
  onChangeProductAdded: (v: boolean) => void;
  onChangeAnnouncements: (v: boolean) => void;
}

function SettingsSwitch({
  checked,
  onChange,
  ariaLabel,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4E54D8] ${
        checked ? "bg-[#4E54D8]" : "bg-slate-300 dark:bg-slate-700"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

export default function NotificationsSection({
  soundEnabled,
  soundVolume,
  toastEnabled,
  desktopEnabled,
  desktopPermission,
  notifArticleStatus,
  notifLinkIssues,
  notifProductAdded,
  notifAnnouncements,
  onChangeSoundEnabled,
  onChangeSoundVolume,
  onChangeToastEnabled,
  onChangeDesktopEnabled,
  onRequestDesktopPermission,
  onChangeArticleStatus,
  onChangeLinkIssues,
  onChangeProductAdded,
  onChangeAnnouncements,
}: NotificationsSectionProps) {
  const [isPlayingTestSound, setIsPlayingTestSound] = useState(false);

  const playTestSound = () => {
    if (!soundEnabled) {
      toast.error("Enable sound alerts first to test the chime.");
      return;
    }
    setIsPlayingTestSound(true);
    try {
      const audio = new Audio("/mixkit-software-interface-back-2575.wav");
      audio.volume = Math.max(0, Math.min(1, soundVolume / 100));
      audio.currentTime = 0;
      audio
        .play()
        .then(() => setTimeout(() => setIsPlayingTestSound(false), 750))
        .catch(() => setIsPlayingTestSound(false));
    } catch {
      setIsPlayingTestSound(false);
    }
  };

  const triggerLocalToastPreview = () => {
    toast.custom((t) => (
      <div
        className={`${
          t.visible ? "animate-enter" : "animate-leave"
        } max-w-md w-full bg-white dark:bg-[#191D2A] shadow-lg rounded-2xl pointer-events-auto flex ring-1 ring-black/5 p-4 border border-[#E0E4EF] dark:border-[#31384C]`}
      >
        <div className="flex-1 w-0 flex items-center">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-[#4E54D8] dark:text-indigo-300 shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div className="ml-3 flex-1 min-w-0">
            <p className="text-xs font-bold text-[#171C31] dark:text-[#F3F4FC]">
              Local banner preview
            </p>
            <p className="mt-0.5 text-xs text-[#5B657D] dark:text-slate-400 truncate">
              Sample preview — only visible on your screen.
            </p>
          </div>
        </div>
        <div className="flex border-l border-slate-200 dark:border-slate-700 pl-3 ml-3">
          <button
            type="button"
            onClick={() => toast.dismiss(t.id)}
            className="text-xs font-semibold text-[#4E54D8] dark:text-indigo-400 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    ));
  };

  const permissionBadge =
    desktopPermission === "granted"
      ? { label: "Allowed", cls: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60" }
      : desktopPermission === "denied"
        ? { label: "Blocked", cls: "bg-red-50 text-red-700 border-red-200 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/60" }
        : desktopPermission === "unavailable"
          ? { label: "Unavailable", cls: "bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700" }
          : { label: "Not granted", cls: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/60" };

  return (
    <div className="space-y-6">
      {/* Delivery Group */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl divide-y divide-[#E0E4EF] dark:divide-[#31384C] shadow-2xs overflow-hidden">
        <div className="px-5 py-4 sm:px-6">
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Delivery
          </h2>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Configure audio chimes, live banners, and browser desktop notifications.
          </p>
        </div>

        {/* Sound & Volume */}
        <div className="p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-300 flex items-center justify-center shrink-0">
                <Volume2 className="w-4.5 h-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                  Sound chimes
                </h3>
                <p className="text-xs text-[#5B657D] dark:text-slate-400">
                  Play an audio alert when new events arrive.
                </p>
              </div>
            </div>
            <SettingsSwitch
              checked={soundEnabled}
              onChange={onChangeSoundEnabled}
              ariaLabel="Toggle sound chimes"
            />
          </div>

          {soundEnabled && (
            <div className="p-4 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label
                  htmlFor="settings-chime-volume"
                  className="text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] inline-flex items-center gap-2"
                >
                  {soundVolume === 0 ? (
                    <VolumeX className="w-4 h-4 text-slate-400" />
                  ) : soundVolume < 50 ? (
                    <Volume1 className="w-4 h-4 text-[#4E54D8]" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-[#4E54D8]" />
                  )}
                  <span>Chime volume: {soundVolume}%</span>
                </label>

                <button
                  type="button"
                  onClick={playTestSound}
                  disabled={isPlayingTestSound}
                  className="min-h-[36px] px-3 rounded-lg bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] inline-flex items-center gap-1.5 hover:border-[#4E54D8] transition cursor-pointer"
                >
                  <Play className={`w-3.5 h-3.5 text-[#4E54D8] ${isPlayingTestSound ? "animate-pulse" : ""}`} />
                  {isPlayingTestSound ? "Playing…" : "Test sound"}
                </button>
              </div>
              <input
                id="settings-chime-volume"
                type="range"
                min="0"
                max="100"
                value={soundVolume}
                onChange={(e) => onChangeSoundVolume(parseInt(e.target.value, 10))}
                className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-lg appearance-none cursor-pointer accent-[#4E54D8]"
              />
            </div>
          )}
        </div>

        {/* Live Banners */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 text-[#4E54D8] dark:text-indigo-300 flex items-center justify-center shrink-0">
              <Radio className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                Live toast banners
              </h3>
              <p className="text-xs text-[#5B657D] dark:text-slate-400">
                Show floating banners in-app when tasks or reviews update.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            <button
              type="button"
              onClick={triggerLocalToastPreview}
              className="min-h-[36px] px-3 rounded-lg border border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB] dark:bg-[#10121B] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              Preview banner
            </button>
            <SettingsSwitch
              checked={toastEnabled}
              onChange={onChangeToastEnabled}
              ariaLabel="Toggle live toast banners"
            />
          </div>
        </div>

        {/* Desktop Push */}
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Monitor className="w-4.5 h-4.5" />
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                  Desktop push alerts
                </h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${permissionBadge.cls}`}
                >
                  {permissionBadge.label}
                </span>
              </div>
              <p className="text-xs text-[#5B657D] dark:text-slate-400">
                Receive OS notifications even when the tab is in the background.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 self-end sm:self-auto">
            {desktopPermission !== "granted" && desktopPermission !== "unavailable" && (
              <button
                type="button"
                onClick={onRequestDesktopPermission}
                className="min-h-[36px] px-3 rounded-lg bg-[#4E54D8] hover:bg-[#3F45C4] text-white text-xs font-semibold cursor-pointer"
              >
                Grant access
              </button>
            )}
            <SettingsSwitch
              checked={desktopEnabled && desktopPermission === "granted"}
              onChange={(next) => {
                if (next && desktopPermission !== "granted") {
                  void onRequestDesktopPermission();
                } else {
                  onChangeDesktopEnabled(next);
                }
              }}
              ariaLabel="Toggle desktop push alerts"
            />
          </div>
        </div>
      </div>

      {/* Event Subscriptions */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div>
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Event subscriptions
          </h2>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Choose which workflow events trigger alerts.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              id: "articles",
              title: "Article workflow",
              desc: "Submissions, reviews, approvals, and redo requests",
              icon: FileText,
              checked: notifArticleStatus,
              onChange: onChangeArticleStatus,
            },
            {
              id: "links",
              title: "Links & issues",
              desc: "Link additions, bridge updates, and issue reports",
              icon: Link2,
              checked: notifLinkIssues,
              onChange: onChangeLinkIssues,
            },
            {
              id: "products",
              title: "New products",
              desc: "Alerts when new products are registered across sites",
              icon: Package,
              checked: notifProductAdded,
              onChange: onChangeProductAdded,
            },
            {
              id: "broadcasts",
              title: "Announcements",
              desc: "Administrative notices and team-wide broadcasts",
              icon: Megaphone,
              checked: notifAnnouncements,
              onChange: onChangeAnnouncements,
            },
          ].map((ev) => {
            const Icon = ev.icon;
            return (
              <label
                key={ev.id}
                className="flex items-start gap-3 p-4 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB]/60 dark:bg-[#10121B]/60 hover:bg-[#F6F7FB] dark:hover:bg-[#10121B] transition cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={ev.checked}
                  onChange={(e) => ev.onChange(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded accent-[#4E54D8] cursor-pointer"
                />
                <div className="space-y-0.5 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                    <Icon className="w-3.5 h-3.5 text-[#4E54D8] dark:text-indigo-400" />
                    <span>{ev.title}</span>
                  </div>
                  <p className="text-xs text-[#5B657D] dark:text-slate-400">{ev.desc}</p>
                </div>
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
}
