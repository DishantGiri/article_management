import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import { consolidateLinkLogs } from "@/lib/utils";
import { cached, delByPattern } from "@/lib/redis";
import { searchEsIds, syncArticleToEs } from "@/lib/elasticsearch";
import { findPhoneticFallbackIds } from "@/lib/phonetic-fallback";
import { normalizeArticleStatus } from "@/lib/article-status";
import { clampArticlesPerProduct, parseSiteCountries } from "@/lib/geo-constants";
import { broadcastRealtimeEvent } from "@/lib/notifier";
import { canUserReviewOnSite, canUserWriteOnSite } from "@/lib/permissions";

// GET /api/articles - list articles with server-side pagination & filtering
export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session || !session.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const writerId = searchParams.get("writerId");
  const writer = searchParams.get("writer");
  const status = searchParams.get("status");
  const productId = searchParams.get("productId");
  const siteId = searchParams.get("siteId");
  const site = searchParams.get("site");
  const search = searchParams.get("search");
  const exact = searchParams.get("exact") === "true" || searchParams.get("exact") === "1";
  const all = searchParams.get("all") === "true" || searchParams.get("all") === "1";

  // Pagination parameters
  const pageParam = searchParams.get("page");
  const limitParam = searchParams.get("limit");
  const isPaginated = !all && (pageParam !== null || limitParam !== null);
  const page = Math.max(1, parseInt(pageParam || "1", 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(limitParam || "10", 10) || 10));

  const userId = String(session.user.id);
  const userRole = session.user.role;

  const rawRoles: string[] = (session.user as any)?.roles || [];
  const candidateRoles: string[] = [...rawRoles, userRole || ""].filter(Boolean);
  const normalizedUserRoles = Array.from(new Set(candidateRoles.map((r) => r.toUpperCase())));
  const requestedRole = searchParams.get("role") || searchParams.get("viewRole") || req.cookies.get("active_workspace_role")?.value;
  const effectiveRole = (requestedRole && (normalizedUserRoles.includes(requestedRole.toUpperCase()) || userRole === "SUPER_ADMIN" || userRole === "ADMIN"))
    ? requestedRole.toUpperCase()
    : (userRole || "");

  const whereConditions: any[] = [];

  if (effectiveRole === "TEAM_LEAD") {
    const accesses = await prisma.siteAccess.findMany({
      where: { userId },
      select: { siteId: true },
    });
    const siteIds = accesses.map((a) => a.siteId);
    whereConditions.push({
      product: { siteId: { in: siteIds } },
      OR: [
        { writerId: userId },
        { writer: { teamLeadId: userId } },
        { writer: { writerTeamLeads: { some: { teamLeadId: userId } } } },
        { status: "PENDING" },
      ],
    });
  } else if (effectiveRole === "WRITER") {
    const accesses = await prisma.siteAccess.findMany({
      where: { userId },
      select: { siteId: true },
    });
    const siteIds = accesses.map((a) => a.siteId);
    whereConditions.push({
      OR: [
        { product: { siteId: { in: siteIds } } },
        { writerId: userId },
      ],
    });
  }

  if (writerId) {
    whereConditions.push({ writerId: writerId.trim() });
  } else if (writer && writer.trim()) {
    const trimmedWriter = writer.trim();
    whereConditions.push({
      OR: [
        { writerId: trimmedWriter },
        { writer: { name: trimmedWriter } },
      ],
    });
  }

  if (siteId) {
    whereConditions.push({ product: { siteId: siteId.trim() } });
  } else if (site && site.trim()) {
    const trimmedSite = site.trim();
    whereConditions.push({
      OR: [
        { product: { siteId: trimmedSite } },
        { product: { site: { name: trimmedSite } } },
      ],
    });
  }

  if (productId) {
    whereConditions.push({ productId: productId.trim() });
  }

  if (status && status.trim()) {
    const cleanStatus = status.trim().toUpperCase();
    if (cleanStatus === "NO_LINKS") {
      whereConditions.push({
        OR: [
          { articleLink: { not: null } },
          { status: { in: ["APPROVED", "COMPLETED"] } },
        ],
        product: {
          linkLogs: {
            none: {
              OR: [
                { affiliateLink: { not: "" } },
                { geos: { some: {} } },
              ],
            },
          },
        },
      });
    } else if (cleanStatus === "UPDATED") {
      whereConditions.push({
        OR: [
          { status: "UPDATED" as any },
          {
            status: "PENDING",
            AND: [
              { articleLink: { not: null } },
              { articleLink: { not: "" } },
            ],
          },
        ],
      });
    } else if (cleanStatus === "PENDING") {
      whereConditions.push({
        status: "PENDING",
        OR: [{ articleLink: null }, { articleLink: "" }],
      });
    } else if (["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO", "REDIRECTED"].includes(cleanStatus)) {
      whereConditions.push({ status: cleanStatus });
    }
  }

  if (search && search.trim()) {
    const q = search.trim();
    const esIds = await searchEsIds({
      entity: "articles",
      query: q,
      exact,
      fields: ["productName^3", "productSlug^2", "writerName^2", "siteName"],
      exactFields: ["productNameExact", "productSlugExact"],
      size: 2000,
    });

    if (esIds !== null) {
      whereConditions.push({ id: { in: esIds } });
    } else if (exact) {
      whereConditions.push({
        OR: [
          { product: { name: { equals: q } } },
          { product: { slug: { equals: q } } },
        ],
      });
    } else {
      const phoneticIds = await findPhoneticFallbackIds("articles", q, 500);
      const searchConditions: any[] = [
        { id: q },
        { productId: q },
        { product: { name: { contains: q } } },
        { product: { slug: { contains: q } } },
        { writer: { name: { contains: q } } },
        { product: { site: { name: { contains: q } } } },
        ...(phoneticIds.length > 0 ? [{ id: { in: phoneticIds } }] : []),
      ];
      whereConditions.push({ OR: searchConditions });
    }
  }

  const where = whereConditions.length > 0 ? { AND: whereConditions } : {};

  const includeQuery = {
    product: {
      include: {
        site: {
          select: {
            id: true,
            name: true,
            url: true,
            allowCountrySpecific: true,
            articlesPerProduct: true,
            countries: true,
          },
        },
        category: { select: { id: true, name: true } },
        addedBy: { select: { id: true, name: true } },
        linkLogs: {
          include: { geos: true },
          orderBy: { addedAt: "desc" as const },
          take: 5,
        },
      },
    },
    writer: { select: { id: true, name: true } },
    reviews: {
      include: { reviewedBy: { select: { name: true } } },
      orderBy: { reviewedAt: "desc" as const },
      take: 1,
    },
    history: {
      select: { notes: true, updatedAt: true },
      orderBy: { updatedAt: "desc" as const },
      take: 2,
    },
  };

  const cacheKey = `articles:${effectiveRole}:${userId || 0}:${isPaginated ? `p${page}_l${limit}` : "all"}:${search || "none"}:${status || "none"}:${writerId || writer || "none"}:${siteId || site || "none"}:${productId || "none"}:${exact ? "1" : "0"}`;

  const result = await cached(cacheKey, 60, async () => {
    if (isPaginated) {
      const [total, list] = await Promise.all([
        prisma.article.count({ where }),
        prisma.article.findMany({
          where,
          skip: (page - 1) * limit,
          take: limit,
          include: includeQuery,
          orderBy: { updatedAt: "desc" },
        }),
      ]);

      for (const a of list) {
        (a as any).status = normalizeArticleStatus(a.status, a.articleLink);
        if (a.product?.linkLogs) {
          (a.product as any).linkLogs = consolidateLinkLogs(a.product.linkLogs);
        }
      }

      return {
        articles: list,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.ceil(total / limit),
        },
      };
    } else {
      const list = await prisma.article.findMany({
        where,
        include: includeQuery,
        orderBy: { updatedAt: "desc" },
      });

      for (const a of list) {
        (a as any).status = normalizeArticleStatus(a.status, a.articleLink);
        if (a.product?.linkLogs) {
          (a.product as any).linkLogs = consolidateLinkLogs(a.product.linkLogs);
        }
      }

      return list;
    }
  });

  return NextResponse.json(result);
}

