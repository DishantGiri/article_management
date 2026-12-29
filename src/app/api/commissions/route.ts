import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { DEFAULT_COMMISSION_TIERS } from "@/app/api/commission-settings/route";
import { cached, delByPattern } from "@/lib/redis";
import { broadcastRealtimeEvent } from "@/lib/notifier";
import {
  getWriterTeamLeadIds,
  isUserTeamLeadForSite,
  resolveTeamLeadForSite,
} from "@/lib/team-lead-helpers";
import { fuzzyFilter, fuzzyMatchAny } from "@/lib/fuzzy";
import { searchEsIds } from "@/lib/elasticsearch";
import { findPhoneticFallbackIds } from "@/lib/phonetic-fallback";
import { normalizeArticleStatus, pickPrimaryArticle } from "@/lib/article-status";
import {
  type CommissionSaleTypeValue,
  isFirstSaleType,
  isRedirectSaleType,
  resolveCategoryKey as sharedResolveCategoryKey,
  resolveSiteProductCategory,
} from "@/lib/commission-sale-type";

async function resolveHybridProductIds(query: string): Promise<Set<string> | null> {
  const q = query.trim();
  if (!q) return null;
  const esIds = await searchEsIds({
    entity: "products",
    query: q,
    fields: [
      "name^3",
      "slug^2",
      "siteName^2",
      "categoryName",
      "productCategory",
      "affiliateName",
      "source",
      "addedByName",
    ],
    exactFields: ["nameExact", "slugExact"],
    size: 2000,
  });
  if (esIds !== null) {
    return new Set(esIds);
  }
  const phoneticIds = await findPhoneticFallbackIds("products", q, 500);
  return phoneticIds.length > 0 ? new Set(phoneticIds) : null;
}

// Helper to determine category key: NUTRA or ECOM
export function resolveCategoryKey(catName?: string | null): "NUTRA" | "ECOM" {
  return sharedResolveCategoryKey(catName);
}

function resolveEffectiveLinker(prod: {
  addedBy?: any;
  linkLogs?: Array<{ updatedBy?: any; addedBy?: any }>;
}): any {
  const logs = prod.linkLogs || [];

  // 1. Prefer the latest link updater (updatedBy) over the original creator (addedBy),
  //    prioritizing users with role LINKER on the most recently updated LinkLog.
  for (const l of logs) {
    const latestActor = l.updatedBy || l.addedBy;
    if (latestActor?.role === "LINKER") return latestActor;
  }

  for (const l of logs) {
    const latestActor = l.updatedBy || l.addedBy;
    if (
      latestActor &&
      latestActor.role !== "PRODUCT_RESEARCHER" &&
      latestActor.role !== "SUPER_ADMIN" &&
      latestActor.role !== "ADMIN"
    ) {
      return latestActor;
    }
  }

  // 2. Fallback to product creator if they are a Linker
  if (prod.addedBy?.role === "LINKER") {
    return prod.addedBy;
  }

  // 3. Secondary fallback: any non-PRODUCT_RESEARCHER on latest link, then product creator
  const firstLinkActor = logs[0]?.updatedBy || logs[0]?.addedBy;
  if (firstLinkActor && firstLinkActor.role !== "PRODUCT_RESEARCHER") {
    return firstLinkActor;
  }

  if (
    prod.addedBy &&
    prod.addedBy.role !== "PRODUCT_RESEARCHER" &&
    prod.addedBy.role !== "SUPER_ADMIN" &&
    prod.addedBy.role !== "ADMIN"
  ) {
    return prod.addedBy;
  }

  return null;
}

// Enforce single FIRST_SALE per product across the database:
// Preserved as a safe no-op: Super Admin can explicitly adjust 1st Sale & Resale counts per product.
export async function normalizeProductFirstSales() {
  return;
}

// Summarize aggregate commission metrics and per-product totals from scalar sale rows
function summarizeCommissionSales(
  sales: Array<{
    productId: string;
    saleType: string;
    paymentStatus: string;
    saleDate: Date;
    amount: number;
    bonusAmount: number | null;
    seoAmount: number | null;
    partyAmount: number | null;
    writerTransferredToParty: number | null;
    linkerAmount: number;
    writerAmount: number;
    tlAmount: number;
    writerPaid: boolean;
    linkerPaid: boolean;
    tlPaid: boolean;
    writerId: string | null;
    linkerId: string | null;
    teamLeadId: string | null;
  }>
) {
  let totalFirstSales = 0;
  let totalFirstSalesAmount = 0;
  let totalResales = 0;
  let totalResalesAmount = 0;
  let totalRedirectSales = 0;
  let totalRedirectSalesAmount = 0;
  let totalBonusPool = 0;
  let totalSeoPool = 0;
  let totalPartyFunds = 0;
  let totalTransferredToParty = 0;
  let totalLinkerAmount = 0;
  let totalWriterAmount = 0;
  let totalTlAmount = 0;
  let totalCommissions = 0;
  let totalPaid = 0;
  let totalPending = 0;

  const perProduct = new Map<
    string,
    {
      totalSalesCount: number;
      hasFirstSale: boolean;
      firstSalesCount: number;
      resalesCount: number;
      redirectSalesCount: number;
      paidCommissionAmount: number;
      pendingCommissionAmount: number;
      pendingWriterAmount: number;
      pendingLinkerAmount: number;
      pendingTlAmount: number;
      latestSaleDate: Date | null;
    }
  >();

  for (const s of sales) {
    const partyPortion = s.partyAmount || 0;
    totalCommissions += s.amount || 0;
    if (s.paymentStatus === "PAID") {
      totalPaid += s.amount || 0;
    } else {
      // Party Fund is always directly settled as Paid (never Pending)
      totalPaid += partyPortion;
      totalPending += Math.max(0, (s.amount || 0) - partyPortion);
    }

    if (s.saleType === "FIRST_SALE") {
      totalFirstSales += 1;
      totalFirstSalesAmount += s.amount || 0;
    } else if (isRedirectSaleType(s.saleType)) {
      totalRedirectSales += 1;
      totalRedirectSalesAmount += s.amount || 0;
      if (isFirstSaleType(s.saleType)) {
        totalFirstSales += 1;
      } else if (s.saleType === "REDIRECT_RESALE") {
        totalResales += 1;
      }
    } else {
      totalResales += 1;
      totalResalesAmount += s.amount || 0;
    }

    totalBonusPool += s.bonusAmount || 0;
    totalSeoPool += s.seoAmount || 0;
    totalPartyFunds += s.partyAmount || 0;
    totalTransferredToParty += s.writerTransferredToParty || 0;
    totalLinkerAmount += s.linkerAmount || 0;
    totalWriterAmount += s.writerAmount || 0;
    totalTlAmount += s.tlAmount || 0;

    let entry = perProduct.get(s.productId);
    if (!entry) {
      entry = {
        totalSalesCount: 0,
        hasFirstSale: false,
        firstSalesCount: 0,
        resalesCount: 0,
        redirectSalesCount: 0,
        paidCommissionAmount: 0,
        pendingCommissionAmount: 0,
        pendingWriterAmount: 0,
        pendingLinkerAmount: 0,
        pendingTlAmount: 0,
        latestSaleDate: null,
      };
      perProduct.set(s.productId, entry);
    }

    entry.totalSalesCount += 1;
    if (isFirstSaleType(s.saleType)) {
      entry.hasFirstSale = true;
      entry.firstSalesCount += 1;
    } else {
      entry.resalesCount += 1;
    }
    if (isRedirectSaleType(s.saleType)) entry.redirectSalesCount += 1;
    if (!entry.latestSaleDate || s.saleDate > entry.latestSaleDate) {
      entry.latestSaleDate = s.saleDate;
    }

    if (s.writerId && s.writerAmount > 0) {
      if (s.writerPaid) entry.paidCommissionAmount += s.writerAmount;
      else {
        entry.pendingCommissionAmount += s.writerAmount;
        entry.pendingWriterAmount += s.writerAmount;
      }
    }
    if (s.linkerId && s.linkerAmount > 0) {
      if (s.linkerPaid) entry.paidCommissionAmount += s.linkerAmount;
      else {
        entry.pendingCommissionAmount += s.linkerAmount;
        entry.pendingLinkerAmount += s.linkerAmount;
      }
    }
    if (s.teamLeadId && s.tlAmount > 0) {
      if (s.tlPaid) entry.paidCommissionAmount += s.tlAmount;
      else {
        entry.pendingCommissionAmount += s.tlAmount;
        entry.pendingTlAmount += s.tlAmount;
      }
    }
    // Party Fund is always directly settled as Paid (never Pending)
    entry.paidCommissionAmount += partyPortion;
    const otherPools = (s.seoAmount || 0) + (s.bonusAmount || 0);
    if (s.paymentStatus === "PAID") {
      entry.paidCommissionAmount += otherPools;
    } else {
      entry.pendingCommissionAmount += otherPools;
    }
  }

  return {
    metrics: {
      totalSales: sales.length,
      totalCommissions: parseFloat(totalCommissions.toFixed(2)),
      totalPaid: parseFloat(totalPaid.toFixed(2)),
      totalPending: parseFloat(totalPending.toFixed(2)),
      totalFirstSales,
      totalFirstSalesAmount: parseFloat(totalFirstSalesAmount.toFixed(2)),
      totalResales,
      totalResalesAmount: parseFloat(totalResalesAmount.toFixed(2)),
      totalRedirectSales,
      totalRedirectSalesAmount: parseFloat(totalRedirectSalesAmount.toFixed(2)),
      totalBonusPool: parseFloat(totalBonusPool.toFixed(2)),
      totalSeoPool: parseFloat(totalSeoPool.toFixed(2)),
      totalPartyFunds: parseFloat(totalPartyFunds.toFixed(2)),
      totalTransferredToParty: parseFloat(totalTransferredToParty.toFixed(2)),
      totalLinkerAmount: parseFloat(totalLinkerAmount.toFixed(2)),
      totalWriterAmount: parseFloat(totalWriterAmount.toFixed(2)),
      totalTlAmount: parseFloat(totalTlAmount.toFixed(2)),
    },
    perProduct,
  };
}

