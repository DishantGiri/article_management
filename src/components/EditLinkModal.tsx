/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect */
"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import FormattedRemarks from "@/components/FormattedRemarks";
import CustomSelect from "@/components/CustomSelect";
import SearchInput from "@/components/SearchInput";
import { formatShortId } from "@/lib/utils";
import {
  Link2,
  Building2,
  Tag,
  AlertCircle,
  AlertTriangle,
  Check,
  X,
  Globe,
  ShieldCheck,
  Plus,
  Lock,
  UserCheck,
} from "lucide-react";
import {
  LATAM_CODES,
  COUNTRY_NAMES,
  getGeoDisplayName,
  getCountryFlag,
} from "@/lib/geo-constants";
import { isResearchSite } from "@/lib/researchSiteUtils";
import { fuzzyMatchAny } from "@/lib/fuzzy";
import { toast } from "react-hot-toast";


interface CountryLinkEntry {
  geo: string;
  affiliateName: string;
  affiliateLink: string;
  linkError?: string;
}

interface EditLinkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  link: {
    id: string;
    productId: string;
    addedById?: string | null;
    addedBy?: { id?: string; name: string } | null;
    affiliateName: string;
    affiliateLink: string;
    bridgePageLink?: string | null;
    buyLink?: string | null;
    status: string;
    linkerRemarks?: string | null;
    addedAt?: string;
    geos?: Array<{ id?: string; geo: string; affiliateLink?: string | null; affiliateName?: string | null }>;
    product?: {
      id?: string;
      name: string;
      slug?: string | null;
      trendLink?: string | null;
      previewLink?: string | null;
      site?: { name: string; url?: string | null; bridgeUrl?: string | null };
      article?: { articleLink?: string | null } | null;
      articles?: Array<{ id?: string; country?: string | null; articleLink?: string | null }>;
    };
  } | null;
}

const LINK_STATUSES = [
  { value: "REQUESTED", label: "Requested" },
  { value: "ACCEPTED", label: "Accepted" },
  { value: "CANCELED", label: "Canceled" },
  { value: "ISSUE", label: "Issue" },
  { value: "NEED_TO_CHECK", label: "Need to check in future" },
  { value: "PRESELL_PAGE", label: "Presell page" },
  { value: "REDIRECTED", label: "Redirected" },
];

const REMARK_TEMPLATES = [
  { value: "Standard affiliate setup - links verified active", label: "Standard affiliate setup - links verified active" },
  { value: "Bridge page live & redirecting to buy page", label: "Bridge page live & redirecting to buy page" },
  { value: "Direct purchase link configured for site", label: "Direct purchase link configured for site" },
  { value: "Under review - waiting for affiliate network approval", label: "Under review - waiting for affiliate approval" },
  { value: "Presell page active with multi-geo routing", label: "Presell page active with multi-geo routing" },
  { value: "Need to check in future - potential link/stock change", label: "Need to check in future - potential link change" },
  { value: "No remarks / clean configuration", label: "No remarks / clean configuration" },
];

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

