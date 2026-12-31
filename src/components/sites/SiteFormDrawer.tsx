"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  Building2,
  Check,
  Globe,
  Layers,
  Link2,
  Plus,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "react-hot-toast";
import {
  COUNTRY_NAMES,
  DEFAULT_SITE_COUNTRY_PRESETS,
  clampArticlesPerProduct,
  parseSiteCountries,
} from "@/lib/geo-constants";
import {
  SiteCategory,
  SiteData,
  isValidHttpUrl,
  parseBridgeUrls,
  validateBridgeUrlsInput,
} from "@/lib/sitesBoard";
import SiteLogo from "@/components/SiteLogo";
import { Toggle } from "@/components/ui/toggle";
import ConfirmDialog from "@/components/ConfirmDialog";

export interface SiteFormDrawerProps {
  isOpen: boolean;
  editingSite: SiteData | null;
  focusField?: "name" | "bridge";
  allCategories: SiteCategory[];
  onClose: () => void;
  onSaved: (saved: SiteData, isEdit: boolean) => void;
}

interface SiteFormState {
  name: string;
  url: string;
  bridgeUrl: string;
  allowCountrySpecific: boolean;
  articlesPerProduct: number;
  countries: string[];
  categoryIds: string[];
}

function buildInitialForm(site: SiteData | null): SiteFormState {
  if (!site) {
    return {
      name: "",
      url: "",
      bridgeUrl: "",
      allowCountrySpecific: false,
      articlesPerProduct: 1,
      countries: [],
      categoryIds: [],
    };
  }
  return {
    name: site.name,
    url: site.url || "",
    bridgeUrl: site.bridgeUrl || "",
    allowCountrySpecific: Boolean(site.allowCountrySpecific),
    articlesPerProduct: clampArticlesPerProduct(site.articlesPerProduct ?? 1),
    countries: parseSiteCountries(site.countries),
    categoryIds: site.categories?.map((c) => c.id) || [],
  };
}

