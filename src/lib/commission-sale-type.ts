export type CommissionSaleTypeValue =
  | "FIRST_SALE"
  | "RESALE"
  | "REDIRECT"
  | "REDIRECT_FIRST_SALE"
  | "REDIRECT_RESALE";

/**
 * Returns true for any redirect sale (legacy `REDIRECT`, `REDIRECT_FIRST_SALE`, or `REDIRECT_RESALE`).
 */
export function isRedirectSaleType(saleType?: string | null): boolean {
  if (!saleType) return false;
  const upper = String(saleType).trim().toUpperCase();
  return (
    upper === "REDIRECT" ||
    upper === "REDIRECT_FIRST_SALE" ||
    upper === "REDIRECT_RESALE" ||
    upper === "REDIRECT_SALE"
  );
}

/**
 * Returns true if the sale counts as a product's 1st sale (`FIRST_SALE` or `REDIRECT_FIRST_SALE`).
 */
export function isFirstSaleType(saleType?: string | null): boolean {
  if (!saleType) return false;
  const upper = String(saleType).trim().toUpperCase();
  return upper === "FIRST_SALE" || upper === "REDIRECT_FIRST_SALE";
}

/**
 * Extracts whether a redirect sale uses the `FIRST_SALE` or `RESALE` tier (`null` for non-redirect or legacy untyped `REDIRECT`).
 */
export function getRedirectBaseType(
  saleType?: string | null
): "FIRST_SALE" | "RESALE" | null {
  if (!saleType) return null;
  const upper = String(saleType).trim().toUpperCase();
  if (upper === "REDIRECT_FIRST_SALE") return "FIRST_SALE";
  if (upper === "REDIRECT_RESALE") return "RESALE";
  return null;
}

/**
 * Returns a human-readable label distinguishing Redirect (1st Sale), Redirect (Resale), 1st Sale, and Resale.
 */
export function formatSaleTypeLabel(
  saleType?: string | null,
  compact = false
): string {
  const upper = (saleType || "").trim().toUpperCase();
  if (upper === "REDIRECT_FIRST_SALE") {
    return compact ? "Redirect · 1st" : "Redirect (1st Sale)";
  }
  if (upper === "REDIRECT_RESALE") {
    return compact ? "Redirect · Re" : "Redirect (Resale)";
  }
  if (upper === "REDIRECT" || upper === "REDIRECT_SALE") {
    return compact ? "Redirect" : "Redirect Sale";
  }
  if (upper === "FIRST_SALE") {
    return compact ? "1st" : "1st Sale";
  }
  return compact ? "Re" : "Resale";
}

/**
 * Resolves a raw category name string into `"NUTRA"` or `"ECOM"`.
 */
export function resolveCategoryKey(catName?: string | null): "NUTRA" | "ECOM" {
  if (!catName) return "NUTRA";
  const upper = catName.toUpperCase();
  if (upper.includes("ECOM") || upper.includes("COMMERCE") || upper.includes("AMAZON")) {
    return "ECOM";
  }
  return "NUTRA";
}

/**
 * Resolves commission category by checking the product's Site categories first:
 * - If the Site is configured for ONLY Ecom or ONLY Nutra, every product on that site
 *   calculates commission as that site's sole product type (even if the product itself
 *   is tagged with another type).
 * - If the Site supports both Ecom and Nutra (or has no valid categories assigned),
 *   falls back to the product's own category.
 */
export function resolveSiteProductCategory(
  productCategoryName?: string | null,
  siteCategories?: Array<{ name?: string | null }> | null
): {
  categoryKey: "NUTRA" | "ECOM";
  categoryName: string;
  enforcedBySite: boolean;
} {
  const validSiteCats = (siteCategories || []).filter(
    (c) => c?.name && !/^(n\/?a|none|null|na)$/i.test(c.name.trim())
  );
  const siteKeys = Array.from(
    new Set(validSiteCats.map((c) => resolveCategoryKey(c.name)))
  );

  if (siteKeys.length === 1) {
    const soleKey = siteKeys[0];
    const matchingSiteCat = validSiteCats.find(
      (c) => resolveCategoryKey(c.name) === soleKey
    );
    return {
      categoryKey: soleKey,
      categoryName:
        matchingSiteCat?.name?.trim() || (soleKey === "ECOM" ? "Ecom" : "Nutra"),
      enforcedBySite: true,
    };
  }

  const prodKey = resolveCategoryKey(productCategoryName);
  const cleanProdName =
    productCategoryName && !/^(n\/?a|none|null|na)$/i.test(productCategoryName.trim())
      ? productCategoryName.trim()
      : prodKey === "ECOM"
      ? "Ecom"
      : "Nutra";

  return {
    categoryKey: prodKey,
    categoryName: cleanProdName,
    enforcedBySite: false,
  };
}
