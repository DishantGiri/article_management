"use client";

import { useState, useEffect, useMemo } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import { toast } from "react-hot-toast";
import CustomSelect from "@/components/CustomSelect";
import AffiliateMultiSelect from "@/components/AffiliateMultiSelect";
import {
  Package,
  X,
  Globe,
  Tag,
  TrendingUp,
  Link2,
  AlertCircle,
  Building2,
  Layers,
  Check,
  User,
} from "lucide-react";

import { generateSlug } from "@/lib/utils";
import { PRODUCT_SOURCE_OPTIONS } from "@/components/AddProductModal";

interface Site {
  id: string;
  name: string;
}

interface Category {
  id: string;
  name: string;
}

interface Affiliate {
  id: string;
  name: string;
}

interface EditProductModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  product: {
    id: string;
    name: string;
    slug?: string | null;
    isNative?: boolean;
    productCategory?: string | null;
    source?: string | null;
    trendLink?: string | null;
    trendLevel?: string | null;
    affiliateName?: string | null;
    previewLink?: string | null;
    remarks?: string | null;
    siteId: string;
    categoryId: string;
    addedById?: string;
    addedBy?: { id?: string; name?: string; role?: string } | null;
    availableCount?: number;
    missingCount?: number;
    totalSitesCount?: number;
    site?: { id?: string; name?: string };
    allProductIds?: string[];
  } | null;
  spreadsheetRowData?: {
    name?: string;
    slug?: string;
    productType?: string;
    category?: string;
    source?: string;
    affiliateName?: string;
    trendLevel?: string;
    trendLink?: string;
    previewLink?: string;
    remarks?: string;
    isNative?: boolean;
    country?: string;
  } | null;
}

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