// POST /api/articles - create an additional article slot on an existing product
// (when the site is configured for multiple articles per product, e.g. EN and DE)
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const activeUserId = String(session.user.id);
    const activeUserRole = (session.user.role || "").toUpperCase();
    const body = await req.json();
    const { productId, country, writerId, startWriting } = body;

    if (!productId || !String(productId).trim()) {
      return NextResponse.json({ error: "productId is required" }, { status: 400 });
    }

    const product = await prisma.product.findUnique({
      where: { id: String(productId).trim() },
      include: {
        site: true,
        articles: {
          select: {
            id: true,
            country: true,
            status: true,
            writerId: true,
            writer: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const isAdminActor = activeUserRole === "SUPER_ADMIN" || activeUserRole === "ADMIN" || activeUserRole === "LINKER";
    if (!isAdminActor) {
      const [canWrite, canReview] = await Promise.all([
        canUserWriteOnSite(activeUserId, activeUserRole, product.siteId),
        canUserReviewOnSite(activeUserId, activeUserRole, product.siteId),
      ]);
      if (!canWrite && !canReview) {
        return NextResponse.json(
          { error: "Access Denied: You do not have access to this site." },
          { status: 403 }
        );
      }
    }

    const maxArticles = clampArticlesPerProduct(product.site?.articlesPerProduct ?? 1);
    const siteCountries = parseSiteCountries(product.site?.countries);
    const existingArticles = product.articles || [];

    if (existingArticles.length >= maxArticles) {
      return NextResponse.json(
        {
          error: `Maximum of ${maxArticles} article${maxArticles === 1 ? "" : "s"} per product already exists on ${product.site?.name || "this site"}.`,
        },
        { status: 400 }
      );
    }

    // Resolve target country/language
    let targetCountry = typeof country === "string" && country.trim() ? country.trim().toUpperCase() : null;
    if (!targetCountry && siteCountries.length > 0) {
      const usedSet = new Set(
        existingArticles.map((a) => (a.country || "").trim().toUpperCase()).filter(Boolean)
      );
      targetCountry = siteCountries.find((c) => !usedSet.has(c)) || null;
    }

    if (targetCountry) {
      const duplicateCountryArticle = existingArticles.find(
        (a) => (a.country || "").trim().toUpperCase() === targetCountry
      );
      if (duplicateCountryArticle) {
        return NextResponse.json(
          { error: `An article for "${targetCountry}" already exists on "${product.name}".` },
          { status: 400 }
        );
      }
    }

    const canAssignWriter =
      activeUserRole === "SUPER_ADMIN" ||
      activeUserRole === "ADMIN" ||
      activeUserRole === "TEAM_LEAD";
    const resolvedWriterId =
      startWriting === true
        ? activeUserId
        : writerId && canAssignWriter
        ? String(writerId).trim()
        : null;

    if (resolvedWriterId) {
      // Different-writer check: same writer cannot hold two active/completed articles on the same product
      const sameWriterOther = existingArticles.find(
        (a) =>
          a.writerId === resolvedWriterId &&
          ["IN_PROGRESS", "COMPLETED", "APPROVED", "REDO"].includes(a.status)
      );
      if (sameWriterOther) {
        return NextResponse.json(
          {
            error: `Writer already holds the ${sameWriterOther.country || "existing"} article for "${product.name}". Another writer should write this article.`,
          },
          { status: 400 }
        );
      }
    }

    if (startWriting === true && resolvedWriterId) {
      const [inProgress, activeRedo] = await Promise.all([
        prisma.article.findFirst({ where: { writerId: resolvedWriterId, status: "IN_PROGRESS" } }),
        prisma.article.findFirst({
          where: { writerId: resolvedWriterId, status: "REDO", startedAt: { not: null } },
          include: { product: { select: { name: true } } },
        }),
      ]);
      if (inProgress) {
        return NextResponse.json(
          { error: "You already have an article In Progress. Complete it before starting another." },
          { status: 400 }
        );
      }
      if (activeRedo) {
        return NextResponse.json(
          { error: `You already have an active revision in progress for "${activeRedo.product?.name || "another article"}".` },
          { status: 400 }
        );
      }
    }

    const created = await prisma.article.create({
      data: {
        productId: product.id,
        country: targetCountry,
        writerId: resolvedWriterId,
        status: startWriting === true ? "IN_PROGRESS" : "PENDING",
        startedAt: startWriting === true ? new Date() : null,
      },
      include: {
        writer: { select: { id: true, name: true } },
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
      },
    });

    await prisma.articleHistory.create({
      data: {
        articleId: created.id,
        updatedById: activeUserId,
        newStatus: created.status,
        notes: `Additional article slot${targetCountry ? ` (${targetCountry})` : ""} created on "${product.site?.name || "site"}"${
          created.writer?.name ? ` for ${created.writer.name}` : ""
        }`,
      },
    });

    await Promise.all([
      delByPattern("articles:*"),
      delByPattern("products:*"),
      delByPattern("dashboard:*"),
      delByPattern("history:*"),
    ]);

    syncArticleToEs(created.id).catch(() => {});
    broadcastRealtimeEvent({
      type: "ARTICLE_UPDATED",
      senderId: activeUserId,
      data: { articleId: created.id, productId: product.id, action: "CREATED" },
    }).catch(() => {});

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    console.error("[POST /api/articles]", err);
    return NextResponse.json({ error: err?.message || "Internal server error" }, { status: 500 });
  }
}