function enrichProductRow(
  prod: any,
  settingsMap: Record<string, any>,
  affiliateOwners: Record<string, string> = {}
) {
  const { categoryKey: catKey, categoryName: resolvedCatName, enforcedBySite } =
    resolveSiteProductCategory(prod.category?.name, prod.site?.categories);
  const resolvedLinker = resolveEffectiveLinker(prod);

  const primaryArticle = pickPrimaryArticle<any>(prod.articles);
  const linkerName = resolvedLinker?.name || "Unassigned";
  const linkerId = resolvedLinker?.id || null;
  const writerName = primaryArticle?.writer?.name || "Unassigned";
  const writerId = primaryArticle?.writer?.id || null;
  const isUnassigned = !primaryArticle?.writerId || !primaryArticle?.writer;
  const writerHasLeft = Boolean(
    primaryArticle?.writer?.hasLeftCompany ||
    (primaryArticle?.writer && !primaryArticle?.writer?.approved)
  );
  const writerToPartyFund = Boolean(primaryArticle?.writer?.commissionToPartyFund);
  const affiliateName =
    (prod.affiliateName && String(prod.affiliateName).trim()) ||
    (prod.linkLogs?.[0]?.affiliateName && String(prod.linkLogs[0].affiliateName).trim()) ||
    null;
  const affiliateOwner = affiliateName
    ? affiliateOwners[affiliateName.trim().toLowerCase()] || null
    : null;

  const totalSalesCount = prod.commissionSales.length;
  const firstSalesCount = prod.commissionSales.filter((s: any) => isFirstSaleType(s.saleType)).length;
  const redirectSalesCount = prod.commissionSales.filter((s: any) => isRedirectSaleType(s.saleType)).length;
  const resalesCount = prod.commissionSales.filter((s: any) => s.saleType === "RESALE" || s.saleType === "REDIRECT_RESALE").length;

  let pendingWriterAmount = 0;
  let pendingLinkerAmount = 0;
  let pendingTlAmount = 0;
  let paidCommissionAmount = 0;
  let pendingCommissionAmount = 0;

  prod.commissionSales.forEach((s: any) => {
    if (s.writerId && s.writerAmount > 0) {
      if (s.writerPaid) paidCommissionAmount += s.writerAmount;
      else {
        pendingCommissionAmount += s.writerAmount;
        pendingWriterAmount += s.writerAmount;
      }
    }
    if (s.linkerId && s.linkerAmount > 0) {
      if (s.linkerPaid) paidCommissionAmount += s.linkerAmount;
      else {
        pendingCommissionAmount += s.linkerAmount;
        pendingLinkerAmount += s.linkerAmount;
      }
    }
    if (s.teamLeadId && s.tlAmount > 0) {
      if (s.tlPaid) paidCommissionAmount += s.tlAmount;
      else {
        pendingCommissionAmount += s.tlAmount;
        pendingTlAmount += s.tlAmount;
      }
    }
    // Party Fund is always directly settled as Paid (never Pending)
    paidCommissionAmount += s.partyAmount || 0;
    const otherPools = (s.seoAmount || 0) + (s.bonusAmount || 0);
    if (s.paymentStatus === "PAID") {
      paidCommissionAmount += otherPools;
    } else {
      pendingCommissionAmount += otherPools;
    }
  });

  const totalCommissionAmount = paidCommissionAmount + pendingCommissionAmount;

  let overallPaymentStatus: "PAID" | "PENDING" | "PARTIAL" | "NO_SALES" = "NO_SALES";
  if (prod.commissionSales.length > 0) {
    if (pendingCommissionAmount === 0) {
      overallPaymentStatus = "PAID";
    } else if (paidCommissionAmount > 0) {
      overallPaymentStatus = "PARTIAL";
    } else {
      overallPaymentStatus = "PENDING";
    }
  }

  const firstSaleSetting = settingsMap[`${catKey}_FIRST_SALE`];
  const resaleSetting = settingsMap[`${catKey}_RESALE`];

  const latestDate =
    prod.commissionSales[0]?.saleDate ||
    primaryArticle?.completedAt ||
    primaryArticle?.productCreatedAt ||
    prod.addedAt;

  return {
    id: prod.id,
    slug: prod.slug,
    name: prod.name,
    siteId: prod.siteId,
    siteName: prod.site.name,
    siteUrl: prod.site.url,
    categoryName: resolvedCatName,
    categoryKey: catKey,
    enforcedBySite,
    linkerId,
    linkerName,
    affiliateName,
    affiliateOwner,
    writerId,
    writerName,
    isUnassigned,
    writerHasLeft,
    writerToPartyFund,
    articleStatus: normalizeArticleStatus(primaryArticle?.status, primaryArticle?.articleLink),
    articleLink: primaryArticle?.articleLink || null,
    firstSalesCount,
    resalesCount,
    redirectSalesCount,
    totalSalesCount,
    totalCommissionAmount: parseFloat(totalCommissionAmount.toFixed(2)),
    paidCommissionAmount: parseFloat(paidCommissionAmount.toFixed(2)),
    pendingCommissionAmount: parseFloat(pendingCommissionAmount.toFixed(2)),
    pendingWriterAmount: parseFloat(pendingWriterAmount.toFixed(2)),
    pendingLinkerAmount: parseFloat(pendingLinkerAmount.toFixed(2)),
    pendingTlAmount: parseFloat(pendingTlAmount.toFixed(2)),
    overallPaymentStatus,
    latestDate,
    sales: prod.commissionSales,
    rates: {
      firstSaleTotal: firstSaleSetting?.total || 0,
      resaleTotal: resaleSetting?.total || 0,
      firstSaleBreakdown: firstSaleSetting || null,
      resaleBreakdown: resaleSetting || null,
    },
  };
}

