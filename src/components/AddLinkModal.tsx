/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

import CustomSelect from "@/components/CustomSelect";
import SearchInput from "@/components/SearchInput";
import { Link2, AlertCircle, Tag, X, Plus, Building2, Globe, Check, ShieldCheck, Lock, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Copy, CheckCircle2, ArrowRight } from "lucide-react";
import { useSession } from "next-auth/react";
import { useState, useMemo, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import toast from "react-hot-toast";
import { LATAM_CODES, COUNTRY_NAMES, getGeoDisplayName, getCountryFlag } from "@/lib/geo-constants";
import { isResearchSite } from "@/lib/researchSiteUtils";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import { formatShortId } from "@/lib/utils";

interface Product {
  id: string;
  name: string;
  slug?: string | null;
  trendLink?: string | null;
  previewLink?: string | null;
  linkLogs?: any[];
  site: {
    id: string;
    name: string;
    url?: string | null;
    bridgeUrl?: string | null;
  };
  article?: {
    articleLink?: string | null;
  } | null;
  articles?: Array<{
    id: string;
    country?: string | null;
    articleLink?: string | null;
  }>;
}

interface DbAffiliate {
  id: string;
  name: string;
}

interface CountryLinkEntry {
  geo: string;
  affiliateName: string;
  affiliateLink: string;
  linkError?: string;
}

interface AddLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  preselectedProductId?: string | null;
}

const LINK_STATUSES = [
  { value: "REQUESTED", label: "Requested" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "NOT_ACCEPTED", label: "Not Accepted" },
];

const REMARK_TEMPLATES = [
  { label: "Standard affiliate setup - links verified active", value: "Standard affiliate setup - links verified active" },
  { label: "Direct merchant link - awaiting dedicated manager approval", value: "Direct merchant link - awaiting dedicated manager approval" },
  { label: "High-converting regional campaign tracking configured", value: "High-converting regional campaign tracking configured" },
  { label: "Seasonal promo links applied across tier-1 targets", value: "Seasonal promo links applied across tier-1 targets" },
  { label: "Placeholder logs initialized - awaiting final parameters", value: "Placeholder logs initialized - awaiting final parameters" },
];

const isValidUrl = (url?: string | null): boolean => {
  if (!url || typeof url !== "string") return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
};

