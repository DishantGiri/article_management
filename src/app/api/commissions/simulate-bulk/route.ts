import { NextRequest, NextResponse } from "next/server";
import Fuse from "fuse.js";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { DEFAULT_COMMISSION_TIERS } from "@/app/api/commission-settings/route";
import {
  getWriterTeamLeadIds,
  isUserTeamLeadForSite,
  resolveTeamLeadForSite,
} from "@/lib/team-lead-helpers";
import { pickPrimaryArticle } from "@/lib/article-status";
import {
  type CommissionSaleTypeValue,
  resolveSiteProductCategory,
} from "@/lib/commission-sale-type";

function userHasSuperAdmin(user: unknown): boolean {
  const u = user as { role?: string; roles?: string[] } | null | undefined;
  if (!u) return false;
  if (String(u.role || "").toUpperCase() === "SUPER_ADMIN") return true;
  if (Array.isArray(u.roles) && u.roles.some((r) => String(r).toUpperCase() === "SUPER_ADMIN")) return true;
  return false;
}

function norm(s?: string | null): string {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function resolveEffectiveLinker(prod: {
  addedBy?: { id: string; name: string; role: string | null; hasLeftCompany?: boolean; approved?: boolean; commissionToPartyFund?: boolean } | null;
  linkLogs?: Array<{
    status?: string | null;
    updatedBy?: { id: string; name: string; role: string | null; hasLeftCompany?: boolean; approved?: boolean; commissionToPartyFund?: boolean } | null;
    addedBy?: { id: string; name: string; role: string | null; hasLeftCompany?: boolean; approved?: boolean; commissionToPartyFund?: boolean } | null;
  }>;
}) {
  const logs = prod.linkLogs || [];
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
  if (prod.addedBy?.role === "LINKER") return prod.addedBy;
  const firstLinkActor = logs[0]?.updatedBy || logs[0]?.addedBy;
  if (firstLinkActor && firstLinkActor.role !== "PRODUCT_RESEARCHER") return firstLinkActor;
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

interface BulkInputRow {
  rowNum?: number;
  productName?: string;
  siteName?: string;
  saleType?: string;
  qty?: number;
}

interface PersonAgg {
  key: string;
  id: string | null;
  name: string;
  salesCount: number;
  productCount: number;
  amount: number;
  transferredToParty: number;
  status: "ACTIVE" | "LEFT_COMPANY" | "PARTY_FUND" | "UNASSIGNED";
}

function parseSaleTypeInput(rawType?: string): {
  baseType: "FIRST_SALE" | "RESALE";
  explicitRedirect: boolean;
} {
  const t = String(rawType || "").toLowerCase().trim();
  const explicitRedirect = t.includes("redirect");
  const isResale =
    t.includes("resale") ||
    t.includes("re-sale") ||
    t.includes("repeat") ||
    t.includes("2nd") ||
    t === "re";
  return {
    baseType: isResale ? "RESALE" : "FIRST_SALE",
    explicitRedirect,
  };
}

function round2(n: number): number {
  return parseFloat(n.toFixed(2));
}

function upsertPersonAgg(
  map: Map<string, PersonAgg>,
  id: string | null,
  name: string,
  qty: number,
  amount: number,
  transferredToParty: number,
  status: PersonAgg["status"]
) {
  const key = id || `name:${name.toLowerCase()}`;
  const prev = map.get(key);
  if (prev) {
    prev.salesCount += qty;
    prev.productCount += 1;
    prev.amount = round2(prev.amount + amount);
    prev.transferredToParty = round2(prev.transferredToParty + transferredToParty);
    if (prev.status === "ACTIVE" && status !== "ACTIVE") prev.status = status;
  } else {
    map.set(key, {
      key,
      id,
      name,
      salesCount: qty,
      productCount: 1,
      amount: round2(amount),
      transferredToParty: round2(transferredToParty),
      status,
    });
  }
}

/**
 * POST /api/commissions/simulate-bulk
 * Strictly read-only dry-run bulk commission simulator for uploaded Excel/CSV sheets.
 * - `hasLeftCompany`, `commissionToPartyFund`, `approved` come strictly from the database.
 * - `isRedirect` comes strictly from the database (Article.status === "REDIRECTED" or LinkLog.status === "REDIRECTED").
 * - Generates per-Linker, per-Writer, per-Team Lead (with TL total), and Party Fund breakdown reports.
 * - Performs ZERO database writes and NEVER invalidates caches.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!userHasSuperAdmin(session.user)) {
      return NextResponse.json({ error: "Forbidden: Super Admin access required" }, { status: 403 });
    }

    const body = await req.json();
    const rawRows: BulkInputRow[] = Array.isArray(body?.rows) ? body.rows : [];
    if (rawRows.length === 0) {
      return NextResponse.json({ error: "No rows provided" }, { status: 400 });
    }
    if (rawRows.length > 500) {
      return NextResponse.json({ error: "Maximum 500 rows per bulk test run" }, { status: 400 });
    }

    // Strictly read-only batch loads from database
    const [products, settings, firstSoldRows] = await Promise.all([
      prisma.product.findMany({
        select: {
          id: true,
          name: true,
          siteId: true,
          site: {
            select: {
              id: true,
              name: true,
              categories: { select: { id: true, name: true } },
            },
          },
          category: { select: { name: true } },
          addedBy: {
            select: {
              id: true,
              name: true,
              role: true,
              hasLeftCompany: true,
              approved: true,
              commissionToPartyFund: true,
            },
          },
          articles: {
            select: {
              id: true,
              status: true,
              updatedAt: true,
              writerId: true,
              writer: {
                select: {
                  id: true,
                  name: true,
                  role: true,
                  hasLeftCompany: true,
                  approved: true,
                  commissionToPartyFund: true,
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
            orderBy: [{ updatedAt: "desc" }, { addedAt: "desc" }],
            select: {
              status: true,
              addedBy: {
                select: {
                  id: true,
                  name: true,
                  role: true,
                  hasLeftCompany: true,
                  approved: true,
                  commissionToPartyFund: true,
                },
              },
              updatedBy: {
                select: {
                  id: true,
                  name: true,
                  role: true,
                  hasLeftCompany: true,
                  approved: true,
                  commissionToPartyFund: true,
                },
              },
            },
          },
        },
      }),
      prisma.commissionSetting.findMany(),
      prisma.commissionSale.findMany({
        where: { saleType: { in: ["FIRST_SALE", "REDIRECT_FIRST_SALE"] } },
        select: { productId: true },
        distinct: ["productId"],
      }),
    ]);

    const firstSoldSet = new Set(firstSoldRows.map((r) => r.productId));
    const settingsMap = new Map(settings.map((s) => [`${s.category}:${s.saleType}`, s]));

    // Collect TL IDs needed across all products in one batch query
    const tlIdSet = new Set<string>();
    for (const p of products) {
      const pa = pickPrimaryArticle(p.articles);
      for (const id of getWriterTeamLeadIds(pa?.writer)) {
        tlIdSet.add(id);
      }
      const revId = pa?.reviews?.[0]?.reviewedById;
      if (revId) tlIdSet.add(revId);
    }

    const tlUsers =
      tlIdSet.size > 0
        ? await prisma.user.findMany({
          where: { id: { in: Array.from(tlIdSet) } },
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
    const tlMap = new Map(tlUsers.map((u) => [u.id, u]));

    // Index products for fast exact + fuzzy lookup
    const indexed = products.map((p) => ({
      ...p,
      normName: norm(p.name),
      normSite: norm(p.site?.name),
    }));

    const byNameSite = new Map<string, typeof indexed>();
    const byName = new Map<string, typeof indexed>();
    for (const p of indexed) {
      const ns = `${p.normName}||${p.normSite}`;
      const listNs = byNameSite.get(ns) || [];
      listNs.push(p);
      byNameSite.set(ns, listNs);

      const listN = byName.get(p.normName) || [];
      listN.push(p);
      byName.set(p.normName, listN);
    }

    const fuseAll = new Fuse(indexed, {
      keys: [
        { name: "normName", weight: 0.78 },
        { name: "normSite", weight: 0.22 },
      ],
      threshold: 0.36,
      includeScore: true,
    });

    const writerAgg = new Map<string, PersonAgg>();
    const linkerAgg = new Map<string, PersonAgg>();
    const tlAgg = new Map<string, PersonAgg>();

    const partyBreakdown = {
      basePartyTotal: 0,
      fromWriters: 0,
      fromLinkers: 0,
      fromTeamLeads: 0,
      grandPartyTotal: 0,
    };

    const summary = {
      totalRows: rawRows.length,
      matchedRows: 0,
      exactMatches: 0,
      fuzzyMatches: 0,
      unmatchedRows: 0,
      errorRows: 0,
      redirectRows: 0,
      leftCompanyRows: 0,
      totalSalesUnits: 0,
      writerTotal: 0,
      linkerTotal: 0,
      tlTotal: 0,
      seoTotal: 0,
      bonusTotal: 0,
      partyTotal: 0,
      grandTotal: 0,
    };

    const results = rawRows.map((row, idx) => {
      const rowNum = Number(row.rowNum) || idx + 1;
      const inputProduct = String(row.productName || "").trim();
      const inputSite = String(row.siteName || "").trim();
      const qty = Math.max(1, Math.min(500, Math.round(Number(row.qty) || 1)));
      const { baseType, explicitRedirect } = parseSaleTypeInput(row.saleType);

      const baseOut = {
        rowNum,
        inputProduct,
        inputSite,
        inputSaleType: explicitRedirect
          ? baseType === "FIRST_SALE"
            ? "REDIRECT_FIRST_SALE"
            : "REDIRECT_RESALE"
          : baseType,
        qty,
      };

      if (!inputProduct) {
        summary.unmatchedRows += 1;
        return { ...baseOut, status: "NOT_FOUND" as const, matchType: "NONE" as const, error: "Empty product name" };
      }

      const nName = norm(inputProduct);
      const nSite = norm(inputSite);

      let matched: (typeof indexed)[number] | null = null;
      let matchType: "EXACT" | "FUZZY" | "NONE" = "NONE";
      let matchScore = 0;

      if (nSite) {
        const hit = byNameSite.get(`${nName}||${nSite}`);
        if (hit && hit.length > 0) {
          matched = hit[0];
          matchType = "EXACT";
          matchScore = 100;
        }
      }
      if (!matched) {
        const hit = byName.get(nName);
        if (hit && hit.length > 0) {
          matched = nSite ? hit.find((p) => p.normSite.includes(nSite) || nSite.includes(p.normSite)) || hit[0] : hit[0];
          matchType = "EXACT";
          matchScore = nSite && matched.normSite !== nSite ? 92 : 100;
        }
      }
      if (!matched) {
        const query = nSite ? `${nName} ${nSite}` : nName;
        const fuzzyHits = fuseAll.search(query, { limit: 5 });
        const best = nSite
          ? fuzzyHits.find((h) => h.item.normSite.includes(nSite) || nSite.includes(h.item.normSite)) || fuzzyHits[0]
          : fuzzyHits[0];
        if (best && (best.score ?? 1) <= 0.42) {
          matched = best.item;
          matchType = "FUZZY";
          matchScore = Math.max(0, Math.round((1 - (best.score ?? 0)) * 100));
        }
      }

      if (!matched) {
        summary.unmatchedRows += 1;
        return {
          ...baseOut,
          status: "NOT_FOUND" as const,
          matchType: "NONE" as const,
          error: "Product not found in database",
        };
      }

      // Take REDIRECT if explicitly specified in sheet Sale Type OR marked REDIRECTED in DB
      const isRedirectFromDb =
        explicitRedirect ||
        matched.articles.some((a) => a.status === "REDIRECTED") ||
        matched.linkLogs.some((l) => l.status === "REDIRECTED");
      const saleType: CommissionSaleTypeValue = isRedirectFromDb
        ? baseType === "FIRST_SALE"
          ? "REDIRECT_FIRST_SALE"
          : "REDIRECT_RESALE"
        : baseType;

      const primaryArticle = pickPrimaryArticle(matched.articles);
      const linker = resolveEffectiveLinker(matched);

      if (!isRedirectFromDb && (!primaryArticle || !primaryArticle.writerId || !primaryArticle.writer)) {
        summary.errorRows += 1;
        return {
          ...baseOut,
          status: "ERROR" as const,
          matchType,
          matchScore,
          productId: matched.id,
          matchedProduct: matched.name,
          matchedSite: matched.site?.name || "Unknown Site",
          isRedirect: isRedirectFromDb,
          error: "Article not assigned to a writer in DB",
        };
      }

      if (isRedirectFromDb && (!linker || linker.role === "PRODUCT_RESEARCHER")) {
        summary.errorRows += 1;
        return {
          ...baseOut,
          status: "ERROR" as const,
          matchType,
          matchScore,
          productId: matched.id,
          matchedProduct: matched.name,
          matchedSite: matched.site?.name || "Unknown Site",
          isRedirect: isRedirectFromDb,
          error: "Redirected product has no assigned linker in DB",
        };
      }

      const { categoryKey: catKey, enforcedBySite } = resolveSiteProductCategory(
        matched.category?.name,
        matched.site?.categories
      );

      const setting = settingsMap.get(`${catKey}:${baseType}`);
      const fallbackTier = DEFAULT_COMMISSION_TIERS.find(
        (t) => t.category === catKey && t.saleType === baseType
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
      const effectiveLinkerRate = isRedirectFromDb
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
      const unitAmount = isRedirectFromDb
        ? parseFloat((standardTotal + redirectBonus).toFixed(2))
        : standardTotal;

      // Take LEFT COMPANY & PARTY FUND routing strictly from the database User rows
      const writer = primaryArticle?.writer;
      const isWriterLeft = Boolean(writer?.hasLeftCompany || !writer?.approved);
      const isWriterPartyFlag = Boolean(writer?.commissionToPartyFund);
      const isWriterToParty = isWriterLeft || isWriterPartyFlag;
      const writerTransferredToParty = isWriterToParty ? baseWriterAmount : 0;
      const writerAmount = isWriterToParty ? 0 : baseWriterAmount;
      const writerStatus: PersonAgg["status"] = !writer
        ? "UNASSIGNED"
        : isWriterLeft
          ? "LEFT_COMPANY"
          : isWriterPartyFlag
            ? "PARTY_FUND"
            : "ACTIVE";

      let linkerTransferred = 0;
      let linkerAmount = effectiveLinkerRate;
      const isLinkerLeft = Boolean(linker?.hasLeftCompany || (linker && !linker.approved));
      const isLinkerPartyFlag = Boolean(linker?.commissionToPartyFund);
      if (!linker || linker.role === "PRODUCT_RESEARCHER" || isLinkerLeft || isLinkerPartyFlag) {
        linkerTransferred = effectiveLinkerRate;
        linkerAmount = 0;
      }
      const linkerStatus: PersonAgg["status"] =
        !linker || linker.role === "PRODUCT_RESEARCHER"
          ? "UNASSIGNED"
          : isLinkerLeft
            ? "LEFT_COMPANY"
            : isLinkerPartyFlag
              ? "PARTY_FUND"
              : "ACTIVE";

      let teamLeadId: string | null = null;
      let teamLeadName: string | null = null;
      let tlTransferred = 0;
      let tlAmount = baseTlAmount;
      let tlStatus: PersonAgg["status"] = "UNASSIGNED";

      const writerTlIds = getWriterTeamLeadIds(writer);
      const approvingReviewerId = primaryArticle?.reviews?.[0]?.reviewedById;
      const tl = resolveTeamLeadForSite({
        siteId: matched.siteId,
        writerTlIds,
        tlUsersById: tlMap,
        approvingReviewerId,
      });

      if (tl) {
        teamLeadId = tl.id;
        teamLeadName = tl.name;
        const isTlLeft = Boolean(tl.hasLeftCompany || !tl.approved);
        const isTlPartyFlag = Boolean(tl.commissionToPartyFund);
        if (isTlLeft || isTlPartyFlag) {
          tlTransferred = tlAmount;
          tlAmount = 0;
          tlStatus = isTlLeft ? "LEFT_COMPANY" : "PARTY_FUND";
        } else {
          tlStatus = "ACTIVE";
        }
      } else if (writer && (writer.role === "TEAM_LEAD" || isUserTeamLeadForSite(writer, matched.siteId))) {
        teamLeadId = writer.id;
        teamLeadName = writer.name;
        const isTlLeft = Boolean(writer.hasLeftCompany || !writer.approved);
        const isTlPartyFlag = Boolean(writer.commissionToPartyFund);
        if (isTlLeft || isTlPartyFlag) {
          tlTransferred = tlAmount;
          tlAmount = 0;
          tlStatus = isTlLeft ? "LEFT_COMPANY" : "PARTY_FUND";
        } else {
          tlStatus = "ACTIVE";
        }
      } else {
        // No TL linked - route TL share to Party Fund? Keep consistent with main POST route (stays unassigned amount)
        tlStatus = "UNASSIGNED";
      }

      const partyAmount =
        basePartyAmount + writerTransferredToParty + linkerTransferred + tlTransferred;

      const hasAnyPayableRole =
        (Boolean(writer?.id) && writerAmount > 0) ||
        (Boolean(linker && linker.role !== "PRODUCT_RESEARCHER") && linkerAmount > 0) ||
        (Boolean(teamLeadId) && tlAmount > 0);
      const paymentStatus = !hasAnyPayableRole && partyAmount > 0 ? "PAID" : "PENDING";

      const lineWriter = round2(writerAmount * qty);
      const lineWriterTrans = round2(writerTransferredToParty * qty);
      const lineLinker = round2(linkerAmount * qty);
      const lineLinkerTrans = round2(linkerTransferred * qty);
      const lineTl = round2(tlAmount * qty);
      const lineTlTrans = round2(tlTransferred * qty);
      const lineSeo = round2(seoAmount * qty);
      const lineBonus = round2(bonusAmount * qty);
      const lineBaseParty = round2(basePartyAmount * qty);
      const lineParty = round2(partyAmount * qty);
      const lineTotal = round2(unitAmount * qty);

      // Update per-person role reports
      upsertPersonAgg(
        writerAgg,
        writer?.id || null,
        writer?.name || (isWriterLeft ? "Departed Writer" : "Unassigned"),
        qty,
        lineWriter,
        lineWriterTrans,
        writerStatus
      );
      upsertPersonAgg(
        linkerAgg,
        linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.id : null,
        linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.name : "Unassigned",
        qty,
        lineLinker,
        lineLinkerTrans,
        linkerStatus
      );
      upsertPersonAgg(
        tlAgg,
        teamLeadId,
        teamLeadName || "Unassigned TL",
        qty,
        lineTl,
        lineTlTrans,
        tlStatus
      );

      partyBreakdown.basePartyTotal = round2(partyBreakdown.basePartyTotal + lineBaseParty);
      partyBreakdown.fromWriters = round2(partyBreakdown.fromWriters + lineWriterTrans);
      partyBreakdown.fromLinkers = round2(partyBreakdown.fromLinkers + lineLinkerTrans);
      partyBreakdown.fromTeamLeads = round2(partyBreakdown.fromTeamLeads + lineTlTrans);
      partyBreakdown.grandPartyTotal = round2(partyBreakdown.grandPartyTotal + lineParty);

      summary.matchedRows += 1;
      if (matchType === "EXACT") summary.exactMatches += 1;
      if (matchType === "FUZZY") summary.fuzzyMatches += 1;
      if (isRedirectFromDb) summary.redirectRows += 1;
      if (isWriterLeft || isLinkerLeft || tlStatus === "LEFT_COMPANY") summary.leftCompanyRows += 1;
      summary.totalSalesUnits += qty;
      summary.writerTotal = round2(summary.writerTotal + lineWriter);
      summary.linkerTotal = round2(summary.linkerTotal + lineLinker);
      summary.tlTotal = round2(summary.tlTotal + lineTl);
      summary.seoTotal = round2(summary.seoTotal + lineSeo);
      summary.bonusTotal = round2(summary.bonusTotal + lineBonus);
      summary.partyTotal = round2(summary.partyTotal + lineParty);
      summary.grandTotal = round2(summary.grandTotal + lineTotal);

      return {
        ...baseOut,
        status: "MATCHED" as const,
        matchType,
        matchScore,
        productId: matched.id,
        matchedProduct: matched.name,
        matchedSite: matched.site?.name || "Unknown Site",
        productCategory: matched.category?.name || "Uncategorized",
        categoryKey: catKey,
        enforcedBySite,
        alreadyHasFirstSale: firstSoldSet.has(matched.id),
        saleType,
        isRedirect: isRedirectFromDb,
        redirectSource: isRedirectFromDb ? "DB" : "NONE",
        writerName: writer?.name || (isWriterLeft ? "Departed Writer" : "Unassigned"),
        writerStatus,
        linkerName: linker && linker.role !== "PRODUCT_RESEARCHER" ? linker.name : "Unassigned",
        linkerStatus,
        teamLeadName: teamLeadName || "Unassigned",
        tlStatus,
        unitAmount,
        writerAmount: lineWriter,
        writerTransferred: lineWriterTrans,
        linkerAmount: lineLinker,
        linkerTransferred: lineLinkerTrans,
        tlAmount: lineTl,
        tlTransferred: lineTlTrans,
        seoAmount: lineSeo,
        bonusAmount: lineBonus,
        partyAmount: lineParty,
        lineTotal,
        paymentStatus,
      };
    });

    const sortByAmt = (a: PersonAgg, b: PersonAgg) => b.amount - a.amount || b.salesCount - a.salesCount;
    const reports = {
      byTeamLead: Array.from(tlAgg.values()).sort(sortByAmt),
      byWriter: Array.from(writerAgg.values()).sort(sortByAmt),
      byLinker: Array.from(linkerAgg.values()).sort(sortByAmt),
      partyFund: partyBreakdown,
    };

    return NextResponse.json({
      dryRun: true,
      savedToDatabase: false,
      summary,
      reports,
      results,
    });
  } catch (err) {
    console.error("[POST /api/commissions/simulate-bulk]", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Bulk simulation failed" },
      { status: 500 }
    );
  }
}