// GET /api/commissions - list products by site with commission tracking, caching & pagination
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const userRole = session.user.role;
    const rawRoles: string[] = (session.user as any)?.roles || [];
    const normalizedRoles = new Set([...rawRoles, userRole].filter(Boolean).map((r: any) => r.toUpperCase()));
    const isAllowed = normalizedRoles.has("SUPER_ADMIN") || normalizedRoles.has("GUEST");

    if (!isAllowed) {
      return NextResponse.json({ error: "Forbidden: Super Admin or Guest access required" }, { status: 403 });
    }

    // Run duplicate first-sale normalization at most once per 5 minutes (or until cache invalidated)
    await cached("commissions:normalized_first_sales", 300, async () => {
      await normalizeProductFirstSales();
      return true;
    });

    const { searchParams } = new URL(req.url);
    const siteIdParam = searchParams.get("siteId") || "ALL";
    const search = searchParams.get("search")?.toLowerCase().trim() || "";
    const paymentStatus = (searchParams.get("paymentStatus") || "ALL").toUpperCase();
    const assignmentParam = (searchParams.get("assignment") || "ALL").toUpperCase();
    const categoryParam = (searchParams.get("category") || "ALL").toUpperCase(); // "ALL" | "NUTRA" | "ECOM"
    const sortByParam = searchParams.get("sortBy") || "salesDesc";
    const startDateParam = searchParams.get("startDate") || "";
    const endDateParam = searchParams.get("endDate") || "";
    const tabParam = (searchParams.get("tab") || searchParams.get("view") || "").toLowerCase();
    const modeParam = (searchParams.get("mode") || "").toLowerCase();
    const optionSaleTypeParam = (searchParams.get("saleType") || "ALL").toUpperCase();
    const includeUnassignedParam = searchParams.get("includeUnassigned") === "1";
    const pageParam = searchParams.get("page");
    const limitParam = searchParams.get("limit");

    const isPaginatedProducts =
      tabParam === "products" && (pageParam !== null || limitParam !== null);
    const page = Math.max(1, parseInt(pageParam || "1", 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(limitParam || "25", 10) || 25));

    // Build date filter if provided
    const saleDateFilter: any = {};
    if (startDateParam || endDateParam) {
      if (startDateParam) {
        saleDateFilter.gte = new Date(startDateParam);
      }
      if (endDateParam) {
        const end = new Date(endDateParam);
        end.setHours(23, 59, 59, 999);
        saleDateFilter.lte = end;
      }
    }

    const whereClause: any = {};
    if (siteIdParam && siteIdParam !== "ALL") {
      whereClause.siteId = siteIdParam.trim();
    }

    const saleWhere: any = {};
    if (siteIdParam && siteIdParam !== "ALL") {
      saleWhere.siteId = siteIdParam.trim();
    }
    if (Object.keys(saleDateFilter).length > 0) {
      saleWhere.saleDate = saleDateFilter;
    }

    // Helper for cached sites + settings + affiliate owners (shared across all views)
    const getBaseMeta = () =>
      cached("commissions:meta:v2:sites_settings", 60, async () => {
        const [sites, initialSettings, affiliateRows] = await Promise.all([
          prisma.site.findMany({
            select: {
              id: true,
              name: true,
              url: true,
              _count: {
                select: { products: true, commissionSales: true },
              },
            },
            orderBy: { name: "asc" },
          }),
          prisma.commissionSetting.findMany(),
          prisma.affiliateName
            .findMany({
              select: {
                name: true,
                ownerName: true,
                owners: { select: { name: true }, orderBy: { name: "asc" } },
              },
            })
            .catch(async () => {
              const fallbackRows = await prisma.affiliateName.findMany({
                select: { name: true },
              });
              return fallbackRows.map((r) => ({
                name: r.name,
                ownerName: null as string | null,
                owners: [] as Array<{ name: string }>,
              }));
            }),
        ]);

        let settingsList = initialSettings;
        if (settingsList.length === 0) {
          for (const tier of DEFAULT_COMMISSION_TIERS) {
            await prisma.commissionSetting.upsert({
              where: {
                category_saleType: {
                  category: tier.category,
                  saleType: tier.saleType,
                },
              },
              create: { ...tier },
              update: {},
            });
          }
          settingsList = await prisma.commissionSetting.findMany();
        }

        const settingsMap: Record<string, any> = {};
        settingsList.forEach((s) => {
          settingsMap[`${s.category}_${s.saleType}`] = s;
        });

        const affiliateOwners: Record<string, string> = {};
        for (const aff of affiliateRows) {
          const joinedOwners =
            Array.isArray(aff.owners) && aff.owners.length > 0
              ? aff.owners.map((o) => o.name).join(", ")
              : aff.ownerName?.trim() || "";
          if (aff.name && joinedOwners) {
            affiliateOwners[aff.name.trim().toLowerCase()] = joinedOwners;
          }
        }

        return { sites, settingsMap, affiliateOwners };
      });

    // MODE 1: All assigned product dropdown options for Record Sale modal (no take: 60 truncation)
    if (modeParam === "options") {
      const assignedWhere: any = includeUnassignedParam
        ? {}
        : optionSaleTypeParam === "REDIRECT"
          ? {
            OR: [
              { linkLogs: { some: {} } },
              { addedBy: { role: { notIn: ["PRODUCT_RESEARCHER", "SUPER_ADMIN", "ADMIN"] } } },
            ],
          }
          : optionSaleTypeParam === "STANDARD" ||
            optionSaleTypeParam === "FIRST_SALE" ||
            optionSaleTypeParam === "RESALE"
            ? {
              articles: { some: { writerId: { not: null } } },
            }
            : {
              OR: [
                { articles: { some: { writerId: { not: null } } } },
                { linkLogs: { some: {} } },
                { addedBy: { role: { notIn: ["PRODUCT_RESEARCHER", "SUPER_ADMIN", "ADMIN"] } } },
              ],
            };

      const fetchBaseAssignedOptions = () =>
        cached(
          `commissions:options:v3:site=${siteIdParam}:saleType=${optionSaleTypeParam}:inc=${includeUnassignedParam ? 1 : 0}`,
          60,
          async () => {
            const [{ settingsMap, affiliateOwners }, optionProducts] = await Promise.all([
              getBaseMeta(),
              prisma.product.findMany({
                where: {
                  ...whereClause,
                  ...assignedWhere,
                },
                include: {
                  site: {
                    select: {
                      id: true,
                      name: true,
                      url: true,
                      categories: { select: { id: true, name: true } },
                    },
                  },
                  category: { select: { id: true, name: true } },
                  addedBy: { select: { id: true, name: true, role: true } },
                  articles: {
                    select: {
                      id: true,
                      writerId: true,
                      status: true,
                      articleLink: true,
                      completedAt: true,
                      productCreatedAt: true,
                      writer: {
                        select: {
                          id: true,
                          name: true,
                          hasLeftCompany: true,
                          commissionToPartyFund: true,
                          approved: true,
                        },
                      },
                    },
                  },
                  linkLogs: {
                    take: 5,
                    orderBy: [{ updatedAt: "desc" }, { addedAt: "desc" }],
                    select: {
                      id: true,
                      affiliateName: true,
                      updatedAt: true,
                      addedBy: { select: { id: true, name: true, role: true } },
                      updatedBy: { select: { id: true, name: true, role: true } },
                    },
                  },
                  commissionSales: {
                    orderBy: { saleDate: "desc" },
                  },
                },
                orderBy: [{ name: "asc" }, { addedAt: "desc" }],
              }),
            ]);

            const enriched = optionProducts.map((p) =>
              enrichProductRow(p, settingsMap, affiliateOwners)
            );

            // Guard against edge cases where linkLogs exist only from admin/researcher without a valid linker
            const filtered = includeUnassignedParam
              ? enriched
              : enriched.filter((row) => {
                const hasWriter = !row.isUnassigned && Boolean(row.writerId);
                const hasLinker =
                  Boolean(row.linkerId) ||
                  (Boolean(row.linkerName) &&
                    row.linkerName.trim().toLowerCase() !== "unassigned");
                if (optionSaleTypeParam === "REDIRECT") return hasLinker;
                if (
                  optionSaleTypeParam === "STANDARD" ||
                  optionSaleTypeParam === "FIRST_SALE" ||
                  optionSaleTypeParam === "RESALE"
                ) {
                  return hasWriter;
                }
                return hasWriter || hasLinker;
              });

            return {
              options: filtered,
              totalAssigned: filtered.length,
            };
          }
        );

      const basePayload = await fetchBaseAssignedOptions();

      if (!search) {
        return NextResponse.json(basePayload);
      }

      const searchCacheKey = `commissions:options:v3:site=${siteIdParam}:saleType=${optionSaleTypeParam}:inc=${includeUnassignedParam ? 1 : 0}:q=${encodeURIComponent(search)}`;
      const searchPayload = await cached(searchCacheKey, 60, async () => {
        const [hybridIdsSet, directMatches] = await Promise.all([
          resolveHybridProductIds(search),
          prisma.product.findMany({
            where: {
              ...whereClause,
              ...assignedWhere,
              OR: [
                { name: { contains: search } },
                { slug: { contains: search } },
                { site: { name: { contains: search } } },
                { category: { name: { contains: search } } },
                { affiliateName: { contains: search } },
                { articles: { some: { writer: { name: { contains: search } } } } },
                { linkLogs: { some: { addedBy: { name: { contains: search } } } } },
                { linkLogs: { some: { updatedBy: { name: { contains: search } } } } },
              ],
            },
            select: { id: true },
            take: 500,
          }),
        ]);

        const matchedIdOrder: string[] = [];
        const matchedIdSet = new Set<string>();

        const fuzzyMatches = fuzzyFilter(
          basePayload.options,
          search,
          (p: any) => [
            p.name,
            p.slug,
            p.siteName,
            p.writerName,
            p.linkerName,
            p.affiliateName,
            p.affiliateOwner,
            p.categoryName,
          ],
          35
        );

        for (const item of fuzzyMatches) {
          if (!matchedIdSet.has(item.id)) {
            matchedIdSet.add(item.id);
            matchedIdOrder.push(item.id);
          }
        }
        for (const m of directMatches) {
          if (!matchedIdSet.has(m.id)) {
            matchedIdSet.add(m.id);
            matchedIdOrder.push(m.id);
          }
        }
        if (hybridIdsSet) {
          for (const id of hybridIdsSet) {
            if (!matchedIdSet.has(id)) {
              matchedIdSet.add(id);
              matchedIdOrder.push(id);
            }
          }
        }

        const byId = new Map<string, any>();
        for (const item of basePayload.options) {
          byId.set(item.id, item);
        }

        const merged: any[] = [];
        for (const id of matchedIdOrder) {
          const hit = byId.get(id);
          if (hit) merged.push(hit);
        }

        return {
          options: merged,
          totalAssigned: basePayload.totalAssigned,
        };
      });

      return NextResponse.json(searchPayload);
    }

    // MODE 2: Fast cached + server-side paginated "By Products" view
    if (isPaginatedProducts) {
      const pageCacheKey = `commissions:v4:products:site=${siteIdParam}:p=${page}:l=${limit}:q=${encodeURIComponent(search)}:pay=${paymentStatus}:assign=${assignmentParam}:cat=${categoryParam}:sort=${sortByParam}:start=${startDateParam}:end=${endDateParam}`;

      const payload = await cached(pageCacheKey, 60, async () => {
        const [{ sites, settingsMap, affiliateOwners }, salesAggRows, prodDir, linkerSearchProductIds] = await Promise.all([
          getBaseMeta(),
          cached(
            `commissions:sales_agg:site=${siteIdParam}:start=${startDateParam}:end=${endDateParam}`,
            60,
            () =>
              prisma.commissionSale.findMany({
                where: saleWhere,
                select: {
                  productId: true,
                  saleType: true,
                  paymentStatus: true,
                  saleDate: true,
                  amount: true,
                  bonusAmount: true,
                  seoAmount: true,
                  partyAmount: true,
                  writerTransferredToParty: true,
                  linkerAmount: true,
                  writerAmount: true,
                  tlAmount: true,
                  writerPaid: true,
                  linkerPaid: true,
                  tlPaid: true,
                  writerId: true,
                  linkerId: true,
                  teamLeadId: true,
                },
              })
          ),
          cached(
            `commissions:prod_dir:v3:site=${siteIdParam}`,
            60,
            () =>
              prisma.product.findMany({
                where: whereClause,
                select: {
                  id: true,
                  name: true,
                  affiliateName: true,
                  addedAt: true,
                  site: {
                    select: {
                      name: true,
                      categories: { select: { name: true } },
                    },
                  },
                  category: { select: { name: true } },
                  linkLogs: {
                    take: 1,
                    orderBy: [{ updatedAt: "desc" }, { addedAt: "desc" }],
                    select: { affiliateName: true },
                  },
                  articles: {
                    select: {
                      writerId: true,
                      status: true,
                      articleLink: true,
                      completedAt: true,
                      productCreatedAt: true,
                      writer: { select: { name: true } },
                    },
                  },
                },
              })
          ),
          search
            ? (async () => {
              const [hybridSet, actorRows] = await Promise.all([
                resolveHybridProductIds(search),
                prisma.user.findMany({
                  where: { role: { in: ["LINKER", "ADMIN", "SUPER_ADMIN", "PRODUCT_RESEARCHER"] } },
                  select: { id: true, name: true },
                }),
              ]);
              const matchedActorIds = actorRows
                .filter((u) => fuzzyMatchAny([u.name], search))
                .map((u) => u.id);
              const linkerRows =
                matchedActorIds.length > 0
                  ? await prisma.product.findMany({
                    where: {
                      ...whereClause,
                      OR: [
                        { addedById: { in: matchedActorIds } },
                        { linkLogs: { some: { updatedById: { in: matchedActorIds } } } },
                        { linkLogs: { some: { addedById: { in: matchedActorIds } } } },
                      ],
                    },
                    select: { id: true },
                  })
                  : [];
              const merged = new Set<string>(hybridSet || []);
              for (const r of linkerRows) merged.add(r.id);
              return merged;
            })()
            : Promise.resolve(new Set<string>()),
        ]);

        const { metrics: saleMetrics, perProduct } = summarizeCommissionSales(salesAggRows);

        // Compute scope-filtered list (all filters except paymentStatus, matching client scopeProducts logic)
        const scopeItems = [];
        for (const p of prodDir) {
          const { categoryKey, categoryName } = resolveSiteProductCategory(
            p.category?.name,
            p.site?.categories
          );
          if (categoryParam !== "ALL" && categoryKey !== categoryParam) continue;

          const primaryArt = pickPrimaryArticle(p.articles);
          const writerName = primaryArt?.writer?.name || "Unassigned";
          const isAssigned = Boolean(
            primaryArt?.writerId &&
            writerName.trim().toLowerCase() !== "unassigned" &&
            writerName.trim().toLowerCase() !== "n/a"
          );
          if (assignmentParam === "ASSIGNED" && !isAssigned) continue;
          if (assignmentParam === "UNASSIGNED" && isAssigned) continue;

          const affNetwork =
            (p.affiliateName && p.affiliateName.trim()) ||
            (p.linkLogs?.[0]?.affiliateName && p.linkLogs[0].affiliateName.trim()) ||
            "";
          const affOwner = affNetwork ? affiliateOwners[affNetwork.toLowerCase()] || "" : "";

          if (search) {
            const matchesScalar = fuzzyMatchAny(
              [p.name, p.site?.name || "", writerName, categoryName, affNetwork, affOwner],
              search
            );
            if (!matchesScalar && !linkerSearchProductIds.has(p.id)) {
              continue;
            }
          }

          const agg = perProduct.get(p.id);
          const totalSalesCount = agg?.totalSalesCount || 0;
          const firstSalesCount = agg?.firstSalesCount || 0;
          const resalesCount = agg?.resalesCount || 0;
          const paidAmount = agg ? parseFloat(agg.paidCommissionAmount.toFixed(2)) : 0;
          const pendingAmount = agg ? parseFloat(agg.pendingCommissionAmount.toFixed(2)) : 0;
          const totalCommissionAmount = parseFloat((paidAmount + pendingAmount).toFixed(2));
          const overallPaymentStatus =
            totalSalesCount === 0
              ? "NO_SALES"
              : pendingAmount === 0
                ? "PAID"
                : paidAmount > 0
                  ? "PARTIAL"
                  : "PENDING";

          const latestDateMs = new Date(
            agg?.latestSaleDate ||
            primaryArt?.completedAt ||
            primaryArt?.productCreatedAt ||
            p.addedAt
          ).getTime();

          scopeItems.push({
            id: p.id,
            name: p.name,
            totalSalesCount,
            firstSalesCount,
            resalesCount,
            paidAmount,
            pendingAmount,
            totalCommissionAmount,
            overallPaymentStatus,
            latestDateMs,
          });
        }

        // Aggregate summary totals across ALL matching products in scope
        let summaryCommission = 0;
        let summaryPaid = 0;
        let summaryPending = 0;
        let summaryFirstSales = 0;
        let summaryResales = 0;
        let summarySales = 0;

        for (const item of scopeItems) {
          summaryCommission += item.totalCommissionAmount;
          summaryPaid += item.paidAmount;
          summaryPending += item.pendingAmount;
          summaryFirstSales += item.firstSalesCount;
          summaryResales += item.resalesCount;
          summarySales += item.totalSalesCount;
        }

        // Apply paymentStatus filter
        const filteredItems =
          paymentStatus === "ALL"
            ? scopeItems
            : scopeItems.filter((item) => {
              if (paymentStatus === "PAID") return item.paidAmount > 0;
              if (paymentStatus === "PENDING") return item.pendingAmount > 0;
              if (paymentStatus === "PARTIAL") return item.overallPaymentStatus === "PARTIAL";
              return item.overallPaymentStatus === paymentStatus;
            });

        // Sort matching items
        filteredItems.sort((a, b) => {
          switch (sortByParam) {
            case "salesDesc":
              if (b.totalSalesCount !== a.totalSalesCount) return b.totalSalesCount - a.totalSalesCount;
              return b.totalCommissionAmount - a.totalCommissionAmount;
            case "commissionDesc":
              return b.totalCommissionAmount - a.totalCommissionAmount;
            case "paidDesc":
              return b.paidAmount - a.paidAmount;
            case "pendingDesc":
              return b.pendingAmount - a.pendingAmount;
            case "nameAsc":
              return a.name.localeCompare(b.name);
            case "dateDesc":
              return b.latestDateMs - a.latestDateMs;
            default:
              if (b.totalSalesCount !== a.totalSalesCount) return b.totalSalesCount - a.totalSalesCount;
              return b.totalCommissionAmount - a.totalCommissionAmount;
          }
        });

        const totalMatching = filteredItems.length;
        const totalPages = Math.max(1, Math.ceil(totalMatching / limit));
        const safePage = Math.min(page, totalPages);
        const startIdx = (safePage - 1) * limit;
        const pageSlice = filteredItems.slice(startIdx, startIdx + limit);
        const pageIds = pageSlice.map((item) => item.id);

        // Hydrate ONLY the current page's products (<= 25 rows!)
        const hydratedProducts =
          pageIds.length > 0
            ? await prisma.product.findMany({
              where: { id: { in: pageIds } },
              include: {
                site: {
                  select: {
                    id: true,
                    name: true,
                    url: true,
                    categories: { select: { id: true, name: true } },
                  },
                },
                category: { select: { id: true, name: true } },
                addedBy: { select: { id: true, name: true, role: true } },
                articles: {
                  select: {
                    id: true,
                    writerId: true,
                    status: true,
                    articleLink: true,
                    completedAt: true,
                    productCreatedAt: true,
                    writer: {
                      select: {
                        id: true,
                        name: true,
                        hasLeftCompany: true,
                        commissionToPartyFund: true,
                        approved: true,
                      },
                    },
                  },
                },
                linkLogs: {
                  take: 5,
                  orderBy: [{ updatedAt: "desc" }, { addedAt: "desc" }],
                  select: {
                    id: true,
                    affiliateName: true,
                    updatedAt: true,
                    addedBy: { select: { id: true, name: true, role: true } },
                    updatedBy: { select: { id: true, name: true, role: true } },
                  },
                },
                commissionSales: {
                  where: Object.keys(saleDateFilter).length > 0 ? { saleDate: saleDateFilter } : undefined,
                  orderBy: { saleDate: "desc" },
                },
              },
            })
            : [];

        const productMap = new Map(hydratedProducts.map((p) => [p.id, enrichProductRow(p, settingsMap, affiliateOwners)]));
        const orderedProducts = pageIds.map((pid) => productMap.get(pid)).filter(Boolean);

        return {
          sites,
          settings: settingsMap,
          products: orderedProducts,
          sales: [],
          pagination: {
            total: totalMatching,
            scopeTotal: scopeItems.length,
            page: safePage,
            limit,
            totalPages,
          },
          productSummary: {
            totalCommission: parseFloat(summaryCommission.toFixed(2)),
            totalPaid: parseFloat(summaryPaid.toFixed(2)),
            totalPending: parseFloat(summaryPending.toFixed(2)),
            totalFirstSales: summaryFirstSales,
            totalResales: summaryResales,
            totalSales: summarySales,
          },
          metrics: {
            totalProducts: totalMatching,
            ...saleMetrics,
          },
        };
      });

      return NextResponse.json(payload);
    }

    // MODE 3: Cached "LIST" view (or legacy unpaginated caller)
    const listCacheKey = `commissions:v3:list:tab=${tabParam || "default"}:site=${siteIdParam}:q=${encodeURIComponent(search)}:pay=${paymentStatus}:cat=${categoryParam}:start=${startDateParam}:end=${endDateParam}`;

    const listPayload = await cached(listCacheKey, 60, async () => {
      const shouldLoadProducts = tabParam !== "list";

      const [{ sites, settingsMap, affiliateOwners }, allSalesFromDb, products, totalProductsCount] = await Promise.all([
        getBaseMeta(),
        prisma.commissionSale.findMany({
          where: saleWhere,
          include: {
            product: {
              select: {
                id: true,
                name: true,
                category: { select: { id: true, name: true } },
                articles: { select: { id: true, status: true, articleLink: true, writerId: true, completedAt: true } },
              },
            },
            site: {
              select: {
                id: true,
                name: true,
                url: true,
                categories: { select: { id: true, name: true } },
              },
            },
          },
          orderBy: { saleDate: "desc" },
        }),
        shouldLoadProducts
          ? prisma.product.findMany({
            where: whereClause,
            include: {
              site: {
                select: {
                  id: true,
                  name: true,
                  url: true,
                  categories: { select: { id: true, name: true } },
                },
              },
              category: { select: { id: true, name: true } },
              addedBy: { select: { id: true, name: true, role: true } },
              articles: {
                select: {
                  id: true,
                  writerId: true,
                  status: true,
                  articleLink: true,
                  completedAt: true,
                  productCreatedAt: true,
                  writer: { select: { id: true, name: true, hasLeftCompany: true, commissionToPartyFund: true, approved: true } },
                },
              },
              linkLogs: {
                take: 5,
                orderBy: [{ updatedAt: "desc" }, { addedAt: "desc" }],
                select: {
                  id: true,
                  affiliateName: true,
                  updatedAt: true,
                  addedBy: { select: { id: true, name: true, role: true } },
                  updatedBy: { select: { id: true, name: true, role: true } },
                },
              },
              commissionSales: {
                where: Object.keys(saleDateFilter).length > 0 ? { saleDate: saleDateFilter } : undefined,
                orderBy: { saleDate: "desc" },
              },
            },
            orderBy: { addedAt: "desc" },
          })
          : Promise.resolve([]),
        shouldLoadProducts ? Promise.resolve(0) : prisma.product.count({ where: whereClause }),
      ]);

      const salesList = allSalesFromDb.map((s) => {
        const { categoryKey: catKey, categoryName: resolvedCatName } = resolveSiteProductCategory(
          s.product?.category?.name,
          s.site?.categories
        );
        const primarySaleArt = pickPrimaryArticle(s.product?.articles);
        return {
          id: s.id,
          productId: s.productId,
          productName: s.product?.name || "Product #" + s.productId,
          siteId: s.siteId,
          siteName: s.site?.name || "General",
          siteUrl: s.site?.url || null,
          categoryName: resolvedCatName,
          categoryKey: catKey,
          articleLink: primarySaleArt?.articleLink || null,
          articleStatus: normalizeArticleStatus(primarySaleArt?.status, primarySaleArt?.articleLink),
          saleType: s.saleType as CommissionSaleTypeValue,
          saleDate: s.saleDate.toISOString(),
          writerId: s.writerId,
          writerName: s.writerName || "Unassigned",
          writerAmount: parseFloat((s.writerAmount || 0).toFixed(2)),
          linkerId: s.linkerId,
          linkerName: s.linkerName || "Unassigned",
          linkerAmount: parseFloat((s.linkerAmount || 0).toFixed(2)),
          teamLeadId: s.teamLeadId,
          teamLeadName: s.teamLeadName || null,
          tlAmount: parseFloat((s.tlAmount || 0).toFixed(2)),
          seoAmount: parseFloat((s.seoAmount || 0).toFixed(2)),
          bonusAmount: parseFloat((s.bonusAmount || 0).toFixed(2)),
          partyAmount: parseFloat((s.partyAmount || 0).toFixed(2)),
          writerPaid: Boolean(s.writerPaid),
          linkerPaid: Boolean(s.linkerPaid),
          tlPaid: Boolean(s.tlPaid),
          writerLeftCompany: s.writerLeftCompany || false,
          writerTransferredToParty: parseFloat((s.writerTransferredToParty || 0).toFixed(2)),
          amount: parseFloat((s.amount || 0).toFixed(2)),
          paymentStatus: s.paymentStatus as "PENDING" | "PAID",
          paidAt: s.paidAt ? s.paidAt.toISOString() : null,
          notes: s.notes,
          createdAt: s.createdAt.toISOString(),
        };
      });

      let enriched = products.map((prod) => enrichProductRow(prod, settingsMap, affiliateOwners));

      if (search) {
        const hybridSet = await resolveHybridProductIds(search);
        enriched = enriched.filter(
          (p) =>
            (hybridSet && hybridSet.has(p.id)) ||
            fuzzyMatchAny(
              [p.name, p.writerName, p.linkerName, p.siteName, p.categoryName, p.affiliateName || "", p.affiliateOwner || ""],
              search
            )
        );
      }

      if (paymentStatus && paymentStatus !== "ALL") {
        if (paymentStatus === "PAID") {
          enriched = enriched.filter((p) => p.overallPaymentStatus === "PAID" || p.paidCommissionAmount > 0);
        } else if (paymentStatus === "PENDING") {
          enriched = enriched.filter((p) => p.overallPaymentStatus === "PENDING" || p.pendingCommissionAmount > 0);
        } else if (paymentStatus === "PARTIAL") {
          enriched = enriched.filter((p) => p.overallPaymentStatus === "PARTIAL");
        } else {
          enriched = enriched.filter((p) => p.overallPaymentStatus === paymentStatus);
        }
      }

      if (categoryParam && categoryParam !== "ALL") {
        enriched = enriched.filter((p) => p.categoryKey === categoryParam);
      }

      const { metrics: saleMetrics } = summarizeCommissionSales(allSalesFromDb);

      return {
        sites,
        settings: settingsMap,
        products: enriched,
        sales: salesList,
        metrics: {
          totalProducts: shouldLoadProducts ? enriched.length : totalProductsCount,
          ...saleMetrics,
        },
      };
    });

    return NextResponse.json(listPayload);
  } catch (err: any) {
    console.error("[GET /api/commissions]", err);
    return NextResponse.json(
      { error: err.message || "Failed to load commissions" },
      { status: 500 }
    );
  }
}

