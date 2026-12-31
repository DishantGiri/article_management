"use client";

import React, { useId, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Camera,
  Check,
  CheckCircle2,
  ChevronDown,
  Globe,
  Lock,
  RotateCcw,
  Shield,
  Trash2,
  X,
} from "lucide-react";
import { formatShortId } from "@/lib/utils";
import { PRESET_AVATARS, ROLE_DESCRIPTIONS } from "@/lib/settingsConfig";
import { filterNameInput, handleNameKeyDown } from "@/lib/user-validation";

export interface ProfileUserSiteAccess {
  site: { id: string; name: string };
  role?: string | null;
}

export interface ProfileSectionProps {
  name: string;
  email: string;
  imageUrl: string;
  googlePhotoUrl?: string | null;
  lastSavedImage: string;
  role: string;
  userId?: string | number | null;
  isApproved?: boolean;
  siteAccess?: ProfileUserSiteAccess[];
  nameError?: string | null;
  nameInputRef?: React.RefObject<HTMLInputElement | null>;
  onChangeName: (next: string) => void;
  onChangeImage: (next: string) => void;
}

function HimalayanSunriseBanner() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 936 176"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-32 sm:h-40 block select-none"
    >
      <defs>
        <linearGradient id="hs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1E2756" />
          <stop offset="48%" stopColor="#4E54D8" />
          <stop offset="82%" stopColor="#E68A6E" />
          <stop offset="100%" stopColor="#F9C982" />
        </linearGradient>
        <radialGradient id="hs-sun" cx="50%" cy="62%" r="42%">
          <stop offset="0%" stopColor="#FFF7D6" stopOpacity="1" />
          <stop offset="35%" stopColor="#FDE08D" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#F9C982" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="hs-mtn-far" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#5B5E9E" />
          <stop offset="100%" stopColor="#353B73" />
        </linearGradient>
        <linearGradient id="hs-mtn-mid" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#373D72" />
          <stop offset="100%" stopColor="#23284F" />
        </linearGradient>
        <linearGradient id="hs-mtn-near" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#222749" />
          <stop offset="100%" stopColor="#171C31" />
        </linearGradient>
      </defs>

      <rect width="936" height="176" fill="url(#hs-sky)" />
      <circle cx="640" cy="108" r="96" fill="url(#hs-sun)" />
      <circle cx="640" cy="108" r="24" fill="#FFF7D6" opacity="0.95" />

      {/* Far Himalayan range */}
      <path
        d="M0 132 L95 88 L175 112 L285 68 L390 105 L490 74 L585 102 L685 64 L795 98 L880 76 L936 96 L936 176 L0 176 Z"
        fill="url(#hs-mtn-far)"
        opacity="0.72"
      />
      {/* Snow ridge highlights */}
      <path
        d="M285 68 L314 82 L292 84 L268 78 Z M490 74 L518 86 L498 88 L475 82 Z M685 64 L718 78 L692 81 L668 74 Z"
        fill="#FFEFC7"
        opacity="0.45"
      />
      {/* Mid ridge */}
      <path
        d="M0 144 L125 106 L230 130 L345 96 L460 128 L575 98 L700 126 L825 94 L936 118 L936 176 L0 176 Z"
        fill="url(#hs-mtn-mid)"
        opacity="0.88"
      />
      {/* Foreground ridge */}
      <path
        d="M0 156 L140 134 L270 150 L420 126 L560 148 L720 130 L850 146 L936 134 L936 176 L0 176 Z"
        fill="url(#hs-mtn-near)"
      />
    </svg>
  );
}

