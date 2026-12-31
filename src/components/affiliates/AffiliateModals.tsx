"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Check, Plus, RefreshCw, Search, Tag, UserCheck, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { AffiliateData } from "@/lib/affiliatesBoard";

export interface OwnerOption {
  id: string;
  name: string;
}

export interface AffiliateNetworkModalProps {
  isOpen: boolean;
  editingAffiliate: AffiliateData | null;
  allOwners: OwnerOption[];
  onClose: () => void;
  onOwnerCreated: (owner: OwnerOption) => void;
  onSaved: () => void;
}

export function AffiliateNetworkModal({
  isOpen,
  editingAffiliate,
  allOwners,
  onClose,
  onOwnerCreated,
  onSaved,
}: AffiliateNetworkModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [selectedOwnerIds, setSelectedOwnerIds] = useState<string[]>([]);
  const [ownerSearch, setOwnerSearch] = useState("");
  const [newOwnerName, setNewOwnerName] = useState("");
  const [creatingOwner, setCreatingOwner] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const openKey = isOpen ? (editingAffiliate?.id ?? "__new__") : null;
  const [prevKey, setPrevKey] = useState<string | null>(null);
  if (prevKey !== openKey) {
    setPrevKey(openKey);
    if (openKey !== null) {
      setError("");
      setOwnerSearch("");
      setNewOwnerName("");
      if (editingAffiliate) {
        setName(editingAffiliate.name);
        const ids =
          editingAffiliate.owners && editingAffiliate.owners.length > 0
            ? editingAffiliate.owners.map((o) => o.id)
            : editingAffiliate.ownerName
              ? editingAffiliate.ownerName
                  .split(",")
                  .map((s) => s.trim().toLowerCase())
                  .map((nm) => allOwners.find((o) => o.name.trim().toLowerCase() === nm)?.id)
                  .filter((x): x is string => Boolean(x))
              : [];
        setSelectedOwnerIds(ids);
      } else {
        setName("");
        setSelectedOwnerIds([]);
      }
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => {
      nameInputRef.current?.focus({ preventScroll: true });
    });
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submitting) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, submitting, onClose]);

  const filteredOwners = useMemo(() => {
    const q = ownerSearch.trim().toLowerCase();
    if (!q) return allOwners;
    return allOwners.filter((o) => o.name.toLowerCase().includes(q));
  }, [allOwners, ownerSearch]);

  const handleQuickCreateOwner = async () => {
    const trimmed = newOwnerName.trim().replace(/\s+/g, " ");
    if (!trimmed || creatingOwner) return;
    setCreatingOwner(true);
    try {
      const res = await fetch("/api/affiliate-owners", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create owner");
      const created: OwnerOption = { id: data.id, name: data.name };
      onOwnerCreated(created);
      setSelectedOwnerIds((prev) => (prev.includes(created.id) ? prev : [...prev, created.id]));
      setNewOwnerName("");
      toast.success(`Owner "${created.name}" created and selected`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to create owner");
    } finally {
      setCreatingOwner(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (!trimmed) {
      setError("Affiliate network name is required.");
      return;
    }
    if (!/^[a-zA-Z0-9 ]+$/.test(trimmed)) {
      setError("Only letters, numbers, and spaces are allowed for network names.");
      return;
    }

    setSubmitting(true);
    setError("");
    try {
      const isEdit = Boolean(editingAffiliate);
      const isUnregistered = Boolean(editingAffiliate?.id?.startsWith("unregistered:"));
      const endpoint =
        !isEdit || isUnregistered
          ? "/api/affiliates"
          : `/api/affiliates/${editingAffiliate!.id}`;
      const method = !isEdit || isUnregistered ? "POST" : "PATCH";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmed,
          ownerIds: selectedOwnerIds,
          ...(isUnregistered ? { upsertOwner: true } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save affiliate network");

      toast.success(isEdit ? `Updated "${trimmed}"` : `Added "${trimmed}"`);
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save affiliate network");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9990] flex items-end sm:items-center justify-center sm:p-5">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={() => !submitting && onClose()}
            className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
            className="relative z-10 w-full sm:max-w-[500px] max-h-[90dvh] bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-t-[22px] sm:rounded-[22px] shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between">
              <h2
                id={titleId}
                className="text-base font-bold text-[#171C30] dark:text-[#F1F3FA] flex items-center gap-2"
              >
                <Tag className="w-4 h-4 text-[#4751D7] dark:text-[#A8AEFF]" />
                <span>{editingAffiliate ? "Edit affiliate network" : "Add affiliate network"}</span>
              </h2>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                aria-label="Close network modal"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              id="affiliate-network-form"
              onSubmit={handleSubmit}
              className="flex-1 overflow-y-auto p-5 space-y-4"
            >
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="aff-network-name"
                  className="block text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA]"
                >
                  Network name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="aff-network-name"
                  ref={nameInputRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., BuyGoods"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D] focus:outline-none focus:border-[#4751D7]"
                />
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#171C30] dark:text-[#F1F3FA]">
                    Assigned owners ({selectedOwnerIds.length})
                  </span>
                  {selectedOwnerIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setSelectedOwnerIds([])}
                      className="text-[#5D6980] hover:text-rose-600 cursor-pointer"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {allOwners.length > 4 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#5D6980] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={ownerSearch}
                      onChange={(e) => setOwnerSearch(e.target.value)}
                      placeholder="Search owners…"
                      className="w-full h-9 pl-8 pr-3 text-xs rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D]"
                    />
                  </div>
                )}

                <div className="max-h-40 overflow-y-auto rounded-xl border border-[#E1E5EE] dark:border-[#30384E] divide-y divide-[#E1E5EE] dark:divide-[#30384E]">
                  {filteredOwners.length === 0 ? (
                    <p className="p-3 text-xs text-[#5D6980] dark:text-[#A8B3C8] text-center">
                      No owners yet — create one below.
                    </p>
                  ) : (
                    filteredOwners.map((owner) => {
                      const checked = selectedOwnerIds.includes(owner.id);
                      return (
                        <button
                          key={owner.id}
                          type="button"
                          onClick={() =>
                            setSelectedOwnerIds((prev) =>
                              prev.includes(owner.id)
                                ? prev.filter((id) => id !== owner.id)
                                : [...prev, owner.id]
                            )
                          }
                          className="w-full px-3 py-2.5 flex items-center justify-between text-xs font-medium hover:bg-[#F6F7FB] dark:hover:bg-[#10131D] cursor-pointer"
                        >
                          <span>{owner.name}</span>
                          <span
                            className={`w-4 h-4 rounded flex items-center justify-center border ${
                              checked
                                ? "bg-[#4751D7] border-[#4751D7] text-white"
                                : "border-slate-300 dark:border-slate-600"
                            }`}
                          >
                            {checked && <Check className="w-3 h-3 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>

                {/* Inline Quick Create Owner */}
                <div className="flex gap-2 pt-1">
                  <input
                    type="text"
                    value={newOwnerName}
                    onChange={(e) => setNewOwnerName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleQuickCreateOwner();
                      }
                    }}
                    placeholder="Quick create & assign owner…"
                    className="flex-1 h-9 px-3 text-xs rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D]"
                  />
                  <button
                    type="button"
                    onClick={handleQuickCreateOwner}
                    disabled={!newOwnerName.trim() || creatingOwner}
                    className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {creatingOwner ? "Adding…" : "Add owner"}
                  </button>
                </div>
              </div>
            </form>

            <div className="px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-[#F6F7FB] dark:bg-[#10131D] border-t border-[#E1E5EE] dark:border-[#30384E] flex justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="min-h-[40px] px-4 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="affiliate-network-form"
                disabled={submitting}
                className="min-h-[40px] px-5 rounded-xl bg-[#4751D7] hover:bg-[#3A43BE] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {submitting && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                <span>
                  {submitting
                    ? "Saving…"
                    : editingAffiliate
                      ? "Save changes"
                      : "Add affiliate"}
                </span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export interface AffiliateOwnerModalProps {
  isOpen: boolean;
  editingOwner: OwnerOption | null;
  onClose: () => void;
  onSaved: () => void;
}

export function AffiliateOwnerModal({
  isOpen,
  editingOwner,
  onClose,
  onSaved,
}: AffiliateOwnerModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const openKey = isOpen ? (editingOwner?.id ?? "__new_owner__") : null;
  const [prevKey, setPrevKey] = useState<string | null>(null);
  if (prevKey !== openKey) {
    setPrevKey(openKey);
    if (openKey !== null) {
      setError("");
      setName(editingOwner?.name || "");
    }
  }

  useEffect(() => {
    if (!isOpen) return;
    const raf = requestAnimationFrame(() => inputRef.current?.focus());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      cancelAnimationFrame(raf);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [isOpen, saving, onClose]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const trimmed = name.trim().replace(/\s+/g, " ");
    if (!trimmed) {
      setError("Owner name is required.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const isEdit = Boolean(editingOwner);
      const res = await fetch(
        isEdit ? `/api/affiliate-owners/${editingOwner!.id}` : "/api/affiliate-owners",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: trimmed }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save affiliate owner");

      toast.success(isEdit ? `Owner updated to "${trimmed}"` : `Owner "${trimmed}" created`);
      onSaved();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to save affiliate owner");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9990] flex items-end sm:items-center justify-center sm:p-5">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
            onClick={() => !saving && onClose()}
            className="fixed inset-0 bg-[#0B1120]/55 backdrop-blur-[4px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: prefersReducedMotion ? 0 : 0.22 }}
            className="relative z-10 w-full sm:max-w-[440px] bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E] rounded-t-[22px] sm:rounded-[22px] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between">
              <h2
                id={titleId}
                className="text-base font-bold text-[#171C30] dark:text-[#F1F3FA] flex items-center gap-2"
              >
                <UserCheck className="w-4 h-4 text-[#4751D7] dark:text-[#A8AEFF]" />
                <span>{editingOwner ? "Edit affiliate owner" : "Add affiliate owner"}</span>
              </h2>
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                aria-label="Close owner modal"
                className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {error && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-700 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="aff-owner-name"
                  className="block text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA]"
                >
                  Owner name <span className="text-rose-500">*</span>
                </label>
                <input
                  id="aff-owner-name"
                  ref={inputRef}
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., John Doe"
                  className="w-full min-h-[44px] px-3.5 py-2 text-sm rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D] focus:outline-none focus:border-[#4751D7]"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2 pb-[env(safe-area-inset-bottom)]">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={saving}
                  className="min-h-[40px] px-4 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[40px] px-5 rounded-xl bg-[#4751D7] hover:bg-[#3A43BE] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {saving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>{saving ? "Saving…" : editingOwner ? "Save changes" : "Add owner"}</span>
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