function userHasSuperAdmin(user: any): boolean {
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  if (Array.isArray(user.roles) && user.roles.includes("SUPER_ADMIN")) return true;
  return false;
}

async function createCommissionSaleForProduct(params: {
  productId: string;
  saleType?: string;
  redirectBaseType?: string;
  saleDate?: string;
  paymentStatus?: string;
  notes?: string;
  writerLeftCompany?: boolean;
  isRedirect?: boolean;
  allowMultipleFirstSales?: boolean;
  dryRun?: boolean;
  createdById: string | null;
}) {
  const {
    productId,
    saleType,
    redirectBaseType,
    saleDate,
    paymentStatus,
    notes,
    writerLeftCompany,
    isRedirect,
    allowMultipleFirstSales,
    dryRun,
    createdById,
  } = params;

  // 1. Fetch product with site, category, writer, linker
  const product = await prisma.product.findUnique({
    where: { id: String(productId) },
    include: {
      site: {
        include: {
          categories: { select: { id: true, name: true } },
        },
      },
      category: true,
      addedBy: true,
      articles: {
        include: {
          writer: {
            include: {
              writerTeamLeads: { select: { teamLeadId: true } },
              siteAccess: { select: { siteId: true, role: true, roles: true } },
            },
          },
          reviews: {
            where: { approved: true },
            orderBy: { reviewedAt: "desc" },
            take: 1,
            select: { reviewedById: true },
          },
        },
      },
      linkLogs: {
        take: 5,
        orderBy: [{ updatedAt: "desc" }, { addedAt: "desc" }],
        include: { addedBy: true, updatedBy: true },
      },
    },
  });

  if (!product) {
    return { error: "Product not found", status: 404 as const };
  }

  const isRedirectSale = isRedirectSaleType(saleType) || isRedirect === true;
  const primaryProdArticle = pickPrimaryArticle(product.articles);

  if (!isRedirectSale && (!primaryProdArticle || !primaryProdArticle.writerId || !primaryProdArticle.writer)) {
    return {
      error: "Assign this article to a user before recording commission",
      status: 400 as const,
    };
  }

  const existingFirstSale = await prisma.commissionSale.findFirst({
    where: {
      productId: product.id,
      saleType: { in: ["FIRST_SALE", "REDIRECT_FIRST_SALE"] },
    },
  });

  const isAlreadyFirstSold = Boolean(existingFirstSale);
  const canRecordFirst = !isAlreadyFirstSold || Boolean(allowMultipleFirstSales);

  const requestedRedirectBase: "FIRST_SALE" | "RESALE" =
    saleType === "REDIRECT_FIRST_SALE" || redirectBaseType === "FIRST_SALE"
      ? "FIRST_SALE"
      : saleType === "REDIRECT_RESALE" || redirectBaseType === "RESALE"
        ? "RESALE"
        : isAlreadyFirstSold
          ? "RESALE"
          : "FIRST_SALE";

  const resolvedRedirectBase: "FIRST_SALE" | "RESALE" = canRecordFirst
    ? requestedRedirectBase
    : "RESALE";

  const type: CommissionSaleTypeValue = isRedirectSale
    ? resolvedRedirectBase === "FIRST_SALE"
      ? "REDIRECT_FIRST_SALE"
      : "REDIRECT_RESALE"
    : !canRecordFirst
      ? "RESALE"
      : saleType === "RESALE"
        ? "RESALE"
        : "FIRST_SALE";

  // 2. Resolve category key according to Site configuration (falls back to product category if site allows both)
  const { categoryKey: catKey, categoryName: resolvedCatName, enforcedBySite } = resolveSiteProductCategory(
    product.category?.name,
    product.site?.categories
  );

  // 3. Find matching CommissionSetting tier to derive rates
  const baseLookupType: "FIRST_SALE" | "RESALE" = isRedirectSale
    ? resolvedRedirectBase
    : type === "FIRST_SALE"
      ? "FIRST_SALE"
      : "RESALE";

  const setting = await prisma.commissionSetting.findUnique({
    where: {
      category_saleType: {
        category: catKey,
        saleType: baseLookupType,
      },
    },
  });

  const fallbackTier = DEFAULT_COMMISSION_TIERS.find(
    (t) => t.category === catKey && t.saleType === baseLookupType
  );

  const isPercentage = setting?.rateType === "PERCENTAGE";
  const totalSaleBase =
    fallbackTier?.total && fallbackTier.total > 0
      ? fallbackTier.total
      : setting?.total && setting.total > 100
        ? setting.total
        : 320;

  const rawLinkerRate = setting?.linker ?? fallbackTier?.linker ?? 0;
  const baseLinkerAmount = isPercentage
    ? parseFloat(((rawLinkerRate / 100) * totalSaleBase).toFixed(2))
    : rawLinkerRate;

  const redirectBonus = parseFloat((baseLinkerAmount * 0.5).toFixed(2));
  const effectiveLinkerRate = isRedirectSale
    ? parseFloat((baseLinkerAmount * 1.5).toFixed(2))
    : baseLinkerAmount;

  const rawWriterRate = setting?.writer ?? fallbackTier?.writer ?? 0;
  const baseWriterAmount = isPercentage
    ? parseFloat(((rawWriterRate / 100) * totalSaleBase).toFixed(2))
    : rawWriterRate;

  const rawTlRate = setting?.tl ?? fallbackTier?.tl ?? 0;
  const baseTlAmount = isPercentage
    ? parseFloat(((rawTlRate / 100) * totalSaleBase).toFixed(2))
    : rawTlRate;

  const rawSeoRate = setting?.seo ?? fallbackTier?.seo ?? 0;
  const seoAmount = isPercentage
    ? parseFloat(((rawSeoRate / 100) * totalSaleBase).toFixed(2))
    : rawSeoRate;

  const rawBonusRate = setting?.bonusPool ?? fallbackTier?.bonusPool ?? 0;
  const bonusAmount = isPercentage
    ? parseFloat(((rawBonusRate / 100) * totalSaleBase).toFixed(2))
    : rawBonusRate;

  const rawPartyRate = setting?.partyFund ?? fallbackTier?.partyFund ?? 0;
  const basePartyAmount = isPercentage
    ? parseFloat(((rawPartyRate / 100) * totalSaleBase).toFixed(2))
    : rawPartyRate;

  const standardTotal = isPercentage
    ? totalSaleBase
    : setting?.total ?? fallbackTier?.total ?? 0;

  const amount = isRedirectSale
    ? parseFloat((standardTotal + redirectBonus).toFixed(2))
    : standardTotal;

  const linker = resolveEffectiveLinker(product);

  if (isRedirectSale && (!linker || linker.role === "PRODUCT_RESEARCHER")) {
    return {
      error: "A linker must be assigned to this product or its affiliate links to record a redirect sale",
      status: 400 as const,
    };
  }

  const writer = primaryProdArticle?.writer;
  const isWriterLeft =
    writerLeftCompany !== undefined
      ? Boolean(writerLeftCompany)
      : Boolean(writer?.hasLeftCompany || !writer?.approved);

  const isWriterToParty = isWriterLeft || Boolean(writer?.commissionToPartyFund);
  const writerTransferredToParty = isWriterToParty ? baseWriterAmount : 0;
  const writerAmount = isWriterToParty ? 0 : baseWriterAmount;

  let linkerTransferred = 0;
  let linkerAmount = effectiveLinkerRate;
  const isLinkerLeft = Boolean(
    linker?.hasLeftCompany || (linker && !linker.approved) || linker?.commissionToPartyFund
  );
  if (!linker || linker.role === "PRODUCT_RESEARCHER" || isLinkerLeft) {
    linkerTransferred = effectiveLinkerRate;
    linkerAmount = 0;
  }

  let teamLeadId: string | null = null;
  let teamLeadName: string | null = null;
  let tlTransferred = 0;
  let tlAmount = baseTlAmount;

  const writerTlIds = getWriterTeamLeadIds(writer);
  const approvingReviewerId = primaryProdArticle?.reviews?.[0]?.reviewedById;

  const tlCandidates =
    writerTlIds.length > 0
      ? await prisma.user.findMany({
          where: { id: { in: writerTlIds } },
          select: {
            id: true,
            name: true,
            role: true,
            commissionToPartyFund: true,
            hasLeftCompany: true,
            approved: true,
            siteAccess: { select: { siteId: true, role: true, roles: true } },
          },
        })
      : [];

  const resolvedTl = resolveTeamLeadForSite({
    siteId: product.siteId,
    writerTlIds,
    tlUsersById: new Map(tlCandidates.map((u) => [u.id, u])),
    approvingReviewerId,
  });

  if (resolvedTl) {
    teamLeadId = resolvedTl.id;
    teamLeadName = resolvedTl.name;
    if (resolvedTl.commissionToPartyFund || resolvedTl.hasLeftCompany || !resolvedTl.approved) {
      tlTransferred = tlAmount;
      tlAmount = 0;
    }
  } else if (writer && (writer.role === "TEAM_LEAD" || isUserTeamLeadForSite(writer, product.siteId))) {
    teamLeadId = writer.id;
    teamLeadName = writer.name;
    if (writer.commissionToPartyFund || writer.hasLeftCompany || !writer.approved) {
      tlTransferred = tlAmount;
      tlAmount = 0;
    }
  }

  const partyAmount =
    basePartyAmount + writerTransferredToParty + linkerTransferred + tlTransferred;

  const parsedDate = saleDate ? new Date(saleDate) : new Date();
  const hasAnyPayableRole =
    (Boolean(writer?.id) && writerAmount > 0) ||
    (Boolean(linker && linker.role !== "PRODUCT_RESEARCHER") && linkerAmount > 0) ||
    (Boolean(teamLeadId) && tlAmount > 0);
  // If all payable role amounts were routed to Party Fund (no pending individual payouts), mark sale directly as PAID
  const status = paymentStatus === "PAID" || (!hasAnyPayableRole && partyAmount > 0) ? "PAID" : "PENDING";
  const paidAt = status === "PAID" ? new Date() : null;

  const computedNotes =
    notes?.trim() ||
    (isRedirectSale
      ? `Redirect (${resolvedRedirectBase === "FIRST_SALE" ? "1st Sale" : "Resale"}) - Linker +50% bonus, normal other commissions`
      : null);

  // Strict DRY-RUN simulation: returns exact calculated breakdown without saving anything to the database or invalidating caches
  if (dryRun) {
    const preview = {
      dryRun: true as const,
      productId: product.id,
      productName: product.name,
      siteId: product.siteId,
      siteName: product.site?.name || "Unknown Site",
      productCategoryName: product.category?.name || "Uncategorized",
      resolvedCategoryName: resolvedCatName,
      categoryKey: catKey,
      enforcedBySite,
      saleType: type,
      resolvedBaseType: baseLookupType,
      isRedirect: isRedirectSale,
      isAlreadyFirstSold,
      wasAutoReclassified: !canRecordFirst && (saleType === "FIRST_SALE" || requestedRedirectBase === "FIRST_SALE"),
      rateType: setting?.rateType || "FIXED",
      standardTotal,
      redirectBonus: isRedirectSale ? redirectBonus : 0,
      amount,
      writerId: writer?.id || null,
      writerName: writer?.name || (isWriterLeft ? "Departed Writer" : "Unassigned"),
      writerAmount,
      writerLeftCompany: isWriterLeft,
      writerToPartyFund: Boolean(writer?.commissionToPartyFund),
      writerTransferredToParty,
      linkerId: linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.id : null,
      linkerName: linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.name : "Unassigned",
      linkerAmount: linker && linker.role !== "PRODUCT_RESEARCHER" ? linkerAmount : 0,
      linkerBaseAmount: baseLinkerAmount,
      linkerTransferred,
      teamLeadId,
      teamLeadName,
      tlAmount,
      tlTransferred,
      seoAmount,
      bonusAmount,
      basePartyAmount,
      partyAmount,
      paymentStatus: status,
      notes: computedNotes,
    };
    return {
      dryRun: true as const,
      preview,
      message: "Simulation complete - nothing was saved to the database.",
      status: 200 as const,
    };
  }

  const createdSale = await prisma.commissionSale.create({
    data: {
      productId: product.id,
      siteId: product.siteId,
      saleType: type,
      saleDate: isNaN(parsedDate.getTime()) ? new Date() : parsedDate,
      writerId: writer?.id || null,
      writerName: writer?.name || (isWriterLeft ? "Departed Writer" : null),
      linkerId: linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.id : null,
      linkerName: linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.name : null,
      teamLeadId,
      teamLeadName,
      paymentStatus: status,
      paidAt,
      writerPaid: status === "PAID" && writerAmount > 0,
      writerPaidAt: status === "PAID" && writerAmount > 0 ? paidAt : null,
      linkerPaid: status === "PAID" && linkerAmount > 0,
      linkerPaidAt: status === "PAID" && linkerAmount > 0 ? paidAt : null,
      tlPaid: status === "PAID" && tlAmount > 0,
      tlPaidAt: status === "PAID" && tlAmount > 0 ? paidAt : null,
      amount,
      linkerAmount: linker && linker.role !== "PRODUCT_RESEARCHER" ? linkerAmount : 0,
      writerAmount,
      tlAmount,
      seoAmount,
      bonusAmount,
      partyAmount,
      writerLeftCompany: isWriterLeft,
      writerTransferredToParty,
      notes:
        notes?.trim() ||
        (isRedirectSale
          ? `Redirect (${resolvedRedirectBase === "FIRST_SALE" ? "1st Sale" : "Resale"}) - Linker +50% bonus, normal other commissions`
          : null),
      createdById,
    },
  });

  const successMsg = isRedirectSale
    ? !canRecordFirst && requestedRedirectBase === "FIRST_SALE"
      ? `Redirect (Resale) recorded! Product already had a 1st Sale; Rs. ${linkerAmount.toFixed(2)} allocated to Linker (+50% bonus).`
      : `Redirect (${resolvedRedirectBase === "FIRST_SALE" ? "1st Sale" : "Resale"}) logged successfully! Rs. ${linkerAmount.toFixed(2)} allocated to Linker (+50% bonus), and normal commissions allocated to all other roles.`
    : !canRecordFirst && saleType === "FIRST_SALE"
      ? "Resale recorded! (Product already has a 1st Sale, so this sale was automatically classified as a Resale)"
      : `${type === "FIRST_SALE" ? "1st Sale" : "Resale"} recorded successfully!`;

  await delByPattern("dashboard:*");
  await delByPattern("commissions:*");
  await broadcastRealtimeEvent({
    type: "COMMISSION_UPDATED",
    senderId: createdById,
    data: {
      productId: product.id,
      action: "SALE_CREATED",
      saleType: type,
    },
  });

  return { sale: createdSale, message: successMsg, status: 200 as const };
}