export default function ProfileSection({
  name,
  email,
  imageUrl,
  googlePhotoUrl,
  lastSavedImage,
  role,
  userId,
  isApproved = true,
  siteAccess = [],
  nameError,
  nameInputRef,
  onChangeName,
  onChangeImage,
}: ProfileSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [avatarDialogOpen, setAvatarDialogOpen] = useState(false);
  const [permissionsDialogOpen, setPermissionsDialogOpen] = useState(false);
  const [draftAvatar, setDraftAvatar] = useState(imageUrl);
  const avatarTitleId = useId();
  const permTitleId = useId();

  const initials = name
    ? name
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .slice(0, 2)
        .toUpperCase()
    : "U";

  const openAvatarDialog = () => {
    setDraftAvatar(imageUrl);
    setAvatarDialogOpen(true);
  };

  const applyAvatar = () => {
    onChangeImage(draftAvatar.trim());
    setAvatarDialogOpen(false);
  };

  const roleLabel = role.replace(/_/g, " ");

  return (
    <div className="space-y-6">
      {/* Himalayan Sunrise Banner + Identity Header Card */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl overflow-hidden shadow-2xs">
        <div className="relative">
          <HimalayanSunriseBanner />
        </div>

        <div className="px-5 pt-3 pb-5 sm:px-6 sm:pt-3.5 sm:pb-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4 min-w-0">
              <div className="relative shrink-0 self-start -mt-11 sm:-mt-12">
                <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-2xl bg-slate-100 dark:bg-[#10121B] border-4 border-white dark:border-[#191D2A] shadow-md flex items-center justify-center text-xl font-bold text-[#171C31] dark:text-[#F3F4FC] overflow-hidden">
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={imageUrl} alt={name || "Profile"} className="w-full h-full object-cover" />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={openAvatarDialog}
                  aria-label="Change profile photo"
                  className="absolute -bottom-1 -right-1 w-8 h-8 rounded-xl bg-[#4E54D8] hover:bg-[#3F45C4] text-white border-2 border-white dark:border-[#191D2A] flex items-center justify-center shadow-sm transition cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="pb-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg sm:text-xl font-bold text-[#171C31] dark:text-[#F3F4FC] truncate">
                    {name || "Unnamed User"}
                  </h2>
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-[#4E54D8] border border-indigo-200/80 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800/60">
                    {roleLabel}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                      isApproved
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60"
                        : "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60"
                    }`}
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    {isApproved ? "Active" : "Pending"}
                  </span>
                </div>
                <p className="text-xs sm:text-sm text-[#5B657D] dark:text-slate-400 truncate mt-0.5">
                  {email || "No email linked"}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Personal Details Form */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
        <div>
          <h3 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Personal details
          </h3>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Your display name appears across articles, notices, and activity logs.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-1.5">
            <label
              htmlFor="settings-display-name"
              className="block text-xs font-semibold text-[#171C31] dark:text-slate-300"
            >
              Display name
            </label>
            <input
              id="settings-display-name"
              ref={nameInputRef}
              type="text"
              value={name}
              onKeyDown={handleNameKeyDown}
              onChange={(e) => onChangeName(filterNameInput(e.target.value))}
              placeholder="Enter your full name"
              aria-invalid={Boolean(nameError)}
              className={`w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border bg-[#F6F7FB] dark:bg-[#10121B] text-[#171C31] dark:text-[#F3F4FC] focus:outline-none focus:ring-2 transition ${
                nameError
                  ? "border-red-400 focus:ring-red-500/25"
                  : "border-[#E0E4EF] dark:border-[#31384C] focus:border-[#4E54D8] focus:ring-[#4E54D8]/20"
              }`}
            />
            {nameError ? (
              <p className="text-xs font-medium text-red-600 dark:text-red-400">{nameError}</p>
            ) : (
              <p className="text-xs text-[#5B657D] dark:text-slate-400">
                Letters, spaces, hyphens, and apostrophes only.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="settings-login-email"
                className="text-xs font-semibold text-[#171C31] dark:text-slate-300 inline-flex items-center gap-1.5"
              >
                <Lock className="w-3.5 h-3.5 text-[#5B657D]" />
                <span>Login email</span>
              </label>
              {email && (
                <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Google verified
                </span>
              )}
            </div>
            <input
              id="settings-login-email"
              type="email"
              value={email}
              readOnly
              disabled
              className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-slate-100 dark:bg-[#10121B]/70 text-[#5B657D] dark:text-slate-400 cursor-not-allowed select-none"
            />
            <p className="text-xs text-[#5B657D] dark:text-slate-400">
              Linked to your company Google account (@fishtailinfosolutions.com).
            </p>
          </div>
        </div>
      </div>

      {/* Consolidated Account Access Card */}
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-[#4E54D8] dark:text-indigo-300 flex items-center justify-center shrink-0">
              <Shield className="w-4.5 h-4.5" />
            </div>
            <div>
              <h3 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                Account access
              </h3>
              <p className="text-xs text-[#5B657D] dark:text-slate-400">
                Read-only identity, role, and environment attributes.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setPermissionsDialogOpen(true)}
            className="min-h-[40px] px-3.5 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB] dark:bg-[#10121B] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] transition cursor-pointer self-start sm:self-auto"
          >
            View permissions
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF]/70 dark:border-[#31384C]/70">
            <span className="text-[11px] font-medium text-[#5B657D] dark:text-slate-400 block">
              Role
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC] mt-0.5 block">
              {roleLabel}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF]/70 dark:border-[#31384C]/70">
            <span className="text-[11px] font-medium text-[#5B657D] dark:text-slate-400 block">
              User ID
            </span>
            <span
              title={userId ? String(userId) : undefined}
              className="text-xs sm:text-sm font-semibold font-mono text-[#171C31] dark:text-[#F3F4FC] mt-0.5 block"
            >
              {formatShortId(userId || 1)}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF]/70 dark:border-[#31384C]/70">
            <span className="text-[11px] font-medium text-[#5B657D] dark:text-slate-400 block">
              Approval state
            </span>
            <span
              className={`text-xs sm:text-sm font-semibold mt-0.5 block ${
                isApproved
                  ? "text-emerald-700 dark:text-emerald-400"
                  : "text-amber-700 dark:text-amber-400"
              }`}
            >
              {isApproved ? "Active / Approved" : "Pending approval"}
            </span>
          </div>
          <div className="p-3 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF]/70 dark:border-[#31384C]/70">
            <span className="text-[11px] font-medium text-[#5B657D] dark:text-slate-400 block">
              Environment
            </span>
            <span className="text-xs sm:text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC] mt-0.5 block">
              Production v1.0
            </span>
          </div>
        </div>
      </div>

      {/* Avatar Picker Dialog */}
      <AnimatePresence>
        {avatarDialogOpen && (
          <div className="fixed inset-0 z-[9990] flex items-end sm:items-center justify-center sm:p-5">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={() => setAvatarDialogOpen(false)}
              className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={avatarTitleId}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
              className="relative z-10 w-full sm:max-w-[480px] max-h-[90dvh] bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-t-[22px] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E0E4EF] dark:border-[#31384C] flex items-center justify-between">
                <h3 id={avatarTitleId} className="text-base font-bold text-[#171C31] dark:text-[#F3F4FC]">
                  Choose profile photo
                </h3>
                <button
                  type="button"
                  onClick={() => setAvatarDialogOpen(false)}
                  aria-label="Close photo dialog"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5B657D] hover:text-[#171C31] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-5">
                {/* Preview */}
                <div className="flex items-center gap-4 p-3.5 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C]">
                  <div className="w-14 h-14 rounded-xl bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] flex items-center justify-center text-base font-bold overflow-hidden shrink-0">
                    {draftAvatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={draftAvatar} alt="Preview" className="w-full h-full object-cover" />
                    ) : (
                      <span>{initials}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                      Preview
                    </p>
                    <p className="text-xs text-[#5B657D] dark:text-slate-400">
                      {draftAvatar ? "Custom image selected" : "Using initials avatar"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {draftAvatar && (
                      <button
                        type="button"
                        onClick={() => setDraftAvatar("")}
                        className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Remove
                      </button>
                    )}
                    {draftAvatar !== lastSavedImage && (
                      <button
                        type="button"
                        onClick={() => setDraftAvatar(lastSavedImage)}
                        className="min-h-[36px] px-2.5 rounded-lg text-xs font-semibold text-[#5B657D] hover:bg-slate-200/70 dark:hover:bg-slate-800 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset
                      </button>
                    )}
                  </div>
                </div>

                {/* Preset Grid + Initials + Google Photo */}
                <div className="grid grid-cols-4 gap-3">
                  {PRESET_AVATARS.map((url, idx) => {
                    const selected = draftAvatar === url;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setDraftAvatar(url)}
                        aria-label={`Select preset avatar ${idx + 1}`}
                        className={`relative aspect-square rounded-xl overflow-hidden border-2 transition cursor-pointer ${
                          selected
                            ? "border-[#4E54D8] ring-2 ring-[#4E54D8]/30"
                            : "border-[#E0E4EF] dark:border-[#31384C] hover:border-slate-400"
                        }`}
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={url} alt="" className="w-full h-full object-cover" />
                        {selected && (
                          <span className="absolute top-1 right-1 w-5 h-5 rounded-full bg-[#4E54D8] text-white flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    onClick={() => setDraftAvatar("")}
                    className={`aspect-square rounded-xl border-2 text-xs font-bold flex flex-col items-center justify-center gap-1 transition cursor-pointer ${
                      !draftAvatar
                        ? "border-[#4E54D8] bg-indigo-50/70 text-[#4E54D8] dark:bg-indigo-950/50 dark:text-indigo-300"
                        : "border-[#E0E4EF] dark:border-[#31384C] text-[#5B657D] hover:bg-slate-50 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="text-sm font-bold">{initials}</span>
                    <span className="text-[10px]">Initials</span>
                  </button>

                  {googlePhotoUrl && (
                    <button
                      type="button"
                      onClick={() => setDraftAvatar(googlePhotoUrl)}
                      className={`relative aspect-square rounded-xl overflow-hidden border-2 transition cursor-pointer ${
                        draftAvatar === googlePhotoUrl
                          ? "border-[#4E54D8] ring-2 ring-[#4E54D8]/30"
                          : "border-[#E0E4EF] dark:border-[#31384C] hover:border-slate-400"
                      }`}
                      title="Use Google photo"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={googlePhotoUrl} alt="Google profile" className="w-full h-full object-cover" />
                    </button>
                  )}
                </div>

                {/* Advanced Disclosure for Custom Image URL */}
                <details className="rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-[#F6F7FB] dark:bg-[#10121B] p-3">
                  <summary className="text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] cursor-pointer flex items-center justify-between list-none">
                    <span>Advanced: custom image URL</span>
                    <ChevronDown className="w-4 h-4 text-[#5B657D]" />
                  </summary>
                  <div className="mt-3">
                    <input
                      type="url"
                      value={draftAvatar}
                      onChange={(e) => setDraftAvatar(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="w-full min-h-[40px] px-3 py-2 text-xs rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-white dark:bg-[#191D2A] text-[#171C31] dark:text-[#F3F4FC] focus:outline-none focus:border-[#4E54D8]"
                    />
                  </div>
                </details>
              </div>

              <div className="px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-[#F6F7FB] dark:bg-[#10121B] border-t border-[#E0E4EF] dark:border-[#31384C] flex justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setAvatarDialogOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-white dark:bg-[#191D2A] text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={applyAvatar}
                  className="min-h-[40px] px-4 rounded-xl bg-[#4E54D8] hover:bg-[#3F45C4] text-white text-xs font-semibold cursor-pointer"
                >
                  Apply photo
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* View Permissions Dialog */}
      <AnimatePresence>
        {permissionsDialogOpen && (
          <div className="fixed inset-0 z-[9990] flex items-end sm:items-center justify-center sm:p-5">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={() => setPermissionsDialogOpen(false)}
              className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
            />
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={permTitleId}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
              className="relative z-10 w-full sm:max-w-[500px] max-h-[85dvh] bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-t-[22px] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden"
            >
              <div className="px-5 py-4 border-b border-[#E0E4EF] dark:border-[#31384C] flex items-center justify-between">
                <h3 id={permTitleId} className="text-base font-bold text-[#171C31] dark:text-[#F3F4FC]">
                  Role & site permissions
                </h3>
                <button
                  type="button"
                  onClick={() => setPermissionsDialogOpen(false)}
                  aria-label="Close permissions dialog"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5B657D] hover:text-[#171C31] dark:hover:text-white cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-sm">
                <div className="p-4 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] space-y-1.5">
                  <div className="text-xs font-semibold text-[#4E54D8] dark:text-indigo-300 uppercase">
                    {roleLabel}
                  </div>
                  <p className="text-xs sm:text-sm text-[#5B657D] dark:text-slate-300 leading-relaxed">
                    {ROLE_DESCRIPTIONS[role] || "Standard operational permissions."}
                  </p>
                </div>

                <div className="space-y-2">
                  <h4 className="text-xs font-semibold text-[#171C31] dark:text-slate-300">
                    Assigned web domains ({siteAccess.length})
                  </h4>
                  {siteAccess.length === 0 ? (
                    <p className="text-xs text-[#5B657D] dark:text-slate-400">
                      No domain-specific restrictions or assignments configured.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      {siteAccess.map((sa) => (
                        <span
                          key={sa.site.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C]"
                        >
                          <Globe className="w-3.5 h-3.5 text-[#4E54D8]" />
                          <span>{sa.site.name}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <div className="px-5 py-3.5 bg-[#F6F7FB] dark:bg-[#10121B] border-t border-[#E0E4EF] dark:border-[#31384C] flex justify-end">
                <button
                  type="button"
                  onClick={() => setPermissionsDialogOpen(false)}
                  className="min-h-[40px] px-4 rounded-xl bg-[#4E54D8] text-white text-xs font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