export default function AddLinkModal({
  isOpen,
  onClose,
  onSuccess,
  preselectedProductId,
}: AddLinkModalProps) {
  const { data: session } = useSession();
  const [products, setProducts] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [isChangingProduct, setIsChangingProduct] = useState(false);
  const [isSitesExpanded, setIsSitesExpanded] = useState(false);
  const [bridgePageLink, setBridgePageLink] = useState("");
  const [buyLink, setBuyLink] = useState("");
  const [affiliateEntries, setAffiliateEntries] = useState<
    Array<{ affiliateName: string; affiliateLink: string; linkError?: string }>
  >([{ affiliateName: "", affiliateLink: "" }]);
  const [geos, setGeos] = useState<string[]>([]);
  const [status, setStatus] = useState("REQUESTED");
  const [linkerRemarks, setLinkerRemarks] = useState("Standard affiliate setup - links verified active");

  // Country-specific links state
  const [useCountrySpecificLinks, setUseCountrySpecificLinks] = useState(true);
  const [countryLinks, setCountryLinks] = useState<CountryLinkEntry[]>([]);
  const [batchLinkUrl, setBatchLinkUrl] = useState("");
  const [defaultAffiliateName, setDefaultAffiliateName] = useState("");
  const [countrySearchQuery, setCountrySearchQuery] = useState("");

  const [saveSuccessNotification, setSaveSuccessNotification] = useState<{
    siteName: string;
    nextSite: { productId: string; siteName: string } | null;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [bridgeLinkError, setBridgeLinkError] = useState("");
  const [buyLinkError, setBuyLinkError] = useState("");

  const [dbAffiliates, setDbAffiliates] = useState<DbAffiliate[]>([]);
  const [dbGeos, setDbGeos] = useState<string[]>([]);

  const isInitializingRef = useRef(false);

  // Per-site draft tracking so explicit user entries are kept per-site,
  // while unconfigured/pending sites always start with a clean empty affiliate link state.
  interface SiteDraft {
    countryLinks: CountryLinkEntry[];
    affiliateEntries: Array<{ affiliateName: string; affiliateLink: string; linkError?: string }>;
    bridgePageLink: string;
    buyLink: string;
    geos: string[];
    status: string;
    linkerRemarks: string;
    defaultAffiliateName: string;
    useCountrySpecificLinks: boolean;
  }

  const userModifiedDraftsRef = useRef<Map<string, SiteDraft>>(new Map());
  const hasUserModifiedCurrentSiteRef = useRef<boolean>(false);

  // Horizontal scroll navigation for site switcher bar
  const sitesScrollRef = useRef<HTMLDivElement>(null);

  const scrollSites = (direction: "left" | "right") => {
    if (sitesScrollRef.current) {
      const scrollAmount = 260;
      sitesScrollRef.current.scrollBy({
        left: direction === "left" ? -scrollAmount : scrollAmount,
        behavior: "smooth",
      });
    }
  };

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId),
    [products, selectedProductId]
  );

  const isNoSite = useMemo(() => {
    return Boolean(!selectedProduct?.site || isResearchSite(selectedProduct.site.name));
  }, [selectedProduct]);

  // Find all instances of this product across all sites (matching exact product name)
  const matchingProductsForName = useMemo(() => {
    if (!selectedProduct?.name) return [];
    const currentName = selectedProduct.name.trim().toLowerCase();
    return products.filter((p) => p.name?.trim().toLowerCase() === currentName);
  }, [products, selectedProduct]);

  // Sites where this product actually exists (strictly deduplicated by siteId, excluding research catalog)
  // "is that product on that site then only display that site"
  const availableSitesForProduct = useMemo(() => {
    if (!matchingProductsForName.length) return [];

    const siteMap = new Map<string, typeof matchingProductsForName[0]>();
    for (const p of matchingProductsForName) {
      if (!p.site || !p.site.id || isResearchSite(p.site.name)) continue;
      const existing = siteMap.get(p.site.id);
      if (!existing) {
        siteMap.set(p.site.id, p);
      } else {
        // Prioritize the currently selected product instance
        if (p.id === selectedProductId) {
          siteMap.set(p.site.id, p);
        } else if (existing.id !== selectedProductId) {
          // Otherwise prioritize the instance that has link logs
          const existingHasLogs = Boolean(existing.linkLogs && existing.linkLogs.length > 0);
          const pHasLogs = Boolean(p.linkLogs && p.linkLogs.length > 0);
          if (!existingHasLogs && pHasLogs) {
            siteMap.set(p.site.id, p);
          }
        }
      }
    }

    return Array.from(siteMap.values()).map((p) => {
      const hasLogs = Boolean(p.linkLogs && p.linkLogs.length > 0);
      const linkCount = p.linkLogs?.length || 0;
      const isSelected = p.site.id === selectedProduct?.site?.id;
      return {
        productId: p.id,
        siteId: p.site.id,
        siteName: p.site.name || `Site ${formatShortId(p.site.id)}`,
        siteUrl: p.site.url,
        hasLogs,
        linkCount,
        isSelected,
        product: p,
      };
    });
  }, [matchingProductsForName, selectedProduct, selectedProductId]);

  // If currently selected product is in No Site but instances on real sites exist, auto-switch to first real site
  useEffect(() => {
    if (isNoSite && availableSitesForProduct.length > 0) {
      setSelectedProductId(availableSitesForProduct[0].productId);
    }
  }, [isNoSite, availableSitesForProduct]);

  // Group all products by distinct product name for clean dropdown display
  const productOptions = useMemo(() => {
    const grouped = new Map<string, Product[]>();
    for (const p of products) {
      const key = (p.name || "").trim().toLowerCase();
      if (!key) continue;
      const list = grouped.get(key) || [];
      list.push(p);
      grouped.set(key, list);
    }

    return Array.from(grouped.entries()).map(([key, group]) => {
      const primary = group[0];
      const siteNames = Array.from(
        new Set(
          group
            .map((p) => p.site?.name)
            .filter((name): name is string => Boolean(name && !isResearchSite(name)))
        )
      );
      const realSitesGroup = group.filter((p) => p.site && !isResearchSite(p.site.name));
      const unlinkedCount = realSitesGroup.filter((p) => !p.linkLogs || p.linkLogs.length === 0).length;
      const hasUnlinked = unlinkedCount > 0;

      const sitesLabel = siteNames.length > 0 ? `(${siteNames.join(", ")})` : "(No Site)";
      const statusLabel = siteNames.length === 0
        ? "(No Site - Add to site first)"
        : hasUnlinked
          ? `(${unlinkedCount}/${realSitesGroup.length} site${realSitesGroup.length > 1 ? "s" : ""} need links)`
          : "(All sites linked)";

      return {
        value: key,
        productName: primary.name,
        group,
        label: `${primary.name} - ${siteNames.length > 0 ? `${siteNames.length} ${siteNames.length === 1 ? "Site" : "Sites"} ${sitesLabel}` : "No Site"} ${statusLabel}`,
      };
    });
  }, [products]);

  const allAffiliates = useMemo(() => dbAffiliates.map((a) => a.name), [dbAffiliates]);
  const allGeos = dbGeos;

  const productSlug = useMemo(() => {
    if (!selectedProduct?.name) return "";
    return (
      selectedProduct.slug ||
      selectedProduct.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
    );
  }, [selectedProduct]);

  const siteBaseUrl = useMemo(() => {
    if (!selectedProduct?.site?.url) return "";
    return selectedProduct.site.url.replace(/\/+$/, "");
  }, [selectedProduct]);

  // Dropdown options for Bridge Page Link - Bridge URLs ONLY
  const bridgeLinkOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];

    // Configured Bridge Page URLs for this site ONLY
    if (selectedProduct?.site?.bridgeUrl) {
      const bridgeList = selectedProduct.site.bridgeUrl
        .split(/[\n,]+/)
        .map((u) => u.trim().replace(/\/+$/, ""))
        .filter(Boolean);
      for (const bUrl of bridgeList) {
        let domainSuffix = "";
        if (bridgeList.length > 1) {
          try {
            domainSuffix = ` (${new URL(bUrl).hostname.replace(/^www\./, "")})`;
          } catch {
            domainSuffix = "";
          }
        }
        const fullBridgeUrl = productSlug ? `${bUrl}/${productSlug}` : bUrl;
        opts.push({
          value: fullBridgeUrl,
          label: `Bridge Page${domainSuffix}: ${fullBridgeUrl}`,
        });
      }
    }

    return opts;
  }, [selectedProduct, productSlug]);

  // Dropdown options for Buy Link
  const buyLinkOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    if (siteBaseUrl && productSlug) {
      opts.push({
        value: `${siteBaseUrl}/${productSlug}`,
        label: `Direct Buy / Landing: ${siteBaseUrl}/${productSlug}`,
      });
    }
    if (countryLinks[0]?.affiliateLink) {
      opts.push({
        value: countryLinks[0].affiliateLink,
        label: `Primary Affiliate URL: ${countryLinks[0].affiliateLink}`,
      });
    } else if (affiliateEntries[0]?.affiliateLink) {
      opts.push({
        value: affiliateEntries[0].affiliateLink,
        label: `Primary Affiliate URL: ${affiliateEntries[0].affiliateLink}`,
      });
    }
    if (selectedProduct?.trendLink && selectedProduct.trendLink.trim().toLowerCase() !== (selectedProduct.previewLink || "").trim().toLowerCase()) {
      opts.push({
        value: selectedProduct.trendLink,
        label: `Product Trend Link: ${selectedProduct.trendLink}`,
      });
    }
    return opts;
  }, [siteBaseUrl, productSlug, countryLinks, affiliateEntries, selectedProduct]);

  // Dropdown options for Affiliate Links
  const affiliateLinkOptions = useMemo(() => {
    const opts: Array<{ value: string; label: string }> = [];
    if (selectedProduct?.trendLink && selectedProduct.trendLink.trim().toLowerCase() !== (selectedProduct.previewLink || "").trim().toLowerCase()) {
      opts.push({
        value: selectedProduct.trendLink,
        label: `Trend URL: ${selectedProduct.trendLink}`,
      });
    }
    if (selectedProduct?.previewLink) {
      opts.push({
        value: selectedProduct.previewLink,
        label: `Preview URL: ${selectedProduct.previewLink}`,
      });
    }
    const productArticles = Array.isArray(selectedProduct?.articles) && selectedProduct.articles.length > 0
      ? selectedProduct.articles
      : selectedProduct?.article
        ? [{ id: "primary", country: null, articleLink: selectedProduct.article.articleLink }]
        : [];
    const seenArticleUrls = new Set<string>();
    for (const art of productArticles) {
      if (art?.articleLink && !seenArticleUrls.has(art.articleLink)) {
        seenArticleUrls.add(art.articleLink);
        opts.push({
          value: art.articleLink,
          label: `${art.country ? `[${art.country}] ` : ""}Article URL: ${art.articleLink}`,
        });
      }
    }
    if (siteBaseUrl && productSlug) {
      opts.push({
        value: `${siteBaseUrl}/aff/${productSlug}`,
        label: `Affiliate Tag: ${siteBaseUrl}/aff/${productSlug}`,
      });
      opts.push({
        value: `${siteBaseUrl}/${productSlug}`,
        label: `Direct Link: ${siteBaseUrl}/${productSlug}`,
      });
    }
    return opts;
  }, [selectedProduct, siteBaseUrl, productSlug]);

  const addAffiliateEntry = () => {
    hasUserModifiedCurrentSiteRef.current = true;
    setAffiliateEntries((prev) => [
      ...prev,
      { affiliateName: allAffiliates[0] || "", affiliateLink: "" },
    ]);
  };

  const removeAffiliateEntry = (index: number) => {
    if (affiliateEntries.length <= 1) return;
    hasUserModifiedCurrentSiteRef.current = true;
    setAffiliateEntries((prev) => prev.filter((_, i) => i !== index));
  };

  const updateAffiliateEntry = (index: number, field: "affiliateName" | "affiliateLink", value: string) => {
    hasUserModifiedCurrentSiteRef.current = true;
    setAffiliateEntries((prev) =>
      prev.map((entry, i) => {
        if (i !== index) return entry;
        const updated = { ...entry, [field]: value };
        if (field === "affiliateLink") {
          if (value && !isValidUrl(value)) {
            updated.linkError = "Must start with http:// or https:// and be a valid URL";
          } else {
            delete updated.linkError;
          }
        }
        return updated;
      })
    );
  };

  const loadProductLogs = (prod: Product) => {
    if (!prod.linkLogs || prod.linkLogs.length === 0) return;
    const latestLog = prod.linkLogs[prod.linkLogs.length - 1];
    if (latestLog.bridgePageLink) setBridgePageLink(latestLog.bridgePageLink);
    if (latestLog.buyLink) setBuyLink(latestLog.buyLink);
    if (latestLog.status) setStatus(latestLog.status);
    if (latestLog.linkerRemarks) setLinkerRemarks(latestLog.linkerRemarks);

    if (latestLog.geos && Array.isArray(latestLog.geos) && latestLog.geos.length > 0) {
      isInitializingRef.current = true;
      const initialCountryLinks: CountryLinkEntry[] = latestLog.geos
        .map((g: any) => ({
          geo: (typeof g === "string" ? g : g.geo || "").trim().toUpperCase(),
          affiliateName:
            (typeof g === "object" ? g.affiliateName : null) ||
            latestLog.affiliateName ||
            allAffiliates[0] ||
            "Standard",
          affiliateLink:
            (typeof g === "object" ? g.affiliateLink : null) ||
            latestLog.affiliateLink ||
            "",
        }))
        .filter((c: CountryLinkEntry) => Boolean(c.geo));

      if (initialCountryLinks.length > 0) {
        setCountryLinks(initialCountryLinks);
        setGeos(initialCountryLinks.map((c) => c.geo));
        setUseCountrySpecificLinks(true);
        const uniqueNets = Array.from(
          new Set(initialCountryLinks.map((c) => c.affiliateName.trim()).filter(Boolean))
        );
        if (uniqueNets.length === 1 && uniqueNets[0]) {
          setDefaultAffiliateName(uniqueNets[0]);
        }
      }
    }

    if (latestLog.affiliateName || latestLog.affiliateLink) {
      setAffiliateEntries([
        {
          affiliateName: latestLog.affiliateName || allAffiliates[0] || "",
          affiliateLink: latestLog.affiliateLink || "",
        },
      ]);
    }
  };

  const handleSwitchSite = (targetProductId: string) => {
    if (targetProductId === selectedProductId) return;

    const currentProd = selectedProduct;
    const targetProd = products.find((p) => p.id === targetProductId);
    if (!targetProd) return;

    // 1. If user explicitly entered/modified links for current site, save that site's draft
    if (selectedProductId && hasUserModifiedCurrentSiteRef.current) {
      userModifiedDraftsRef.current.set(selectedProductId, {
        countryLinks,
        affiliateEntries,
        bridgePageLink,
        buyLink,
        geos,
        status,
        linkerRemarks,
        defaultAffiliateName,
        useCountrySpecificLinks,
      });
    }

    const targetSiteUrl = targetProd?.site?.url?.replace(/\/+$/, "");
    const pSlug = targetProd.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
    const targetBridgeUrl = (targetProd?.site?.bridgeUrl || "")
      .split(/[\n,]+/)
      .map((u) => u.trim().replace(/\/+$/, ""))
      .filter(Boolean)[0] || "";

    const hasSavedLogs = Boolean(targetProd.linkLogs && targetProd.linkLogs.length > 0);
    const hasExplicitDraft = userModifiedDraftsRef.current.has(targetProductId);

    if (hasExplicitDraft) {
      // Restore user's explicit entries for this specific site
      const draft = userModifiedDraftsRef.current.get(targetProductId)!;
      isInitializingRef.current = true;
      setCountryLinks(draft.countryLinks);
      setAffiliateEntries(draft.affiliateEntries);
      setBridgePageLink(draft.bridgePageLink);
      setBuyLink(draft.buyLink);
      setGeos(draft.geos);
      setStatus(draft.status);
      setLinkerRemarks(draft.linkerRemarks);
      setDefaultAffiliateName(draft.defaultAffiliateName);
      setUseCountrySpecificLinks(draft.useCountrySpecificLinks);
      hasUserModifiedCurrentSiteRef.current = true;
    } else if (hasSavedLogs) {
      // Configured site: load saved logs
      loadProductLogs(targetProd);
      hasUserModifiedCurrentSiteRef.current = false;
    } else {
      // CLEAN PENDING STATE:
      // Sites with a Pending status must display empty affiliate link input fields
      // with placeholder text until a link is explicitly entered for that specific property.
      isInitializingRef.current = true;

      const defaultGeoList = geos.length > 0 ? geos : ["GLOBAL"];
      const defAffName = defaultAffiliateName || allAffiliates[0] || "Standard";

      setAffiliateEntries([{ affiliateName: defAffName, affiliateLink: "" }]);
      setCountryLinks(
        defaultGeoList.map((g) => ({
          geo: g,
          affiliateName: defAffName,
          affiliateLink: "", // Clean empty affiliate link
        }))
      );
      setGeos(defaultGeoList);

      // Auto-derive site-specific bridge and buy links for this target site
      setBridgePageLink(targetBridgeUrl && pSlug ? `${targetBridgeUrl}/${pSlug}` : "");
      setBuyLink(targetSiteUrl && pSlug ? `${targetSiteUrl}/${pSlug}` : "");
      setStatus("REQUESTED");
      setLinkerRemarks("Standard affiliate setup - links verified active");
      hasUserModifiedCurrentSiteRef.current = false;
    }

    setBridgeLinkError("");
    setBuyLinkError("");
    setError("");
    setBatchLinkUrl("");
    setSelectedProductId(targetProductId);
  };

  useEffect(() => {
    if (isOpen) {
      userModifiedDraftsRef.current.clear();
      hasUserModifiedCurrentSiteRef.current = false;
      setIsSitesExpanded(false);
      setLoadingProducts(true);
      setError("");
      setSaveSuccessNotification(null);
      setStatus("REQUESTED");
      setLinkerRemarks("Standard affiliate setup - links verified active");
      setBridgePageLink("");
      setBuyLink("");
      setAffiliateEntries([{ affiliateName: "", affiliateLink: "" }]);
      setGeos([]);

      Promise.all([
        fetch("/api/products?slim=true").then((r) => r.json()),
        fetch("/api/affiliates").then((r) => r.json()),
        fetch("/api/geos").then((r) => r.json()),
      ])
        .then(([prodData, affData, geoData]) => {
          const prods = Array.isArray(prodData) ? prodData : [];
          setProducts(prods);

          if (Array.isArray(affData)) setDbAffiliates(affData);
          if (Array.isArray(geoData)) setDbGeos(geoData.map((g: any) => g.name || g.code || g));

          if (preselectedProductId) {
            setSelectedProductId(preselectedProductId);
            setIsChangingProduct(false);
            const found = prods.find((p) => p.id === preselectedProductId);
            if (found && found.linkLogs && found.linkLogs.length > 0) {
              loadProductLogs(found);
            }
          } else if (prods.length > 0) {
            const firstUnlinked = prods.find((p) => !p.linkLogs || p.linkLogs.length === 0);
            const initialProd = firstUnlinked || prods[0];
            setSelectedProductId(initialProd.id);
            setIsChangingProduct(false);
            if (initialProd.linkLogs && initialProd.linkLogs.length > 0) {
              loadProductLogs(initialProd);
            }
          }
        })
        .catch((err) => {
          console.error("Failed to load initial data", err);
          setError("Failed to load products/affiliates list");
        })
        .finally(() => setLoadingProducts(false));
    }
  }, [isOpen, preselectedProductId]);

  // Synchronize countryLinks whenever geos change - do NOT auto-fill fake links
  useEffect(() => {
    if (isInitializingRef.current) {
      isInitializingRef.current = false;
      return;
    }
    setCountryLinks((prev) => {
      const defName = defaultAffiliateName || allAffiliates[0] || "Standard";
      return geos.map((geo) => {
        const existing = prev.find((p) => p.geo.toUpperCase() === geo.toUpperCase());
        if (existing) {
          return {
            ...existing,
            affiliateName: existing.affiliateName || defName,
          };
        }
        return {
          geo,
          affiliateName: defName,
          affiliateLink: "",
        };
      });
    });
  }, [geos, defaultAffiliateName, allAffiliates]);

  const toggleGeo = (geo: string) => {
    setGeos((prev) => (prev.includes(geo) ? prev.filter((g) => g !== geo) : [...prev, geo]));
  };

  const updateCountryLink = (geo: string, field: "affiliateName" | "affiliateLink", value: string) => {
    hasUserModifiedCurrentSiteRef.current = true;
    setCountryLinks((prev) =>
      prev.map((item) => {
        if (item.geo.toUpperCase() !== geo.toUpperCase()) return item;
        const updated = { ...item, [field]: value };
        if (field === "affiliateLink") {
          if (value && !isValidUrl(value)) {
            updated.linkError = "Must start with http:// or https:// and be a valid URL";
          } else {
            delete updated.linkError;
          }
        }
        return updated;
      })
    );
  };

  const applyBatchLinkToAll = () => {
    if (!batchLinkUrl.trim()) {
      toast.error("Please enter a link URL to apply");
      return;
    }
    if (!isValidUrl(batchLinkUrl.trim())) {
      toast.error("Please enter a valid URL (starting with http:// or https://)");
      return;
    }
    hasUserModifiedCurrentSiteRef.current = true;
    setCountryLinks((prev) =>
      prev.map((c) => ({
        ...c,
        affiliateLink: batchLinkUrl.trim(),
        linkError: undefined,
      }))
    );
    toast.success(`Applied link to all ${countryLinks.length} country(ies)!`);
  };

  const handleDefaultAffiliateChange = (newName: string) => {
    setDefaultAffiliateName(newName);
    setCountryLinks((prev) =>
      prev.map((c) => ({
        ...c,
        affiliateName: newName,
      }))
    );
  };

  const removeCountry = (geo: string) => {
    setGeos((prev) => prev.filter((g) => g.toUpperCase() !== geo.toUpperCase()));
  };

  const addCountryDirectly = (geo: string) => {
    if (!geo) return;
    if (!geos.includes(geo)) {
      setGeos((prev) => [...prev, geo]);
    }
  };

  const isFormValid =
    !isNoSite &&
    !!selectedProductId &&
    geos.length > 0 &&
    (useCountrySpecificLinks
      ? countryLinks.length > 0 &&
      countryLinks.every(
        (c) =>
          !!c.affiliateName.trim() &&
          !!c.affiliateLink.trim() &&
          isValidUrl(c.affiliateLink) &&
          !c.linkError
      )
      : affiliateEntries.length > 0 &&
      affiliateEntries.every(
        (e) =>
          !!e.affiliateName.trim() &&
          !!e.affiliateLink.trim() &&
          isValidUrl(e.affiliateLink) &&
          !e.linkError
      )) &&
    !!bridgePageLink?.trim() &&
    isValidUrl(bridgePageLink) &&
    !bridgeLinkError &&
    !!buyLink?.trim() &&
    isValidUrl(buyLink) &&
    !buyLinkError;

  const handleSubmit = async (applyToAll: boolean = false) => {
    if (isNoSite) {
      setError("Cannot add links: This product has No Site assigned. Please add the product to a website first.");
      return;
    }

    if (!selectedProductId || !selectedProduct) {
      setError("Product is required.");
      return;
    }

    if (geos.length === 0) {
      setError("At least one GEO must be selected.");
      return;
    }

    const entriesToCreate = useCountrySpecificLinks
      ? countryLinks.map((c) => ({
        affiliateName: c.affiliateName.trim() || defaultAffiliateName || allAffiliates[0] || "Standard",
        affiliateLink: c.affiliateLink.trim(),
        geos: [c.geo],
      }))
      : affiliateEntries.map((a) => ({
        affiliateName: a.affiliateName.trim(),
        affiliateLink: a.affiliateLink.trim(),
        geos: geos,
      }));

    if (entriesToCreate.length === 0) {
      setError("Please configure at least one country link.");
      return;
    }

    if (entriesToCreate.some((e) => !e.affiliateName.trim() || !e.affiliateLink.trim())) {
      setError("Affiliate Name and Affiliate Link are required for all country/network entries.");
      return;
    }

    if (
      entriesToCreate.some((e) => !isValidUrl(e.affiliateLink)) ||
      bridgeLinkError ||
      buyLinkError
    ) {
      setError("Please fix all URL validation errors before submitting.");
      return;
    }

    if (!bridgePageLink?.trim()) {
      setError("Bridge Page Link is required before saving changes.");
      return;
    }

    if (!isValidUrl(bridgePageLink)) {
      setError("Please enter a valid Bridge Page Link (must start with http:// or https://)");
      return;
    }

    if (!buyLink?.trim()) {
      setError("Buy Link (Buy Now) is required before saving changes.");
      return;
    }

    if (!isValidUrl(buyLink)) {
      setError("Please enter a valid Buy Link (must start with http:// or https://)");
      return;
    }

    if (session?.user?.role === "TEAM_LEAD") {
      setError("Access Denied: Team Leads cannot add links. Only Linkers and Admins can add links.");
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const mockUserId = session?.user?.id || 1;

      const res = await fetch("/api/links", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: selectedProductId,
          addedById: mockUserId,
          bridgePageLink: bridgePageLink || null,
          buyLink: buyLink || null,
          countryLinks: useCountrySpecificLinks ? countryLinks : undefined,
          affiliateEntries: useCountrySpecificLinks
            ? undefined
            : affiliateEntries.map((a) => ({
              affiliateName: a.affiliateName.trim(),
              affiliateLink: a.affiliateLink.trim(),
              geos,
            })),
          affiliateName: useCountrySpecificLinks
            ? countryLinks[0]?.affiliateName.trim() || defaultAffiliateName || allAffiliates[0] || "Standard"
            : affiliateEntries[0]?.affiliateName.trim() || "",
          affiliateLink: useCountrySpecificLinks
            ? countryLinks[0]?.affiliateLink.trim() || ""
            : affiliateEntries[0]?.affiliateLink.trim() || "",
          geos,
          status,
          linkerRemarks: linkerRemarks || null,
          applyToAllSites: applyToAll,
        }),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || "Failed to add link");
      }

      const savedSiteName = selectedProduct?.site?.name || "site";

      const savedGeos = useCountrySpecificLinks
        ? countryLinks.map((c) => ({
          geo: c.geo,
          affiliateLink: c.affiliateLink,
          affiliateName: c.affiliateName,
        }))
        : geos.map((g) => ({
          geo: g,
          affiliateLink: affiliateEntries[0]?.affiliateLink || "",
          affiliateName: affiliateEntries[0]?.affiliateName || "",
        }));

      if (applyToAll) {
        // Update local products state immediately across ALL sites for this product
        setProducts((prev) =>
          prev.map((p) => {
            const isSameProduct =
              p.name?.trim().toLowerCase() === selectedProduct.name.trim().toLowerCase() &&
              p.site &&
              !isResearchSite(p.site.name);
            if (isSameProduct) {
              const pSiteUrl = p.site?.url?.replace(/\/+$/, "");
              const pSlug =
                p.slug ||
                p.name
                  .toLowerCase()
                  .trim()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "");
              const pBridgeBase = p.site?.bridgeUrl?.split(/[\n,]+/)[0]?.trim().replace(/\/+$/, "");
              const adaptedBuy =
                p.id === selectedProductId
                  ? buyLink
                  : pSiteUrl && pSlug
                    ? `${pSiteUrl}/${pSlug}`
                    : buyLink;
              const adaptedBridge =
                p.id === selectedProductId
                  ? bridgePageLink
                  : pBridgeBase && pSlug
                    ? `${pBridgeBase}/${pSlug}`
                    : bridgePageLink;

              return {
                ...p,
                linkLogs: [
                  ...(p.linkLogs || []),
                  {
                    id: Date.now() + p.id,
                    bridgePageLink: adaptedBridge,
                    buyLink: adaptedBuy,
                    status,
                    linkerRemarks,
                    affiliateName: useCountrySpecificLinks
                      ? countryLinks[0]?.affiliateName
                      : affiliateEntries[0]?.affiliateName,
                    affiliateLink: useCountrySpecificLinks
                      ? countryLinks[0]?.affiliateLink
                      : affiliateEntries[0]?.affiliateLink,
                    geos: savedGeos,
                  },
                ],
              };
            }
            return p;
          })
        );

        userModifiedDraftsRef.current.clear();
        hasUserModifiedCurrentSiteRef.current = false;
        setSaveSuccessNotification({
          siteName: `All ${availableSitesForProduct.length} Sites`,
          nextSite: null,
        });
        toast.success(
          `🎉 Successfully saved and applied links across all ${availableSitesForProduct.length} sites for ${selectedProduct.name}!`
        );
      } else {
        // Update local products state immediately so active site marks as configured
        setProducts((prev) =>
          prev.map((p) => {
            if (p.id === selectedProductId) {
              return {
                ...p,
                linkLogs: [
                  ...(p.linkLogs || []),
                  {
                    id: Date.now(),
                    bridgePageLink,
                    buyLink,
                    status,
                    linkerRemarks,
                    affiliateName: useCountrySpecificLinks
                      ? countryLinks[0]?.affiliateName
                      : affiliateEntries[0]?.affiliateName,
                    affiliateLink: useCountrySpecificLinks
                      ? countryLinks[0]?.affiliateLink
                      : affiliateEntries[0]?.affiliateLink,
                    geos: savedGeos,
                  },
                ],
              };
            }
            return p;
          })
        );

        const nextPending = availableSitesForProduct.find(
          (s) => s.productId !== selectedProductId && !s.hasLogs
        );

        if (nextPending) {
          setSaveSuccessNotification({
            siteName: savedSiteName,
            nextSite: {
              productId: nextPending.productId,
              siteName: nextPending.siteName,
            },
          });
          toast.success(
            `Successfully saved links for ${savedSiteName}! You can switch to ${nextPending.siteName} tab above to configure links.`
          );
        } else {
          setSaveSuccessNotification({
            siteName: savedSiteName,
            nextSite: null,
          });
          toast.success(
            `Successfully saved links for ${savedSiteName}! All sites for this product are now configured.`
          );
        }

        // Clear draft for this site and reset modified flag after saving
        userModifiedDraftsRef.current.delete(selectedProductId);
        hasUserModifiedCurrentSiteRef.current = false;

        // Clear quick fill after saving
        setBatchLinkUrl("");
      }

      // Refresh products list from server in background
      fetch("/api/products?slim=true")
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) setProducts(data);
        })
        .catch(() => { });

      if (onSuccess) onSuccess();
      // Keep modal open so linker can switch to other sites for this product!
    } catch (e: any) {
      setError(e.message || "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  };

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

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[100] flex flex-col bg-white dark:bg-slate-900 animate-fadeIn">
      <div className="w-full h-[100dvh] flex flex-col bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 sm:px-6 bg-[#4A4A4A] dark:bg-slate-800 text-white shrink-0 border-b border-white/10 dark:border-slate-700/60 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
              <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white shadow-inner shrink-0">
                <Link2 className="w-4 h-4 sm:w-5 sm:h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-sm sm:text-base font-bold text-white tracking-tight">
                    Add New Link Log
                  </h2>
                  {selectedProduct && (
                    <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-xs font-semibold bg-white/15 text-white border border-white/20 flex items-center gap-1 shrink-0">
                      <Globe className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-white/80" />
                      <span className="truncate max-w-[140px] sm:max-w-none">
                        {isNoSite ? "No Site" : (selectedProduct.site?.name || "No Site")}
                      </span>
                    </span>
                  )}
                  {selectedProduct?.name && (
                    <span className="hidden sm:inline-flex px-2 py-0.5 rounded-md text-[11px] font-bold bg-white/15 text-white border border-white/20 truncate max-w-[200px]">
                      {selectedProduct.name}
                    </span>
                  )}
                </div>
                <p className="hidden md:block text-[11px] text-white/70 font-normal mt-0.5">
                  Configure affiliate links, bridge page, and buy now links via dropdown selections
                </p>
              </div>
            </div>

            <button
              onClick={onClose}
              className="w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Full-width dedicated site switcher row */}
          {availableSitesForProduct.length > 1 && (
            <div className="flex items-center gap-1.5 pt-2 border-t border-white/10">
              <span className="text-[10px] sm:text-[11px] text-white/70 font-bold shrink-0 uppercase tracking-wider flex items-center gap-1 mr-1">
                <Globe className="w-3 h-3 text-white/60" />
                Switch Site:
              </span>

              {/* Left arrow to scroll sites right-to-left */}
              <button
                type="button"
                onClick={() => scrollSites("left")}
                aria-label="Scroll sites left"
                className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-2xs border border-white/15"
                title="Scroll left"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {/* Horizontal scrollable sites container */}
              <div
                ref={sitesScrollRef}
                className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 flex-1 scroll-smooth"
              >
                {availableSitesForProduct.map((s) => (
                  <button
                    key={s.siteId}
                    type="button"
                    data-selected={s.isSelected ? "true" : "false"}
                    onClick={() => handleSwitchSite(s.productId)}
                    className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all cursor-pointer border shrink-0 whitespace-nowrap flex items-center gap-1.5 shadow-2xs ${s.isSelected
                        ? "bg-white text-slate-800 border-white shadow-sm ring-2 ring-white/30"
                        : s.hasLogs
                          ? "bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-100 border-emerald-400/30"
                          : "bg-white/15 hover:bg-white/25 text-white border-white/20"
                      }`}
                    title={`Switch to ${s.siteName} for ${selectedProduct?.name}`}
                  >
                    <span>{s.siteName}</span>
                    {s.hasLogs ? (
                      <span className={`text-[9px] px-1 py-0.2 rounded font-extrabold ${s.isSelected ? "bg-emerald-100 text-emerald-800" : "bg-emerald-500/40 text-emerald-100"}`}>
                        ✓ Configured
                      </span>
                    ) : (
                      <span className={`text-[9px] px-1 py-0.2 rounded font-extrabold ${s.isSelected ? "bg-amber-100 text-amber-800" : "bg-amber-400/20 text-amber-200 border border-amber-300/30"}`}>
                        Pending
                      </span>
                    )}
                  </button>
                ))}
              </div>

              {/* Right arrow to scroll sites left-to-right */}
              <button
                type="button"
                onClick={() => scrollSites("right")}
                aria-label="Scroll sites right"
                className="w-6 h-6 rounded-md bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center shrink-0 transition-all cursor-pointer shadow-2xs border border-white/15"
                title="Scroll right"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Modal Body */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 bg-[#FAF9F5]/60 dark:bg-slate-950">
          <div className="max-w-[1600px] mx-auto space-y-3.5">
          {saveSuccessNotification && (
            <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs flex items-center justify-between gap-3 shadow-xs animate-fadeIn">
              <div className="flex items-center gap-2 min-w-0">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="font-semibold">
                  Saved links for <strong>{saveSuccessNotification.siteName}</strong>!
                  {saveSuccessNotification.nextSite
                    ? ` You can configure links for ${saveSuccessNotification.nextSite.siteName} next:`
                    : " All sites for this product are now configured."}
                </span>
              </div>
              {saveSuccessNotification.nextSite && (
                <button
                  type="button"
                  onClick={() => handleSwitchSite(saveSuccessNotification.nextSite!.productId)}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shrink-0 cursor-pointer transition shadow-xs flex items-center gap-1.5"
                >
                  <span>Switch to {saveSuccessNotification.nextSite.siteName}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2.5 shadow-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
          {/* Left Column: Product & Target GEOs */}
          <div className="lg:col-span-5 space-y-3.5">
          {/* Section 1: Product Selection & Collapsible Site Switcher */}
          <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2.5 shadow-xs">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Product <span className="text-rose-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                {selectedProduct && (
                  <button
                    type="button"
                    onClick={() => setIsChangingProduct(!isChangingProduct)}
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1"
                  >
                    <span>{isChangingProduct ? "Hide Product Search" : "Switch Product"}</span>
                    {isChangingProduct ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                )}
                {preselectedProductId && !isChangingProduct && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                    <Lock className="w-3 h-3 text-amber-500" />
                    Preselected
                  </span>
                )}
              </div>
            </div>

            {/* Product Search Dropdown (Shown when changing product or if none selected) */}
            {(isChangingProduct || !selectedProduct) && (
              <div className="space-y-1">
                <CustomSelect
                  value={selectedProduct?.name?.trim().toLowerCase() || (selectedProductId ? String(selectedProductId) : "")}
                  onChange={(val) => {
                    const matchOpt = productOptions.find((o) => o.value === val);
                    if (matchOpt && matchOpt.group.length > 0) {
                      const sameSite = selectedProduct
                        ? matchOpt.group.find((p) => p.site?.id === selectedProduct.site?.id)
                        : null;
                      const firstUnlinked = matchOpt.group.find((p) => !p.linkLogs || p.linkLogs.length === 0);
                      const target = sameSite || firstUnlinked || matchOpt.group[0];
                      handleSwitchSite(target.id);
                      setIsChangingProduct(false);
                    } else if (val) {
                      handleSwitchSite(val);
                      setIsChangingProduct(false);
                    }
                  }}
                  placeholder="Select Product from Dropdown..."
                  disabled={loadingProducts}
                  searchable={true}
                  searchPlaceholder="Search product by name or site..."
                  options={productOptions.map((o) => ({
                    value: o.value,
                    label: o.label,
                  }))}
                />
              </div>
            )}

            {/* Locked / Selected Product Display Card */}
            {selectedProduct && !isChangingProduct && (
              <div className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl flex items-center justify-between shadow-2xs">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-blue-100/70 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-800 flex items-center justify-center text-blue-700 dark:text-blue-300 font-bold shrink-0">
                    <Tag className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {selectedProduct.name}
                      </span>
                      {availableSitesForProduct.length > 1 && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          {availableSitesForProduct.length} Sites
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-wrap mt-1">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                        Product Slug:
                      </span>
                      <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200/80 dark:border-indigo-800/60">
                        /{productSlug}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (productSlug) {
                            navigator.clipboard.writeText(productSlug);
                            toast.success("Product slug copied!");
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300 cursor-pointer transition"
                        title="Copy product slug"
                      >
                        <Copy className="w-3 h-3" />
                        Copy
                      </button>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-3">
                  <span className="text-[10px] uppercase font-bold text-slate-400 dark:text-slate-500 block">ID on {selectedProduct.site?.name || "Site"}</span>
                  <span title={selectedProduct.id} className="font-mono text-xs font-bold text-slate-700 dark:text-slate-300">
                    {formatShortId(selectedProduct.id)}
                  </span>
                </div>
              </div>
            )}

            {/* No Site Warning Banner */}
            {selectedProduct && isNoSite && (
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-start gap-3 shadow-xs">
                <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs sm:text-sm font-bold">Cannot Add Links: Product has No Site assigned</p>
                  <p className="text-[11px] text-amber-800 dark:text-amber-300 leading-relaxed">
                    This product is currently in research mode with no website assigned. Linkers can only configure links once this product has been added to an active website.
                  </p>
                </div>
              </div>
            )}

            {/* Collapsible Site List for this Product (Collapsed by Default) */}
            {selectedProduct && availableSitesForProduct.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-2.5">
                {/* Collapsed Bar: Shows Active Site and Toggle Button */}
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 flex-wrap gap-2">
                  <div className="flex items-center gap-2 min-w-0 flex-wrap">
                    <Globe className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Assigned Site:
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-xs font-bold shadow-2xs ${isNoSite ? "bg-amber-600 text-white" : "bg-[#6D8196] text-white"}`}>
                      {isNoSite ? "No Site" : (selectedProduct.site?.name || "No Site")}
                    </span>
                    {selectedProduct.linkLogs && selectedProduct.linkLogs.length > 0 ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                        Configured ({selectedProduct.linkLogs.length} Link{selectedProduct.linkLogs.length > 1 ? "s" : ""})
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                        Needs Links
                      </span>
                    )}
                  </div>

                  {availableSitesForProduct.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setIsSitesExpanded(!isSitesExpanded)}
                      className="px-3 py-1.5 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
                    >
                      <span>{isSitesExpanded ? "Hide Sites List" : `Change Site (${availableSitesForProduct.length} Available)`}</span>
                      {isSitesExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>

                {/* Expanded Site List: Only shown when toggled open */}
                {isSitesExpanded && availableSitesForProduct.length > 1 && (
                  <div className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2.5 shadow-xs animate-fadeIn">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                          Available Sites for &ldquo;{selectedProduct.name}&rdquo;
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                          {availableSitesForProduct.length} Sites
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsSitesExpanded(false)}
                        className="text-[11px] font-bold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer flex items-center gap-0.5"
                      >
                        <span>Collapse</span>
                        <ChevronUp className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Site Badges / Buttons (Strictly deduplicated & only for this product) */}
                    <div className="flex flex-wrap items-center gap-2">
                      {availableSitesForProduct.map((siteItem) => {
                        const isCurrent = siteItem.isSelected;
                        return (
                          <button
                            key={siteItem.siteId}
                            type="button"
                            onClick={() => handleSwitchSite(siteItem.productId)}
                            className={`group px-3 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-2 border cursor-pointer ${isCurrent
                                ? "bg-[#6D8196] text-white border-[#6D8196] shadow-sm ring-2 ring-[#6D8196]/25 font-bold"
                                : "bg-white dark:bg-slate-800/90 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 shadow-2xs"
                              }`}
                            title={`Switch to ${siteItem.siteName} for product "${selectedProduct.name}"`}
                          >
                            <Globe className={`w-3.5 h-3.5 ${isCurrent ? "text-white" : "text-blue-500 dark:text-blue-400"}`} />
                            <span>{siteItem.siteName}</span>
                            {siteItem.hasLogs ? (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isCurrent
                                    ? "bg-white/20 text-white"
                                    : "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800"
                                  }`}
                              >
                                {siteItem.linkCount} Link{siteItem.linkCount > 1 ? "s" : ""}
                              </span>
                            ) : (
                              <span
                                className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isCurrent
                                    ? "bg-amber-400/25 text-amber-100 border border-white/20"
                                    : "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800"
                                  }`}
                              >
                                Needs Links
                              </span>
                            )}
                            {isCurrent && <Check className="w-3.5 h-3.5 text-white ml-0.5" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Product Quick-Info Bar if selected */}
            {selectedProduct && (
              <div className="pt-2 grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                  <div className="min-w-0">
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold block">Assigned Site</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block">{selectedProduct.site?.name || "None"}</span>
                  </div>
                </div>

                {selectedProduct.previewLink && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold block">Preview Link</span>
                      <a href={selectedProduct.previewLink} target="_blank" rel="noreferrer" className="font-mono text-blue-600 dark:text-blue-400 hover:underline truncate block text-[11px]">
                        {selectedProduct.previewLink}
                      </a>
                    </div>
                  </div>
                )}

                {selectedProduct.trendLink && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold block">Trend Link</span>
                      <a href={selectedProduct.trendLink} target="_blank" rel="noreferrer" className="font-mono text-blue-600 dark:text-blue-400 hover:underline truncate block text-[11px]">
                        {selectedProduct.trendLink}
                      </a>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Section 2: Target GEOs (Placed directly after Product Name) */}
          <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2.5 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Target GEOs <span className="text-rose-500">*</span>
                </label>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  {geos.length} Selected
                </span>
              </div>

              {/* Quick Actions & Presets */}
              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => {
                    const tier1 = ["US", "UK", "CA", "AU"].filter((g) => allGeos.length === 0 || allGeos.includes(g));
                    setGeos(Array.from(new Set([...geos, ...tier1])));
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition cursor-pointer"
                >
                  Add Tier 1 (US, UK, CA, AU)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGeos(Array.from(new Set([...geos, ...LATAM_CODES])));
                  }}
                  className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 transition cursor-pointer flex items-center gap-1"
                >
                  Add LATAM (27 Countries)
                </button>
                <button
                  type="button"
                  onClick={() => setGeos([...allGeos])}
                  className="text-xs font-bold text-[#6D8196] hover:text-[#4A4A4A] dark:text-sky-400 cursor-pointer"
                >
                  Select All
                </button>
                <span className="text-slate-300 dark:text-slate-700">|</span>
                <button
                  type="button"
                  onClick={() => setGeos([])}
                  className="text-xs font-bold text-slate-500 hover:text-slate-700 dark:text-slate-400 cursor-pointer"
                >
                  Clear
                </button>
              </div>
            </div>

            {/* GEO Selection Dropdown */}
            <CustomSelect
              value=""
              onChange={(val) => {
                if (!val) return;
                if (val === "TIER_1") {
                  const tier1 = ["US", "UK", "CA", "AU"].filter((g) => allGeos.length === 0 || allGeos.includes(g));
                  setGeos(Array.from(new Set([...geos, ...tier1])));
                } else if (val === "LATAM") {
                  setGeos(Array.from(new Set([...geos, ...LATAM_CODES])));
                } else if (val === "ALL") {
                  setGeos([...allGeos]);
                } else {
                  toggleGeo(val);
                }
              }}
              placeholder="Select Target GEO from Dropdown..."
              searchable={true}
              searchPlaceholder="Search country name or code (Mexico, Brazil, US, UK...)"
              options={[
                { value: "TIER_1", label: "Add Tier 1 Pack (US, UK, CA, AU)" },
                { value: "LATAM", label: "Add LATAM Pack (27 Countries: Mexico, Brazil, Argentina...)" },
                { value: "ALL", label: "Add All Available GEOs" },
                ...allGeos.map((g) => ({
                  value: g,
                  label: geos.includes(g) ? `${getGeoDisplayName(g)} (Selected)` : `+ Add ${getGeoDisplayName(g)}`,
                })),
              ]}
            />

            {/* Selected GEO tags */}
            {geos.length === 0 ? (
              <p className="text-xs text-rose-500 font-semibold flex items-center gap-1.5 pt-1">
                <AlertCircle className="w-3.5 h-3.5" />
                At least one Target GEO is required.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {geos.map((geo) => {
                  const countryName = COUNTRY_NAMES[geo.toUpperCase()];
                  const display = countryName && countryName.toUpperCase() !== geo.toUpperCase() ? `${geo} (${countryName})` : geo;
                  return (
                    <span
                      key={geo}
                      onClick={() => toggleGeo(geo)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#6D8196] text-white shadow-2xs cursor-pointer hover:bg-rose-600 transition-colors group"
                      title={`Click to remove ${getGeoDisplayName(geo)}`}
                    >
                      <Check className="w-3 h-3" />
                      <span>{display}</span>
                      <X className="w-3 h-3 opacity-70 group-hover:opacity-100" />
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          </div>

          {/* Right Column: Country Links & Site Bridge/Buy Links */}
          <div className="lg:col-span-7 space-y-3.5">
          {/* Section 3: Country-Specific Links (Different Links per Country) */}
          <div className="space-y-3 bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/60 dark:border-slate-800">
              <div>
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Country Links & Affiliate Networks <span className="text-rose-500">*</span>
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Configure specific affiliate tracking links for each target country
                </p>
              </div>

              {/* Mode switch & counter */}
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  {useCountrySpecificLinks
                    ? `${countryLinks.filter((c) => c.affiliateLink.trim()).length} / ${countryLinks.length} Links Ready`
                    : `${affiliateEntries.length} Network(s)`}
                </span>
                <button
                  type="button"
                  onClick={() => setUseCountrySpecificLinks(!useCountrySpecificLinks)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                >
                  {useCountrySpecificLinks ? "Switch to single shared link" : "Switch to country-specific links"}
                </button>
              </div>
            </div>

            {useCountrySpecificLinks ? (
              <div className="space-y-3">
                {/* Quick Batch Toolbar */}
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 space-y-2.5">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="sm:w-56 shrink-0">
                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-1">
                        Default Network for All
                      </label>
                      <CustomSelect
                        value={defaultAffiliateName}
                        onChange={handleDefaultAffiliateChange}
                        placeholder="Select Network..."
                        searchable={true}
                        allowCustom={true}
                        options={allAffiliates.map((n) => ({ value: n, label: n }))}
                      />
                    </div>

                    <div className="flex-1 space-y-1">
                      <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                        Quick Fill / Template Link for All Countries
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={batchLinkUrl}
                          onChange={(e) => setBatchLinkUrl(e.target.value)}
                          placeholder="Paste base URL to fill all countries (e.g. https://admitad.com/offer)..."
                          className="flex-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 font-mono placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                        />
                        <button
                          type="button"
                          onClick={applyBatchLinkToAll}
                          disabled={!batchLinkUrl.trim() || countryLinks.length === 0}
                          className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs transition cursor-pointer shrink-0 shadow-xs flex items-center gap-1"
                        >
                          Apply to All ({countryLinks.length})
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Suggestions / Shortcuts */}
                  {affiliateLinkOptions.length > 0 && (
                    <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 flex-wrap pt-0.5">
                      <span className="font-semibold text-slate-400">Quick template shortcuts:</span>
                      {affiliateLinkOptions.map((opt, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => setBatchLinkUrl(opt.value)}
                          className="text-blue-600 dark:text-blue-400 hover:underline cursor-pointer font-medium"
                        >
                          {opt.label.split(":")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Filter bar & Add country link */}
                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                  {countryLinks.length > 4 && (
                    <SearchInput
                      value={countrySearchQuery}
                      onChange={setCountrySearchQuery}
                      placeholder="Filter country in list (e.g. Mexico, Brazil, US)..."
                      className="relative w-full sm:w-64"
                      iconClassName="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      inputClassName="w-full pl-8 pr-8 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                    />
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <div className="w-56">
                      <CustomSelect
                        value=""
                        onChange={addCountryDirectly}
                        placeholder="+ Add Another Country..."
                        searchable={true}
                        options={allGeos
                          .filter((g) => !geos.includes(g))
                          .map((g) => ({
                            value: g,
                            label: `+ ${getCountryFlag(g)} ${getGeoDisplayName(g)}`,
                          }))}
                      />
                    </div>
                  </div>
                </div>

                {/* Country Link Cards / Rows */}
                {countryLinks.length === 0 ? (
                  <div className="p-8 text-center rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-dashed border-slate-300 dark:border-slate-700">
                    <Globe className="w-8 h-8 text-slate-400 mx-auto mb-2 opacity-60" />
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      No target countries selected yet
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5 mb-3">
                      Select target GEOs above or use one of the quick packs:
                    </p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setGeos(Array.from(new Set([...geos, ...LATAM_CODES])))}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 transition cursor-pointer"
                      >
                        Add LATAM Pack (27 Countries)
                      </button>
                      <button
                        type="button"
                        onClick={() => setGeos(Array.from(new Set([...geos, "US", "UK", "CA", "AU"])))}
                        className="px-3 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 text-xs font-bold hover:bg-blue-100 transition cursor-pointer"
                      >
                        Add Tier 1 Pack (US, UK, CA, AU)
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1">
                    {countryLinks
                      .filter((item) => {
                        if (!countrySearchQuery.trim()) return true;
                        const name = COUNTRY_NAMES[item.geo.toUpperCase()] || "";
                        return fuzzyMatchAny([item.geo, name], countrySearchQuery);
                      })
                      .map((item) => {
                        const countryName = COUNTRY_NAMES[item.geo.toUpperCase()];
                        const flag = getCountryFlag(item.geo);
                        return (
                          <div
                            key={item.geo}
                            className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/60 flex flex-col md:flex-row items-stretch md:items-center gap-3 shadow-2xs hover:border-blue-400/60 transition"
                          >
                            {/* Country Tag (Width ~190px) */}
                            <div className="md:w-52 shrink-0 flex items-center justify-between md:justify-start gap-2">
                              <div className="flex items-center gap-2">
                                <span className="text-xl">{flag}</span>
                                <div className="min-w-0">
                                  <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate block">
                                    {countryName || item.geo}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 uppercase block">
                                    GEO: {item.geo}
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => removeCountry(item.geo)}
                                className="text-slate-400 hover:text-rose-500 md:hidden cursor-pointer"
                                title="Remove"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>

                            {/* Affiliate Network Dropdown (Width ~170px) */}
                            <div className="md:w-44 shrink-0">
                              <CustomSelect
                                value={item.affiliateName}
                                onChange={(val) => updateCountryLink(item.geo, "affiliateName", val)}
                                placeholder="Select Network..."
                                searchable={true}
                                allowCustom={true}
                                options={allAffiliates.map((n) => ({ value: n, label: n }))}
                              />
                            </div>

                            {/* Link Input (Flex-1) */}
                            <div className="flex-1 space-y-1">
                              <input
                                type="text"
                                value={item.affiliateLink}
                                onChange={(e) => updateCountryLink(item.geo, "affiliateLink", e.target.value)}
                                placeholder={`https://... (Link for ${countryName || item.geo})`}
                                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 font-mono placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 transition"
                              />
                              {item.linkError && (
                                <p className="text-[10px] font-semibold text-rose-500">{item.linkError}</p>
                              )}
                            </div>

                            {/* Remove button (Desktop) */}
                            <button
                              type="button"
                              onClick={() => removeCountry(item.geo)}
                              className="hidden md:flex w-7 h-7 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/40 items-center justify-center transition cursor-pointer shrink-0"
                              title={`Remove ${countryName || item.geo}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                  </div>
                )}
              </div>
            ) : (
              /* Fallback Single Shared Network Mode */
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500">Add common affiliate networks that apply to all selected GEOs:</span>
                  <button
                    type="button"
                    onClick={addAffiliateEntry}
                    className="px-3 py-1.5 text-xs font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-xl transition flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Another Network
                  </button>
                </div>

                {affiliateEntries.map((entry, idx) => (
                  <div
                    key={idx}
                    className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-xl space-y-3 relative shadow-2xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider flex items-center gap-1.5">
                        <span className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center text-[10px]">
                          {idx + 1}
                        </span>
                        Network #{idx + 1}
                      </span>
                      {affiliateEntries.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeAffiliateEntry(idx)}
                          className="text-xs font-bold text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/50 px-2.5 py-1 rounded-lg transition-colors cursor-pointer flex items-center gap-1"
                          title="Remove network"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      {/* Affiliate Name Dropdown (5 cols) */}
                      <div className="md:col-span-5 space-y-1.5">
                        <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                          Affiliate Name <span className="text-rose-500">*</span>
                        </label>
                        <CustomSelect
                          value={entry.affiliateName}
                          onChange={(val) => updateAffiliateEntry(idx, "affiliateName", val)}
                          placeholder="Select Affiliate Network..."
                          searchable={true}
                          searchPlaceholder="Search or pick affiliate..."
                          allowCustom={true}
                          options={allAffiliates.map((name) => ({ value: name, label: name }))}
                        />
                      </div>

                      {/* Affiliate Link Text Input (7 cols) */}
                      <div className="md:col-span-7 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 uppercase">
                            Affiliate Link URL <span className="text-rose-500">*</span>
                          </label>
                          {affiliateLinkOptions.length > 0 && (
                            <div className="flex items-center gap-1">
                              <span className="text-[10px] text-slate-400">Quick fill:</span>
                              {affiliateLinkOptions.slice(0, 2).map((opt, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => updateAffiliateEntry(idx, "affiliateLink", opt.value)}
                                  className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline cursor-pointer"
                                >
                                  {opt.label.split(":")[0]}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <input
                          type="text"
                          value={entry.affiliateLink}
                          onChange={(e) => updateAffiliateEntry(idx, "affiliateLink", e.target.value)}
                          placeholder="https://..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-slate-400 transition"
                        />
                        {entry.linkError && <p className="text-[10px] font-semibold text-rose-500">{entry.linkError}</p>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Section 4: Configure Site-Specific Link (Dropdowns) */}
          {selectedProduct && (
            <div className="border border-slate-200/80 dark:border-slate-800 rounded-2xl bg-white dark:bg-slate-900 p-4 sm:p-5 space-y-3 shadow-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-200/60 dark:border-slate-800">
                <h3 className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  Site: <span className="text-blue-600 dark:text-blue-400">{selectedProduct.site?.name || "Unassigned"}</span>
                  <span title={selectedProduct.id} className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                    Product ID: {formatShortId(selectedProduct.id)}
                  </span>
                </h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* Bridge Page Link Text Input with Presets Dropdown */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase flex items-center gap-1">
                      <span>Bridge Page Link</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    {bridgeLinkOptions.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">Presets:</span>
                        <div className="w-48">
                          <CustomSelect
                            value=""
                            onChange={(val) => {
                              if (val) {
                                setBridgePageLink(val);
                                setBridgeLinkError("");
                              }
                            }}
                            placeholder="Select preset..."
                            options={bridgeLinkOptions.map((opt) => ({
                              value: opt.value,
                              label: opt.label,
                            }))}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={bridgePageLink}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBridgePageLink(val);
                      if (val && !isValidUrl(val)) {
                        setBridgeLinkError("Must start with http:// or https://");
                      } else {
                        setBridgeLinkError("");
                      }
                    }}
                    placeholder={
                      selectedProduct?.site?.bridgeUrl
                        ? `${selectedProduct.site.bridgeUrl.split(/[\n,]+/)[0].trim().replace(/\/+$/, "")}${productSlug ? `/${productSlug}` : ""}`
                        : "https://example-bridge.com"
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-slate-400 transition"
                  />
                  {bridgeLinkOptions.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {bridgeLinkOptions.map((opt, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setBridgePageLink(opt.value);
                            setBridgeLinkError("");
                          }}
                          className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/40 hover:text-blue-600 dark:hover:text-blue-300 transition cursor-pointer border border-slate-200/60 dark:border-slate-700"
                        >
                          + {opt.label.split(":")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                  {bridgeLinkError ? (
                    <p className="text-[10px] font-semibold text-rose-500">{bridgeLinkError}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400">
                      {bridgeLinkOptions.length > 0
                        ? "Required. Enter bridge page link or pick a preset above."
                        : "Required. Enter bridge page link (no bridge URL configured for this site)."}
                    </p>
                  )}
                </div>

                {/* Buy Link Text Input with Presets Dropdown */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase flex items-center gap-1">
                      <span>Buy Link (Buy Now)</span>
                      <span className="text-rose-500">*</span>
                    </label>
                    {buyLinkOptions.length > 0 && (
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">Presets:</span>
                        <div className="w-44">
                          <CustomSelect
                            value=""
                            onChange={(val) => {
                              if (val) {
                                setBuyLink(val);
                                setBuyLinkError("");
                              }
                            }}
                            placeholder="Select preset..."
                            options={buyLinkOptions.map((opt) => ({
                              value: opt.value,
                              label: opt.label,
                            }))}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                  <input
                    type="text"
                    value={buyLink}
                    onChange={(e) => {
                      const val = e.target.value;
                      setBuyLink(val);
                      if (val && !isValidUrl(val)) {
                        setBuyLinkError("Must start with http:// or https://");
                      } else {
                        setBuyLinkError("");
                      }
                    }}
                    placeholder={productSlug ? `https://example.com/buy/${productSlug}` : "https://example.com/..."}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-slate-400 transition"
                  />
                  {buyLinkOptions.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                      {buyLinkOptions.map((opt, i) => (
                        <button
                          key={i}
                          type="button"
                          onClick={() => {
                            setBuyLink(opt.value);
                            setBuyLinkError("");
                          }}
                          className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/40 hover:text-blue-600 dark:hover:text-blue-300 transition cursor-pointer border border-slate-200/60 dark:border-slate-700"
                        >
                          + {opt.label.split(":")[0]}
                        </button>
                      ))}
                    </div>
                  )}
                  {buyLinkError ? (
                    <p className="text-[10px] font-semibold text-rose-500">{buyLinkError}</p>
                  ) : (
                    <p className="text-[10px] text-slate-400">Required. Enter buy now link or pick a preset above.</p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Section 5: Link Status & Remarks (Dropdowns) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
            <div>
              <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider mb-1.5">
                Link Status
              </label>
              <CustomSelect
                value={status}
                onChange={(val) => setStatus(val)}
                placeholder="Select Link Status..."
                options={LINK_STATUSES.map((s) => ({ value: s.value, label: s.label }))}
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                  Remarks <span className="normal-case text-slate-400 dark:text-slate-500 font-medium tracking-normal">Quick</span>
                </label>
                <div className="flex items-center gap-1">
                  <span className="text-[10px] text-slate-400">Template:</span>
                  <div className="w-56">
                    <CustomSelect
                      value=""
                      onChange={(val) => {
                        if (val) setLinkerRemarks(val);
                      }}
                      placeholder="Choose preset..."
                      options={REMARK_TEMPLATES.map((t) => ({
                        value: t.value,
                        label: t.label,
                      }))}
                    />
                  </div>
                </div>
              </div>
              <input
                type="text"
                value={linkerRemarks}
                onChange={(e) => setLinkerRemarks(e.target.value)}
                placeholder="Enter remarks..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-slate-400 transition"
              />
            </div>
          </div>
          </div>
          </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-3.5 py-2.5 sm:px-6 sm:py-3.5 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
          <div className="text-[11px] sm:text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center justify-between sm:justify-start gap-1.5 min-w-0">
            {selectedProduct ? (
              <span className="text-blue-700 dark:text-blue-300 font-bold flex items-center gap-1.5 truncate">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">
                  {useCountrySpecificLinks
                    ? `${countryLinks.length} country link${countryLinks.length !== 1 ? "s" : ""} ready for `
                    : `${affiliateEntries.length} link entry ready for `}
                  <strong className="underline decoration-blue-500 font-extrabold">{isNoSite ? "No Site" : (selectedProduct.site?.name || "Active Site")}</strong>
                </span>
              </span>
            ) : (
              <span>Select a product above</span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 justify-end shrink-0 flex-wrap">
            <button
              onClick={onClose}
              type="button"
              className="flex-1 sm:flex-initial px-3.5 py-2 sm:px-5 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-white dark:hover:bg-slate-800 transition text-xs cursor-pointer shadow-xs whitespace-nowrap text-center"
            >
              Done / Close
            </button>

            <button
              onClick={() => handleSubmit(false)}
              disabled={submitting || !isFormValid || isNoSite}
              type="button"
              title={
                isNoSite
                  ? "Cannot add links: This product has No Site assigned. Please add the product to a website first."
                  : !isFormValid
                    ? !bridgePageLink?.trim() || !buyLink?.trim()
                      ? "Bridge Page Link and Buy Link (Buy Now) are both required before saving"
                      : "Please configure all required fields (Product, GEOs, Country Links, Bridge Link, Buy Link)"
                    : `Save link configuration for ${selectedProduct?.site?.name || "Site"}`
              }
              className="flex-1 sm:flex-initial px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-xs shadow-md shadow-blue-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                "Saving..."
              ) : isNoSite ? (
                <span>Add to Site First</span>
              ) : (
                <span>Save for {selectedProduct?.site?.name || "This Site"} Only</span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