export default function EditLinkModal({ isOpen, onClose, onSuccess, link }: EditLinkModalProps) {
  const { data: session } = useSession();
  const isSuperAdmin =
    session?.user?.role === "SUPER_ADMIN" ||
    (Array.isArray((session?.user as any)?.roles) &&
      (session?.user as any).roles.includes("SUPER_ADMIN"));
  const [dbAffiliates, setDbAffiliates] = useState<{ id: string; name: string }[]>([]);
  const [dbGeos, setDbGeos] = useState<string[]>([]);
  const [linkerUsers, setLinkerUsers] = useState<Array<{ id: string; name: string; role: string }>>([]);
  const [assignedLinkerId, setAssignedLinkerId] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const [productId, setProductId] = useState("");
  const [bridgePageLink, setBridgePageLink] = useState("");
  const [buyLink, setBuyLink] = useState("");
  const [status, setStatus] = useState("REQUESTED");
  const [linkerRemarks, setLinkerRemarks] = useState("Standard affiliate setup - links verified active");
  const [geos, setGeos] = useState<string[]>([]);

  // Country-specific links state
  const [useCountrySpecificLinks, setUseCountrySpecificLinks] = useState(true);
  const [countryLinks, setCountryLinks] = useState<CountryLinkEntry[]>([]);
  const [batchLinkUrl, setBatchLinkUrl] = useState("");
  const [defaultAffiliateName, setDefaultAffiliateName] = useState("");
  const [countrySearchQuery, setCountrySearchQuery] = useState("");

  // Single-shared mode fallback entries
  const [affiliateEntries, setAffiliateEntries] = useState<
    Array<{ affiliateName: string; affiliateLink: string; linkError?: string }>
  >([{ affiliateName: "", affiliateLink: "" }]);

  const [bridgePageLinkError, setBridgePageLinkError] = useState("");
  const [buyLinkError, setBuyLinkError] = useState("");

  const isInitializingRef = useRef(false);
  const [allProducts, setAllProducts] = useState<any[]>([]);
  const [applyToAllSites, setApplyToAllSites] = useState(false);

  const selectedProduct = useMemo(() => {
    if (!link?.product) return null;
    return {
      id: link.productId || link.product.id || "",
      name: link.product.name,
      slug: link.product.slug,
      site: (link.product.site as { id?: string; name?: string; url?: string | null; bridgeUrl?: string | null } | null) || { id: "", name: "Unassigned" },
      trendLink: link.product.trendLink,
      previewLink: link.product.previewLink,
      article: link.product.article,
      articles: link.product.articles,
    };
  }, [link]);

  const siblingSites = useMemo(() => {
    if (!selectedProduct?.name || !allProducts.length) return [];
    const pName = selectedProduct.name.trim().toLowerCase();
    const siteMap = new Map<string, any>();
    for (const p of allProducts) {
      if (!p.site || !p.site.id || isResearchSite(p.site.name)) continue;
      if (p.name?.trim().toLowerCase() === pName) {
        if (!siteMap.has(p.site.id)) siteMap.set(p.site.id, p);
      }
    }
    return Array.from(siteMap.values());
  }, [selectedProduct, allProducts]);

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
        .map((u: string) => u.trim().replace(/\/+$/, ""))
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
    setAffiliateEntries((prev) => [
      ...prev,
      { affiliateName: allAffiliates[0] || "", affiliateLink: "" },
    ]);
  };

  const removeAffiliateEntry = (index: number) => {
    if (affiliateEntries.length <= 1) return;
    setAffiliateEntries((prev) => prev.filter((_, i) => i !== index));
  };

  const updateAffiliateEntry = (index: number, field: "affiliateName" | "affiliateLink", value: string) => {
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

  const defaultAffiliateNameRef = useRef(defaultAffiliateName);
  useEffect(() => {
    defaultAffiliateNameRef.current = defaultAffiliateName;
  }, [defaultAffiliateName]);

  const allAffiliatesRef = useRef(allAffiliates);
  useEffect(() => {
    allAffiliatesRef.current = allAffiliates;
  }, [allAffiliates]);

  // Synchronize countryLinks whenever geos change (only if not during initial load)
  useEffect(() => {
    if (isInitializingRef.current) {
      isInitializingRef.current = false;
      return;
    }
    setCountryLinks((prev) => {
      const defName = defaultAffiliateNameRef.current || allAffiliatesRef.current[0] || "Standard";
      const autoLink =
        selectedProduct?.trendLink ||
        selectedProduct?.previewLink ||
        "";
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
          affiliateLink: autoLink,
        };
      });
    });
  }, [geos, selectedProduct]);

  // Load products & reference data and populate from link
  useEffect(() => {
    if (isOpen && link) {
      isInitializingRef.current = true;
      setProductId(link.productId?.toString() || "");
      setAssignedLinkerId(link.addedBy?.id || link.addedById || "");
      setBridgePageLink(link.bridgePageLink || "");
      setBuyLink(link.buyLink || "");
      setStatus(link.status || "REQUESTED");
      const cleanRemarks = (link.linkerRemarks || "")
        .split("\n")
        .filter((line) => !line.trim().startsWith("[Flagged by"))
        .join("\n")
        .trim();
      setLinkerRemarks(cleanRemarks || "Standard affiliate setup - links verified active");

      const existingGeos = (link.geos || []).map((g) => g.geo);
      setGeos(existingGeos);

      const initialCountryLinks = (link.geos || []).map((g) => ({
        geo: g.geo,
        affiliateName: g.affiliateName || link.affiliateName || "",
        affiliateLink: g.affiliateLink || link.affiliateLink || "",
      }));
      setCountryLinks(initialCountryLinks);

      const uniqueCountryNets = Array.from(
        new Set(initialCountryLinks.map((c) => c.affiliateName.trim()).filter(Boolean))
      );
      // If all countries share the exact same network name, defaultAffiliateName reflects it.
      // Otherwise keep empty so user can see countries have distinct networks.
      setDefaultAffiliateName(uniqueCountryNets.length === 1 ? uniqueCountryNets[0] : "");

      const hasDiffNets = uniqueCountryNets.length > 1;
      const hasDiffLinks = initialCountryLinks.some(
        (c) => c.affiliateLink && c.affiliateLink !== link.affiliateLink
      );
      setUseCountrySpecificLinks(hasDiffNets || hasDiffLinks || initialCountryLinks.length > 1);

      setAffiliateEntries([
        {
          affiliateName: link.affiliateName || "",
          affiliateLink: link.affiliateLink || "",
        },
      ]);

      fetch("/api/affiliates")
        .then((r) => r.json())
        .then((data) => {
          setDbAffiliates(Array.isArray(data) ? data : []);
        })
        .catch((e) => console.error("Failed to load affiliates", e));

      fetch("/api/geos")
        .then((r) => r.json())
        .then((data) => {
          setDbGeos(Array.isArray(data) ? data.map((g: any) => g.code || g.name || g) : []);
        })
        .catch((e) => console.error("Failed to load geos", e));

      fetch("/api/products?slim=true")
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data)) setAllProducts(data);
        })
        .catch((e) => console.error("Failed to load products", e));

      if (isSuperAdmin) {
        fetch("/api/users")
          .then((r) => (r.ok ? r.json() : []))
          .then((data) => {
            if (!Array.isArray(data)) return;
            const list = data
              .filter((u: any) => !u.hasLeftCompany && u.approved !== false && u.role !== "GUEST")
              .map((u: any) => ({
                id: String(u.id),
                name: String(u.name || u.email || "User"),
                role: String(u.role || "USER"),
              }))
              .sort((a: { role: string; name: string }, b: { role: string; name: string }) => {
                const aScore = a.role === "LINKER" ? 0 : 1;
                const bScore = b.role === "LINKER" ? 0 : 1;
                if (aScore !== bScore) return aScore - bScore;
                return a.name.localeCompare(b.name);
              });
            setLinkerUsers(list);
          })
          .catch(() => { });
      }

      setApplyToAllSites(false);
      setError("");
      setBridgePageLinkError("");
      setBuyLinkError("");
    }
  }, [isOpen, link]);

  const toggleGeo = (geo: string) => {
    setGeos((prev) => (prev.includes(geo) ? prev.filter((g) => g !== geo) : [...prev, geo]));
  };

  const updateCountryLink = (geo: string, field: "affiliateName" | "affiliateLink", value: string) => {
    setCountryLinks((prev) => {
      const updated = prev.map((item) => {
        if (item.geo.toUpperCase() !== geo.toUpperCase()) return item;
        const up = { ...item, [field]: value };
        if (field === "affiliateLink") {
          if (value && !isValidUrl(value)) {
            up.linkError = "Must start with http:// or https:// and be a valid URL";
          } else {
            delete up.linkError;
          }
        }
        return up;
      });

      if (field === "affiliateName") {
        const uniqueNets = Array.from(new Set(updated.map((c) => c.affiliateName.trim()).filter(Boolean)));
        if (uniqueNets.length === 1 && uniqueNets[0]) {
          setDefaultAffiliateName(uniqueNets[0]);
        } else {
          setDefaultAffiliateName("");
        }
      }
      return updated;
    });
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
    if (!newName) return;
    setCountryLinks((prev) =>
      prev.map((c) => ({
        ...c,
        affiliateName: newName,
      }))
    );
    toast.success(`Applied "${newName}" network to all ${countryLinks.length} country(ies)!`);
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

  // Form validity check
  const isFormValid = useMemo(() => {
    if (!productId || geos.length === 0) return false;
    if (bridgePageLinkError || buyLinkError) return false;
    if (!bridgePageLink?.trim() || !isValidUrl(bridgePageLink)) return false;
    if (!buyLink?.trim() || !isValidUrl(buyLink)) return false;

    if (useCountrySpecificLinks) {
      return (
        countryLinks.length > 0 &&
        countryLinks.every(
          (c) =>
            !!c.affiliateName.trim() &&
            !!c.affiliateLink.trim() &&
            isValidUrl(c.affiliateLink) &&
            !c.linkError
        )
      );
    } else {
      return (
        affiliateEntries.length > 0 &&
        affiliateEntries.every(
          (e) =>
            !!e.affiliateName.trim() &&
            !!e.affiliateLink.trim() &&
            isValidUrl(e.affiliateLink) &&
            !e.linkError
        )
      );
    }
  }, [
    productId,
    geos,
    bridgePageLinkError,
    buyLinkError,
    bridgePageLink,
    buyLink,
    useCountrySpecificLinks,
    countryLinks,
    affiliateEntries,
  ]);

  // Check if any fields actually changed compared to the original link
  const hasChanges = useMemo(() => {
    if (!link) return false;

    const originalBridge = (link.bridgePageLink || "").trim();
    const newBridge = (bridgePageLink || "").trim();

    const originalBuy = (link.buyLink || "").trim();
    const newBuy = (buyLink || "").trim();

    const countryAffNames = countryLinks.map((c) => c.affiliateName.trim()).filter(Boolean);
    const uniqueAffNames = Array.from(new Set(countryAffNames));

    const primaryAffName = useCountrySpecificLinks
      ? countryLinks[0]?.affiliateName.trim() || defaultAffiliateName || allAffiliates[0] || "Standard"
      : affiliateEntries[0]?.affiliateName.trim() || "Standard";

    const displayAffiliateName = uniqueAffNames.length > 1
      ? uniqueAffNames.join(", ")
      : primaryAffName;

    const primaryAffLink = useCountrySpecificLinks
      ? countryLinks[0]?.affiliateLink.trim() || ""
      : affiliateEntries[0]?.affiliateLink.trim() || "";

    const originalAffName = (link.affiliateName || "").trim();
    const newAffName = (displayAffiliateName || "").trim();

    const originalAffLink = (link.affiliateLink || "").trim();
    const newAffLink = (primaryAffLink || "").trim();

    const originalStatus = link.status || "REQUESTED";
    const newStatus = status || "REQUESTED";

    const originalRemarks = (link.linkerRemarks || "").trim();
    const cleanRemarks = originalRemarks
      .split("\n")
      .filter((line) => !line.trim().startsWith("[Flagged by"))
      .join("\n")
      .trim();
    const newRemarks = (linkerRemarks || "").trim();

    const remarksChanged =
      newRemarks !== originalRemarks &&
      newRemarks !== cleanRemarks;

    const productChanged = String(productId) !== String(link.productId);
    const statusChanged = newStatus !== originalStatus;
    const bridgeChanged = newBridge !== originalBridge;
    const buyChanged = newBuy !== originalBuy;
    const affNameChanged = newAffName !== originalAffName;
    const affLinkChanged = newAffLink !== originalAffLink;

    const currentGeos = useCountrySpecificLinks
      ? countryLinks.map((c) => ({
        geo: c.geo.trim().toUpperCase(),
        affiliateLink: c.affiliateLink.trim(),
        affiliateName: c.affiliateName.trim(),
      }))
      : geos.map((g) => ({
        geo: g.trim().toUpperCase(),
        affiliateLink: primaryAffLink.trim(),
        affiliateName: primaryAffName.trim(),
      }));

    const originalGeos = (link.geos || [])
      .map((g) => ({
        geo: g.geo.trim().toUpperCase(),
        affiliateLink: (g.affiliateLink || link.affiliateLink || "").trim(),
        affiliateName: (g.affiliateName || link.affiliateName || "").trim(),
      }))
      .sort((a, b) => a.geo.localeCompare(b.geo));

    const newGeosSorted = [...currentGeos].sort((a, b) => a.geo.localeCompare(b.geo));

    let geosChanged = originalGeos.length !== newGeosSorted.length;
    if (!geosChanged) {
      for (let i = 0; i < originalGeos.length; i++) {
        if (
          originalGeos[i].geo !== newGeosSorted[i].geo ||
          originalGeos[i].affiliateLink !== newGeosSorted[i].affiliateLink ||
          originalGeos[i].affiliateName !== newGeosSorted[i].affiliateName
        ) {
          geosChanged = true;
          break;
        }
      }
    }

    const originalLinkerId = link.addedBy?.id || link.addedById || "";
    const linkerChanged = isSuperAdmin && assignedLinkerId !== originalLinkerId;

    return (
      productChanged ||
      statusChanged ||
      bridgeChanged ||
      buyChanged ||
      affNameChanged ||
      affLinkChanged ||
      remarksChanged ||
      geosChanged ||
      linkerChanged
    );
  }, [
    link,
    productId,
    status,
    bridgePageLink,
    buyLink,
    linkerRemarks,
    useCountrySpecificLinks,
    countryLinks,
    affiliateEntries,
    defaultAffiliateName,
    allAffiliates,
    geos,
    isSuperAdmin,
    assignedLinkerId,
  ]);

  const handleSubmit = async (overrideApplyAll?: boolean) => {
    if (!link) return;
    const willApplyAll = overrideApplyAll !== undefined ? overrideApplyAll : applyToAllSites;

    if (!productId) {
      setError("Product is required.");
      return;
    }

    if (geos.length === 0) {
      setError("At least one GEO must be selected.");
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

    if (useCountrySpecificLinks) {
      if (countryLinks.length === 0) {
        setError("Please configure at least one country link.");
        return;
      }
      if (countryLinks.some((c) => !c.affiliateName.trim() || !c.affiliateLink.trim())) {
        setError("Affiliate Network and Affiliate Link are required for all country entries.");
        return;
      }
      if (countryLinks.some((c) => !isValidUrl(c.affiliateLink))) {
        setError("All country affiliate links must be valid URLs starting with http:// or https://");
        return;
      }
    } else {
      if (affiliateEntries.length === 0) {
        setError("Please configure at least one affiliate network entry.");
        return;
      }
      if (affiliateEntries.some((e) => !e.affiliateName.trim() || !e.affiliateLink.trim())) {
        setError("Affiliate Name and Affiliate Link are required.");
        return;
      }
      if (affiliateEntries.some((e) => !isValidUrl(e.affiliateLink))) {
        setError("All affiliate links must be valid URLs starting with http:// or https://");
        return;
      }
    }

    if (!hasChanges && !willApplyAll) {
      toast("No changes made", { icon: "ℹ️" });
      onClose();
      return;
    }

    setSubmitting(true);
    setError("");

    try {
      const mockUserId = session?.user?.id || 1;

      const countryAffNames = countryLinks.map((c) => c.affiliateName.trim()).filter(Boolean);
      const uniqueAffNames = Array.from(new Set(countryAffNames));

      const primaryAffName = useCountrySpecificLinks
        ? countryLinks[0]?.affiliateName.trim() || defaultAffiliateName || allAffiliates[0] || "Standard"
        : affiliateEntries[0]?.affiliateName.trim() || "Standard";

      const displayAffiliateName = uniqueAffNames.length > 1
        ? uniqueAffNames.join(", ")
        : primaryAffName;

      const primaryAffLink = useCountrySpecificLinks
        ? countryLinks[0]?.affiliateLink.trim()
        : affiliateEntries[0]?.affiliateLink.trim();

      const payload = {
        productId,
        updatedById: mockUserId,
        affiliateName: displayAffiliateName,
        affiliateLink: primaryAffLink,
        bridgePageLink: bridgePageLink ? bridgePageLink.trim() : null,
        buyLink: buyLink ? buyLink.trim() : null,
        countryLinks: useCountrySpecificLinks ? countryLinks : undefined,
        geos: useCountrySpecificLinks
          ? countryLinks.map((c) => ({
            geo: c.geo,
            affiliateLink: c.affiliateLink.trim(),
            affiliateName: c.affiliateName.trim(),
          }))
          : geos.map((g) => ({
            geo: g,
            affiliateLink: primaryAffLink,
            affiliateName: primaryAffName,
          })),
        status,
        linkerRemarks: linkerRemarks ? linkerRemarks.trim() : null,
        applyToAllSites: willApplyAll,
        ...(isSuperAdmin ? { assignedLinkerId: assignedLinkerId || null } : {}),
      };

      const res = await fetch(`/api/links/${link.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update link");
      }

      const resData = await res.json().catch(() => ({}));
      if (!willApplyAll && (resData.noChanges || resData.message === "No changes made")) {
        toast("No changes made", { icon: "ℹ️" });
        if (onSuccess) onSuccess();
        onClose();
        return;
      }

      toast.success(
        useCountrySpecificLinks
          ? `Successfully saved product link for ${selectedProduct?.site?.name || "this site"} with ${countryLinks.length} country link(s)!`
          : `Successfully updated link for ${selectedProduct?.site?.name || "this site"}!`
      );
      setBatchLinkUrl("");
      if (onSuccess) onSuccess();
      onClose();
    } catch (e: any) {
      setError(e.message || "Failed to update link");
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

  if (!isOpen || !link || !mounted) return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex flex-col bg-white dark:bg-slate-900 animate-fadeIn">
      <div className="w-full h-[100dvh] flex flex-col bg-white dark:bg-slate-900 overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3 bg-[#4A4A4A] dark:bg-slate-800 text-white flex items-center justify-between shrink-0 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-white shadow-inner">
              <Link2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
                <span title={link.id}>Edit Link Log {formatShortId(link.id)}</span>
                {selectedProduct && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/15 text-white border border-white/20">
                    Site: {selectedProduct.site?.name || "Unassigned"}
                  </span>
                )}
                {selectedProduct?.name && (
                  <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-white/15 text-white border border-white/20">
                    {selectedProduct.name}
                  </span>
                )}
              </h2>
              <p className="text-xs text-white/80 font-normal">
                Configure affiliate links and site-specific landing pages via dropdown selections
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-3 sm:p-5 overflow-y-auto flex-1 bg-[#FAF9F5]/60 dark:bg-slate-950">
          <div className="max-w-[1600px] mx-auto space-y-3.5">
            {error && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2.5 shadow-xs">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-rose-500" />
                <span>{error}</span>
              </div>
            )}

            {link.linkerRemarks && link.linkerRemarks.includes("[Flagged by") && (
              <div>
                <FormattedRemarks remarks={link.linkerRemarks} date={link.addedAt} />
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
              {/* Left Column: Product & Target GEOs */}
              <div className="lg:col-span-5 space-y-3.5">
                {/* Section 1: Associated Product (Locked) */}
                <div className="bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 space-y-2.5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Product
                    </label>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/60 dark:border-slate-700">
                        <Lock className="w-3 h-3 text-slate-400" />
                        Locked to Link Log
                      </span>
                      {selectedProduct && (
                        <span title={selectedProduct.id} className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          ID: <strong className="text-slate-800 dark:text-slate-200 font-mono">{formatShortId(selectedProduct.id)}</strong>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700/80 rounded-xl text-sm font-semibold text-slate-800 dark:text-slate-200">
                    <div className="flex items-center gap-2 min-w-0 flex-wrap">
                      <span className="truncate">{selectedProduct?.name || "Unknown Product"}</span>
                      {selectedProduct?.site?.name && (
                        <span className="text-xs font-medium text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200/80 dark:border-slate-700 shrink-0">
                          Site: {selectedProduct.site.name}
                        </span>
                      )}
                      {productSlug && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded-md border border-indigo-200/80 dark:border-indigo-800/60 shrink-0">
                          /{productSlug}
                        </span>
                      )}
                    </div>
                    <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 ml-2" />
                  </div>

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
                            <div className="flex items-center justify-between mb-1">
                              <label className="block text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                                Default Network for All
                              </label>
                              {(() => {
                                const distinct = Array.from(new Set(countryLinks.map((c) => c.affiliateName.trim()).filter(Boolean)));
                                if (distinct.length > 1) {
                                  return (
                                    <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border border-amber-200/60 dark:border-amber-900/60">
                                      {distinct.length} diff networks
                                    </span>
                                  );
                                }
                                return null;
                              })()}
                            </div>
                            <CustomSelect
                              value={defaultAffiliateName}
                              onChange={handleDefaultAffiliateChange}
                              placeholder={
                                Array.from(new Set(countryLinks.map((c) => c.affiliateName.trim()).filter(Boolean))).length > 1
                                  ? "Apply network to all..."
                                  : "Select Network..."
                              }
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
                                  {/* Country Tag (Width ~200px) */}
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

                                  {/* Affiliate Network Dropdown */}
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

                                  {/* Link Input */}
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
                    /* Single Shared Network Mode */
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
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setBridgePageLink(e.target.value);
                                    setBridgePageLinkError("");
                                  }
                                }}
                                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-transparent cursor-pointer border-none outline-none hover:underline max-w-[150px] truncate"
                              >
                                <option value="" className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">Select preset...</option>
                                {bridgeLinkOptions.map((opt, i) => (
                                  <option key={i} value={opt.value} className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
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
                              setBridgePageLinkError("Must start with http:// or https://");
                            } else {
                              setBridgePageLinkError("");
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
                                  setBridgePageLinkError("");
                                }}
                                className="px-2 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-blue-50 dark:hover:bg-blue-900/40 hover:text-blue-600 dark:hover:text-blue-300 transition cursor-pointer border border-slate-200/60 dark:border-slate-700"
                              >
                                + {opt.label.split(":")[0]}
                              </button>
                            ))}
                          </div>
                        )}
                        {bridgePageLinkError ? (
                          <p className="text-[10px] font-semibold text-rose-500">{bridgePageLinkError}</p>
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
                              <select
                                value=""
                                onChange={(e) => {
                                  if (e.target.value) {
                                    setBuyLink(e.target.value);
                                    setBuyLinkError("");
                                  }
                                }}
                                className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 bg-transparent cursor-pointer border-none outline-none hover:underline max-w-[150px] truncate"
                              >
                                <option value="" className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">Select preset...</option>
                                {buyLinkOptions.map((opt, i) => (
                                  <option key={i} value={opt.value} className="bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200">
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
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

                {/* Issue Resolution Helper Banner */}
                {link.status === "ISSUE" && (
                  <div className="bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-xs">
                    <div className="flex items-start gap-3">
                      <div className="w-8 h-8 rounded-xl bg-rose-100 dark:bg-rose-900/60 flex items-center justify-center shrink-0 text-rose-600 dark:text-rose-400 mt-0.5 sm:mt-0">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-rose-900 dark:text-rose-200 flex items-center gap-1.5">
                          <span>Reported Issue on Link</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-rose-200/60 dark:bg-rose-900/80 text-rose-800 dark:text-rose-200 uppercase tracking-wide">
                            Active Issue
                          </span>
                        </h4>
                        <p className="text-[11px] text-rose-700 dark:text-rose-300 mt-0.5 line-clamp-2">
                          {link.linkerRemarks ? link.linkerRemarks.split("\n")[0] : "This link was flagged with an issue. Update the link URLs and mark it as resolved."}
                        </p>
                      </div>
                    </div>

                    {status === "ISSUE" ? (
                      <button
                        type="button"
                        onClick={() => {
                          setStatus("ACCEPTED");
                          const dateStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
                          setLinkerRemarks((prev) =>
                            prev
                              ? `[Resolved • ${dateStr}]: Issue resolved & links verified.\n${prev}`
                              : `[Resolved • ${dateStr}]: Issue resolved & links verified.`
                          );
                          toast.success("Status switched to ACCEPTED. Click 'Update Link Log' to save and notify the team!");
                        }}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-sm transition flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Check className="w-4 h-4" />
                        <span>Mark Resolved & Set Accepted</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold shrink-0">
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span>Ready to resolve as {status}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Section 5: Link Status & Remarks (Dropdowns) */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5 bg-white dark:bg-slate-900 p-3.5 sm:p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-xs">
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
                        Remarks Template
                      </label>
                      <div className="flex items-center gap-1">
                        <span className="text-[10px] text-slate-400">Quick fill:</span>
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) setLinkerRemarks(e.target.value);
                          }}
                          className="text-[10px] bg-transparent text-blue-600 dark:text-blue-400 font-semibold cursor-pointer border-none outline-none hover:underline"
                        >
                          <option value="">Choose preset...</option>
                          {REMARK_TEMPLATES.map((t) => (
                            <option key={t.value} value={t.value}>{t.label}</option>
                          ))}
                        </select>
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

                  {isSuperAdmin && (
                    <div className="md:col-span-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <div className="flex items-center justify-between flex-wrap gap-2 mb-1.5">
                        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-amber-500" />
                          <span>Assigned Linker (Super Admin)</span>
                        </label>
                        {!assignedLinkerId ? (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                            Unassigned - No Linker
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                            Assigned: {linkerUsers.find((u) => u.id === assignedLinkerId)?.name || link.addedBy?.name || "Linker"}
                          </span>
                        )}
                      </div>
                      <CustomSelect
                        value={assignedLinkerId}
                        onChange={(val) => setAssignedLinkerId(val)}
                        searchable={true}
                        searchPlaceholder="Search linker by name..."
                        placeholder="Select Linker or leave Unassigned..."
                        options={[
                          { value: "", label: "No Linker (Unassigned)" },
                          ...linkerUsers.map((u) => ({
                            value: u.id,
                            label: `${u.name} (${u.role.replace(/_/g, " ")})`,
                          })),
                        ]}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-4 py-3 sm:px-6 sm:py-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0">
            {selectedProduct ? (
              <span className="text-blue-700 dark:text-blue-300 font-bold flex items-center gap-1.5 truncate">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                <span className="truncate">
                  {useCountrySpecificLinks
                    ? `${countryLinks.length} country link${countryLinks.length !== 1 ? "s" : ""} configured for `
                    : `${affiliateEntries.length} link entry ready for `}
                  <strong>{selectedProduct.site?.name || "site"}</strong>
                </span>
              </span>
            ) : (
              <span>Select a product above</span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end shrink-0">
            <button
              onClick={onClose}
              type="button"
              className="flex-1 sm:flex-initial px-4 py-2 sm:px-5 sm:py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold hover:bg-white dark:hover:bg-slate-800 transition text-xs cursor-pointer shadow-xs whitespace-nowrap text-center"
            >
              Cancel
            </button>

            <button
              onClick={() => handleSubmit(false)}
              disabled={submitting || !isFormValid || !hasChanges}
              type="button"
              title={
                !isFormValid
                  ? !bridgePageLink?.trim() || !buyLink?.trim()
                    ? "Bridge Page Link and Buy Link (Buy Now) are both required before saving"
                    : "Please configure all required fields (Product, GEOs, Country Links, Bridge Link, Buy Link)"
                  : !hasChanges
                    ? "No changes made"
                    : `Save changes for ${selectedProduct?.site?.name || "Site"}`
              }
              className="flex-1 sm:flex-initial px-5 py-2 sm:px-6 sm:py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.98] text-white font-bold text-xs shadow-md shadow-blue-600/20 disabled:opacity-40 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {submitting ? (
                "Saving..."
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
