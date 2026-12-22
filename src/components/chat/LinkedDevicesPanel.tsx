"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Copy,
  KeyRound,
  Laptop,
  Loader2,
  LogOut,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Trash2,
} from "lucide-react";
import { toast } from "react-hot-toast";
import { useChat } from "@/context/ChatContext";
import {
  decryptKeyBackup,
  encryptKeyBackup,
  exportAllCachedRoomKeys,
  generateRecoveryKeyString,
  importRoomKeysBulk,
} from "@/lib/chat/crypto";

interface LinkedDevice {
  id: string;
  deviceLabel: string;
  browser?: string;
  os?: string;
  verified: boolean;
  revokedAt: string | null;
  lastActiveAt: string;
  createdAt: string;
}

interface BackupMeta {
  exists: boolean;
  keyCount: number;
  updatedAt: string | null;
  backup?: {
    salt: string;
    iv: string;
    ciphertext: string;
    iterations: number;
    keyCount: number;
    updatedAt: string;
  } | null;
}

function formatRelative(iso?: string | null): string {
  if (!iso) return "Unknown";
  const diffMs = Date.now() - new Date(iso).getTime();
  const min = Math.floor(diffMs / 60_000);
  if (min < 1) return "Active just now";
  if (min < 60) return `${min}m ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString([], { month: "short", day: "numeric" });
}

function isMobileOs(os?: string): boolean {
  return Boolean(os && /android|iphone|ipad|ios/i.test(os));
}

export default function LinkedDevicesPanel({
  focusMode,
  onRecovered,
}: {
  focusMode?: "devices" | "recovery";
  onRecovered?: () => void;
}) {
  const { deviceId, refreshConversations, retryDecryptAll } = useChat();
  const [devices, setDevices] = useState<LinkedDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Encrypted key backup state
  const [backupMeta, setBackupMeta] = useState<BackupMeta>({ exists: false, keyCount: 0, updatedAt: null });
  const [passphrase, setPassphrase] = useState("");
  const [restoreInput, setRestoreInput] = useState("");
  const [backupBusy, setBackupBusy] = useState(false);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [showRestoreBox, setShowRestoreBox] = useState(focusMode === "recovery");

  const loadDevices = useCallback(async () => {
    setLoading(true);
    try {
      const [devRes, bakRes] = await Promise.all([
        fetch("/api/chat/devices"),
        fetch("/api/chat/devices/backup"),
      ]);
      if (devRes.ok) {
        const d = await devRes.json();
        setDevices(Array.isArray(d?.devices) ? d.devices : []);
      }
      if (bakRes.ok) {
        const b = await bakRes.json();
        setBackupMeta({
          exists: Boolean(b?.exists),
          keyCount: Number(b?.backup?.keyCount || 0),
          updatedAt: b?.updatedAt || b?.backup?.updatedAt || null,
          backup: b?.backup || null,
        });
      }
    } catch {
      toast.error("Could not load linked devices");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDevices();
  }, [loadDevices]);

  const handleDeviceAction = async (id: string, action: "VERIFY" | "REVOKE") => {
    setBusyId(`${id}:${action}`);
    try {
      const res = await fetch("/api/chat/devices", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceId: id, action }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err?.error || "Action failed");
      }
      toast.success(action === "VERIFY" ? "Device approved & verified" : "Device logged out and revoked");
      await loadDevices();
      if (action === "VERIFY") {
        await refreshConversations();
        await retryDecryptAll?.();
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Failed to update device");
    } finally {
      setBusyId(null);
    }
  };

  const handleCreateBackup = async () => {
    const key = passphrase.trim();
    if (key.length < 8) {
      toast.error("Enter or generate a recovery key (at least 8 characters)");
      return;
    }
    setBackupBusy(true);
    try {
      const localKeys = await exportAllCachedRoomKeys();
      const payload = await encryptKeyBackup(key, localKeys);
      const res = await fetch("/api/chat/devices/backup", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Failed to save encrypted backup");
      toast.success(`Backed up ${payload.keyCount} room key${payload.keyCount === 1 ? "" : "s"} securely`);
      await loadDevices();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Backup failed");
    } finally {
      setBackupBusy(false);
    }
  };

  const handleRestoreBackup = async () => {
    const key = restoreInput.trim();
    if (!key) {
      toast.error("Enter your recovery key");
      return;
    }
    if (!backupMeta.backup) {
      toast.error("No encrypted backup found for this account");
      return;
    }
    setRestoreBusy(true);
    try {
      const keys = await decryptKeyBackup(key, backupMeta.backup);
      const count = await importRoomKeysBulk(keys);
      toast.success(`Restored ${count} encryption key${count === 1 ? "" : "s"} — decrypting history...`);
      setRestoreInput("");
      await refreshConversations();
      await retryDecryptAll?.();
      onRecovered?.();
    } catch {
      toast.error("Wrong recovery key or corrupted backup");
    } finally {
      setRestoreBusy(false);
    }
  };

  const handleDeleteBackup = async () => {
    setBackupBusy(true);
    try {
      const res = await fetch("/api/chat/devices/backup", { method: "DELETE" });
      if (!res.ok) throw new Error("Could not delete backup");
      toast.success("Encrypted backup removed");
      await loadDevices();
    } catch {
      toast.error("Failed to remove backup");
    } finally {
      setBackupBusy(false);
    }
  };

  const activeDevices = devices.filter((d) => !d.revokedAt);
  const revokedDevices = devices.filter((d) => d.revokedAt);

  return (
    <div className="space-y-4 text-xs">
      {/* Recovery Key & Encrypted Backup Card */}
      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <KeyRound className="w-4 h-4 text-[#8B7CFF] shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-slate-900 dark:text-[#F3F5F7]">
                Encrypted Key Backup
              </p>
              <p className="text-[11px] text-slate-500 dark:text-[#A3ACB8]">
                {backupMeta.exists
                  ? `${backupMeta.keyCount} key${backupMeta.keyCount === 1 ? "" : "s"} backed up · ${formatRelative(backupMeta.updatedAt)}`
                  : "Back up your chat keys with PBKDF2 + AES-GCM-256 to restore history on new devices."}
              </p>
            </div>
          </div>
          {backupMeta.exists && (
            <button
              type="button"
              onClick={handleDeleteBackup}
              disabled={backupBusy}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 cursor-pointer shrink-0"
              title="Remove encrypted backup"
              aria-label="Remove encrypted backup"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowRestoreBox(false)}
            className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
              !showRestoreBox
                ? "bg-[#8EAAC4] text-[#0B0D10]"
                : "bg-white dark:bg-[#0B0D10] text-slate-600 dark:text-[#A3ACB8] border border-slate-200 dark:border-[#2A313B]"
            }`}
          >
            Back up keys
          </button>
          <button
            type="button"
            onClick={() => setShowRestoreBox(true)}
            className={`flex-1 py-1.5 rounded-lg text-[11px] font-semibold cursor-pointer transition ${
              showRestoreBox
                ? "bg-[#8EAAC4] text-[#0B0D10]"
                : "bg-white dark:bg-[#0B0D10] text-slate-600 dark:text-[#A3ACB8] border border-slate-200 dark:border-[#2A313B]"
            }`}
          >
            Restore history
          </button>
        </div>

        {!showRestoreBox ? (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                placeholder="Generate or enter recovery key..."
                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl bg-white dark:bg-[#0B0D10] border border-slate-200 dark:border-[#2A313B] text-[12px] font-mono text-slate-900 dark:text-[#F3F5F7] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
              />
              {passphrase && (
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(passphrase);
                    setCopiedKey(true);
                    setTimeout(() => setCopiedKey(false), 1800);
                    toast.success("Recovery key copied");
                  }}
                  className="p-2 rounded-xl border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#0B0D10] text-slate-600 dark:text-[#A3ACB8] cursor-pointer shrink-0"
                  title="Copy recovery key"
                  aria-label="Copy recovery key"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5 text-[#35C98A]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const gen = generateRecoveryKeyString();
                  setPassphrase(gen);
                }}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-[#2A313B] bg-white dark:bg-[#0B0D10] text-[11px] font-semibold text-slate-700 dark:text-[#F3F5F7] hover:border-[#8EAAC4] cursor-pointer"
              >
                Generate key
              </button>
              <button
                type="button"
                disabled={backupBusy || passphrase.trim().length < 8}
                onClick={handleCreateBackup}
                className="flex-1 py-1.5 rounded-lg bg-[#8B7CFF] hover:bg-[#7A6BF0] text-white text-[11px] font-bold disabled:opacity-45 cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {backupBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>Save encrypted backup</span>
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              Store your recovery key somewhere safe. The server never sees your key or unencrypted room keys.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {!backupMeta.exists ? (
              <p className="text-[11px] text-amber-600 dark:text-[#F4B740]">
                No encrypted backup exists yet. Open your previously verified browser and create a backup first.
              </p>
            ) : (
              <>
                <input
                  type="text"
                  value={restoreInput}
                  onChange={(e) => setRestoreInput(e.target.value)}
                  placeholder="Enter your recovery key (XXXX-XXXX-...)"
                  className="w-full px-2.5 py-2 rounded-xl bg-white dark:bg-[#0B0D10] border border-slate-200 dark:border-[#2A313B] text-[12px] font-mono text-slate-900 dark:text-[#F3F5F7] focus:outline-none focus:ring-2 focus:ring-[#8B7CFF]/40"
                />
                <button
                  type="button"
                  disabled={restoreBusy || !restoreInput.trim()}
                  onClick={handleRestoreBackup}
                  className="w-full py-2 rounded-lg bg-[#8EAAC4] hover:bg-[#A7BED3] text-[#0B0D10] text-[11px] font-bold disabled:opacity-45 cursor-pointer inline-flex items-center justify-center gap-1.5"
                >
                  {restoreBusy && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Restore chat history</span>
                </button>
              </>
            )}
          </div>
        )}
      </div>

      {/* Active Linked Devices */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[10.5px] font-bold uppercase tracking-wider text-slate-500 dark:text-[#A3ACB8]">
            Linked Devices ({activeDevices.length})
          </p>
          <button
            type="button"
            onClick={loadDevices}
            disabled={loading}
            className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-slate-500 dark:text-[#A3ACB8] hover:text-slate-900 dark:hover:text-[#F3F5F7] cursor-pointer"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loading ? (
          <div className="py-6 text-center text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin inline mr-1.5" /> Loading devices...
          </div>
        ) : activeDevices.length === 0 ? (
          <p className="py-4 text-center text-slate-400">No linked devices registered yet.</p>
        ) : (
          <div className="space-y-1.5">
            {activeDevices.map((d) => {
              const isCurrent = d.id === deviceId;
              const Mobile = isMobileOs(d.os);
              return (
                <div
                  key={d.id}
                  className="p-2.5 rounded-xl bg-slate-50 dark:bg-[#15191F] border border-slate-200 dark:border-[#2A313B] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="w-8 h-8 rounded-xl bg-white dark:bg-[#1C222B] border border-slate-200 dark:border-[#2A313B] flex items-center justify-center shrink-0 text-slate-600 dark:text-[#A3ACB8]">
                        {Mobile ? <Smartphone className="w-4 h-4" /> : <Laptop className="w-4 h-4" />}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p className="font-semibold text-slate-900 dark:text-[#F3F5F7] truncate">
                            {d.deviceLabel}
                          </p>
                          {isCurrent && (
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-[#8B7CFF]/15 text-[#8B7CFF]">
                              This device
                            </span>
                          )}
                        </div>
                        <p className="text-[10.5px] text-slate-500 dark:text-[#77818E]">
                          {[d.browser, d.os].filter(Boolean).join(" · ")} · {formatRelative(d.lastActiveAt)}
                        </p>
                        <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold">
                          {d.verified ? (
                            <span className="inline-flex items-center gap-1 text-[#35C98A]">
                              <ShieldCheck className="w-3 h-3" /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 dark:text-[#F4B740]">
                              <ShieldAlert className="w-3 h-3" /> Needs verification
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!d.verified && (
                      <button
                        type="button"
                        disabled={busyId === `${d.id}:VERIFY`}
                        onClick={() => handleDeviceAction(d.id, "VERIFY")}
                        className="flex-1 py-1.5 rounded-lg bg-[#35C98A]/15 hover:bg-[#35C98A]/25 text-[#35C98A] text-[11px] font-semibold cursor-pointer"
                      >
                        {busyId === `${d.id}:VERIFY` ? "Verifying..." : "Approve device"}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busyId === `${d.id}:REVOKE`}
                      onClick={() => handleDeviceAction(d.id, "REVOKE")}
                      className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-500/30 bg-rose-500/5 hover:bg-rose-500/15 text-rose-600 dark:text-[#F06A78] text-[11px] font-semibold cursor-pointer ml-auto"
                    >
                      <LogOut className="w-3 h-3" />
                      <span>{busyId === `${d.id}:REVOKE` ? "Removing..." : "Log out"}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {revokedDevices.length > 0 && (
        <div className="space-y-1.5 opacity-70">
          <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
            Revoked ({revokedDevices.length})
          </p>
          {revokedDevices.slice(0, 4).map((d) => (
            <div
              key={d.id}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-100/60 dark:bg-[#101318] border border-slate-200/60 dark:border-[#2A313B] text-[10.5px]"
            >
              <span className="truncate text-slate-500 dark:text-[#77818E]">{d.deviceLabel}</span>
              <span className="text-rose-500 font-semibold shrink-0">Revoked</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
