import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { broadcastRealtimeEvent, sendRealtimeNotification } from "@/lib/notifier";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { canUserReviewOnSite, canUserWriteOnSite } from "@/lib/permissions";
import { consolidateLinkLogs } from "@/lib/utils";
import { delByPattern } from "@/lib/redis";
import { syncArticleToEs } from "@/lib/elasticsearch";
import { getWriterTeamLeadIds, isWriterAssignedToTlFilter } from "@/lib/team-lead-helpers";
import { normalizeArticleStatus } from "@/lib/article-status";
import { clampArticlesPerProduct, parseSiteCountries } from "@/lib/geo-constants";

async function notifyWriterTeamLeads(
  writerId: string,
  excludeUserId: string,
  fallbackWriterName: string,
  buildMessage: (writerName: string) => string
) {
  const writerUser = await prisma.user.findUnique({
    where: { id: writerId },
    select: {
      name: true,
      teamLeadId: true,
      writerTeamLeads: { select: { teamLeadId: true } },
    },
  });
  const writerName = writerUser?.name || fallbackWriterName;
  const assignedTlIds = getWriterTeamLeadIds(writerUser);
  const recipientIds =
    assignedTlIds.length > 0
      ? assignedTlIds
      : (
          await prisma.user.findMany({
            where: { role: "TEAM_LEAD" },
            select: { id: true },
          })
        ).map((tl) => tl.id);

  const message = buildMessage(writerName);
  for (const tlId of recipientIds) {
    if (tlId !== excludeUserId) {
      const notif = await prisma.notification.create({
        data: {
          recipientId: tlId,
          senderId: writerId,
          type: "ARTICLE_SUGGESTION",
          message,
        },
      });
      await sendRealtimeNotification(tlId, notif);
    }
  }
}

// GET /api/articles/[slug]
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug: rawSlug } = await params;
    if (!rawSlug) {
      return NextResponse.json({ error: "Article ID is required" }, { status: 400 });
    }

    const id = rawSlug.split("-")[0];
    if (!id) {
      return NextResponse.json({ error: "Invalid article ID specified" }, { status: 400 });
    }

    const article = await prisma.article.findUnique({
      where: { id },
      include: {
        product: {
          include: {
            site: true,
            category: true,
            addedBy: { select: { id: true, name: true } },
            articles: {
              select: {
                id: true,
                country: true,
                status: true,
                articleLink: true,
                writerId: true,
                updatedAt: true,
                writer: { select: { id: true, name: true } },
              },
              orderBy: { updatedAt: "desc" },
            },
            linkLogs: {
              include: { geos: true, addedBy: { select: { name: true } } },
              orderBy: { addedAt: "desc" },
            },
          },
        },
        writer: {
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            teamLeadId: true,
            writerTeamLeads: { select: { teamLeadId: true } },
          },
        },
        reviews: {
          include: { reviewedBy: { select: { id: true, name: true } } },
          orderBy: { reviewedAt: "desc" },
        },
        specialApproval: {
          include: { approvedBy: { select: { name: true } } },
        },
        history: {
          include: { updatedBy: { select: { id: true, name: true } } },
          orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
        },
      },
    });

    if (!article) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    // Authorize check: WRITER is restricted by SiteAccess; TEAM_LEAD can only view team articles or pending pool
    const userId = String(session.user.id);
    const userRole = session.user.role;
    const userRoles: string[] = (session.user as any)?.roles || [];
    const isSuperOrAdmin =
      userRole === "SUPER_ADMIN" ||
      userRole === "ADMIN" ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("ADMIN");

    if (!isSuperOrAdmin && article.product?.siteId) {
      const siteId = article.product.siteId;
      const canReviewSite = await canUserReviewOnSite(userId, userRole, siteId);
      const canWriteSite = await canUserWriteOnSite(userId, userRole, siteId);

      if (userRole === "WRITER" || canWriteSite) {
        const isAssignedWriter = article.writerId === userId;
        if (!isAssignedWriter && !canWriteSite) {
          const access = await prisma.siteAccess.findUnique({
            where: {
              userId_siteId: {
                userId,
                siteId,
              },
            },
          });
          if (!access) {
            return NextResponse.json({ error: "You are not assigned to this site" }, { status: 403 });
          }
        }
      } else if (userRole === "TEAM_LEAD" || canReviewSite) {
        const writerTlIds = getWriterTeamLeadIds(article.writer);
        const isUnderTL =
          article.status === "PENDING" ||
          article.writerId === userId ||
          writerTlIds.includes(userId) ||
          canReviewSite;
        if (!isUnderTL) {
          return NextResponse.json({ error: "Access denied: This article is not under your team." }, { status: 403 });
        }
      }
    }

    if (article?.product?.linkLogs) {
      (article.product as any).linkLogs = consolidateLinkLogs(article.product.linkLogs);
    }
    if (article?.product?.articles) {
      (article.product as any).articles = article.product.articles.map((sa) => ({
        ...sa,
        status: normalizeArticleStatus(sa.status, sa.articleLink),
      }));
    }
    (article as any).status = normalizeArticleStatus(article.status, article.articleLink);

    return NextResponse.json(article);
  } catch (err: any) {
    console.error("[GET /api/articles/:slug]", err);
    return NextResponse.json({ error: err?.message || "Failed to retrieve article details" }, { status: 500 });
  }
}

const VALID_ARTICLE_STATUSES = [
  "PENDING",
  "IN_PROGRESS",
  "COMPLETED",
  "UPDATED",
  "APPROVED",
  "REDO",
  "REDIRECTED",
] as const;

