"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Globe,
  MoreHorizontal,
  Plus,
  Pencil,
  Trash2,
  X,
  Building2,
  Link2,
  ShoppingBag,
  Tag,
  AlertCircle,
  ExternalLink,
  Layers,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { Toggle } from "@/components/ui/toggle";
import { toast } from "react-hot-toast";
import ConfirmDialog from "@/components/ConfirmDialog";
import { useSession } from "next-auth/react";
import SiteLogo from "@/components/SiteLogo";
import LoadingScreen from "@/components/LoadingScreen";
import { slugifySite } from "@/lib/siteUtils";
import {
  COUNTRY_NAMES,
  DEFAULT_SITE_COUNTRY_PRESETS,
  clampArticlesPerProduct,
  parseSiteCountries,
} from "@/lib/geo-constants";

interface Category {
  id: string;
  name: string;
}

interface SiteData {
  id: string;
  name: string;
  slug?: string;
  url: string | null;
  bridgeUrl?: string | null;
  allowCountrySpecific?: boolean;
  articlesPerProduct?: number;
  countries?: string[];
  productsCount: number;
  categoriesCount: number;
  linksCount: number;
  categories: Category[];
}

export default function SitesPage() {
  const { data: session } = useSession();
  const isAdmin =
    session?.user?.role === "SUPER_ADMIN" ||
    session?.user?.role === "ADMIN" ||
    session?.user?.role === "LINKER";

  const [sites, setSites] = useState<SiteData[]>([]);
  const [allCategories, setAllCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  // Confirm dialog state
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<(() => void) | null>(null);
  const [confirmMsg, setConfirmMsg] = useState("");

  const openConfirm = (message: string, action: () => void) => {
    setConfirmMsg(message);
    setConfirmAction(() => action);
    setConfirmOpen(true);
  };

  // Modal state
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingSiteId, setEditingSiteId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [form, setForm] = useState({
    name: "",
    url: "",
    bridgeUrl: "",
    allowCountrySpecific: false,
    articlesPerProduct: 1,
    countries: [] as string[],
    categoryIds: [] as string[],
  });
  const [countryInput, setCountryInput] = useState("");
  const [urlError, setUrlError] = useState("");
  const [bridgeUrlError, setBridgeUrlError] = useState("");

  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const [expandedSiteCategories, setExpandedSiteCategories] = useState<Record<string, boolean>>({});

  const toggleExpandCategories = (siteId: string, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setExpandedSiteCategories((prev) => ({
      ...prev,
      [siteId]: !prev[siteId],
    }));
  };

  const fetchSites = (showLoading = true) => {
    if (showLoading) setLoading(true);
    fetch("/api/sites")
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) {
          setSites(data);
        } else {
          setSites([]);
          if (data && data.error) toast.error(data.error);
        }
      })
      .catch((err) => {
        setSites([]);
        console.error("Failed to load sites", err);
      })
      .finally(() => {
        if (showLoading) setLoading(false);
      });
  };

  const fetchCategories = () => {
    fetch("/api/categories")
      .then((r) => r.json())
      .then((data) => {
        const raw = Array.isArray(data) ? data : [];
        setAllCategories(
          raw.filter((c: Category) => c && c.name && !/^(n\/?a|none|null|na)$/i.test(c.name.trim()))
        );
      });
  };

  useEffect(() => {
    fetchSites(true);
    fetchCategories();
  }, []);

  const getBridgeUrlsList = (input?: string | null): string[] => {
    if (!input) return [];
    return input
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);
  };

  const validateBridgeUrls = (input: string): string => {
    if (!input || !input.trim()) return "";
    const urls = input
      .split(/[\n,]+/)
      .map((u) => u.trim())
      .filter(Boolean);
    for (const u of urls) {
      if (!isValidUrl(u)) {
        return `"${u}" is not a valid URL (must start with http:// or https://)`;
      }
    }
    return "";
  };

  const openAddModal = () => {
    setEditingSiteId(null);
    setForm({
      name: "",
      url: "",
      bridgeUrl: "",
      allowCountrySpecific: false,
      articlesPerProduct: 1,
      countries: [],
      categoryIds: [],
    });
    setCountryInput("");
    setError("");
    setUrlError("");
    setBridgeUrlError("");
    setShowModal(true);
  };

  const openEditModal = (s: SiteData) => {
    setEditingSiteId(s.id);
    setForm({
      name: s.name,
      url: s.url || "",
      bridgeUrl: s.bridgeUrl || "",
      allowCountrySpecific: Boolean(s.allowCountrySpecific),
      articlesPerProduct: clampArticlesPerProduct(s.articlesPerProduct ?? 1),
      countries: parseSiteCountries(s.countries),
      categoryIds: s.categories?.map((c) => c.id) || [],
    });
    setCountryInput("");
    setError("");
    setUrlError("");
    setBridgeUrlError("");
    setShowModal(true);
    setActiveDropdown(null);
  };

  const handleAddCountryCode = (rawInput?: string) => {
    const tokens = parseSiteCountries(rawInput ?? countryInput);
    if (tokens.length === 0) return;
    setForm((prev) => {
      const next = Array.from(new Set([...prev.countries, ...tokens]));
      return {
        ...prev,
        countries: next,
        allowCountrySpecific: prev.allowCountrySpecific || next.length > 0 || prev.articlesPerProduct > 1,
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

  const handleDelete = async (id: string) => {
    setActiveDropdown(null);
    openConfirm(
      "Are you sure you want to delete this site? All associated products and data will be lost.",
      async () => {
        try {
          const res = await fetch(`/api/sites/${id}`, { method: "DELETE" });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || "Failed to delete site");

          toast.success("Site deleted successfully!");
          fetchSites(false);
        } catch (e: any) {
          toast.error(e.message || "Failed to delete site");
        }
      }
    );
  };

  const isValidUrl = (url: string) => {
    if (!url) return true;
    try {
      if (!/^https?:\/\//i.test(url)) return false;
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };

  const handleSaveSite = async () => {
    if (urlError) {
      setError("Please fix the Site URL validation error before saving.");
      return;
    }
    if (bridgeUrlError) {
      setError("Please fix the Bridge Site URL validation error before saving.");
      return;
    }
    const trimmedName = form.name.trim();
    if (!trimmedName) {
      setError("Site name is required.");
      return;
    }
    if (!/^[a-zA-Z0-9 ]+$/.test(trimmedName)) {
      setError("Special characters are not allowed. Only letters, numbers, and spaces are permitted for site names.");
      toast.error("Special characters are not allowed. Only letters, numbers, and spaces are permitted.", { id: "site-char-error" });
      return;
    }
    if (form.url && !isValidUrl(form.url)) {
      setError("Please enter a valid Site URL (must start with http:// or https://)");
      return;
    }

    const bridgeErr = validateBridgeUrls(form.bridgeUrl);
    if (bridgeErr) {
      setError(bridgeErr);
      setBridgeUrlError(bridgeErr);
      return;
    }

    if (editingSiteId) {
      const currentSite = sites.find((s) => s.id === editingSiteId);
      if (currentSite) {
        const nameSame = form.name.trim() === (currentSite.name || "").trim();
        const urlSame = (form.url || "").trim() === (currentSite.url || "").trim();
        const bridgeUrlSame = (form.bridgeUrl || "").trim() === (currentSite.bridgeUrl || "").trim();

        const currentCatIds = (currentSite.categories || []).map((c) => c.id).sort();
        const formCatIds = [...form.categoryIds].sort();
        const categoriesSame =
          currentCatIds.length === formCatIds.length &&
          currentCatIds.every((id, idx) => id === formCatIds[idx]);
        const countrySpecificSame = Boolean(form.allowCountrySpecific) === Boolean(currentSite.allowCountrySpecific);
        const articlesPerProductSame =
          clampArticlesPerProduct(form.articlesPerProduct) === clampArticlesPerProduct(currentSite.articlesPerProduct ?? 1);
        const curCountries = parseSiteCountries(currentSite.countries);
        const formCountries = parseSiteCountries(form.countries);
        const countriesSame =
          curCountries.length === formCountries.length &&
          curCountries.every((c, idx) => c === formCountries[idx]);

        if (
          nameSame &&
          urlSame &&
          bridgeUrlSame &&
          categoriesSame &&
          countrySpecificSame &&
          articlesPerProductSame &&
          countriesSame
        ) {
          toast.error("No changes made.");
          setShowModal(false);
          return;
        }
      }
    }

    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const url = editingSiteId ? `/api/sites/${editingSiteId}` : "/api/sites";
      const method = editingSiteId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.error === "No changes made.") {
          toast.error("No changes made.");
          setShowModal(false);
          return;
        }
        throw new Error(data.error);
      }

      fetchSites(false);
      toast.success(editingSiteId ? "Site updated successfully!" : "Site created successfully!");
      setShowModal(false);
    } catch (e: any) {
      setError(e.message || "Failed to save site");
    } finally {
      setSaving(false);
    }
  };

  const toggleCategory = (catId: string) => {
    setForm((prev) => ({
      ...prev,
      categoryIds: prev.categoryIds.includes(catId)
        ? prev.categoryIds.filter((id) => id !== catId)
        : [...prev.categoryIds, catId],
    }));
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-[1600px] mx-auto min-h-screen bg-[#FAF9F5] text-[#4A4A4A]">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold text-[#4A4A4A] tracking-tight flex items-center gap-2">
              <Building2 className="w-6 h-6 text-[#6D8196]" />
              Sites
            </h1>
            {!isAdmin ? (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                <ShieldCheck className="w-3 h-3" />
                Assigned Sites ({sites.length})
              </span>
            ) : (
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                All Sites ({sites.length})
              </span>
            )}
          </div>
          <p className="text-[#737373] text-sm mt-0.5 font-medium">
            {isAdmin
              ? "Manage websites, domains, product types, and assignments"
              : "Websites assigned to you - click any site to view all its articles and posting dates"}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={openAddModal}
            className="px-4 py-2.5 bg-[#6D8196] text-white rounded-xl text-xs font-bold hover:bg-[#5A6D81] active:scale-[0.98] shadow-xs transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Site
          </button>
        )}
      </div>

      {/* Grid Content */}
      {loading ? (
        <div className="py-16">
          <LoadingScreen
            message="Loading authorized sites..."
            subtext="Fetching connected domains and product type assignments"
            size="md"
          />
        </div>
      ) : !Array.isArray(sites) || sites.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#CBCBCB]/60 p-16 text-center shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-[#6D8196]/15 text-[#3D4F61] flex items-center justify-center mx-auto mb-3">
            <Globe className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-[#4A4A4A]">No Sites Configured</h3>
          <p className="text-xs text-[#737373] font-medium mt-1">Get started by creating your first website configuration.</p>
          {isAdmin && (
            <button
              onClick={openAddModal}
              className="mt-4 px-4 py-2 bg-[#6D8196] text-white rounded-xl text-xs font-bold hover:bg-[#5A6D81] transition cursor-pointer"
            >
              Add First Site
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {(Array.isArray(sites) ? sites : []).map((site) => (
            <div
              key={site.id}
              className="bg-white border border-[#CBCBCB]/60 hover:border-[#6D8196] rounded-2xl p-5 shadow-xs hover:shadow-sm transition-all group relative flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between mb-3">
                  <div className="flex items-center gap-3">
                    <SiteLogo url={site.url} name={site.name} className="w-10 h-10" />
                    <div>
                      <Link
                        href={`/sites/${site.slug || slugifySite(site.name)}`}
                        className="hover:text-[#6D8196] transition block"
                      >
                        <h3 className="text-sm font-bold text-[#4A4A4A] leading-tight hover:underline flex items-center gap-1">
                          <span>{site.name}</span>
                          <ArrowUpRight className="w-3 h-3 text-[#6D8196] opacity-0 group-hover:opacity-100 transition-opacity" />
                        </h3>
                      </Link>
                      {site.url && (
                        <a
                          href={site.url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-[#6D8196] hover:text-[#4A4A4A] hover:underline font-semibold flex items-center gap-1 mt-0.5"
                        >
                          <span className="truncate max-w-[150px]">{site.url.replace(/^https?:\/\//, "")}</span>
                          <ExternalLink className="w-2.5 h-2.5 opacity-60" />
                        </a>
                      )}
                      {site.bridgeUrl && (
                        <div className="flex items-center gap-1 mt-1.5 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bridge:</span>
                          {getBridgeUrlsList(site.bridgeUrl).map((bUrl, idx) => (
                            <a
                              key={idx}
                              href={bUrl}
                              target="_blank"
                              rel="noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-[10px] text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 px-1.5 py-0.5 rounded-md font-semibold inline-flex items-center gap-1 transition"
                              title={`Bridge Site URL: ${bUrl}`}
                            >
                              <Link2 className="w-2.5 h-2.5 text-emerald-600" />
                              <span className="truncate max-w-[120px]">{bUrl.replace(/^https?:\/\//, "")}</span>
                              <ExternalLink className="w-2 h-2 opacity-60" />
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Dropdown Container */}
                  {isAdmin && (
                    <div className="relative">
                      <button
                        onClick={() => setActiveDropdown(activeDropdown === site.id ? null : site.id)}
                        className="w-8 h-8 rounded-lg text-slate-400 hover:text-[#4A4A4A] hover:bg-[#FAF9F5] flex items-center justify-center transition focus:outline-none cursor-pointer"
                      >
                        <MoreHorizontal className="w-4 h-4" />
                      </button>
                      {activeDropdown === site.id && (
                        <div className="absolute right-0 mt-1 w-36 bg-white rounded-xl shadow-lg border border-[#CBCBCB]/60 py-1 z-10 animate-fadeIn">
                          <button
                            onClick={() => openEditModal(site)}
                            className="w-full text-left px-3.5 py-2 text-xs font-bold text-[#4A4A4A] hover:bg-[#FAF9F5] flex items-center gap-2 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5 text-slate-400" />
                            Edit Site
                          </button>
                          <button
                            onClick={() => handleDelete(site.id)}
                            className="w-full text-left px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                            Delete Site
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Product Type / Categories Section */}
                {(() => {
                  const validCategories = (site.categories || []).filter(
                    (c) => c && c.name && !/^(n\/?a|none|null|na)$/i.test(c.name.trim())
                  );
                  const isExpanded = !!expandedSiteCategories[site.id];
                  const maxPreview = 5;
                  const displayedCategories = isExpanded
                    ? validCategories
                    : validCategories.slice(0, maxPreview);
                  const remainingCount = validCategories.length - maxPreview;

                  return (
                    <div className="mb-3 mt-1">
                      {/* Section Header with Total Count */}
                      <div className="flex items-center justify-between mb-1.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#737373] uppercase tracking-wider">
                          <Layers className="w-3 h-3 text-[#6D8196]" />
                          <span>Product Types</span>
                          <span className="px-1.5 py-0.2 rounded-full text-[10px] font-extrabold bg-[#6D8196]/10 text-[#3D4F61] border border-[#6D8196]/20">
                            {validCategories.length}
                          </span>
                        </div>
                        {validCategories.length > maxPreview && (
                          <button
                            type="button"
                            onClick={(e) => toggleExpandCategories(site.id, e)}
                            className="text-[11px] font-bold text-[#6D8196] hover:text-[#4A4A4A] transition hover:underline cursor-pointer"
                          >
                            {isExpanded ? "Show less" : `+${remainingCount} more`}
                          </button>
                        )}
                      </div>

                      {/* Pills Display */}
                      {validCategories.length > 0 ? (
                        <div
                          className={`flex flex-wrap gap-1.5 transition-all ${
                            isExpanded
                              ? "max-h-48 overflow-y-auto p-1.5 bg-[#FAF9F5] rounded-xl border border-[#CBCBCB]/60"
                              : ""
                          }`}
                        >
                          {displayedCategories.map((c) => (
                            <span
                              key={c.id}
                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-[#FAF9F5] text-[#4A4A4A] border border-[#CBCBCB] shadow-2xs hover:border-[#6D8196] transition"
                              title={c.name}
                            >
                              {c.name}
                            </span>
                          ))}
                          {!isExpanded && remainingCount > 0 && (
                            <button
                              type="button"
                              onClick={(e) => toggleExpandCategories(site.id, e)}
                              className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 hover:bg-[#6D8196] text-slate-600 hover:text-white border border-slate-200 hover:border-[#6D8196] transition cursor-pointer"
                            >
                              +{remainingCount} more
                            </button>
                          )}
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 py-1">
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-500 border border-slate-200">
                            N/A
                          </span>
                          <span className="text-[11px] text-[#737373] italic">No product types assigned</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Multi-Article & Country-Specific Settings Badges */}
                {(site.allowCountrySpecific || (site.articlesPerProduct ?? 1) > 1 || (site.countries && site.countries.length > 0)) && (
                  <div className="mb-4 flex flex-wrap items-center gap-1.5">
                    {(site.articlesPerProduct ?? 1) > 1 && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shadow-2xs">
                        {site.articlesPerProduct} Articles / Product
                      </span>
                    )}
                    {site.allowCountrySpecific && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
                        <Globe className="w-3 h-3 text-emerald-600" />
                        Country Selection
                      </span>
                    )}
                    {(site.countries || []).map((code) => (
                      <span
                        key={code}
                        className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-50 text-amber-800 border border-amber-200 uppercase tracking-wider"
                        title={COUNTRY_NAMES[code] || code}
                      >
                        {code}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Stats Footer & View Articles Button */}
              {(() => {
                const validCategoriesCount = (site.categories || []).filter(
                  (c) => c && c.name && !/^(n\/?a|none|null|na)$/i.test(c.name.trim())
                ).length;

                return (
                  <div className="border-t border-[#CBCBCB]/40 pt-3 mt-auto">
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                      <div className="text-center min-w-0">
                        <p className="text-base sm:text-lg font-bold text-[#4A4A4A]">{site.productsCount ?? 0}</p>
                        <p className="text-[9px] font-bold text-[#737373] uppercase tracking-wider truncate">Articles</p>
                      </div>
                      <div className="text-center min-w-0">
                        <p className="text-base sm:text-lg font-bold text-[#4A4A4A]">{validCategoriesCount}</p>
                        <p className="text-[9px] font-bold text-[#737373] uppercase tracking-wider truncate">Product Types</p>
                      </div>
                      <div className="text-center min-w-0">
                        <p className="text-base sm:text-lg font-bold text-[#4A4A4A]">{site.linksCount ?? 0}</p>
                        <p className="text-[9px] font-bold text-[#737373] uppercase tracking-wider truncate">Links</p>
                      </div>
                    </div>

                    <Link
                      href={`/sites/${site.slug || slugifySite(site.name)}`}
                      className="mt-3.5 w-full py-2 px-3 rounded-xl bg-[#FAF9F5] hover:bg-[#6D8196] text-[#4A4A4A] hover:text-white border border-[#CBCBCB]/70 hover:border-[#6D8196] text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-2xs group/btn cursor-pointer"
                    >
                      <span>View Articles ({site.productsCount ?? 0})</span>
                      <ArrowUpRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 group-hover/btn:-translate-y-0.5 transition-transform" />
                    </Link>
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Site Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fadeIn">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl overflow-hidden max-h-[92vh] flex flex-col border border-slate-100">
            {/* Modal Header */}
            <div className="px-6 py-4 bg-[#4A4A4A] text-white flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <SiteLogo url={form.url} name={form.name || "Site"} className="w-10 h-10" />
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">
                    {editingSiteId ? "Edit Site Configuration" : "Add New Site"}
                  </h2>
                  <p className="text-xs text-[#EAEAEA] font-medium">Configure domain URLs and link auto-generation defaults</p>
                </div>
              </div>
              <button
                onClick={() => setShowModal(false)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 space-y-4 overflow-y-auto flex-1">
              {error && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2 shadow-2xs">
                  <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {/* 2-Column Inputs Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Site Name */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-[#6D8196]" />
                    Site Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={form.name}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (/[^a-zA-Z0-9 ]/.test(val)) {
                        toast.error("Special characters are not allowed. Only letters, numbers, and spaces are permitted.", { id: "site-char-error" });
                      }
                      setForm({ ...form, name: val.replace(/[^a-zA-Z0-9 ]/g, "") });
                    }}
                    className="w-full px-3.5 py-2.5 bg-white border border-[#CBCBCB] rounded-xl text-sm font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#6D8196]/20 focus:border-[#6D8196] shadow-2xs transition-all"
                    placeholder="e.g. Health Daily"
                  />
                </div>

                {/* Website Main URL */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-[#6D8196]" />
                    Website URL
                  </label>
                  <input
                    type="url"
                    value={form.url}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({ ...form, url: val });
                      if (val && !isValidUrl(val)) {
                        setUrlError("Must start with http:// or https:// and be a valid URL");
                      } else {
                        setUrlError("");
                      }
                    }}
                    className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-900 focus:outline-none transition-all shadow-2xs ${urlError
                        ? "border-rose-400 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/10"
                        : "border-[#CBCBCB] focus:ring-2 focus:ring-[#6D8196]/20 focus:border-[#6D8196]"
                      }`}
                    placeholder="https://example.com"
                  />
                  {urlError && <p className="text-xs font-semibold text-rose-500">{urlError}</p>}
                </div>

                {/* Bridge Site URL */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-[#6D8196]" />
                      Bridge Site URL
                    </label>
                    <span className="text-[11px] text-slate-400 font-medium">
                      Optional &bull; Multiple URLs allowed
                    </span>
                  </div>
                  <input
                    type="text"
                    value={form.bridgeUrl}
                    onChange={(e) => {
                      const val = e.target.value;
                      setForm({ ...form, bridgeUrl: val });
                      setBridgeUrlError(validateBridgeUrls(val));
                    }}
                    className={`w-full px-3.5 py-2.5 bg-white border rounded-xl text-sm font-medium text-slate-900 focus:outline-none transition-all shadow-2xs ${bridgeUrlError
                        ? "border-rose-400 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/10"
                        : "border-[#CBCBCB] focus:ring-2 focus:ring-[#6D8196]/20 focus:border-[#6D8196]"
                      }`}
                    placeholder="https://presell.example.com, https://bridge.example.com"
                  />
                  {bridgeUrlError && <p className="text-xs font-semibold text-rose-500">{bridgeUrlError}</p>}

                  {/* Preset Pills Preview */}
                  {form.bridgeUrl.trim() && !bridgeUrlError && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
                        Configured Presets:
                      </span>
                      {getBridgeUrlsList(form.bridgeUrl).map((bUrl, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 px-2 py-0.5 rounded-lg"
                        >
                          <Link2 className="w-2.5 h-2.5 text-emerald-600" />
                          <span className="truncate max-w-[220px]">{bUrl}</span>
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="text-[11px] text-[#737373] font-medium leading-relaxed">
                    Bridge or presell domain(s) used as quick-select presets for Bridge Page Links when linking products. Separate multiple URLs with commas.
                  </p>
                </div>
              </div>

              {/* Product Types Selector */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-[#4A4A4A] uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#6D8196]" />
                  Product Types
                </label>
                {allCategories.length === 0 ? (
                  <p className="text-xs text-slate-500 italic">No product types exist. Create some in the Product Types page first.</p>
                ) : (
                  <div className="grid grid-cols-2 gap-2 max-h-[140px] overflow-y-auto p-1 pr-2">
                    {allCategories.map((cat) => (
                      <Toggle
                        key={cat.id}
                        checked={form.categoryIds.includes(cat.id)}
                        onChange={() => toggleCategory(cat.id)}
                        label={cat.name}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Articles per Product & Country Settings */}
              <div className="p-4 bg-[#FAF9F5] border border-[#CBCBCB] rounded-xl space-y-4 shadow-2xs">
                {/* Number of Articles per Product */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Layers className="w-4 h-4 text-[#6D8196]" />
                      <span className="text-xs font-bold text-[#4A4A4A]">Number of Articles per Product</span>
                    </div>
                    <p className="text-[11px] text-[#737373] font-medium leading-relaxed">
                      How many article links can be written for the same product on this site (e.g. 2 for EN and DE by different writers).
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          articlesPerProduct: Math.max(1, prev.articlesPerProduct - 1),
                        }))
                      }
                      className="w-8 h-8 rounded-lg border border-[#CBCBCB] bg-white hover:bg-slate-100 text-[#4A4A4A] font-bold text-sm flex items-center justify-center cursor-pointer"
                    >
                      -
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={form.articlesPerProduct}
                      onChange={(e) => {
                        const nextVal = clampArticlesPerProduct(e.target.value);
                        setForm((prev) => ({
                          ...prev,
                          articlesPerProduct: nextVal,
                          allowCountrySpecific: prev.allowCountrySpecific || nextVal > 1,
                        }));
                      }}
                      className="w-14 h-8 text-center rounded-lg border border-[#CBCBCB] bg-white text-xs font-bold text-[#4A4A4A] focus:outline-none focus:border-[#6D8196]"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setForm((prev) => {
                          const nextVal = Math.min(20, prev.articlesPerProduct + 1);
                          return {
                            ...prev,
                            articlesPerProduct: nextVal,
                            allowCountrySpecific: prev.allowCountrySpecific || nextVal > 1,
                          };
                        })
                      }
                      className="w-8 h-8 rounded-lg border border-[#CBCBCB] bg-white hover:bg-slate-100 text-[#4A4A4A] font-bold text-sm flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Countries / Languages Manager */}
                <div className="pt-3 border-t border-[#CBCBCB]/60 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#4A4A4A] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#6D8196]" />
                      Site Countries / Languages
                    </span>
                    <span className="text-[10px] font-semibold text-[#737373]">
                      {form.countries.length} configured
                    </span>
                  </div>

                  {/* Added Country Chips */}
                  {form.countries.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {form.countries.map((code) => (
                        <span
                          key={code}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-white text-[#4A4A4A] border border-[#CBCBCB] shadow-2xs"
                        >
                          <span className="uppercase">{code}</span>
                          {COUNTRY_NAMES[code] && (
                            <span className="text-[10px] font-normal text-[#737373]">
                              ({COUNTRY_NAMES[code]})
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveCountryCode(code)}
                            className="ml-0.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                            title={`Remove ${code}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Add Country Input */}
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
                      placeholder="Add country/language code (e.g. EN, DE, FR)..."
                      className="flex-1 px-3 py-1.5 bg-white border border-[#CBCBCB] rounded-lg text-xs text-[#4A4A4A] placeholder-slate-400 focus:outline-none focus:border-[#6D8196]"
                    />
                    <button
                      type="button"
                      onClick={() => handleAddCountryCode()}
                      disabled={!countryInput.trim()}
                      className="px-3 py-1.5 rounded-lg bg-[#6D8196] hover:bg-[#5B6D80] text-white text-xs font-bold transition disabled:opacity-40 cursor-pointer shrink-0 flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>

                  {/* Quick Preset Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold text-[#737373] uppercase tracking-wider mr-0.5">
                      Quick Add:
                    </span>
                    {DEFAULT_SITE_COUNTRY_PRESETS.map((preset) => {
                      const alreadyAdded = form.countries.includes(preset);
                      return (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            alreadyAdded ? handleRemoveCountryCode(preset) : handleAddCountryCode(preset)
                          }
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition cursor-pointer ${
                            alreadyAdded
                              ? "bg-[#6D8196] text-white border-[#6D8196]"
                              : "bg-white text-[#4A4A4A] border-[#CBCBCB] hover:border-[#6D8196]"
                          }`}
                        >
                          {alreadyAdded ? `✓ ${preset}` : `+ ${preset}`}
                        </button>
                      );
                    })}
                  </div>

                  {form.articlesPerProduct > 1 && form.countries.length < form.articlesPerProduct && (
                    <p className="text-[11px] text-amber-700 font-medium">
                      Tip: You set {form.articlesPerProduct} articles per product. Add {form.articlesPerProduct} countries (such as EN, DE) so each product automatically creates one slot per country.
                    </p>
                  )}
                </div>

                {/* Country-Specific Articles Setting Toggle */}
                <div className="pt-3 border-t border-[#CBCBCB]/60 flex items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-[#6D8196]" />
                      <span className="text-xs font-bold text-[#4A4A4A]">Allow Country-Specific Articles</span>
                    </div>
                    <p className="text-[11px] text-[#737373] font-medium leading-relaxed">
                      Allows selecting target country/language when writing articles for this site. Different countries for the same product will not conflict.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={form.allowCountrySpecific}
                    onClick={() => setForm((prev) => ({ ...prev, allowCountrySpecific: !prev.allowCountrySpecific }))}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                      form.allowCountrySpecific ? "bg-[#6D8196]" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                        form.allowCountrySpecific ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 bg-[#FAF9F5] border-t border-[#CBCBCB]/40 flex items-center justify-between shrink-0">
              <div className="text-xs font-semibold text-slate-500">
                {form.categoryIds.length} {form.categoryIds.length === 1 ? "product type" : "product types"} selected
              </div>

              <div className="flex items-center gap-3">
                <button
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 rounded-xl border border-[#CBCBCB] text-[#4A4A4A] font-bold hover:bg-white transition text-xs shadow-2xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveSite}
                  disabled={saving || !form.name.trim()}
                  className="px-5 py-2.5 bg-[#6D8196] hover:bg-[#5A6D81] active:scale-[0.98] text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50 transition-all cursor-pointer"
                >
                  {saving ? "Saving..." : editingSiteId ? "Save Changes" : "Add Site"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        isOpen={confirmOpen}
        title="Delete Site"
        message={confirmMsg}
        confirmLabel="Delete Site"
        variant="danger"
        onConfirm={() => {
          setConfirmOpen(false);
          confirmAction?.();
        }}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
