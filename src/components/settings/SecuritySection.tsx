"use client";

import React, { useState } from "react";
import { signOut } from "next-auth/react";
import { CheckCircle2, Info, Lock, LogOut, Monitor, Shield } from "lucide-react";
import ConfirmDialog from "@/components/ConfirmDialog";

function getClientDeviceLabel(): string {
  if (typeof navigator === "undefined") return "Current browser";
  const ua = navigator.userAgent || "";
  if (/android/i.test(ua)) return "Android device";
  if (/iphone|ipad|ipod/i.test(ua)) return "iOS / iPadOS device";
  if (/macintosh|mac os x/i.test(ua)) return "macOS workstation";
  if (/windows/i.test(ua)) return "Windows workstation";
  if (/linux/i.test(ua)) return "Linux workstation";
  return "Web browser";
}

export default function SecuritySection({ email }: { email?: string | null }) {
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const protocol =
    typeof window !== "undefined" ? window.location.protocol.replace(":", "").toUpperCase() : "HTTPS";
  const isHttps = protocol === "HTTPS";
  const deviceLabel = getClientDeviceLabel();

  const handleConfirmSignOut = async () => {
    setSigningOut(true);
    setConfirmSignOut(false);
    await signOut({ callbackUrl: "/auth/signin" });
  };

  return (
    <div className="space-y-6">
      <div className="bg-white dark:bg-[#191D2A] border border-[#E0E4EF] dark:border-[#31384C] rounded-2xl p-5 sm:p-6 shadow-2xs space-y-5">
        <div>
          <h2 className="text-[17px] sm:text-[18px] font-semibold text-[#171C31] dark:text-[#F3F4FC]">
            Authentication & active session
          </h2>
          <p className="text-sm text-[#5B657D] dark:text-slate-400 mt-0.5">
            Runtime session details and sign-out controls for this browser.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-[#F6F7FB] dark:bg-[#10121B] border border-[#E0E4EF] dark:border-[#31384C] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC]">
                  Google OAuth 2.0
                </span>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/60">
                  Verified
                </span>
              </div>
              <p className="text-xs text-[#5B657D] dark:text-slate-400">
                {email ? `Signed in as ${email}` : "Authenticated via Google Identity Services"}
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#171C31] dark:text-[#F3F4FC]">
              <Lock className="w-3.5 h-3.5 text-[#4E54D8] dark:text-indigo-400" />
              Transport: {protocol}
            </span>
            <p className="text-[11px] text-[#5B657D] dark:text-slate-400 mt-0.5">
              {isHttps ? "TLS encrypted connection" : "Local / unencrypted transport"}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="p-4 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-white dark:bg-[#10121B]/50 space-y-1">
            <span className="text-[11px] font-semibold text-[#5B657D] dark:text-slate-400 uppercase tracking-wider block">
              Current device
            </span>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC]">
              <Monitor className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400" />
              <span>{deviceLabel}</span>
            </div>
            <p className="text-xs text-[#5B657D] dark:text-slate-400">
              Session scoped to this browser profile
            </p>
          </div>

          <div className="p-4 rounded-xl border border-[#E0E4EF] dark:border-[#31384C] bg-white dark:bg-[#10121B]/50 space-y-1">
            <span className="text-[11px] font-semibold text-[#5B657D] dark:text-slate-400 uppercase tracking-wider block">
              Session state
            </span>
            <div className="flex items-center gap-2 text-sm font-semibold text-[#171C31] dark:text-[#F3F4FC]">
              <Shield className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              <span>Authenticated session active</span>
            </div>
            <p className="text-xs text-[#5B657D] dark:text-slate-400">
              Managed via NextAuth HTTP-only session cookie
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-[#E0E4EF] dark:border-[#31384C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#5B657D] dark:text-slate-400">
            <Info className="w-4 h-4 text-[#4E54D8] dark:text-indigo-400 shrink-0" />
            <span>
              Signing out terminates your current browser session and disconnects live notifications.
            </span>
          </div>

          <button
            type="button"
            disabled={signingOut}
            onClick={() => setConfirmSignOut(true)}
            className="min-h-[42px] px-4 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 dark:bg-rose-950/40 dark:hover:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60 text-xs font-semibold inline-flex items-center justify-center gap-2 transition cursor-pointer shrink-0 disabled:opacity-50"
          >
            <LogOut className="w-4 h-4" />
            <span>{signingOut ? "Signing out…" : "Sign out"}</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmSignOut}
        title="Sign out of ArticleFlow"
        message="Are you sure you want to end your current session on this device? Any unsaved changes on this page will be lost."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        variant="danger"
        onConfirm={handleConfirmSignOut}
        onCancel={() => setConfirmSignOut(false)}
      />
    </div>
  );
}