// PATCH /api/articles/[slug] - update status, writer, article link, priority, special approval request
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ slug: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { slug: rawSlug } = await params;
    const id = rawSlug.split("-")[0];
    const body = await req.json();
    const {
      status,
      articleLink,
      writerId,
      priority,
      specialApprovalRequested,
      specialApprovalRequestReason,
      notes,
      redoStarted,
      suggestion,
      openToTeam,
      flagForUpdate,
      country,
      superAdminReassign,
      superAdminStatusOverride,
      releaseToSitePool,
      syncHistory = true,
    } = body;

    const activeUserId = String(session.user.id);
    const activeUserRole = (session.user.role || "").toUpperCase();
    const userRolesArr: string[] = Array.isArray((session.user as any)?.roles)
      ? (session.user as any).roles.map((r: string) => String(r).toUpperCase())
      : [];
    const isSuperAdminActor = activeUserRole === "SUPER_ADMIN" || userRolesArr.includes("SUPER_ADMIN");
    const isWriterManagerActor =
      isSuperAdminActor ||
      activeUserRole === "ADMIN" ||
      activeUserRole === "TEAM_LEAD" ||
      userRolesArr.includes("ADMIN") ||
      userRolesArr.includes("TEAM_LEAD");
    const isStatusOverride = Boolean(superAdminStatusOverride);
    const isReleaseToPool = Boolean(releaseToSitePool);

    if (isReleaseToPool && !isWriterManagerActor) {
      return NextResponse.json(
        { error: "Forbidden: Only Super Admin, Admin, or Team Lead can release an article to the site writer pool." },
        { status: 403 }
      );
    }

    if (isStatusOverride) {
      if (activeUserRole !== "SUPER_ADMIN") {
        return NextResponse.json(
          { error: "Forbidden: Only Super Admin can directly override article status." },
          { status: 403 }
        );
      }
      const normalizedRequested = status ? String(status).trim().toUpperCase() : "";
      if (!normalizedRequested || !VALID_ARTICLE_STATUSES.includes(normalizedRequested as any)) {
        return NextResponse.json(
          { error: "Invalid article status specified." },
          { status: 400 }
        );
      }
    }

    const existing = await prisma.article.findUnique({
      where: { id },
      include: {
        product: {
          include: {
            site: {
              select: {
                id: true,
                name: true,
                allowCountrySpecific: true,
                articlesPerProduct: true,
                countries: true,
              },
            },
          },
        },
        writer: { select: { id: true, name: true } },
      },
    });
    if (!existing) {
      return NextResponse.json({ error: "Article not found" }, { status: 404 });
    }

    // Site access check: only WRITER is restricted by SiteAccess, unless they are the assigned writer
    if (activeUserRole === "WRITER") {
      const isAssignedWriter = existing.writerId === activeUserId;
      if (!isAssignedWriter) {
        const access = await prisma.siteAccess.findUnique({
          where: {
            userId_siteId: {
              userId: activeUserId,
              siteId: existing.product.siteId,
            },
          },
        });
        if (!access) {
          return NextResponse.json({ error: "You are not assigned to this site" }, { status: 403 });
        }
      }
    }

    // Prevent writer from modifying or claiming someone else's assigned/active article
    if (activeUserRole === "WRITER" && existing.writerId && existing.writerId !== activeUserId) {
      const siteSuffix = existing.product?.site?.name ? ` on site ${existing.product.site.name}` : "";
      const activeWriterName = existing.writer?.name;
      const writerDesc = activeWriterName ? `writer ${activeWriterName}` : "another writer";

      if (existing.status === "PENDING") {
        return NextResponse.json(
          { error: `This pending article is reserved for ${writerDesc}${siteSuffix}.` },
          { status: 403 }
        );
      } else if (existing.status === "IN_PROGRESS") {
        return NextResponse.json(
          { error: `This product is currently being written by ${writerDesc}${siteSuffix}.` },
          { status: 403 }
        );
      } else if (existing.status === "COMPLETED" || existing.status === "APPROVED") {
        return NextResponse.json(
          { error: `This article has already been completed by ${writerDesc}${siteSuffix}.` },
          { status: 403 }
        );
      } else if (existing.status === "REDO") {
        return NextResponse.json(
          { error: `This article is currently under revision by ${writerDesc}${siteSuffix}.` },
          { status: 403 }
        );
      } else {
        return NextResponse.json(
          { error: `This product is currently being worked on by ${writerDesc}${siteSuffix}.` },
          { status: 403 }
        );
      }
    }

    // Prevent team lead from modifying an article that is assigned to a writer outside their team
    if (!flagForUpdate && activeUserRole === "TEAM_LEAD" && existing.writerId && existing.writerId !== activeUserId && existing.status !== "PENDING") {
      const writer = await prisma.user.findUnique({
        where: { id: existing.writerId },
        select: {
          teamLeadId: true,
          writerTeamLeads: { select: { teamLeadId: true } },
        },
      });
      const writerTlIds = getWriterTeamLeadIds(writer);
      if (writerTlIds.length > 0 && !writerTlIds.includes(activeUserId)) {
        return NextResponse.json({ error: "Access denied: This writer is not assigned to your team." }, { status: 403 });
      }
    }

    const canReviewSite = await canUserReviewOnSite(activeUserId, activeUserRole, existing.product.siteId);
    const canWriteSite = await canUserWriteOnSite(activeUserId, activeUserRole, existing.product.siteId);

    // Approval / Redo status change check: only TEAM_LEAD, ADMIN, or SUPER_ADMIN (or site-level TL)
    if ((status === "APPROVED" || status === "REDO") && !["TEAM_LEAD", "ADMIN", "SUPER_ADMIN"].includes(activeUserRole) && !canReviewSite) {
      return NextResponse.json({ error: "Only Team Leads and Admins can approve or request changes for articles." }, { status: 403 });
    }

    if (flagForUpdate) {
      if (!["TEAM_LEAD", "ADMIN", "SUPER_ADMIN"].includes(activeUserRole) && !canReviewSite) {
        return NextResponse.json({ error: "Only Team Leads and Admins can flag approved articles for update." }, { status: 403 });
      }
      if (existing.status !== "APPROVED") {
        return NextResponse.json({ error: "Only approved articles can be flagged for update." }, { status: 400 });
      }
    }

    if (!isStatusOverride && (status === "APPROVED" || status === "REDO") && existing.status === "REDO" && !redoStarted) {
      return NextResponse.json(
        { error: "A revision has already been requested. Please wait for the writer to fix the problem and resubmit before sending another command." },
        { status: 400 }
      );
    }

    // Check for starting revision: writer cannot start multiple revisions or start revision while an article is in progress
    if (redoStarted && existing.status === "REDO" && !existing.startedAt) {
      if (!["WRITER", "TEAM_LEAD", "ADMIN", "SUPER_ADMIN"].includes(activeUserRole)) {
        return NextResponse.json(
          { error: "You do not have permission to write or revise articles." },
          { status: 403 }
        );
      }

      const activeWriterId = existing.writerId || (writerId ? String(writerId) : activeUserId);
      if (activeWriterId) {
        // Check if writer already has another revision in progress (startedAt is set and not completed)
        const activeRevision = await prisma.article.findFirst({
          where: {
            writerId: activeWriterId,
            status: "REDO",
            startedAt: { not: null },
            id: { not: id },
          },
          include: { product: { select: { name: true } } },
        });
        if (activeRevision) {
          return NextResponse.json(
            { error: `You already have an active revision in progress for "${activeRevision.product?.name || "another article"}". Complete it before starting another revision.` },
            { status: 400 }
          );
        }

        // Check if writer already has an article in progress
        const activeWriting = await prisma.article.findFirst({
          where: {
            writerId: activeWriterId,
            status: "IN_PROGRESS",
            id: { not: id },
          },
          include: { product: { select: { name: true } } },
        });
        if (activeWriting) {
          return NextResponse.json(
            { error: `You already have an article In Progress for "${activeWriting.product?.name || "another article"}". Complete it before starting a revision.` },
            { status: 400 }
          );
        }
      }
    }


    if (!isStatusOverride && (status === "APPROVED" || status === "REDO") && existing.status === "PENDING") {
      return NextResponse.json(
        { error: "Cannot review an article that is still pending and has not been written yet." },
        { status: 400 }
      );
    }

    if (!isStatusOverride && (status === "APPROVED" || status === "REDO") && existing.status === "IN_PROGRESS") {
      return NextResponse.json(
        { error: "Cannot review an article while the writer is actively working on it. Wait for completion." },
        { status: 400 }
      );
    }

    // Cannot approve, redo, or complete an article without an assigned writer
    const effectiveWriterId = writerId !== undefined ? (writerId ? String(writerId) : null) : existing.writerId;
    if (!isStatusOverride && (status === "APPROVED" || status === "REDO" || status === "COMPLETED") && !effectiveWriterId) {
      return NextResponse.json(
        { error: "Cannot review, approve, or complete an article without an assigned writer." },
        { status: 400 }
      );
    }

    // Priority change check: only TEAM_LEAD, ADMIN, or SUPER_ADMIN
    if (priority !== undefined) {
      if (!["TEAM_LEAD", "ADMIN", "SUPER_ADMIN"].includes(activeUserRole)) {
        return NextResponse.json({ error: "Only Team Leads and Admins can change article priority." }, { status: 403 });
      }
    }

    if (superAdminReassign && !isWriterManagerActor && !canReviewSite) {
      return NextResponse.json(
        { error: "Forbidden: Only Super Admin, Admin, or Team Lead can assign or change the writer on an article." },
        { status: 403 }
      );
    }

    // Business rules for starting an article (when a writer picks up a pending article)
    if (status === "IN_PROGRESS" && writerId && !flagForUpdate && !superAdminReassign && !isStatusOverride) {
      if (!["WRITER", "TEAM_LEAD", "ADMIN", "SUPER_ADMIN"].includes(activeUserRole)) {
        return NextResponse.json(
          { error: "You do not have permission to write articles." },
          { status: 403 }
        );
      }

      // If this specific article already has another writer assigned (even if paused as PENDING):
      if (existing.writerId && existing.writerId !== String(writerId)) {
        const siteSuffix = existing.product?.site?.name ? ` on site ${existing.product.site.name}` : "";
        const activeWriterName = existing.writer?.name;
        const writerDesc = activeWriterName ? `writer ${activeWriterName}` : "another writer";

        if (existing.status === "PENDING") {
          return NextResponse.json(
            { error: `This pending article is assigned to ${writerDesc}${siteSuffix}.` },
            { status: 400 }
          );
        } else if (existing.status === "IN_PROGRESS") {
          return NextResponse.json(
            { error: `This product is currently being written by ${writerDesc}${siteSuffix}.` },
            { status: 400 }
          );
        } else if (existing.status === "COMPLETED" || existing.status === "APPROVED") {
          return NextResponse.json(
            { error: `This article has already been completed by ${writerDesc}${siteSuffix}.` },
            { status: 400 }
          );
        } else if (existing.status === "REDO") {
          return NextResponse.json(
            { error: `This article is currently under revision by ${writerDesc}${siteSuffix}.` },
            { status: 400 }
          );
        } else {
          return NextResponse.json(
            { error: `This product is currently being worked on by ${writerDesc}${siteSuffix}.` },
            { status: 400 }
          );
        }
      }

      // Check writer doesn't already have an in-progress article
      const inProgress = await prisma.article.findFirst({
        where: { writerId: String(writerId), status: "IN_PROGRESS", id: { not: id } },
      });
      if (inProgress) {
        return NextResponse.json(
          { error: "You already have an article In Progress. Complete it before starting another." },
          { status: 400 }
        );
      }

      // Check writer doesn't have an active revision in progress
      const activeRevision = await prisma.article.findFirst({
        where: {
          writerId: String(writerId),
          status: "REDO",
          startedAt: { not: null },
          id: { not: id },
        },
        include: { product: { select: { name: true } } },
      });
      if (activeRevision) {
        return NextResponse.json(
          { error: `You already have an active revision in progress for "${activeRevision.product?.name || "another article"}". Complete it before starting a new article.` },
          { status: 400 }
        );
      }


      // Check if this product or another product with the same name was already started or completed on the SAME site
      const currentProductName = existing.product?.name?.trim();
      const currentSiteId = existing.product?.siteId;
      if (currentProductName && currentSiteId) {
        const otherArticles = await prisma.article.findMany({
          where: {
            id: { not: id },
            product: {
              siteId: currentSiteId,
              OR: [
                { name: currentProductName },
                { name: currentProductName.toLowerCase() },
                { name: currentProductName.toUpperCase() },
              ],
            },
            status: { in: ["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO"] },
            writerId: { not: null },
          },
          include: {
            writer: { select: { name: true } },
            product: {
              include: {
                site: { select: { name: true } },
              },
            },
          },
        });

        const maxArticles = clampArticlesPerProduct(existing.product?.site?.articlesPerProduct ?? 1);
        const siteCountries = parseSiteCountries(existing.product?.site?.countries);
        const siteAllowsCountry =
          Boolean(existing.product?.site?.allowCountrySpecific) ||
          maxArticles > 1 ||
          siteCountries.length > 0;
        const currentTargetCountry = (
          country !== undefined
            ? (country || "")
            : (existing.country || existing.product?.country || "")
        ).trim().toUpperCase();

        // Enforce: on multi-article products, two articles for the same product must be written by different writers
        const sameWriterSibling = otherArticles.find(
          (a) => a.productId === existing.productId && a.writerId === String(writerId)
        );
        if (sameWriterSibling) {
          const siblingLabel = sameWriterSibling.country || "existing";
          return NextResponse.json(
            {
              error: `You have already claimed or written the ${siblingLabel} article for "${currentProductName}". A different writer must write the second article.`,
            },
            { status: 400 }
          );
        }

        const matchingNameArticles = otherArticles.filter(
          (a) =>
            a.product?.name?.trim().toLowerCase() === currentProductName.toLowerCase() &&
            a.product?.siteId === currentSiteId
        );

        const duplicateArticle = matchingNameArticles.find((a) => {
          if (siteAllowsCountry) {
            const otherCountry = (a.country || a.product?.country || "").trim().toUpperCase();
            if (currentTargetCountry && otherCountry) {
              return otherCountry === currentTargetCountry;
            }
            if (!currentTargetCountry && !otherCountry) {
              return matchingNameArticles.length >= maxArticles;
            }
            return false;
          }
          return true;
        });

        if (duplicateArticle) {
          const writerName = duplicateArticle.writer?.name;
          const siteName = duplicateArticle.product?.site?.name;
          const siteSuffix = siteName ? ` on site ${siteName}` : " on this site";
          const writerDesc = writerName ? `writer ${writerName}` : "another writer";
          const countrySuffix = currentTargetCountry ? ` for country ${currentTargetCountry}` : "";

          let errorMsg = "";
          if (duplicateArticle.status === "IN_PROGRESS") {
            errorMsg = `This product is currently being written by ${writerDesc}${siteSuffix}${countrySuffix}.`;
          } else if (duplicateArticle.status === "COMPLETED" || duplicateArticle.status === "APPROVED") {
            errorMsg = `This article has already been completed by ${writerDesc}${siteSuffix}${countrySuffix}.`;
          } else if (duplicateArticle.status === "REDO") {
            errorMsg = `This article is currently under revision by ${writerDesc}${siteSuffix}${countrySuffix}.`;
          } else {
            errorMsg = `This product is currently being worked on by ${writerDesc}${siteSuffix}${countrySuffix}.`;
          }

          return NextResponse.json({ error: errorMsg }, { status: 400 });
        }

        if (matchingNameArticles.length >= maxArticles) {
          const siteName = existing.product?.site?.name || "this site";
          return NextResponse.json(
            {
              error: `All ${maxArticles} article${maxArticles === 1 ? "" : "s"} allowed per product on ${siteName} have already been claimed or completed.`,
            },
            { status: 400 }
          );
        }
      }
    }

    // Prevent country collision with sibling articles on the same product when changing country
    if (country !== undefined) {
      const normalizedTargetCountry = country ? String(country).trim().toUpperCase() : "";
      if (normalizedTargetCountry) {
        const siblings = await prisma.article.findMany({
          where: { productId: existing.productId, id: { not: id } },
          select: { id: true, country: true },
        });
        const conflictSibling = siblings.find(
          (s) => (s.country || "").trim().toUpperCase() === normalizedTargetCountry
        );
        if (conflictSibling) {
          return NextResponse.json(
            { error: `Another article for "${existing.product?.name || "this product"}" already targets ${normalizedTargetCountry}.` },
            { status: 400 }
          );
        }
      }
    }

    if (!isStatusOverride && status === "COMPLETED" && !articleLink && !existing.articleLink) {
      // Check if special approval exists
      const approval = await prisma.specialApproval.findUnique({ where: { articleId: id } });
      if (!approval) {
        return NextResponse.json(
          { error: "Article Link is required to mark as Completed, or request Team Lead approval." },
          { status: 400 }
        );
      }
    }

    if (articleLink !== undefined && !existing.writerId && !writerId) {
      return NextResponse.json(
        { error: "Cannot edit document link for an article that has not been assigned to a writer." },
        { status: 400 }
      );
    }

    // Calculate writing time if completing
    let writingTimeMin: number | undefined;
    let updateTimeMin: number | undefined;
    let completedAt: Date | undefined;
    let productCreatedAt: Date | undefined;

    if (status === "COMPLETED" && existing.startedAt) {
      completedAt = new Date();
      const elapsedMin = Math.round((completedAt.getTime() - existing.startedAt.getTime()) / 60000);
      if (existing.status === "REDO") {
        updateTimeMin = (existing.updateTimeMin || 0) + elapsedMin;
      } else {
        writingTimeMin = (existing.writingTimeMin || 0) + elapsedMin;
      }
      productCreatedAt = completedAt;
    } else if (
      isStatusOverride &&
      (status === "COMPLETED" || status === "APPROVED") &&
      !existing.completedAt
    ) {
      completedAt = new Date();
      if (!existing.productCreatedAt) {
        productCreatedAt = completedAt;
      }
    }

    // If country is specified, update product country as well
    if (country !== undefined && existing.productId) {
      const sanitizedCountry = country && country.trim() ? country.trim().toUpperCase() : null;
      await prisma.product.update({
        where: { id: existing.productId },
        data: { country: sanitizedCountry },
      });
    }

    // Convert PENDING -> UPDATED only when the article has a non-empty articleLink
    const resultingArticleLink = articleLink !== undefined ? articleLink : existing.articleLink;
    const hasNonEmptyArticleLink = Boolean(resultingArticleLink && String(resultingArticleLink).trim().length > 0);
    let effectiveStatus = isReleaseToPool
      ? "PENDING"
      : status
      ? String(status).trim().toUpperCase()
      : status;
    if (
      hasNonEmptyArticleLink &&
      (effectiveStatus === "PENDING" || (!effectiveStatus && existing.status === "PENDING"))
    ) {
      effectiveStatus = "UPDATED";
    }

    const updated = await prisma.article.update({
      where: { id },
      data: {
        ...(effectiveStatus ? { status: effectiveStatus } : {}),
        ...(isReleaseToPool
          ? { writerId: null, startedAt: null, specialApprovalRequested: false, specialApprovalRequestReason: null }
          : writerId !== undefined
          ? { writerId: writerId ? String(writerId) : null }
          : {}),
        ...(country !== undefined ? { country: country && country.trim() ? country.trim().toUpperCase() : null } : {}),
        ...(articleLink !== undefined ? { articleLink } : {}),
        ...(priority !== undefined ? { priority: priority as "LOW" | "MEDIUM" | "HIGH" } : {}),
        ...(specialApprovalRequested !== undefined ? { specialApprovalRequested } : {}),
        ...(specialApprovalRequestReason !== undefined ? { specialApprovalRequestReason } : {}),
        ...(["COMPLETED", "APPROVED", "PENDING", "UPDATED", "REDIRECTED"].includes(String(effectiveStatus || ""))
          ? { specialApprovalRequested: false, specialApprovalRequestReason: null }
          : {}),
        ...((effectiveStatus === "IN_PROGRESS" && !existing.startedAt) || flagForUpdate ? { startedAt: new Date() } : {}),
        ...(flagForUpdate ? { specialApprovalRequested: false, specialApprovalRequestReason: null } : {}),
        ...(effectiveStatus === "REDO" ? { startedAt: null, specialApprovalRequested: false, specialApprovalRequestReason: null } : {}),
        ...(redoStarted && existing.status === "REDO" && !existing.startedAt ? { startedAt: new Date() } : {}),
        ...(completedAt ? { completedAt } : {}),
        ...(writingTimeMin !== undefined ? { writingTimeMin } : {}),
        ...(updateTimeMin !== undefined ? { updateTimeMin } : {}),
        ...(productCreatedAt ? { productCreatedAt } : {}),
      },
      include: {
        product: {
          include: {
            site: true,
            category: true,
            addedBy: { select: { id: true, name: true } },
            articles: {
              select: {
                id: true,
                country: true,
                status: true,
                articleLink: true,
                writerId: true,
                updatedAt: true,
                writer: { select: { id: true, name: true } },
              },
              orderBy: { updatedAt: "desc" },
            },
            linkLogs: {
              include: { geos: true, addedBy: { select: { name: true } } },
              orderBy: { addedAt: "desc" },
            },
          },
        },
        writer: { select: { id: true, name: true } },
        reviews: {
          include: { reviewedBy: { select: { id: true, name: true } } },
          orderBy: { reviewedAt: "desc" },
        },
        specialApproval: {
          include: { approvedBy: { select: { name: true } } },
        },
      },
    });

    // When Super Admin/Admin changes article writer and explicitly requests syncHistory, update SpecialApproval & past writer history
    if (
      (isSuperAdminActor || activeUserRole === "ADMIN" || userRolesArr.includes("ADMIN")) &&
      writerId !== undefined &&
      existing.writerId !== updated.writerId
    ) {
      if (updated.writer?.name) {
        await prisma.specialApproval
          .updateMany({
            where: { articleId: updated.id },
            data: { writerName: updated.writer.name },
          })
          .catch(() => {});
      }
      if (syncHistory === true && isSuperAdminActor && existing.writerId && updated.writerId) {
        await prisma.articleHistory
          .updateMany({
            where: {
              articleId: updated.id,
              updatedById: existing.writerId,
            },
            data: { updatedById: updated.writerId },
          })
          .catch(() => {});
      }
    }

    // If status is changed to REDO or APPROVED by TL/Admin, record an ArticleReview entry before invalidating caches
    if (status === "REDO" || (status === "APPROVED" && ["TEAM_LEAD", "ADMIN", "SUPER_ADMIN"].includes(activeUserRole))) {
      try {
        await prisma.articleReview.create({
          data: {
            articleId: id,
            reviewedById: activeUserId,
            suggestion: suggestion || notes || null,
            approved: status === "APPROVED",
          },
        });
      } catch (revErr) {
        console.error("Failed to create ArticleReview entry in PATCH:", revErr);
      }
    }

    // Invalidate dashboard, article, history, commissions, and report caches on article update
    await Promise.all([
      delByPattern("dashboard:*"),
      delByPattern("articles:*"),
      delByPattern("history:*"),
      ...(isReleaseToPool || (writerId !== undefined && existing.writerId !== updated.writerId) || existing.status !== updated.status
        ? [
            delByPattern("commissions:*"),
            delByPattern("reports:*"),
            delByPattern("products:*"),
            delByPattern("calendar:*"),
          ]
        : []),
    ]).catch(() => {});
    syncArticleToEs(updated.id).catch(() => {});

    const normalizedUpdatedForBroadcast = {
      ...updated,
      status: normalizeArticleStatus(updated.status, updated.articleLink),
    };
    broadcastRealtimeEvent({
      id: updated.id,
      type: "ARTICLE_STATUS_UPDATED",
      senderId: activeUserId,
      data: normalizedUpdatedForBroadcast,
    }).catch(() => {});

    // If article is marked as REDO / Changes requested, dispatch notification specifically to the writer
    if (status === "REDO") {
      try {
        const writerIdToNotify = updated.writerId || existing.writerId;
        if (writerIdToNotify && writerIdToNotify !== activeUserId) {
          const reviewer = await prisma.user.findUnique({
            where: { id: activeUserId },
            select: { name: true, role: true },
          });
          const reviewerRole = reviewer?.role === "SUPER_ADMIN" ? "Super Admin" : reviewer?.role === "ADMIN" ? "Admin" : reviewer?.role === "TEAM_LEAD" ? "Team Lead" : (reviewer?.role || session.user.role || "User").replace("_", " ");
          const reviewerName = reviewer?.name || session.user.name || reviewerRole;
          const feedbackRemark = suggestion || notes || "No specific remark provided. Please review and revise the article.";
          const notifMessage = `Changes requested on your article for "${updated.product.name}" by ${reviewerRole} ${reviewerName}. Remark: ${feedbackRemark}`;

          const notif = await prisma.notification.create({
            data: {
              recipientId: writerIdToNotify,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: notifMessage,
            },
          });
          await sendRealtimeNotification(writerIdToNotify, notif);
        }
      } catch (notifErr) {
        console.error("Failed to notify writer on REDO:", notifErr);
      }
    }

    // If article is APPROVED by Team Lead or Admin, notify the writer
    if (status === "APPROVED") {
      try {
        const writerIdToNotify = updated.writerId || existing.writerId;
        if (writerIdToNotify && writerIdToNotify !== activeUserId) {
          const reviewer = await prisma.user.findUnique({
            where: { id: activeUserId },
            select: { name: true, role: true },
          });
          const reviewerRole = reviewer?.role === "SUPER_ADMIN" ? "Super Admin" : reviewer?.role === "ADMIN" ? "Admin" : reviewer?.role === "TEAM_LEAD" ? "Team Lead" : (reviewer?.role || session.user.role || "User").replace("_", " ");
          const reviewerName = reviewer?.name || session.user.name || reviewerRole;
          const notifMessage = `Your article for "${updated.product.name}" was APPROVED by ${reviewerRole} ${reviewerName}.`;

          const notif = await prisma.notification.create({
            data: {
              recipientId: writerIdToNotify,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: notifMessage,
            },
          });
          await sendRealtimeNotification(writerIdToNotify, notif);
        }
      } catch (notifErr) {
        console.error("Failed to notify writer on APPROVED:", notifErr);
      }
    }

    // Notify Admins, Super Admins, and assigned Team Leads if Special Approval is requested (once per recipient)
    if (specialApprovalRequested === true && !existing.specialApprovalRequested) {
      try {
        const writerName = updated.writer?.name || session.user.name || "A writer";
        const reasonText = specialApprovalRequestReason || "No reason provided";
        const isPauseRequest = existing.status === "IN_PROGRESS" || existing.status === "REDO";
        const notifMessage = isPauseRequest
          ? `${writerName} requested Special Approval to move "${updated.product.name}" to Pending (cannot complete right now). Reason: ${reasonText}`
          : `${writerName} requested article update approval for "${updated.product.name}". Reason: ${reasonText}`;

        const writerIdToQuery = updated.writerId || existing.writerId || activeUserId;
        const notifiedIds = new Set<string>();

        if (writerIdToQuery) {
          const writer = await prisma.user.findUnique({
            where: { id: writerIdToQuery },
            select: {
              teamLeadId: true,
              writerTeamLeads: { select: { teamLeadId: true } },
            },
          });
          for (const tlId of getWriterTeamLeadIds(writer)) {
            if (tlId !== activeUserId) notifiedIds.add(tlId);
          }
        }

        const admins = await prisma.user.findMany({
          where: { role: { in: ["ADMIN", "SUPER_ADMIN"] } },
          select: { id: true },
        });
        for (const admin of admins) {
          if (admin.id !== activeUserId) notifiedIds.add(admin.id);
        }

        for (const recipientId of notifiedIds) {
          const notif = await prisma.notification.create({
            data: {
              recipientId,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: notifMessage,
            },
          });
          await sendRealtimeNotification(recipientId, notif);
        }
      } catch (notifErr) {
        console.error("Failed to notify Admins/Team Leads for special approval request:", notifErr);
      }
    }

    // Notify Team Lead if Writer started the article (ONLY sent to Team Lead; skipped for direct Super Admin overrides)
    const isStartingArticle =
      !isStatusOverride &&
      ((status === "IN_PROGRESS" && existing.status !== "IN_PROGRESS") ||
        (redoStarted && existing.status === "REDO" && !existing.startedAt));

    if (isStartingArticle) {
      try {
        const writerIdToQuery = updated.writerId || existing.writerId || activeUserId;
        if (writerIdToQuery) {
          await notifyWriterTeamLeads(
            writerIdToQuery,
            activeUserId,
            updated.writer?.name || session.user.name || "A writer",
            (writerName) => `${writerName} started writing the article for "${updated.product.name}".`
          );
        }
      } catch (notifErr) {
        console.error("Failed to notify Team Lead on article start:", notifErr);
      }
    }

    // Notify Writer if assigned
    if (writerId !== undefined && updated.writerId && existing.writerId !== updated.writerId && updated.writerId !== activeUserId) {
      try {
        const senderRole = session.user.role === "SUPER_ADMIN" ? "Super Admin" : session.user.role === "ADMIN" ? "Admin" : session.user.role === "TEAM_LEAD" ? "Team Lead" : (session.user.role || "User").replace("_", " ");
        const notif = await prisma.notification.create({
          data: {
            recipientId: updated.writerId,
            senderId: activeUserId,
            type: "ARTICLE_SUGGESTION",
            message: `${senderRole} ${session.user.name || senderRole} assigned you the article for "${updated.product.name}".`,
          },
        });
        await sendRealtimeNotification(updated.writerId, notif);
      } catch (notifErr) {
        console.error("Failed to notify writer on assignment:", notifErr);
      }
    }

    // Notify all writers on this site when Super Admin / Admin / Team Lead releases an article to the site pool
    if (isReleaseToPool && existing.product?.siteId) {
      try {
        const siteName = updated.product?.site?.name || "this site";
        const actorRoleLabel =
          activeUserRole === "SUPER_ADMIN"
            ? "Super Admin"
            : activeUserRole === "ADMIN"
            ? "Admin"
            : activeUserRole === "TEAM_LEAD"
            ? "Team Lead"
            : "Manager";
        const actorName = session.user.name || actorRoleLabel;
        const siteWriters = await prisma.user.findMany({
          where: {
            approved: true,
            hasLeftCompany: false,
            siteAccess: {
              some: {
                siteId: existing.product.siteId,
                OR: [
                  { canWrite: true },
                  { role: "WRITER" },
                  { roles: { contains: "WRITER" } },
                ],
              },
            },
          },
          select: { id: true },
        });
        for (const w of siteWriters) {
          if (w.id === activeUserId) continue;
          const notif = await prisma.notification.create({
            data: {
              recipientId: w.id,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: `Article Released on ${siteName}: ${actorRoleLabel} ${actorName} opened "${updated.product.name}" for any writer on ${siteName}. You can start writing it now.`,
            },
          });
          await sendRealtimeNotification(w.id, notif);
        }
      } catch (releaseNotifErr) {
        console.error("Failed to notify site writers on release:", releaseNotifErr);
      }
    }

    // Notify all writers in team when opened to team
    if (openToTeam === true) {
      try {
        const senderRole = session.user.role === "SUPER_ADMIN" ? "Super Admin" : session.user.role === "ADMIN" ? "Admin" : session.user.role === "TEAM_LEAD" ? "Team Lead" : (session.user.role || "User").replace("_", " ");
        const teamWriters = await prisma.user.findMany({
          where: { role: "WRITER", ...isWriterAssignedToTlFilter(activeUserId) },
          select: { id: true },
        });
        for (const w of teamWriters) {
          const notif = await prisma.notification.create({
            data: {
              recipientId: w.id,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: `New Article Available: ${senderRole} ${session.user.name || senderRole} opened the article for "${updated.product.name}" to your team. You can claim and write it now.`,
            },
          });
          await sendRealtimeNotification(w.id, notif);
        }
      } catch (e) {
        console.error("Failed to notify team on open article:", e);
      }
    }

    // If Flagged for Update on an Approved Article:
    if (flagForUpdate) {
      try {
        if (suggestion) {
          await prisma.articleReview.create({
            data: {
              articleId: id,
              reviewedById: activeUserId,
              suggestion: String(suggestion),
              approved: false,
            },
          });
        }

        const targetWriterId = updated.writerId;
        if (targetWriterId) {
          const senderRole = session.user.role === "SUPER_ADMIN" ? "Super Admin" : session.user.role === "ADMIN" ? "Admin" : session.user.role === "TEAM_LEAD" ? "Team Lead" : (session.user.role || "User").replace("_", " ");
          const notif = await prisma.notification.create({
            data: {
              recipientId: targetWriterId,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: `Flag Raised: ${senderRole} ${session.user.name || senderRole} flagged approved article "${updated.product.name}" for an update. Instructions: ${suggestion || "Revisions required."}`,
            },
          });
          await sendRealtimeNotification(targetWriterId, notif);
        }
      } catch (flagErr) {
        console.error("Failed to process flag for update:", flagErr);
      }
    }

    // Notify Team Lead if Writer completed the article (ONLY sent to Team Lead; skipped for direct Super Admin overrides)
    if (!isStatusOverride && status === "COMPLETED" && existing.status !== "COMPLETED") {
      try {
        const writerIdToQuery = updated.writerId || existing.writerId || activeUserId;
        if (writerIdToQuery) {
          await notifyWriterTeamLeads(
            writerIdToQuery,
            activeUserId,
            updated.writer?.name || session.user.name || "A writer",
            (writerName) => `${writerName} completed the article for "${updated.product.name}". Please review it.`
          );
        }
      } catch (notifErr) {
        console.error("Failed to notify Team Lead on article completion:", notifErr);
      }
    }

    // Notify Writer if Document Link was updated by Team Lead or Admin
    const isArticleLinkChanged =
      articleLink !== undefined &&
      (existing.articleLink || "").trim() !== (updated.articleLink || "").trim();

    if (isArticleLinkChanged) {
      try {
        const targetWriterId = updated.writerId || existing.writerId;
        if (targetWriterId && targetWriterId !== activeUserId) {
          const senderRole =
            session.user.role === "SUPER_ADMIN"
              ? "Super Admin"
              : session.user.role === "ADMIN"
              ? "Admin"
              : session.user.role === "TEAM_LEAD"
              ? "Team Lead"
              : (session.user.role || "User").replace("_", " ");
          const senderName = session.user.name || senderRole;
          const newLinkMsg = updated.articleLink ? ` New link: ${updated.articleLink}` : "";
          const notif = await prisma.notification.create({
            data: {
              recipientId: targetWriterId,
              senderId: activeUserId,
              type: "ARTICLE_SUGGESTION",
              message: `Document link updated: ${senderRole} ${senderName} updated the document link for "${updated.product.name}".${newLinkMsg}`,
            },
          });
          await sendRealtimeNotification(targetWriterId, notif);
        }
      } catch (notifErr) {
        console.error("Failed to notify writer on document link update:", notifErr);
      }
    }

    // Record EVERY action to Article History (never omit or overwrite actions)
    try {
      const actorRole =
        session.user.role === "SUPER_ADMIN"
          ? "Super Admin"
          : session.user.role === "ADMIN"
          ? "Admin"
          : session.user.role === "TEAM_LEAD"
          ? "Team Lead"
          : (session.user.role || "User").replace("_", " ");
      const actorName = session.user.name || actorRole;
      const changeNotes: string[] = [];

      if (existing.status !== updated.status) {
        changeNotes.push(`Status changed from ${existing.status} to ${updated.status}`);
      }
      if ((existing.articleLink || "").trim() !== (updated.articleLink || "").trim()) {
        changeNotes.push(`Article Link updated to ${updated.articleLink || "none"}`);
      }
      if (isReleaseToPool) {
        const siteName = updated.product?.site?.name || "site";
        changeNotes.push(
          `Released to ${siteName} pool by ${actorRole} ${actorName} (any writer on ${siteName} can write${
            existing.writer?.name ? `; previously assigned to ${existing.writer.name}` : ""
          })`
        );
      } else if (existing.writerId !== updated.writerId) {
        const prevWriterName = existing.writer?.name || "Unassigned";
        const newWriterName = updated.writer?.name || "Unassigned";
        changeNotes.push(`Writer changed from ${prevWriterName} to ${newWriterName} by ${actorRole} ${actorName}`);
      }
      if (openToTeam === true) {
        changeNotes.push(`Opened article to team writers by ${actorRole} ${actorName}`);
      }
      if (country !== undefined && (existing.country || null) !== (updated.country || null)) {
        changeNotes.push(`Country changed from ${existing.country || "none"} to ${updated.country || "none"}`);
      }
      if (existing.priority && updated.priority && existing.priority !== updated.priority) {
        changeNotes.push(`Priority changed from ${existing.priority} to ${updated.priority}`);
      }
      if (existing.specialApprovalRequested !== updated.specialApprovalRequested) {
        if (updated.specialApprovalRequested) {
          const isPauseHold = existing.status === "IN_PROGRESS" || existing.status === "REDO";
          changeNotes.push(
            isPauseHold
              ? `Requested special approval to move to Pending (${updated.specialApprovalRequestReason || "no reason"})`
              : "Requested special approval"
          );
        } else {
          changeNotes.push("Cleared special approval request");
        }
      }
      if (status === "REDO" && suggestion) {
        changeNotes.push(`Feedback: ${suggestion}`);
      }
      if (flagForUpdate) {
        const assignedWriterName = updated.writer?.name || "writer";
        changeNotes.push(`Flagged for update by ${actorRole} ${actorName} to writer ${assignedWriterName}. Instructions: ${suggestion || "none"}`);
      }

      if (changeNotes.length > 0 || notes) {
        const noteLabel = isStatusOverride ? "Super Admin note" : "Writer remarks";
        const finalNotes = notes
          ? `${changeNotes.join(", ")}${changeNotes.length > 0 ? ". " : ""}${noteLabel}: ${notes}`
          : changeNotes.join(", ");

        await prisma.articleHistory.create({
          data: {
            articleId: updated.id,
            updatedById: String(activeUserId),
            oldStatus: existing.status,
            newStatus: updated.status,
            oldLink: existing.articleLink,
            newLink: updated.articleLink,
            notes: finalNotes,
          },
        });
      }
    } catch (historyErr) {
      console.error("Failed to write article history:", historyErr);
    }

    if (updated?.product?.linkLogs) {
      (updated.product as any).linkLogs = consolidateLinkLogs(updated.product.linkLogs);
    }
    (updated as any).status = normalizeArticleStatus(updated.status, updated.articleLink);

    return NextResponse.json(updated);
  } catch (err) {
    console.error("[PATCH /api/articles/:id]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}