export default function EditProductModal({
  isOpen,
  onClose,
  onSuccess,
  product,
  spreadsheetRowData,
}: EditProductModalProps) {
  const { data: session } = useSession();
  const isSuperAdmin = (session?.user?.role || "").toUpperCase() === "SUPER_ADMIN";
  const [sites, setSites] = useState<Site[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [productCategories, setProductCategories] = useState<{ id: string; name: string }[]>([]);
  const [affiliates, setAffiliates] = useState<Affiliate[]>([]);
  const [users, setUsers] = useState<{ id: string; name: string; role: string }[]>([]);

  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [isSlugEdited, setIsSlugEdited] = useState(false);
  const [isNative, setIsNative] = useState(false);
  const [siteId, setSiteId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [category, setCategory] = useState("");
  const [source, setSource] = useState("");
  const [trendLink, setTrendLink] = useState("");
  const [trendLevel, setTrendLevel] = useState("HIGH");
  const [affiliateName, setAffiliateName] = useState("");

  const [previewLink, setPreviewLink] = useState("");
  const [remarks, setRemarks] = useState("");
  const [addedById, setAddedById] = useState("");
  const [initialAddedById, setInitialAddedById] = useState("");
  const [syncAddedByHistory, setSyncAddedByHistory] = useState(true);

  const [trendLinkError, setTrendLinkError] = useState("");
  const [previewLinkError, setPreviewLinkError] = useState("");

  useEffect(() => {
    if (isOpen && product) {
      setName(product.name || "");
      const initialSlug = product.slug || generateSlug(product.name || "");
      setSlug(initialSlug);
      setIsSlugEdited(Boolean(product.slug && product.slug !== generateSlug(product.name || "")));
      setIsNative(Boolean(product.isNative));
      setSiteId(product.siteId?.toString() || "");
      setCategoryId(product.categoryId?.toString() || "");
      setCategory(product.productCategory || "");
      setSource(product.source || "");
      setTrendLink(product.trendLink || "");
      setTrendLevel(product.trendLevel || "HIGH");
      setAffiliateName(product.affiliateName || "");
      setPreviewLink(product.previewLink || "");
      setRemarks(product.remarks || "");
      const resolvedAddedBy = product.addedById || product.addedBy?.id || "NONE";
      setAddedById(resolvedAddedBy);
      setInitialAddedById(resolvedAddedBy);
      setSyncAddedByHistory(true);
      setError("");
      setTrendLinkError("");
      setPreviewLinkError("");

      if (product.id && (!product.siteId || !product.categoryId || !product.affiliateName || (isSuperAdmin && !resolvedAddedBy))) {
        fetch(`/api/products/${product.id}`)
          .then((r) => (r.ok ? r.json() : null))
          .then((fullProd) => {
            if (fullProd) {
              if (fullProd.name) setName(fullProd.name);
              if (fullProd.slug) setSlug(fullProd.slug);
              if (fullProd.isNative !== undefined) setIsNative(Boolean(fullProd.isNative));
              if (fullProd.siteId) setSiteId(fullProd.siteId.toString());
              if (fullProd.categoryId) setCategoryId(fullProd.categoryId.toString());
              if (fullProd.productCategory) setCategory(fullProd.productCategory);
              if (fullProd.source) setSource(fullProd.source);
              if (fullProd.trendLink) setTrendLink(fullProd.trendLink);
              if (fullProd.trendLevel) setTrendLevel(fullProd.trendLevel);
              if (fullProd.affiliateName) setAffiliateName(fullProd.affiliateName);
              if (fullProd.previewLink) setPreviewLink(fullProd.previewLink);
              if (fullProd.remarks) setRemarks(fullProd.remarks);
              const fetchedAddedBy = fullProd.addedById || fullProd.addedBy?.id || "NONE";
              if (fetchedAddedBy) {
                setAddedById(fetchedAddedBy);
                setInitialAddedById(fetchedAddedBy);
              }
            }
          })
          .catch((e) => console.error("Failed to load product details", e));
      }

      if (isSuperAdmin) {
        fetch("/api/users")
          .then((r) => (r.ok ? r.json() : []))
          .then((uData) => {
            if (Array.isArray(uData)) {
              setUsers(uData.map((u: any) => ({ id: u.id, name: u.name, role: u.role })));
            }
          })
          .catch(() => {});
      }

      setLoading(true);
      Promise.all([
        fetch("/api/categories").then((r) => r.json()),
        fetch("/api/product-categories").then((r) => r.json()),
        fetch("/api/sites").then((r) => r.json()),
        fetch("/api/affiliates").then((r) => r.json()),
      ])
        .then(([catsData, prodCatsData, sitesData, affsData]) => {
          setCategories(Array.isArray(catsData) ? catsData : []);
          setProductCategories(Array.isArray(prodCatsData) ? prodCatsData : []);
          setSites(Array.isArray(sitesData) ? sitesData : []);
          setAffiliates(Array.isArray(affsData) ? affsData : []);
        })
        .catch(() => setError("Failed to load initial metadata"))
        .finally(() => setLoading(false));
    }
  }, [isOpen, product, isSuperAdmin]);

  const hasChanges = useMemo(() => {
    if (!product) return false;

    const isMultiSite = Boolean(
      (product.availableCount ?? 0) > 1 ||
        (product.allProductIds && product.allProductIds.length > 1)
    );

    const norm = (v: string | null | undefined) => (v || "").trim();

    const currentSlug = slug.trim() ? generateSlug(slug) : generateSlug(name);
    const initialSlug = product.slug ? generateSlug(product.slug) : generateSlug(product.name || "");

    if (name.trim() !== (product.name || "").trim()) return true;
    if (currentSlug !== initialSlug) return true;
    if (Boolean(isNative) !== Boolean(product.isNative)) return true;
    if (!isMultiSite && siteId !== (product.siteId?.toString() || "")) return true;
    if (categoryId !== (product.categoryId?.toString() || "")) return true;
    if (norm(category) !== norm(product.productCategory)) return true;
    if (norm(source) !== norm(product.source)) return true;
    if (norm(trendLink) !== norm(product.trendLink)) return true;
    if (norm(trendLevel || "HIGH") !== norm(product.trendLevel || "HIGH")) return true;
    if (norm(affiliateName) !== norm(product.affiliateName)) return true;
    if (norm(previewLink) !== norm(product.previewLink)) return true;
    if (norm(remarks) !== norm(product.remarks)) return true;
    if (isSuperAdmin && addedById && addedById !== initialAddedById) return true;

    return false;
  }, [
    product,
    name,
    slug,
    isNative,
    siteId,
    categoryId,
    category,
    source,
    trendLink,
    trendLevel,
    affiliateName,
    previewLink,
    remarks,
    isSuperAdmin,
    addedById,
    initialAddedById,
  ]);

  const handleSubmit = async () => {
    if (!product) return;

    if (!hasChanges) {
      toast("No changes to save", { icon: "ℹ️" });
      onClose();
      return;
    }

    const isMultiSite = Boolean(
      (product.availableCount ?? 0) > 1 ||
        (product.allProductIds && product.allProductIds.length > 1)
    );

    if (!name.trim() || (!isMultiSite && !siteId) || !categoryId) {
      setError("Product Name, Site, and Product Type are required.");
      return;
    }

    if (name.trim().length < 2) {
      setError("Product name must be at least 2 characters.");
      return;
    }

    if (trendLinkError || previewLinkError) {
      setError("Please fix the validation errors before submitting.");
      return;
    }

    if (trendLink && !isValidUrl(trendLink)) {
      setError("Please enter a valid Trend Link URL");
      return;
    }

    if (previewLink && !isValidUrl(previewLink)) {
      setError("Please enter a valid Preview Link URL");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const mockUserId = session?.user?.id || "";
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim() ? generateSlug(slug) : generateSlug(name),
          siteId: siteId || product.siteId,
          categoryId: categoryId || product.categoryId,
          productCategory: category.trim() || null,
          source: source.trim() || null,
          isNative: Boolean(isNative),
          trendLink: trendLink || null,
          trendLevel: trendLevel || "HIGH",
          affiliateName: affiliateName.trim() || null,
          previewLink: previewLink || null,
          remarks: remarks || null,
          allProductIds: product.allProductIds,
          callerId: mockUserId,
          ...(isSuperAdmin && addedById !== initialAddedById
            ? {
                addedById: addedById === "NONE" || !addedById ? null : addedById,
                syncHistory: syncAddedByHistory,
              }
            : {}),
        }),
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Failed to update product");
      }

      toast.success("Product updated successfully!");
      if (onSuccess) onSuccess();
      onClose();
    } catch (e: any) {
      setError(e.message || "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplySpreadsheetData = () => {
    if (!spreadsheetRowData) return;
    if (spreadsheetRowData.name?.trim()) setName(spreadsheetRowData.name.trim());
    if (spreadsheetRowData.slug?.trim()) {
      setSlug(spreadsheetRowData.slug.trim());
      setIsSlugEdited(true);
    }
    if (spreadsheetRowData.category?.trim()) setCategory(spreadsheetRowData.category.trim());
    if (spreadsheetRowData.source !== undefined) setSource(spreadsheetRowData.source?.trim() || "");
    if (spreadsheetRowData.affiliateName?.trim()) setAffiliateName(spreadsheetRowData.affiliateName.trim());
    if (spreadsheetRowData.trendLevel?.trim()) setTrendLevel(spreadsheetRowData.trendLevel.trim());
    if (spreadsheetRowData.trendLink !== undefined) setTrendLink(spreadsheetRowData.trendLink?.trim() || "");
    if (spreadsheetRowData.previewLink !== undefined) setPreviewLink(spreadsheetRowData.previewLink?.trim() || "");
    if (spreadsheetRowData.remarks !== undefined) setRemarks(spreadsheetRowData.remarks?.trim() || "");
    if (spreadsheetRowData.isNative !== undefined) setIsNative(Boolean(spreadsheetRowData.isNative));
    if (spreadsheetRowData.productType?.trim()) {
      const match = categories.find((c) => c.name.toLowerCase() === spreadsheetRowData.productType?.trim().toLowerCase());
      if (match) setCategoryId(String(match.id));
    }
    toast.success("Applied spreadsheet row values!");
  };

  if (!isOpen || !product || !mounted) return null;

  const isMultiSite = Boolean(
    product &&
      ((product.availableCount ?? 0) > 1 ||
        (product.allProductIds && product.allProductIds.length > 1))
  );

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-zinc-900/60 backdrop-blur-md animate-fadeIn">
      <div className="bg-white dark:bg-zinc-950 rounded-2xl shadow-2xl w-full max-w-2xl sm:max-w-[700px] overflow-hidden max-h-[92vh] flex flex-col border border-zinc-100 dark:border-zinc-800 animate-scaleIn">
        {/* Modal Header */}
        <div className="px-6 py-4 bg-zinc-950 dark:bg-zinc-900 text-white flex items-center justify-between shrink-0 border-b border-transparent dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/20 flex items-center justify-center text-white shadow-inner">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight">Edit Product</h2>
              <p className="text-xs text-zinc-300 font-medium">Update product details, affiliate networks &amp; settings</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-zinc-200 hover:text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2 shadow-2xs">
              <AlertCircle className="w-4 h-4 text-rose-500 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex justify-center py-12">
              <div className="w-8 h-8 border-4 border-zinc-200 dark:border-zinc-700 border-t-zinc-950 dark:border-t-white rounded-full animate-spin" />
            </div>
          ) : (
            <>
              {spreadsheetRowData && (
                <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-xl border border-blue-200 dark:border-blue-900/60 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 shadow-2xs">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
                      Bulk Spreadsheet Row Data Available
                    </p>
                    <p className="text-[11px] text-blue-700 dark:text-blue-300 truncate">
                      Quickly prefill this form with the values entered in the spreadsheet table
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleApplySpreadsheetData}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white rounded-lg text-xs font-bold shrink-0 transition shadow-xs cursor-pointer"
                  >
                    Apply Table Values
                  </button>
                </div>
              )}

              {/* Product Name & Product Slug */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 text-zinc-500" />
                    Product Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => {
                      const newName = e.target.value;
                      setName(newName);
                      if (!isSlugEdited) {
                        setSlug(generateSlug(newName));
                      }
                    }}
                    placeholder="Product Name"
                    className={`w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border rounded-xl text-sm font-semibold text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-zinc-950/20 dark:focus:ring-white/20 transition-all shadow-2xs ${
                      name.trim().length > 0 && name.trim().length < 2
                        ? "border-rose-400 focus:border-rose-500"
                        : "border-zinc-200 dark:border-zinc-700 focus:border-zinc-950 dark:focus:border-white"
                    }`}
                  />
                  {name.trim().length > 0 && name.trim().length < 2 && (
                    <p className="text-xs font-semibold text-rose-500">
                      Product name must be at least 2 characters.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Link2 className="w-3.5 h-3.5 text-zinc-500" />
                      Slug <span className="text-zinc-400 font-normal text-[10px] normal-case">(Auto-generated)</span>
                    </label>
                    {isSlugEdited && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsSlugEdited(false);
                          setSlug(generateSlug(name));
                        }}
                        className="text-[10px] font-bold text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-white hover:underline"
                        title="Reset slug to match product name"
                      >
                        Reset to Auto
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setIsSlugEdited(true);
                      setSlug(e.target.value.toLowerCase().replace(/[^\w\s-]/g, "").replace(/[\s_-]+/g, "-"));
                    }}
                    placeholder="e.g. product-slug"
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-mono text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-zinc-950/20 dark:focus:ring-white/20 focus:border-zinc-950 dark:focus:border-white transition-all shadow-2xs text-xs"
                  />
                </div>
              </div>

              {/* Native Product Toggle */}
              <div className="flex items-center justify-between p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 hover:bg-zinc-100 dark:hover:bg-zinc-900 transition cursor-pointer" onClick={() => setIsNative(!isNative)}>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 uppercase tracking-wider">
                      Native Product
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                        isNative
                          ? "bg-zinc-950 text-white dark:bg-[#8EAAC4] dark:text-[#0B0D10]"
                          : "bg-zinc-200 text-zinc-500 dark:bg-zinc-700 dark:text-zinc-400"
                      }`}
                    >
                      {isNative ? "Native" : "Standard"}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                    Toggle whether this product is a native product
                  </p>
                </div>
                <button
                  type="button"
                  id="edit-toggle-is-native"
                  role="switch"
                  aria-checked={isNative}
                  onClick={(e) => { e.stopPropagation(); setIsNative(!isNative); }}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-zinc-950/30 dark:focus:ring-white/30 focus:ring-offset-2 ${
                    isNative ? "bg-zinc-950 dark:bg-[#8EAAC4]" : "bg-zinc-300 dark:bg-[#2A313B]"
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full shadow-sm ring-0 transition duration-200 ease-in-out ${
                      isNative
                        ? "translate-x-5 bg-white dark:bg-zinc-950"
                        : "translate-x-0 bg-white dark:bg-zinc-300"
                    }`}
                  />
                </button>
              </div>

              {/* Affiliate Network — Multi-select */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-zinc-500" />
                  Affiliate Network / Name
                  <span className="text-[10px] text-zinc-400 lowercase font-normal">(multi-select)</span>
                </label>
                <AffiliateMultiSelect
                  value={affiliateName}
                  onChange={(val) => setAffiliateName(val)}
                  affiliates={affiliates}
                  placeholder="Select affiliate network(s)..."
                  triggerClassName="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 hover:border-zinc-950 dark:hover:border-white rounded-xl text-sm font-medium text-zinc-900 dark:text-white focus:outline-none transition-all"
                  onAddCustomAffiliate={async (newName) => {
                    const res = await fetch("/api/affiliates", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ name: newName }),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setAffiliates((prev) => [...prev, data]);
                      toast.success(`Affiliate "${newName}" added!`);
                    }
                  }}
                />
              </div>

              {/* Product Category */}
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-zinc-500" />
                  Product Category
                </label>
                <CustomSelect
                  value={category}
                  onChange={(val) => setCategory(val)}
                  placeholder="Select Product Category..."
                  searchable={true}
                  searchPlaceholder="Search category..."
                  className="w-full"
                  options={productCategories.map((c) => ({ value: c.name, label: c.name }))}
                />
              </div>

              {/* Product Source */}
              <div className="p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/40 space-y-2">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-zinc-500" />
                    Source
                    <span className="text-zinc-400 font-normal text-[10px] normal-case">(Product source)</span>
                  </label>
                  {source && (
                    <button
                      type="button"
                      onClick={() => setSource("")}
                      className="text-[10px] font-semibold text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 transition cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PRODUCT_SOURCE_OPTIONS.map((opt) => {
                    const isSelected = source === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setSource(isSelected ? "" : opt.value)}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold border text-center transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs ${
                          isSelected
                            ? "bg-zinc-900 text-white border-zinc-900 dark:bg-[#8EAAC4] dark:text-[#0B0D10] dark:border-[#8EAAC4] ring-2 ring-zinc-900/20 dark:ring-[#8EAAC4]/30 font-bold"
                            : "bg-white dark:bg-[#0b1120] text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-800 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-900/60"
                        }`}
                      >
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Site & Product Type */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Building2 className="w-3.5 h-3.5 text-zinc-500" />
                    Site <span className="text-rose-500">*</span>
                  </label>
                  {isMultiSite ? (
                    <div>
                      <div className="w-full px-3.5 py-2.5 bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl flex items-center justify-between shadow-2xs">
                        <div className="flex items-center gap-2">
                          <Globe className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="text-xs font-bold text-zinc-800 dark:text-zinc-200 truncate">
                            Multi-Site ({product.availableCount || product.allProductIds?.length} Sites)
                          </span>
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 shrink-0">
                          Synced
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1">
                        Edits will sync across all {product.availableCount || product.allProductIds?.length} active sites.
                      </p>
                    </div>
                  ) : (
                    <CustomSelect
                      value={siteId}
                      onChange={(val) => setSiteId(val)}
                      placeholder="Select Site..."
                      options={sites.map((s) => ({
                        value: String(s.id),
                        label: (s.name === "Product Research" || s.name === "Product Research Hub") ? "No Site" : s.name,
                      }))}
                    />
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-zinc-500" />
                    Product Type <span className="text-rose-500">*</span>
                  </label>
                  <CustomSelect
                    value={categoryId}
                    onChange={(val) => setCategoryId(val)}
                    placeholder="Select Product Type..."
                    options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
                  />
                </div>
              </div>

              {/* Trend Level & Trend Link */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <TrendingUp className="w-3.5 h-3.5 text-zinc-500" />
                    Trend Level
                  </label>
                  <CustomSelect
                    value={trendLevel}
                    onChange={(val) => setTrendLevel(val)}
                    placeholder="Select Trend Level..."
                    options={[
                      { value: "HIGH", label: "High Trend" },
                      { value: "MODERATE", label: "Moderate Trend" },
                      { value: "LOW", label: "Low / Stable" },
                    ]}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Link2 className="w-3.5 h-3.5 text-zinc-500" />
                    Trend Link URL
                  </label>
                  <input
                    type="url"
                    value={trendLink}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTrendLink(val);
                      if (val && !isValidUrl(val)) {
                        setTrendLinkError("Must start with http:// or https:// and be a valid URL");
                      } else {
                        setTrendLinkError("");
                      }
                    }}
                    placeholder="https://..."
                    className={`w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border rounded-xl text-sm font-medium text-zinc-900 dark:text-white focus:outline-none transition-all shadow-2xs ${
                      trendLinkError
                        ? "border-rose-400 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/10"
                        : "border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-zinc-950/20 dark:focus:ring-white/20 focus:border-zinc-950 dark:focus:border-white"
                    }`}
                  />
                  {trendLinkError && (
                    <p className="text-xs font-semibold text-rose-500">{trendLinkError}</p>
                  )}
                </div>
              </div>

              {/* Preview Link & Remarks */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-zinc-500" />
                    Preview Link URL
                  </label>
                  <input
                    type="url"
                    value={previewLink}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPreviewLink(val);
                      if (val && !isValidUrl(val)) {
                        setPreviewLinkError("Must start with http:// or https:// and be a valid URL");
                      } else {
                        setPreviewLinkError("");
                      }
                    }}
                    placeholder="https://..."
                    className={`w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border rounded-xl text-sm font-medium text-zinc-900 dark:text-white focus:outline-none transition-all shadow-2xs ${
                      previewLinkError
                        ? "border-rose-400 focus:ring-2 focus:ring-rose-500/20 bg-rose-50/10"
                        : "border-zinc-200 dark:border-zinc-700 focus:ring-2 focus:ring-zinc-950/20 dark:focus:ring-white/20 focus:border-zinc-950 dark:focus:border-white"
                    }`}
                  />
                  {previewLinkError && (
                    <p className="text-xs font-semibold text-rose-500">{previewLinkError}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-zinc-700 dark:text-zinc-300 uppercase tracking-wider">Remarks</label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Optional notes or instructions..."
                    className="w-full px-3.5 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-xl text-sm font-medium text-zinc-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-zinc-950/20 dark:focus:ring-white/20 focus:border-zinc-950 dark:focus:border-white transition-all shadow-2xs"
                  />
                </div>

                {isSuperAdmin && users.length > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-800/60 space-y-2.5">
                    <label className="flex items-center gap-1.5 text-xs font-bold text-amber-800 dark:text-amber-300 uppercase tracking-wider">
                      <User className="w-3.5 h-3.5" />
                      Product Added By (Super Admin)
                    </label>
                    <CustomSelect
                      value={addedById}
                      onChange={(val) => setAddedById(val)}
                      placeholder="Select Added By user..."
                      options={[
                        { value: "NONE", label: "No User" },
                        ...users.map((u) => ({
                          value: u.id,
                          label: `${u.name} (${u.role.replace(/_/g, " ")})`,
                        })),
                      ]}
                    />
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-amber-900/80 dark:text-amber-200/80 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={syncAddedByHistory}
                        onChange={(e) => setSyncAddedByHistory(e.target.checked)}
                        className="rounded border-amber-300 text-amber-600 focus:ring-amber-500"
                      />
                      Also update &quot;Added to site&quot; attribution in History
                    </label>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-zinc-100 dark:border-zinc-800 justify-end">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold hover:bg-zinc-50 dark:hover:bg-zinc-800 transition text-xs cursor-pointer shadow-2xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!name.trim() || submitting || !hasChanges}
                  onClick={handleSubmit}
                  className={`px-5 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 ${
                    !hasChanges || submitting || !name.trim()
                      ? "bg-zinc-200 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500 cursor-not-allowed shadow-none"
                      : "bg-zinc-950 dark:bg-[#8EAAC4] hover:bg-zinc-800 dark:hover:bg-[#A7BED3] active:scale-[0.98] text-white dark:text-[#0B0D10] shadow-xs cursor-pointer"
                  }`}
                  title={!hasChanges ? "No changes to save" : "Save Changes"}
                >
                  {submitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 dark:border-zinc-950/30 border-t-white dark:border-t-zinc-950 rounded-full animate-spin" />
                      Saving...
                    </>
                  ) : (
                    "Save Changes"
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
