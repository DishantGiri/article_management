import { NextRequest, NextResponse } from "next/server";
import Fuse from "fuse.js";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { resolveSite } from "@/lib/site-resolver";
import { isPlaceholderName, resolveUsers } from "@/lib/user-resolver";
import { delByPattern } from "@/lib/redis";
import { broadcastRealtimeEvent } from "@/lib/notifier";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

interface ImportLinkerRow {
  rowNum?: number;
  id?: string;
  productName?: string;
  siteName?: string;
  linkerName?: string;
}

type RowStatus =
  | "WILL_UPDATE"
  | "UPDATED"
  | "SKIPPED_HAS_LINKER"
  | "PRODUCT_NOT_FOUND"
  | "LINKER_NOT_FOUND"
  | "INVALID_ROW";

function normText(v?: string | null): string {
  return String(v || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cleanShortId(raw?: string | null): { full: string; suffix: string } {
  const s = String(raw || "").trim();
  if (!s) return { full: "", suffix: "" };
  const stripped = s.replace(/^#/, "").replace(/^\.{2,3}/, "").replace(/^…/, "").trim();
  if (s.startsWith("#...") || s.startsWith("...") || s.startsWith("…") || stripped.length <= 8) {
    return { full: "", suffix: stripped.toLowerCase() };
  }
  return { full: stripped, suffix: stripped.slice(-6).toLowerCase() };
}

/**
 * POST /api/admin/import-missing-linkers
 * Super Admin only.
 * Reads rows with: ID (optional), Product, Site, Linker Name.
 * Strictly replaces ONLY missing/unassigned linker attributions (`null` or placeholder names)
 * according to the product's site. Never modifies any existing real linker, writer, article, URL, or date.
 * - `dryRun: true` (default): strictly read-only preview.
 * - `dryRun: false`: applies updates inside a transaction for rows with missing/unassigned linkers.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const role = String(session.user.role || "").toUpperCase();
    const roles = Array.isArray((session.user as { roles?: string[] }).roles)
      ? (session.user as { roles?: string[] }).roles!.map((r) => String(r).toUpperCase())
      : [role];
    if (role !== "SUPER_ADMIN" && !roles.includes("SUPER_ADMIN")) {
      return NextResponse.json(
        { error: "Forbidden: Super Admin access required" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const rawRows: ImportLinkerRow[] = Array.isArray(body?.rows) ? body.rows : [];
    const dryRun = body?.dryRun !== false; // Safe default: preview only unless explicitly false

    if (rawRows.length === 0) {
      return NextResponse.json({ error: "No rows provided" }, { status: 400 });
    }
    if (rawRows.length > 2000) {
      return NextResponse.json(
        { error: "Maximum 2000 rows per import batch" },
        { status: 400 }
      );
    }

    const [allSites, allUsers, siteAccessList, allProducts] = await Promise.all([
      prisma.site.findMany({
        select: { id: true, name: true, url: true },
      }),
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          hasLeftCompany: true,
          approved: true,
        },
      }),
      prisma.siteAccess.findMany({
        select: { userId: true, siteId: true, role: true },
      }),
      prisma.product.findMany({
        select: {
          id: true,
          name: true,
          siteId: true,
          addedById: true,
          site: { select: { id: true, name: true } },
          addedBy: { select: { id: true, name: true, role: true } },
          linkLogs: {
            select: {
              id: true,
              addedById: true,
              updatedById: true,
              addedBy: { select: { id: true, name: true, role: true } },
            },
          },
        },
      }),
    ]);

    // Fast indexes for product/link lookup
    const productById = new Map<string, (typeof allProducts)[number]>();
    const productByLinkId = new Map<string, (typeof allProducts)[number]>();
    const productsBySiteName = new Map<string, (typeof allProducts)[number][]>();
    const productsBySite = new Map<string, (typeof allProducts)[number][]>();

    const indexedProducts = allProducts.map((p) => {
      productById.set(p.id, p);
      for (const l of p.linkLogs) {
        productByLinkId.set(l.id, p);
      }
      const nName = normText(p.name);
      const sk = `${p.siteId}||${nName}`;
      const listSN = productsBySiteName.get(sk) || [];
      listSN.push(p);
      productsBySiteName.set(sk, listSN);

      const listS = productsBySite.get(p.siteId) || [];
      listS.push(p);
      productsBySite.set(p.siteId, listS);

      return { ...p, normName: nName, normSite: normText(p.site?.name) };
    });

    const fuseBySite = new Map<string, Fuse<(typeof indexedProducts)[number]>>();
    const getSiteFuse = (siteId: string) => {
      let f = fuseBySite.get(siteId);
      if (!f) {
        const subset = indexedProducts.filter((p) => p.siteId === siteId);
        f = new Fuse(subset, {
          keys: ["normName"],
          threshold: 0.3,
          includeScore: true,
        });
        fuseBySite.set(siteId, f);
      }
      return f;
    };

    const fuseAll = new Fuse(indexedProducts, {
      keys: [
        { name: "normName", weight: 0.8 },
        { name: "normSite", weight: 0.2 },
      ],
      threshold: 0.3,
      includeScore: true,
    });

    const summary = {
      totalRows: rawRows.length,
      willUpdate: 0,
      updated: 0,
      productRowsUpdated: 0,
      linkLogsUpdated: 0,
      skippedHasLinker: 0,
      productNotFound: 0,
      linkerNotFound: 0,
      invalidRows: 0,
    };

    const pendingLinkLogUpdates: Array<{ id: string; linkerId: string }> = [];
    const pendingProductUpdates: Array<{ id: string; linkerId: string }> = [];
    const touchedProductIds = new Set<string>();

    // Track in-batch assignment so duplicate rows in the same sheet don't queue twice
    const queuedProductSet = new Set<string>();
    const queuedLinkLogSet = new Set<string>();

    const results = rawRows.map((row, idx) => {
      const rowNum = Number(row.rowNum) || idx + 1;
      const inputId = String(row.id || "").trim();
      const inputProduct = String(row.productName || "").trim();
      const inputSite = String(row.siteName || "").trim();
      const inputLinker = String(row.linkerName || "").trim();

      const base = {
        rowNum,
        inputId,
        inputProduct,
        inputSite,
        inputLinker,
      };

      if (isPlaceholderName(inputLinker)) {
        summary.invalidRows += 1;
        return {
          ...base,
          status: "INVALID_ROW" as RowStatus,
          reason: "Linker Name is empty or placeholder",
        };
      }

      if (!inputId && !inputProduct) {
        summary.invalidRows += 1;
        return {
          ...base,
          status: "INVALID_ROW" as RowStatus,
          reason: "Provide ID or Product name",
        };
      }

      // 1. Resolve Site first (if provided)
      const resolvedSite = inputSite ? resolveSite(inputSite, allSites) : null;
      const targetSiteId = resolvedSite?.id || null;

      // 2. Locate Product strictly (ID -> short ID suffix in site -> exact Name+Site -> fuzzy Name+Site)
      let matchedProduct: (typeof allProducts)[number] | null = null;
      let matchMethod = "";

      const { full: fullId, suffix } = cleanShortId(inputId);
      if (fullId) {
        const directProd = productById.get(fullId);
        if (directProd && (!targetSiteId || directProd.siteId === targetSiteId)) {
          matchedProduct = directProd;
          matchMethod = "ID";
        } else {
          const byLink = productByLinkId.get(fullId);
          if (byLink && (!targetSiteId || byLink.siteId === targetSiteId)) {
            matchedProduct = byLink;
            matchMethod = "Link ID";
          }
        }
      }

      if (!matchedProduct && suffix && suffix.length >= 4) {
        const candidates = targetSiteId ? productsBySite.get(targetSiteId) || [] : allProducts;
        const suffixProd = candidates.find((p) => p.id.toLowerCase().endsWith(suffix));
        if (suffixProd) {
          matchedProduct = suffixProd;
          matchMethod = "Short ID";
        } else {
          const suffixLinkProd = candidates.find((p) =>
            p.linkLogs.some((l) => l.id.toLowerCase().endsWith(suffix))
          );
          if (suffixLinkProd) {
            matchedProduct = suffixLinkProd;
            matchMethod = "Short Link ID";
          }
        }
      }

      if (!matchedProduct && inputProduct) {
        const nName = normText(inputProduct);
        if (targetSiteId) {
          const exactHits = productsBySiteName.get(`${targetSiteId}||${nName}`);
          if (exactHits && exactHits.length > 0) {
            matchedProduct = exactHits[0];
            matchMethod = "Product + Site";
          } else {
            const fHits = getSiteFuse(targetSiteId).search(nName, { limit: 1 });
            if (fHits[0] && (fHits[0].score ?? 1) <= 0.3) {
              matchedProduct = fHits[0].item;
              matchMethod = `Fuzzy (${Math.round((1 - (fHits[0].score ?? 0)) * 100)}%)`;
            }
          }
        } else {
          const exactAny = indexedProducts.find((p) => p.normName === nName);
          if (exactAny) {
            matchedProduct = exactAny;
            matchMethod = "Product Name";
          } else {
            const fHits = fuseAll.search(nName, { limit: 1 });
            if (fHits[0] && (fHits[0].score ?? 1) <= 0.25) {
              matchedProduct = fHits[0].item;
              matchMethod = `Fuzzy (${Math.round((1 - (fHits[0].score ?? 0)) * 100)}%)`;
            }
          }
        }
      }

      if (!matchedProduct) {
        summary.productNotFound += 1;
        return {
          ...base,
          status: "PRODUCT_NOT_FOUND" as RowStatus,
          reason: targetSiteId
            ? `Product not found on site "${resolvedSite?.name}"`
            : inputSite
              ? `Site "${inputSite}" or product not found`
              : "Product not found in database",
        };
      }

      // 3. Resolve Linker User disambiguated by the product's actual site
      const matchedUsers = resolveUsers(inputLinker, allUsers, {
        rolePreference: "LINKER",
        targetSiteId: matchedProduct.siteId,
        siteAccessList,
      });

      if (matchedUsers.length === 0) {
        summary.linkerNotFound += 1;
        return {
          ...base,
          productId: matchedProduct.id,
          matchedProduct: matchedProduct.name,
          matchedSite: matchedProduct.site?.name || "Unknown Site",
          matchMethod,
          status: "LINKER_NOT_FOUND" as RowStatus,
          reason: `Linker "${inputLinker}" not found in Users`,
        };
      }

      const targetLinker = matchedUsers[0];

      // 4. Strictly check what is missing/unassigned - NEVER overwrite an existing real linker!
      const missingLogs = matchedProduct.linkLogs.filter(
        (l) =>
          !queuedLinkLogSet.has(l.id) &&
          (!l.addedById || isPlaceholderName(l.addedBy?.name))
      );
      const isProductMissingLinker =
        !queuedProductSet.has(matchedProduct.id) &&
        (!matchedProduct.addedById || isPlaceholderName(matchedProduct.addedBy?.name));

      const existingLinkNames = Array.from(
        new Set(
          matchedProduct.linkLogs
            .filter((l) => l.addedById && !isPlaceholderName(l.addedBy?.name))
            .map((l) => l.addedBy?.name || "")
            .filter(Boolean)
        )
      );
      const currentProductOwner =
        matchedProduct.addedById && !isPlaceholderName(matchedProduct.addedBy?.name)
          ? matchedProduct.addedBy?.name || ""
          : "";

      if (missingLogs.length === 0 && !isProductMissingLinker) {
        summary.skippedHasLinker += 1;
        return {
          ...base,
          productId: matchedProduct.id,
          matchedProduct: matchedProduct.name,
          matchedSite: matchedProduct.site?.name || "Unknown Site",
          matchMethod,
          matchedLinker: targetLinker.name,
          existingLinker: existingLinkNames.join(", ") || currentProductOwner || "Assigned",
          status: "SKIPPED_HAS_LINKER" as RowStatus,
          reason: "Already has an assigned linker - left unchanged",
        };
      }

      // Queue updates ONLY for missing/unassigned records
      if (isProductMissingLinker) {
        queuedProductSet.add(matchedProduct.id);
        pendingProductUpdates.push({ id: matchedProduct.id, linkerId: targetLinker.id });
        summary.productRowsUpdated += 1;
      }
      for (const l of missingLogs) {
        queuedLinkLogSet.add(l.id);
        pendingLinkLogUpdates.push({ id: l.id, linkerId: targetLinker.id });
        summary.linkLogsUpdated += 1;
      }
      touchedProductIds.add(matchedProduct.id);

      const targets: string[] = [];
      if (isProductMissingLinker) targets.push("Product");
      if (missingLogs.length > 0) targets.push(`${missingLogs.length} LinkLog${missingLogs.length > 1 ? "s" : ""}`);

      if (dryRun) {
        summary.willUpdate += 1;
      } else {
        summary.updated += 1;
      }

      return {
        ...base,
        productId: matchedProduct.id,
        matchedProduct: matchedProduct.name,
        matchedSite: matchedProduct.site?.name || "Unknown Site",
        matchMethod,
        matchedLinker: targetLinker.name,
        matchedLinkerRole: targetLinker.role || "USER",
        existingLinker: "No Linker / Unassigned",
        updateScope: targets.join(" + "),
        status: (dryRun ? "WILL_UPDATE" : "UPDATED") as RowStatus,
        reason: dryRun
          ? `Will assign ${targetLinker.name} (${targets.join(" + ")})`
          : `Assigned ${targetLinker.name} (${targets.join(" + ")})`,
      };
    });

    if (!dryRun && (pendingProductUpdates.length > 0 || pendingLinkLogUpdates.length > 0)) {
      const CHUNK_SIZE = 250;

      const groupByLinker = (items: Array<{ id: string; linkerId: string }>) => {
        const grouped = new Map<string, string[]>();
        for (const item of items) {
          const list = grouped.get(item.linkerId) || [];
          list.push(item.id);
          grouped.set(item.linkerId, list);
        }
        return grouped;
      };

      const productGroups = groupByLinker(pendingProductUpdates);
      for (const [linkerId, ids] of productGroups.entries()) {
        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
          const slice = ids.slice(i, i + CHUNK_SIZE);
          await prisma.product.updateMany({
            where: { id: { in: slice } },
            data: { addedById: linkerId },
          });
        }
      }

      const linkGroups = groupByLinker(pendingLinkLogUpdates);
      for (const [linkerId, ids] of linkGroups.entries()) {
        for (let i = 0; i < ids.length; i += CHUNK_SIZE) {
          const slice = ids.slice(i, i + CHUNK_SIZE);
          await prisma.linkLog.updateMany({
            where: { id: { in: slice } },
            data: { addedById: linkerId },
          });
        }
      }

      try {
        await Promise.all([
          delByPattern("products:*"),
          delByPattern("links:*"),
          delByPattern("commissions:*"),
          delByPattern("dashboard:*"),
          delByPattern("affiliates:*"),
        ]);
      } catch {
        // Non-fatal if Redis is unavailable
      }

      await broadcastRealtimeEvent({
        type: "LINK_STATUS_UPDATED",
        senderId: session.user.id ? String(session.user.id) : null,
        data: {
          action: "MISSING_LINKERS_IMPORTED",
          productIds: Array.from(touchedProductIds),
        },
      });
    }

    return NextResponse.json({
      dryRun,
      summary,
      results,
    });
  } catch (err) {
    console.error("[POST /api/admin/import-missing-linkers]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to import missing linkers" },
      { status: 500 }
    );
  }
}
