/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { cached } from "@/lib/redis";

const NPT_OFFSET = "+05:45";

function buildLast6MonthBuckets(): Array<{ key: string; label: string }> {
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const now = new Date();
  const buckets: Array<{ key: string; label: string }> = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    buckets.push({ key, label: monthNames[d.getMonth()] });
  }
  return buckets;
}

function getMonthKeyNpt(dateInput: Date | string): string {
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  const npt = new Date(d.getTime() + 345 * 60 * 1000);
  return `${npt.getUTCFullYear()}-${String(npt.getUTCMonth() + 1).padStart(2, "0")}`;
}

export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const callerId = String(session.user.id);
    const callerRole = (session.user.role || "WRITER").toUpperCase();
    const rawRoles: string[] = (session.user as any)?.roles || [];
    const allowedCallerRoles = Array.from(
      new Set([...rawRoles, callerRole].filter(Boolean).map((r) => r.toUpperCase()))
    );

    // ─────────────────────────────────────────────────────────────────────────
    // 1. PERMISSION CONSTRAINT:
    // TEAM_LEAD, WRITER, LINKER, PRODUCT_RESEARCHER can STRICTLY ONLY view their OWN report.
    // Only SUPER_ADMIN and ADMIN can specify a ?userId query param.
    // ─────────────────────────────────────────────────────────────────────────
    let targetUserId = callerId;
    const requestedUserId = req.nextUrl.searchParams.get("userId");

    if ((callerRole === "SUPER_ADMIN" || callerRole === "ADMIN") && requestedUserId) {
      targetUserId = String(requestedUserId);
    }

    const targetUser = await prisma.user.findUnique({
      where: { id: targetUserId },
      select: { id: true, name: true, email: true, role: true },
    });

    if (!targetUser) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const requestedRole = (
      req.nextUrl.searchParams.get("role") ||
      req.nextUrl.searchParams.get("viewRole") ||
      req.cookies.get("active_workspace_role")?.value ||
      ""
    ).toUpperCase();

    // If inspecting own report and user switched active workspace role, respect that valid role.
    // If Admin/Super Admin is inspecting someone else, use that target user's role.
    const effectiveRole =
      targetUserId === callerId && requestedRole && allowedCallerRoles.includes(requestedRole)
        ? requestedRole
        : (targetUser.role || callerRole).toUpperCase();

    // ─────────────────────────────────────────────────────────────────────────
    // 2. DATE FILTERING (FOR REPORT GENERATION IN NPT)
    // ─────────────────────────────────────────────────────────────────────────
    const startDateParam = req.nextUrl.searchParams.get("startDate");
    const endDateParam = req.nextUrl.searchParams.get("endDate");

    const reportCacheKey = `reports:v2:${targetUserId}:${effectiveRole}:${startDateParam || "all"}:${endDateParam || "all"}`;
    const reportPayload = await cached(reportCacheKey, 45, async () => {
      let dateStart: Date | undefined = undefined;
      let dateEnd: Date | undefined = undefined;

      const now = new Date();
      if (startDateParam) {
        dateStart = new Date(
          startDateParam.includes("T") ? startDateParam : `${startDateParam}T00:00:00.000${NPT_OFFSET}`
        );
        if (dateStart > now) dateStart = now;
      }
      if (endDateParam) {
        dateEnd = new Date(
          endDateParam.includes("T") ? endDateParam : `${endDateParam}T23:59:59.999${NPT_OFFSET}`
        );
        if (dateEnd > now) dateEnd = now;
      }

      const rangeClause =
        dateStart || dateEnd
          ? {
              ...(dateStart ? { gte: dateStart } : {}),
              ...(dateEnd ? { lte: dateEnd } : {}),
            }
          : undefined;

      const getDateFilter = (field: string) => (rangeClause ? { [field]: rangeClause } : {});

      const monthBuckets = buildLast6MonthBuckets();
      type StatusDistributionItem = { name: string; value: number; color: string; isPlaceholder?: boolean };

      const shouldFetchWriter = effectiveRole === "WRITER" || effectiveRole === "ADMIN" || effectiveRole === "SUPER_ADMIN";
      const shouldFetchTeamLead = effectiveRole === "TEAM_LEAD" || effectiveRole === "ADMIN" || effectiveRole === "SUPER_ADMIN";
      const shouldFetchLinker = effectiveRole === "LINKER" || effectiveRole === "ADMIN" || effectiveRole === "SUPER_ADMIN";
      const shouldFetchResearcher = effectiveRole === "PRODUCT_RESEARCHER";

      // ───────────────────────────────────────────────────────────────────────
      // 3A. WRITER WORK: New Articles, Updates, Redos Fixed
      // ───────────────────────────────────────────────────────────────────────
      let newArticlesList: any[] = [];
      let updatesList: any[] = [];
      let fixesList: any[] = [];
      let writerMonthlyTrend: Array<{ month: string; articles: number }> = monthBuckets.map((b) => ({
        month: b.label,
        articles: 0,
      }));
      let writerStatusDistribution: StatusDistributionItem[] = [];

      if (shouldFetchWriter) {
        const writerArticleDateWhere = rangeClause
          ? {
              OR: [
                { completedAt: rangeClause },
                { AND: [{ completedAt: null }, { startedAt: rangeClause }] },
                { AND: [{ completedAt: null, startedAt: null }, { updatedAt: rangeClause }] },
              ],
            }
          : {};

        const [userArticles, userArticleHistories] = await Promise.all([
          prisma.article.findMany({
            where: {
              writerId: targetUserId,
              status: { in: ["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO"] },
              ...writerArticleDateWhere,
            },
            include: {
              product: {
                include: { site: { select: { id: true, name: true, url: true } } },
              },
            },
            orderBy: { updatedAt: "desc" },
          }),
          prisma.articleHistory.findMany({
            where: {
              updatedById: targetUserId,
              ...getDateFilter("updatedAt"),
            },
            include: {
              article: {
                include: {
                  product: {
                    include: { site: { select: { id: true, name: true, url: true } } },
                  },
                },
              },
            },
            orderBy: { updatedAt: "desc" },
          }),
        ]);

        userArticleHistories.forEach((h) => {
          const notesLower = (h.notes || "").toLowerCase();
          const isPauseApprovalReq = notesLower.includes("special approval");
          if (isPauseApprovalReq || !h.article) return;

          const isRedoFix =
            h.oldStatus === "REDO" && (h.newStatus === "COMPLETED" || notesLower.includes("redo") || notesLower.includes("fix"));

          if (isRedoFix) {
            fixesList.push({
              id: `fix-${h.id}`,
              articleId: h.article.id,
              productName: h.article.product?.name || "Untitled Product",
              siteName: h.article.product?.site?.name || "Unassigned Site",
              articleLink: h.newLink || h.article.articleLink || null,
              date: h.updatedAt,
              notes: h.notes || "Addressed redo feedback and resubmitted article",
              writingTimeMin: h.article.writingTimeMin,
              status: h.newStatus || h.article.status,
            });
            return;
          }

          const isInitialClaimOrSubmit =
            (h.oldStatus === "PENDING" && h.newStatus === "IN_PROGRESS") ||
            (h.oldStatus === "IN_PROGRESS" && h.newStatus === "COMPLETED" && !h.oldLink);

          const isLinkOrContentUpdate =
            !isInitialClaimOrSubmit &&
            ((Boolean(h.oldLink || h.newLink) && (h.oldLink || "") !== (h.newLink || "")) ||
              notesLower.includes("article link updated") ||
              notesLower.includes("update"));

          if (isLinkOrContentUpdate) {
            updatesList.push({
              id: `update-${h.id}`,
              articleId: h.article.id,
              productName: h.article.product?.name || "Untitled Product",
              siteName: h.article.product?.site?.name || "Unassigned Site",
              articleLink: h.newLink || h.article.articleLink || null,
              oldLink: h.oldLink,
              date: h.updatedAt,
              notes: h.notes || "Updated article link/content",
              status: h.newStatus || h.article.status,
            });
          }
        });

        newArticlesList = userArticles.map((art) => ({
          id: `article-${art.id}`,
          articleId: art.id,
          productName: art.product?.name || "Untitled Product",
          siteName: art.product?.site?.name || "Unassigned Site",
          articleLink: art.articleLink || null,
          date: art.completedAt || art.startedAt || art.updatedAt,
          writingTimeMin: art.writingTimeMin,
          status: art.status,
        }));

        const trendCounts = new Map<string, number>(monthBuckets.map((b) => [b.key, 0]));
        userArticles.forEach((a) => {
          const k = getMonthKeyNpt(a.completedAt || a.startedAt || a.updatedAt);
          if (trendCounts.has(k)) {
            trendCounts.set(k, (trendCounts.get(k) || 0) + 1);
          }
        });
        writerMonthlyTrend = monthBuckets.map((b) => ({
          month: b.label,
          articles: trendCounts.get(b.key) || 0,
        }));

        const completedArticlesCount = newArticlesList.filter(
          (a) => a.status === "COMPLETED" || a.status === "APPROVED"
        ).length;
        writerStatusDistribution = [
          { name: "New Articles", value: newArticlesList.length, color: "#6366f1" },
          { name: "Articles Updated", value: updatesList.length, color: "#0284c7" },
          { name: "Redos Fixed", value: fixesList.length, color: "#d97706" },
          { name: "Verified Completed", value: completedArticlesCount, color: "#10b981" },
        ].filter((s) => s.value > 0);
        if (writerStatusDistribution.length === 0) {
          writerStatusDistribution.push({ name: "No Articles", value: 0, color: "#e2e8f0", isPlaceholder: true });
        }
      }

      // ───────────────────────────────────────────────────────────────────────
      // 3B. TEAM LEAD WORK: Check Article (Reviews, Approvals, Redos, Special Approvals)
      // ───────────────────────────────────────────────────────────────────────
      let reviewedArticlesList: any[] = [];
      let specialApprovalsList: any[] = [];
      let tlMonthlyTrend: Array<{ month: string; articles: number }> = monthBuckets.map((b) => ({
        month: b.label,
        articles: 0,
      }));
      let tlStatusDistribution: StatusDistributionItem[] = [];
      let tlApproved = 0;
      let tlRedo = 0;

      if (shouldFetchTeamLead) {
        const [teamLeadReviews, teamLeadSpecialApprovals] = await Promise.all([
          prisma.articleReview.findMany({
            where: {
              reviewedById: targetUserId,
              ...getDateFilter("reviewedAt"),
            },
            include: {
              article: {
                include: {
                  product: {
                    include: { site: { select: { id: true, name: true } } },
                  },
                  writer: { select: { id: true, name: true, email: true } },
                },
              },
            },
            orderBy: { reviewedAt: "desc" },
          }),
          prisma.specialApproval.findMany({
            where: {
              approvedById: targetUserId,
              ...getDateFilter("approvedAt"),
            },
            include: {
              article: {
                include: {
                  product: {
                    include: { site: { select: { id: true, name: true } } },
                  },
                },
              },
            },
            orderBy: { approvedAt: "desc" },
          }),
        ]);

        reviewedArticlesList = teamLeadReviews.map((r) => ({
          id: `review-${r.id}`,
          reviewId: r.id,
          articleId: r.article.id,
          productName: r.article.product?.name || "Untitled Product",
          siteName: r.article.product?.site?.name || "Unassigned Site",
          writerName: r.article.writer?.name || "Writer",
          articleLink: r.article.articleLink || null,
          approved: r.approved,
          verdict: r.approved ? "Approved" : "Redo Requested",
          suggestion: r.suggestion || "No remarks",
          reviewedAt: r.reviewedAt,
        }));

        specialApprovalsList = teamLeadSpecialApprovals.map((sa) => ({
          id: sa.id,
          articleId: sa.articleId,
          productName: sa.productName,
          siteName: sa.article?.product?.site?.name || "Unassigned Site",
          writerName: sa.writerName,
          reason: sa.reason,
          status: sa.article?.status || "",
          approvedAt: sa.approvedAt,
        }));

        const tlTrendCounts = new Map<string, number>(monthBuckets.map((b) => [b.key, 0]));
        teamLeadReviews.forEach((r) => {
          const k = getMonthKeyNpt(r.reviewedAt);
          if (tlTrendCounts.has(k)) {
            tlTrendCounts.set(k, (tlTrendCounts.get(k) || 0) + 1);
          }
        });
        tlMonthlyTrend = monthBuckets.map((b) => ({
          month: b.label,
          articles: tlTrendCounts.get(b.key) || 0,
        }));

        tlApproved = reviewedArticlesList.filter((r) => r.approved).length;
        tlRedo = reviewedArticlesList.filter((r) => !r.approved).length;

        tlStatusDistribution = [
          { name: "Approved", value: tlApproved, color: "#10b981" },
          { name: "Redo Requested", value: tlRedo, color: "#ef4444" },
          { name: "Special Approvals", value: specialApprovalsList.length, color: "#f59e0b" },
        ].filter((s) => s.value > 0);
        if (tlStatusDistribution.length === 0) {
          tlStatusDistribution.push({ name: "No Checks", value: 0, color: "#e2e8f0", isPlaceholder: true });
        }
      }

      // ───────────────────────────────────────────────────────────────────────
      // 3C. LINKER WORK: ONLY Add Link, Update Link, Redirect Product
      // ───────────────────────────────────────────────────────────────────────
      let linksAddedList: any[] = [];
      let linksUpdatedList: any[] = [];
      let redirectedProductsList: any[] = [];
      let linkerMonthlyTrend: Array<{ month: string; articles: number }> = monthBuckets.map((b) => ({
        month: b.label,
        articles: 0,
      }));
      let linkerStatusDistribution: StatusDistributionItem[] = [];

      if (shouldFetchLinker) {
        const [linkerLinks, linkerHistories, redirectedLinkLogs, redirectedArticleHistories] = await Promise.all([
          prisma.linkLog.findMany({
            where: {
              addedById: targetUserId,
              status: { not: "REDIRECTED" },
              ...getDateFilter("addedAt"),
            },
            include: {
              product: {
                include: { site: { select: { id: true, name: true } } },
              },
              geos: true,
            },
            orderBy: { addedAt: "desc" },
          }),
          prisma.linkHistory.findMany({
            where: {
              updatedById: targetUserId,
              ...getDateFilter("updatedAt"),
            },
            include: {
              linkLog: {
                include: {
                  product: {
                    include: { site: { select: { id: true, name: true } } },
                  },
                },
              },
            },
            orderBy: { updatedAt: "desc" },
          }),
          prisma.linkLog.findMany({
            where: {
              status: "REDIRECTED",
              OR: [{ addedById: targetUserId }, { updatedById: targetUserId }],
              ...getDateFilter("updatedAt"),
            },
            include: {
              product: {
                include: { site: { select: { id: true, name: true } } },
              },
              geos: true,
            },
            orderBy: { updatedAt: "desc" },
          }),
          prisma.articleHistory.findMany({
            where: {
              updatedById: targetUserId,
              newStatus: "REDIRECTED",
              ...getDateFilter("updatedAt"),
            },
            include: {
              article: {
                include: {
                  product: {
                    include: { site: { select: { id: true, name: true } } },
                  },
                },
              },
            },
            orderBy: { updatedAt: "desc" },
          }),
        ]);

        linksAddedList = linkerLinks.map((l) => ({
          id: `link-${l.id}`,
          linkId: l.id,
          productId: l.productId,
          productName: l.product?.name || "Untitled Product",
          siteName: l.product?.site?.name || "Unassigned Site",
          affiliateName: l.affiliateName,
          affiliateLink: l.affiliateLink,
          bridgePageLink: l.bridgePageLink,
          buyLink: l.buyLink,
          status: l.status,
          geos: l.geos.map((g) => g.geo),
          addedAt: l.addedAt,
        }));

        const redirectDedupe = new Map<string, any>();

        for (const h of linkerHistories) {
          const isNoChange =
            h.oldBridgeLink === h.newBridgeLink &&
            h.oldBuyLink === h.newBuyLink &&
            h.oldAffiliateLink === h.newAffiliateLink &&
            h.oldStatus === h.newStatus &&
            (h.oldRemarks || "").trim() === (h.newRemarks || "").trim();
          if (isNoChange) continue;

          if (h.newStatus === "REDIRECTED") {
            const pKey = h.linkLog?.productId ? `prod-${h.linkLog.productId}` : `link-${h.linkLogId}`;
            if (!redirectDedupe.has(pKey)) {
              redirectDedupe.set(pKey, {
                id: `redir-hist-${h.id}`,
                linkId: h.linkLogId,
                productId: h.linkLog?.productId,
                productName: h.linkLog?.product?.name || "Untitled Product",
                siteName: h.linkLog?.product?.site?.name || "Unassigned Site",
                affiliateName: h.linkLog?.affiliateName || "",
                bridgePageLink: h.newBridgeLink || h.linkLog?.bridgePageLink || null,
                affiliateLink: h.newAffiliateLink || h.linkLog?.affiliateLink || null,
                oldStatus: h.oldStatus,
                notes: h.newRemarks || (h.oldStatus ? `Status changed ${h.oldStatus} → REDIRECTED` : "Product link redirected"),
                redirectedAt: h.updatedAt,
              });
            }
            continue;
          }

          // Skip initial creation snapshot entries where all old values are empty
          const isInitialCreateSnapshot =
            !h.oldStatus && !h.oldBridgeLink && !h.oldBuyLink && !h.oldAffiliateLink && !h.oldRemarks;
          if (isInitialCreateSnapshot) continue;

          const changeParts: string[] = [];
          if (h.oldStatus && h.newStatus && h.oldStatus !== h.newStatus) {
            changeParts.push(`Status: ${h.oldStatus} → ${h.newStatus}`);
          }
          if (h.oldAffiliateLink !== h.newAffiliateLink) changeParts.push("Affiliate link updated");
          if (h.oldBridgeLink !== h.newBridgeLink) changeParts.push("Bridge link updated");
          if (h.oldBuyLink !== h.newBuyLink) changeParts.push("Buy link updated");
          const remarkNote = h.newRemarks && h.newRemarks !== h.oldRemarks ? h.newRemarks : "";
          const summaryNote = [changeParts.join(" · "), remarkNote].filter(Boolean).join(" — ") || "Updated link configuration";

          linksUpdatedList.push({
            id: `linkhist-${h.id}`,
            linkId: h.linkLogId,
            productId: h.linkLog?.productId,
            productName: h.linkLog?.product?.name || "Untitled Product",
            siteName: h.linkLog?.product?.site?.name || "Unassigned Site",
            affiliateName: h.linkLog?.affiliateName || "",
            oldStatus: h.oldStatus,
            newStatus: h.newStatus,
            oldBridgeLink: h.oldBridgeLink,
            newBridgeLink: h.newBridgeLink,
            newAffiliateLink: h.newAffiliateLink,
            newBuyLink: h.newBuyLink,
            notes: summaryNote,
            updatedAt: h.updatedAt,
          });
        }

        for (const rl of redirectedLinkLogs) {
          const pKey = rl.productId ? `prod-${rl.productId}` : `link-${rl.id}`;
          if (!redirectDedupe.has(pKey)) {
            redirectDedupe.set(pKey, {
              id: `redir-link-${rl.id}`,
              linkId: rl.id,
              productId: rl.productId,
              productName: rl.product?.name || "Untitled Product",
              siteName: rl.product?.site?.name || "Unassigned Site",
              affiliateName: rl.affiliateName || "",
              bridgePageLink: rl.bridgePageLink || null,
              affiliateLink: rl.affiliateLink || null,
              oldStatus: null,
              notes: rl.linkerRemarks || "Link marked as REDIRECTED",
              redirectedAt: rl.updatedAt || rl.addedAt,
            });
          }
        }

        for (const ah of redirectedArticleHistories) {
          const pKey = ah.article?.productId ? `prod-${ah.article.productId}` : `art-${ah.articleId}`;
          if (!redirectDedupe.has(pKey)) {
            redirectDedupe.set(pKey, {
              id: `redir-art-${ah.id}`,
              productId: ah.article?.productId,
              productName: ah.article?.product?.name || "Untitled Product",
              siteName: ah.article?.product?.site?.name || "Unassigned Site",
              affiliateName: "",
              bridgePageLink: null,
              affiliateLink: null,
              oldStatus: ah.oldStatus,
              notes: ah.notes || "Product redirected",
              redirectedAt: ah.updatedAt,
            });
          }
        }

        redirectedProductsList = Array.from(redirectDedupe.values()).sort(
          (a, b) => new Date(b.redirectedAt).getTime() - new Date(a.redirectedAt).getTime()
        );

        const linkerTrendCounts = new Map<string, number>(monthBuckets.map((b) => [b.key, 0]));
        linkerLinks.forEach((l) => {
          const k = getMonthKeyNpt(l.addedAt);
          if (linkerTrendCounts.has(k)) {
            linkerTrendCounts.set(k, (linkerTrendCounts.get(k) || 0) + 1);
          }
        });
        linksUpdatedList.forEach((u) => {
          const k = getMonthKeyNpt(u.updatedAt);
          if (linkerTrendCounts.has(k)) {
            linkerTrendCounts.set(k, (linkerTrendCounts.get(k) || 0) + 1);
          }
        });
        redirectedProductsList.forEach((r) => {
          const k = getMonthKeyNpt(r.redirectedAt);
          if (linkerTrendCounts.has(k)) {
            linkerTrendCounts.set(k, (linkerTrendCounts.get(k) || 0) + 1);
          }
        });
        linkerMonthlyTrend = monthBuckets.map((b) => ({
          month: b.label,
          articles: linkerTrendCounts.get(b.key) || 0,
        }));

        linkerStatusDistribution = [
          { name: "Links Added", value: linksAddedList.length, color: "#6366f1" },
          { name: "Links Updated", value: linksUpdatedList.length, color: "#0284c7" },
          { name: "Redirected Products", value: redirectedProductsList.length, color: "#f59e0b" },
        ].filter((s) => s.value > 0);
        if (linkerStatusDistribution.length === 0) {
          linkerStatusDistribution.push({ name: "No Link Activity", value: 0, color: "#e2e8f0", isPlaceholder: true });
        }
      }

      // ───────────────────────────────────────────────────────────────────────
      // 3D. PRODUCT RESEARCHER WORK
      // ───────────────────────────────────────────────────────────────────────
      let researcherProductsList: any[] = [];
      let researcherMonthlyTrend: Array<{ month: string; articles: number }> = monthBuckets.map((b) => ({
        month: b.label,
        articles: 0,
      }));
      let researcherStatusDistribution: StatusDistributionItem[] = [];

      if (shouldFetchResearcher) {
        const productsAdded = await prisma.product.findMany({
          where: {
            addedById: targetUserId,
            ...getDateFilter("addedAt"),
          },
          include: {
            site: { select: { id: true, name: true } },
            category: { select: { id: true, name: true } },
          },
          orderBy: { addedAt: "desc" },
        });

        researcherProductsList = productsAdded.map((p) => ({
          id: `prod-${p.id}`,
          productId: p.id,
          name: p.name,
          siteName: p.site?.name || "Unassigned Site",
          categoryName: p.category?.name || "Uncategorized",
          trendLevel: p.trendLevel,
          createdAt: p.addedAt,
        }));

        const resTrendCounts = new Map<string, number>(monthBuckets.map((b) => [b.key, 0]));
        productsAdded.forEach((p) => {
          const k = getMonthKeyNpt(p.addedAt);
          if (resTrendCounts.has(k)) {
            resTrendCounts.set(k, (resTrendCounts.get(k) || 0) + 1);
          }
        });
        researcherMonthlyTrend = monthBuckets.map((b) => ({
          month: b.label,
          articles: resTrendCounts.get(b.key) || 0,
        }));

        const highCount = productsAdded.filter((p) => p.trendLevel === "HIGH").length;
        const otherCount = productsAdded.length - highCount;
        researcherStatusDistribution = [
          { name: "High Trend", value: highCount, color: "#10b981" },
          { name: "Standard / Other", value: otherCount, color: "#6366f1" },
        ].filter((s) => s.value > 0);
        if (researcherStatusDistribution.length === 0) {
          researcherStatusDistribution.push({ name: "No Products", value: 0, color: "#e2e8f0", isPlaceholder: true });
        }
      }

      // If caller is Admin/Super Admin, retrieve list of users so they can inspect any member's work report
      let selectableUsers: any[] = [];
      if (callerRole === "SUPER_ADMIN" || callerRole === "ADMIN") {
        selectableUsers = await prisma.user.findMany({
          select: { id: true, name: true, email: true, role: true },
          orderBy: { name: "asc" },
        });
      }

      return {
        caller: {
          id: callerId,
          role: callerRole,
          name: session.user.name,
        },
        targetUser: {
          id: targetUser.id,
          name: targetUser.name,
          email: targetUser.email,
          role: effectiveRole,
          primaryRole: targetUser.role,
        },
        dateRange: {
          startDate: startDateParam || null,
          endDate: endDateParam || null,
        },
        selectableUsers,

        // Specific report sections formatted strictly for the active role
        reportData: {
          writer: {
            newArticles: newArticlesList,
            updates: updatesList,
            fixes: fixesList,
            monthlyTrend: writerMonthlyTrend,
            statusDistribution: writerStatusDistribution,
            metrics: {
              totalNew: newArticlesList.length,
              totalUpdates: updatesList.length,
              totalFixes: fixesList.length,
              completedArticles: newArticlesList.filter((a) => a.status === "COMPLETED" || a.status === "APPROVED").length,
            },
          },
          teamLead: {
            reviews: reviewedArticlesList,
            specialApprovals: specialApprovalsList,
            monthlyTrend: tlMonthlyTrend,
            statusDistribution: tlStatusDistribution,
            metrics: {
              totalReviews: reviewedArticlesList.length,
              approvedReviews: tlApproved,
              redoReviews: tlRedo,
              totalSpecialApprovals: specialApprovalsList.length,
            },
          },
          linker: {
            linksAdded: linksAddedList,
            linksUpdated: linksUpdatedList,
            redirectedProducts: redirectedProductsList,
            monthlyTrend: linkerMonthlyTrend,
            statusDistribution: linkerStatusDistribution,
            metrics: {
              totalLinksAdded: linksAddedList.length,
              totalLinksUpdated: linksUpdatedList.length,
              totalRedirected: redirectedProductsList.length,
              acceptedLinks: linksAddedList.filter((l) => l.status === "ACCEPTED").length,
            },
          },
          researcher: {
            productsAdded: researcherProductsList,
            monthlyTrend: researcherMonthlyTrend,
            statusDistribution: researcherStatusDistribution,
            metrics: {
              totalProductsAdded: researcherProductsList.length,
              highTrendCount: researcherProductsList.filter((p) => p.trendLevel === "HIGH").length,
            },
          },
        },
      };
    });

    return NextResponse.json(reportPayload);
  } catch (err: any) {
    console.error("[GET /api/reports]", err);
    return NextResponse.json({ error: err.message || "Internal server error" }, { status: 500 });
  }
}