// POST /api/commissions - Record a new 1st sale or resale for a product
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!userHasSuperAdmin(session.user)) {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const {
      productId,
      saleType,
      redirectBaseType,
      saleDate,
      paymentStatus,
      notes,
      writerLeftCompany,
      isRedirect,
      allowMultipleFirstSales,
      dryRun,
    } = body;

    if (!productId) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    const result = await createCommissionSaleForProduct({
      productId: String(productId),
      saleType,
      redirectBaseType,
      saleDate,
      paymentStatus,
      notes,
      writerLeftCompany,
      isRedirect,
      allowMultipleFirstSales,
      dryRun: dryRun === true,
      createdById: session.user.id ? String(session.user.id) : null,
    });

    if ("error" in result) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    if ("dryRun" in result && result.dryRun) {
      return NextResponse.json({
        dryRun: true,
        message: result.message,
        preview: result.preview,
      });
    }

    return NextResponse.json({
      message: result.message,
      sale: result.sale,
    });
  } catch (err: any) {
    console.error("[POST /api/commissions]", err);
    return NextResponse.json(
      { error: err.message || "Failed to record sale" },
      { status: 500 }
    );
  }
}

// PATCH /api/commissions - Super Admin product-level status updates & 1st Sale / Resale count adjustments
export async function PATCH(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!userHasSuperAdmin(session.user)) {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const { action, productId } = body;

    if (!productId) {
      return NextResponse.json({ error: "Product ID is required" }, { status: 400 });
    }

    const pId = String(productId).trim();

    if (action === "SET_PRODUCT_STATUS") {
      const targetStatus = body.paymentStatus === "PAID" ? "PAID" : "PENDING";
      const existingSales = await prisma.commissionSale.findMany({
        where: { productId: pId },
      });

      if (existingSales.length === 0) {
        return NextResponse.json(
          { error: "No recorded sales found for this product" },
          { status: 404 }
        );
      }

      const now = new Date();
      await prisma.$transaction(
        existingSales.map((s) =>
          prisma.commissionSale.update({
            where: { id: s.id },
            data:
              targetStatus === "PAID"
                ? {
                  paymentStatus: "PAID",
                  paidAt: s.paidAt || now,
                  writerPaid: Boolean(s.writerId) && s.writerAmount > 0,
                  writerPaidAt: Boolean(s.writerId) && s.writerAmount > 0 ? s.writerPaidAt || now : null,
                  linkerPaid: Boolean(s.linkerId) && s.linkerAmount > 0,
                  linkerPaidAt: Boolean(s.linkerId) && s.linkerAmount > 0 ? s.linkerPaidAt || now : null,
                  tlPaid: Boolean(s.teamLeadId) && s.tlAmount > 0,
                  tlPaidAt: Boolean(s.teamLeadId) && s.tlAmount > 0 ? s.tlPaidAt || now : null,
                }
                : {
                  paymentStatus: "PENDING",
                  paidAt: null,
                  writerPaid: false,
                  writerPaidAt: null,
                  linkerPaid: false,
                  linkerPaidAt: null,
                  tlPaid: false,
                  tlPaidAt: null,
                },
          })
        )
      );

      await delByPattern("dashboard:*");
      await delByPattern("commissions:*");
      await broadcastRealtimeEvent({
        type: "COMMISSION_UPDATED",
        senderId: session.user.id ? String(session.user.id) : null,
        data: { productId: pId, action: "SET_PRODUCT_STATUS", status: targetStatus },
      });

      return NextResponse.json({
        message: `Updated ${existingSales.length} sale(s) to ${targetStatus}`,
        count: existingSales.length,
        paymentStatus: targetStatus,
      });
    }

    if (action === "ADJUST_SALE_COUNT") {
      const saleCategory = body.saleCategory === "RESALE" ? "RESALE" : "FIRST_SALE";
      const delta = Number(body.delta);

      if (delta === -1) {
        const typeFilter =
          saleCategory === "FIRST_SALE"
            ? ["FIRST_SALE", "REDIRECT_FIRST_SALE"]
            : ["RESALE", "REDIRECT_RESALE"];

        const latestSale = await prisma.commissionSale.findFirst({
          where: {
            productId: pId,
            saleType: { in: typeFilter },
          },
          orderBy: [{ saleDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
        });

        if (!latestSale) {
          return NextResponse.json(
            {
              error: `No ${saleCategory === "FIRST_SALE" ? "1st Sale" : "Resale"} records remain to decrease`,
            },
            { status: 404 }
          );
        }

        await prisma.commissionSale.delete({ where: { id: latestSale.id } });
        await delByPattern("dashboard:*");
        await delByPattern("commissions:*");
        await broadcastRealtimeEvent({
          type: "COMMISSION_UPDATED",
          senderId: session.user.id ? String(session.user.id) : null,
          data: { productId: pId, action: "SALE_DELETED", saleCategory },
        });

        return NextResponse.json({
          message: `Decreased ${saleCategory === "FIRST_SALE" ? "1st Sale" : "Resale"} count (removed Rs. ${latestSale.amount.toFixed(2)} record)`,
          deletedSaleId: latestSale.id,
        });
      }

      if (delta === 1) {
        const result = await createCommissionSaleForProduct({
          productId: pId,
          saleType: saleCategory,
          allowMultipleFirstSales: true,
          createdById: session.user.id ? String(session.user.id) : null,
        });

        if ("error" in result) {
          return NextResponse.json({ error: result.error }, { status: result.status });
        }

        return NextResponse.json({
          message: result.message,
          sale: result.sale,
        });
      }

      return NextResponse.json({ error: "Invalid delta; must be 1 or -1" }, { status: 400 });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err: any) {
    console.error("[PATCH /api/commissions]", err);
    return NextResponse.json(
      { error: err.message || "Failed to update commissions" },
      { status: 500 }
    );
  }
}