export default function SiteFormDrawer({
  isOpen,
  editingSite,
  focusField = "name",
  allCategories,
  onClose,
  onSaved,
}: SiteFormDrawerProps) {
  const prefersReducedMotion = useReducedMotion();
  const titleId = useId();
  const nameInputRef = useRef<HTMLInputElement>(null);
  const bridgeInputRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<SiteFormState>(() => buildInitialForm(editingSite));
  const [initialForm, setInitialForm] = useState<SiteFormState>(() =>
    buildInitialForm(editingSite)
  );
  const [countryInput, setCountryInput] = useState("");
  const [urlError, setUrlError] = useState("");
  const [bridgeUrlError, setBridgeUrlError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedCheck, setSavedCheck] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 580 : false
  );

  // Reset form state when drawer opens or target site changes
  const openKey = isOpen ? (editingSite?.id ?? "__new__") : null;
  const [prevOpenKey, setPrevOpenKey] = useState<string | null>(null);
  if (prevOpenKey !== openKey) {
    setPrevOpenKey(openKey);
    if (openKey !== null) {
      const next = buildInitialForm(editingSite);
      setForm(next);
      setInitialForm(next);
      setCountryInput("");
      setUrlError("");
      setBridgeUrlError("");
      setSubmitError("");
      setSavedCheck(false);
      setDiscardConfirmOpen(false);
    }
  }

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 580);
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = requestAnimationFrame(() => {
      if (focusField === "bridge") {
        bridgeInputRef.current?.focus({ preventScroll: true });
      } else {
        nameInputRef.current?.focus({ preventScroll: true });
      }
    });
    return () => {
      cancelAnimationFrame(raf);
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen, focusField]);

  const isDirty = useMemo(() => {
    if (!isOpen) return false;
    const aCats = [...form.categoryIds].sort().join(",");
    const bCats = [...initialForm.categoryIds].sort().join(",");
    const aCountries = [...form.countries].sort().join(",");
    const bCountries = [...initialForm.countries].sort().join(",");
    return (
      form.name.trim() !== initialForm.name.trim() ||
      form.url.trim() !== initialForm.url.trim() ||
      form.bridgeUrl.trim() !== initialForm.bridgeUrl.trim() ||
      form.allowCountrySpecific !== initialForm.allowCountrySpecific ||
      form.articlesPerProduct !== initialForm.articlesPerProduct ||
      aCats !== bCats ||
      aCountries !== bCountries
    );
  }, [form, initialForm, isOpen]);

  const requestClose = () => {
    if (saving) return;
    if (isDirty) {
      setDiscardConfirmOpen(true);
    } else {
      onClose();
    }
  };

  useEffect(() => {
    if (!isOpen || discardConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!saving) {
          if (isDirty) {
            setDiscardConfirmOpen(true);
          } else {
            onClose();
          }
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [isOpen, discardConfirmOpen, saving, isDirty, onClose]);

  const handleAddCountryCode = (rawInput?: string) => {
    const tokens = parseSiteCountries(rawInput ?? countryInput);
    if (tokens.length === 0) return;
    setForm((prev) => {
      const next = Array.from(new Set([...prev.countries, ...tokens]));
      return {
        ...prev,
        countries: next,
        allowCountrySpecific:
          prev.allowCountrySpecific || next.length > 0 || prev.articlesPerProduct > 1,
      };
    });
    if (rawInput === undefined) setCountryInput("");
  };

  const handleRemoveCountryCode = (code: string) => {
    setForm((prev) => ({
      ...prev,
      countries: prev.countries.filter((c) => c !== code),
    }));
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (saving) return;

    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setSubmitError("Site name is required.");
      nameInputRef.current?.focus();
      return;
    }
    if (!/^[a-zA-Z0-9 ]+$/.test(trimmedName)) {
      setSubmitError(
        "Special characters are not allowed. Only letters, numbers, and spaces are permitted."
      );
      nameInputRef.current?.focus();
      return;
    }
    if (form.url && !isValidHttpUrl(form.url)) {
      const msg = "Please enter a valid Site URL (must start with http:// or https://).";
      setUrlError(msg);
      setSubmitError(msg);
      return;
    }
    const bErr = validateBridgeUrlsInput(form.bridgeUrl);
    if (bErr) {
      setBridgeUrlError(bErr);
      setSubmitError(bErr);
      bridgeInputRef.current?.focus();
      return;
    }

    if (editingSite && !isDirty) {
      toast("No changes made.");
      onClose();
      return;
    }

    setSaving(true);
    setSubmitError("");

    try {
      const endpoint = editingSite ? `/api/sites/${editingSite.id}` : "/api/sites";
      const method = editingSite ? "PATCH" : "POST";

      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.error === "No changes made.") {
          toast("No changes made.");
          onClose();
          return;
        }
        throw new Error(data.error || "Failed to save site");
      }

      setSavedCheck(true);
      toast.success(editingSite ? "Site updated" : "Site created");
      setTimeout(() => {
        onSaved(data as SiteData, Boolean(editingSite));
      }, 320);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save site";
      setSubmitError(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <AnimatePresence>
        {isOpen && (
          <div className="fixed inset-0 z-[9985] flex items-end sm:items-stretch sm:justify-end">
            <motion.div
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              onClick={requestClose}
              className="fixed inset-0 bg-[#0B1120]/50 backdrop-blur-[4px]"
            />

            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              initial={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : isMobile
                    ? { y: "100%" }
                    : { x: "100%" }
              }
              animate={{ x: 0, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : isMobile
                    ? { y: "100%" }
                    : { x: "100%" }
              }
              transition={{
                duration: prefersReducedMotion ? 0 : 0.28,
                ease: [0.22, 1, 0.36, 1],
              }}
              className="relative z-10 w-full sm:w-[500px] sm:max-w-[92vw] max-h-[92dvh] sm:max-h-none sm:h-full bg-white dark:bg-[#191D2B] border-t sm:border-t-0 sm:border-l border-[#E1E5EE] dark:border-[#30384E] rounded-t-[22px] sm:rounded-none shadow-2xl flex flex-col overflow-hidden"
            >
              {/* Fixed Header */}
              <div className="px-5 py-4 sm:px-6 border-b border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <SiteLogo
                    url={form.url}
                    name={form.name || "Site"}
                    className="w-10 h-10 shrink-0"
                  />
                  <div className="min-w-0">
                    <h2
                      id={titleId}
                      className="text-base font-bold text-[#171C30] dark:text-[#F1F3FA] truncate"
                    >
                      {editingSite ? "Edit site" : "Add site"}
                    </h2>
                    <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] truncate">
                      Configure domains, bridge URLs, and product types.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={saving}
                  aria-label="Close site form"
                  className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-[#5D6980] hover:text-[#171C30] dark:text-[#A8B3C8] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Scrollable Body */}
              <form
                id="site-drawer-form"
                onSubmit={handleSave}
                className="flex-1 overflow-y-auto px-5 py-5 sm:px-6 space-y-5"
                noValidate
              >
                {submitError && (
                  <div
                    role="alert"
                    className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-start gap-2"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {/* Site Name */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="site-form-name"
                    className="block text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA]"
                  >
                    Site name <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-4 h-4 text-[#5D6980] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="site-form-name"
                      ref={nameInputRef}
                      type="text"
                      value={form.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (/[^a-zA-Z0-9 ]/.test(val)) {
                          toast.error(
                            "Special characters are not allowed. Letters, numbers, and spaces only.",
                            { id: "site-char-error" }
                          );
                        }
                        setForm((prev) => ({
                          ...prev,
                          name: val.replace(/[^a-zA-Z0-9 ]/g, ""),
                        }));
                        if (submitError) setSubmitError("");
                      }}
                      placeholder="e.g., Supplement Vibes"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-[#F6F7FB] dark:bg-[#10131D] text-[#171C30] dark:text-[#F1F3FA] focus:outline-none focus:border-[#4751D7] focus:ring-2 focus:ring-[#4751D7]/20"
                    />
                  </div>
                </div>

                {/* Primary URL */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="site-form-url"
                    className="block text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA]"
                  >
                    Primary domain URL
                  </label>
                  <div className="relative">
                    <Globe className="w-4 h-4 text-[#5D6980] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="site-form-url"
                      type="url"
                      value={form.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((prev) => ({ ...prev, url: val }));
                        setUrlError(
                          val && !isValidHttpUrl(val)
                            ? "Must start with http:// or https:// and be a valid URL"
                            : ""
                        );
                      }}
                      placeholder="https://example.com"
                      className={`w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border bg-[#F6F7FB] dark:bg-[#10131D] text-[#171C30] dark:text-[#F1F3FA] focus:outline-none focus:ring-2 ${
                        urlError
                          ? "border-rose-400 focus:ring-rose-500/20"
                          : "border-[#E1E5EE] dark:border-[#30384E] focus:border-[#4751D7] focus:ring-[#4751D7]/20"
                      }`}
                    />
                  </div>
                  {urlError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {urlError}
                    </p>
                  )}
                </div>

                {/* Bridge URLs */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="site-form-bridge"
                      className="text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA]"
                    >
                      Bridge URL(s)
                    </label>
                    <span className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8]">
                      Comma-separated for multiple
                    </span>
                  </div>
                  <div className="relative">
                    <Link2 className="w-4 h-4 text-[#5D6980] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      id="site-form-bridge"
                      ref={bridgeInputRef}
                      type="text"
                      value={form.bridgeUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setForm((prev) => ({ ...prev, bridgeUrl: val }));
                        setBridgeUrlError(validateBridgeUrlsInput(val));
                      }}
                      placeholder="https://presell.example.com"
                      className={`w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm rounded-xl border bg-[#F6F7FB] dark:bg-[#10131D] text-[#171C30] dark:text-[#F1F3FA] focus:outline-none focus:ring-2 ${
                        bridgeUrlError
                          ? "border-rose-400 focus:ring-rose-500/20"
                          : "border-[#E1E5EE] dark:border-[#30384E] focus:border-[#4751D7] focus:ring-[#4751D7]/20"
                      }`}
                    />
                  </div>
                  {bridgeUrlError && (
                    <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                      {bridgeUrlError}
                    </p>
                  )}
                  {form.bridgeUrl.trim() && !bridgeUrlError && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {parseBridgeUrls(form.bridgeUrl).map((b, i) => (
                        <span
                          key={i}
                          className="inline-flex items-center gap-1 text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800/60 px-2 py-0.5 rounded-lg"
                        >
                          <Link2 className="w-3 h-3" />
                          <span className="truncate max-w-[240px]">{b}</span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Product Types */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA]">
                      Product types
                    </span>
                    <span className="text-xs text-[#5D6980] dark:text-[#A8B3C8]">
                      {form.categoryIds.length} selected
                    </span>
                  </div>
                  {allCategories.length === 0 ? (
                    <p className="text-xs text-[#5D6980] dark:text-[#A8B3C8] italic">
                      No product types available.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 max-h-[156px] overflow-y-auto p-1">
                      {allCategories.map((cat) => (
                        <Toggle
                          key={cat.id}
                          checked={form.categoryIds.includes(cat.id)}
                          onChange={() =>
                            setForm((prev) => ({
                              ...prev,
                              categoryIds: prev.categoryIds.includes(cat.id)
                                ? prev.categoryIds.filter((id) => id !== cat.id)
                                : [...prev.categoryIds, cat.id],
                            }))
                          }
                          label={cat.name}
                        />
                      ))}
                    </div>
                  )}
                </div>

                {/* Articles per product & Countries */}
                <div className="p-4 rounded-xl bg-[#F6F7FB] dark:bg-[#10131D] border border-[#E1E5EE] dark:border-[#30384E] space-y-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-[#4751D7] dark:text-[#A8AEFF]" />
                        <span>Articles per product</span>
                      </div>
                      <p className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8] mt-0.5">
                        Slots allowed per product on this site.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => ({
                            ...p,
                            articlesPerProduct: Math.max(1, p.articlesPerProduct - 1),
                          }))
                        }
                        aria-label="Decrease articles per product"
                        className="w-9 h-9 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] font-bold text-sm flex items-center justify-center cursor-pointer"
                      >
                        -
                      </button>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        aria-label="Articles per product"
                        value={form.articlesPerProduct}
                        onChange={(e) => {
                          const v = clampArticlesPerProduct(e.target.value);
                          setForm((p) => ({
                            ...p,
                            articlesPerProduct: v,
                            allowCountrySpecific: p.allowCountrySpecific || v > 1,
                          }));
                        }}
                        className="w-12 h-9 text-center rounded-lg border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs font-bold"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setForm((p) => {
                            const v = Math.min(20, p.articlesPerProduct + 1);
                            return {
                              ...p,
                              articlesPerProduct: v,
                              allowCountrySpecific: p.allowCountrySpecific || v > 1,
                            };
                          })
                        }
                        aria-label="Increase articles per product"
                        className="w-9 h-9 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] font-bold text-sm flex items-center justify-center cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Countries / Languages */}
                  <div className="pt-3 border-t border-[#E1E5EE] dark:border-[#30384E] space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#171C30] dark:text-[#F1F3FA]">
                        Countries / languages
                      </span>
                      <span className="text-[#5D6980] dark:text-[#A8B3C8]">
                        {form.countries.length} configured
                      </span>
                    </div>

                    {form.countries.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {form.countries.map((code) => (
                          <span
                            key={code}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-[#191D2B] border border-[#E1E5EE] dark:border-[#30384E]"
                          >
                            <span>{code}</span>
                            {COUNTRY_NAMES[code] && (
                              <span className="text-[10px] text-[#5D6980] dark:text-[#A8B3C8]">
                                ({COUNTRY_NAMES[code]})
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleRemoveCountryCode(code)}
                              aria-label={`Remove ${code}`}
                              className="text-[#5D6980] hover:text-rose-600 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={countryInput}
                        onChange={(e) => setCountryInput(e.target.value.toUpperCase())}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCountryCode();
                          }
                        }}
                        placeholder="Add code (e.g. EN, DE, FR)…"
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCountryCode()}
                        disabled={!countryInput.trim()}
                        className="min-h-[38px] px-3 rounded-lg bg-[#4751D7] text-white text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Add
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {DEFAULT_SITE_COUNTRY_PRESETS.map((preset) => {
                        const added = form.countries.includes(preset);
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() =>
                              added
                                ? handleRemoveCountryCode(preset)
                                : handleAddCountryCode(preset)
                            }
                            className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer transition ${
                              added
                                ? "bg-[#4751D7] text-white border-[#4751D7]"
                                : "bg-white dark:bg-[#191D2B] border-[#E1E5EE] dark:border-[#30384E]"
                            }`}
                          >
                            {added ? `✓ ${preset}` : `+ ${preset}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Country-specific toggle */}
                  <div className="pt-3 border-t border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] block">
                        Allow country-specific articles
                      </span>
                      <span className="text-[11px] text-[#5D6980] dark:text-[#A8B3C8]">
                        Prevents conflict across different target countries.
                      </span>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={form.allowCountrySpecific}
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          allowCountrySpecific: !p.allowCountrySpecific,
                        }))
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                        form.allowCountrySpecific
                          ? "bg-[#4751D7]"
                          : "bg-slate-300 dark:bg-slate-700"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                          form.allowCountrySpecific ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </form>

              {/* Fixed Footer */}
              <div className="px-5 py-3.5 sm:px-6 pb-[max(0.875rem,env(safe-area-inset-bottom))] bg-[#F6F7FB] dark:bg-[#10131D] border-t border-[#E1E5EE] dark:border-[#30384E] flex items-center justify-end gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={requestClose}
                  disabled={saving}
                  className="min-h-[42px] px-4 rounded-xl border border-[#E1E5EE] dark:border-[#30384E] bg-white dark:bg-[#191D2B] text-xs font-semibold text-[#171C30] dark:text-[#F1F3FA] cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="site-drawer-form"
                  disabled={saving || savedCheck || !form.name.trim()}
                  className={`min-h-[42px] px-5 rounded-xl text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60 transition ${
                    savedCheck ? "bg-emerald-600" : "bg-[#4751D7] hover:bg-[#3A43BE]"
                  }`}
                >
                  {savedCheck ? (
                    <>
                      <Check className="w-4 h-4" />
                      Saved
                    </>
                  ) : saving ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      Saving…
                    </>
                  ) : editingSite ? (
                    "Save changes"
                  ) : (
                    "Add site"
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        isOpen={discardConfirmOpen}
        title="Discard unsaved changes?"
        message="You have unsaved changes in this site configuration. Discard them and close?"
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        variant="warning"
        onConfirm={() => {
          setDiscardConfirmOpen(false);
          onClose();
        }}
        onCancel={() => setDiscardConfirmOpen(false)}
      />
    </>
  );
}
