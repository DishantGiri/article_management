import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sendRealtimeNotification } from "@/lib/notifier";
import { isResearchSite } from "@/lib/researchSite";
import { cleanUrl, getValidLogGeos, isValidLinkLog } from "@/lib/geo-link-parser";
import { delByPattern } from "@/lib/redis";
import { normalizeArticleStatus, pickPrimaryArticle } from "@/lib/article-status";
import { clampArticlesPerProduct, parseSiteCountries } from "@/lib/geo-constants";

// GET /api/products/[id]/site-availability
// Returns all sites and indicates which ones have this product available
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const productId = id?.trim() || "";
    const searchName = req.nextUrl.searchParams.get("name")?.trim();

    const userId = String(session.user.id);
    const userRole = (session.user.role || "").toUpperCase();
    const rawRoles: string[] = Array.isArray((session.user as any)?.roles)
      ? (session.user as any).roles
      : [];
    const normalizedUserRoles = Array.from(
      new Set([...rawRoles, userRole].filter(Boolean).map((r) => String(r).toUpperCase()))
    );
    const requestedRole =
      req.nextUrl.searchParams.get("role") ||
      req.nextUrl.searchParams.get("viewRole") ||
      req.cookies.get("active_workspace_role")?.value;
    const effectiveRole =
      requestedRole &&
      (normalizedUserRoles.includes(requestedRole.toUpperCase()) ||
        userRole === "SUPER_ADMIN" ||
        userRole === "ADMIN")
        ? requestedRole.toUpperCase()
        : userRole;

    let allowedSiteIds: string[] | undefined = undefined;
    if (effectiveRole === "WRITER" || effectiveRole === "TEAM_LEAD") {
      const accesses = await prisma.siteAccess.findMany({
        where: { userId },
        select: { siteId: true },
      });
      allowedSiteIds = accesses.map((a) => a.siteId);
    }

    type BaseProductWithIncludes = {
      id: string;
      name: string;
      slug: string | null;
      country: string | null;
      isNative: boolean;
      source: string | null;
      siteId: string;
      targetSites: string | null;
      categoryId: string;
      productCategory: string | null;
      trendLink?: string | null;
      trendLevel?: string | null;
      affiliateName?: string | null;
      previewLink?: string | null;
      remarks: string | null;
      addedAt: Date;
      updatedAt: Date | null;
      site?: { id: string; name: string; url: string | null } | null;
      category?: { id: string; name: string } | null;
      addedBy?: { id: string; name: string; role: string | null } | null;
      updatedBy?: { id: string; name: string; role: string | null } | null;
    };

    let baseProduct: BaseProductWithIncludes | null = null;
    if (productId) {
      baseProduct = await prisma.product.findUnique({
        where: { id: productId },
        include: {
          site: { select: { id: true, name: true, url: true } },
          category: { select: { id: true, name: true } },
          addedBy: { select: { id: true, name: true, role: true } },
          updatedBy: { select: { id: true, name: true, role: true } },
        },
      });
    }

    if (!baseProduct && searchName) {
      baseProduct = await prisma.product.findFirst({
        where: {
          OR: [
            { name: searchName },
            { name: searchName.toLowerCase() },
            { name: searchName.toUpperCase() },
          ],
        },
        include: {
          site: { select: { id: true, name: true, url: true } },
          category: { select: { id: true, name: true } },
          addedBy: { select: { id: true, name: true, role: true } },
          updatedBy: { select: { id: true, name: true, role: true } },
        },
        orderBy: { addedAt: "desc" },
      });
    }

    if (!baseProduct) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Retrieve active publishing sites (restricted to assigned SiteAccess for WRITER / TEAM_LEAD)
    const allSites = await prisma.site.findMany({
      where: {
        name: { notIn: ["Product Research", "Product Research Hub"] },
        ...(allowedSiteIds !== undefined ? { id: { in: allowedSiteIds } } : {}),
      },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        url: true,
        allowCountrySpecific: true,
        articlesPerProduct: true,
        countries: true,
      },
    });

    // Find all products that match this product's name (scoped by SiteAccess when applicable)
    const trimmedName = baseProduct.name.trim();
    const existingProducts = await prisma.product.findMany({
      where: {
        OR: [
          { name: trimmedName },
          { name: trimmedName.toLowerCase() },
          { name: trimmedName.toUpperCase() },
        ],
        ...(allowedSiteIds !== undefined ? { siteId: { in: allowedSiteIds } } : {}),
      },
      include: {
        site: { select: { id: true, name: true, url: true } },
        category: { select: { id: true, name: true } },
        addedBy: { select: { id: true, name: true, role: true } },
        updatedBy: { select: { id: true, name: true, role: true } },
        articles: {
          select: {
            id: true,
            status: true,
            country: true,
            articleLink: true,
            completedAt: true,
            startedAt: true,
            productCreatedAt: true,
            writerId: true,
            writer: { select: { id: true, name: true } },
          },
          orderBy: { updatedAt: "desc" },
        },
        linkLogs: {
          include: {
            geos: true,
          },
          orderBy: { addedAt: "desc" },
        },
      },
      orderBy: { addedAt: "desc" },
    });

    // Group by siteId
    const siteProductMap = new Map<string, typeof existingProducts[0]>();
    for (const ep of existingProducts) {
      if (ep.siteId && !siteProductMap.has(ep.siteId)) {
        siteProductMap.set(ep.siteId, ep);
      }
    }

    const researchedTargetsLower = (baseProduct.targetSites || "")
      .toLowerCase()
      .split(/[,|]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const sanitizeSiteLogs = (logs: any[], siteName: string) =>
      (logs || [])
        .map((l: any) => ({
          ...l,
          siteName,
          geos: getValidLogGeos(l),
        }))
        .filter((l: any) => isValidLinkLog(l));

    const siteAvailability = allSites.map((site) => {
      const match = siteProductMap.get(site.id);
      const isTarget = researchedTargetsLower.some(
        (target) =>
          site.name.toLowerCase().includes(target) ||
          target.includes(site.name.toLowerCase())
      );
      const validSiteLogs = match ? sanitizeSiteLogs(match.linkLogs, site.name) : [];
      const formattedArticles = (match?.articles || []).map((a) => ({
        id: a.id,
        country: a.country || null,
        status: normalizeArticleStatus(a.status, a.articleLink),
        writerName: a.writer?.name || "Unassigned",
        writerId: a.writer?.id || null,
        articleLink: a.articleLink || null,
        startedAt: a.startedAt || null,
        completedAt: a.completedAt || null,
        productCreatedAt: a.productCreatedAt || null,
        isWritten: Boolean(
          a.status === "COMPLETED" ||
          a.status === "APPROVED" ||
          a.status === "IN_PROGRESS" ||
          a.status === "REDO" ||
          a.status === "UPDATED" ||
          a.articleLink ||
          a.completedAt ||
          a.writerId
        ),
      }));
      const primaryFormattedArticle = pickPrimaryArticle(formattedArticles);

      return {
        siteId: site.id,
        siteName: site.name,
        siteUrl: site.url,
        allowCountrySpecific: Boolean(site.allowCountrySpecific),
        articlesPerProduct: clampArticlesPerProduct(site.articlesPerProduct ?? 1),
        countries: parseSiteCountries(site.countries),
        isAvailable: Boolean(match),
        isResearchedTarget: isTarget,
        product: match
          ? {
              id: match.id,
              name: match.name,
              slug: match.slug,
              country: match.country,
              categoryId: match.categoryId,
              categoryName: match.category?.name,
              productCategory: match.productCategory,
              previewLink: cleanUrl(match.previewLink),
              trendLink: cleanUrl(match.trendLink),
              addedAt: match.addedAt,
              addedBy: match.addedBy?.name || "Unknown",
              addedByRole: match.addedBy?.role || null,
              researchedBy: match.remarks?.match(/Researched by:\s*([^.\n,]+)/i)?.[1]?.trim() || (match.addedBy?.role === "PRODUCT_RESEARCHER" ? match.addedBy.name : null) || null,
              addedToSiteBy: match.updatedBy?.name || null,
              addedToSiteByRole: match.updatedBy?.role || null,
              updatedAt: match.updatedAt,
              articles: formattedArticles,
              article: primaryFormattedArticle,
              linkCount: validSiteLogs.length,
              linkLogs: validSiteLogs,
            }
          : null,
      };
    });

    const scopedAvailability =
      effectiveRole === "WRITER"
        ? siteAvailability.filter((s) => s.isAvailable)
        : siteAvailability;

    const totalSites = scopedAvailability.length;
    const availableCount = scopedAvailability.filter((s) => s.isAvailable).length;

    const baseResearchedMatch = baseProduct.remarks?.match(/Researched by:\s*([^.\n,]+)/i)?.[1]?.trim();
    let baseResearcher = baseResearchedMatch || (baseProduct.addedBy?.role === "PRODUCT_RESEARCHER" ? baseProduct.addedBy.name : null);

    if (!baseResearcher) {
      const trimmed = baseProduct.name.trim();
      const tm = await prisma.trendmapProduct.findFirst({
        where: {
          OR: [
            { name: trimmed },
            { name: trimmed.toLowerCase() },
            { name: trimmed.toUpperCase() },
          ],
        },
        select: { researchedBy: true, addedBy: { select: { name: true } } },
      });
      if (tm) {
        baseResearcher = tm.researchedBy || tm.addedBy?.name || null;
      }
    }

    return NextResponse.json({
      productName: baseProduct.name,
      baseProductId: baseProduct.id,
      isUnassigned: baseProduct.siteId === null || isResearchSite(baseProduct.site?.name),
      targetSites: baseProduct.targetSites,
      researchedBy: baseResearcher || baseProduct.addedBy?.name || null,
      researchedByRole: baseResearcher ? "Product Researcher" : (baseProduct.addedBy?.role || null),
      addedBy: baseProduct.addedBy?.name || null,
      addedByRole: baseProduct.addedBy?.role || null,
      addedToSiteBy: baseProduct.updatedBy?.name || null,
      addedToSiteByRole: baseProduct.updatedBy?.role || null,
      totalSites,
      availableCount,
      missingCount: totalSites - availableCount,
      sites: scopedAvailability,
      product: {
        id: baseProduct.id,
        name: baseProduct.name,
        slug: baseProduct.slug,
        country: baseProduct.country,
        isNative: baseProduct.isNative,
        source: baseProduct.source,
        siteId: baseProduct.siteId,
        site: baseProduct.site,
        categoryId: baseProduct.categoryId,
        categoryName: baseProduct.category?.name,
        productCategory: baseProduct.productCategory,
        trendLink: cleanUrl(baseProduct.trendLink) || existingProducts.map((p) => cleanUrl(p.trendLink)).find(Boolean) || null,
        trendLevel: baseProduct.trendLevel || "HIGH",
        affiliateName: baseProduct.affiliateName || null,
        previewLink: cleanUrl(baseProduct.previewLink) || existingProducts.map((p) => cleanUrl(p.previewLink)).find(Boolean) || null,
        remarks: baseProduct.remarks || null,
        targetSites: baseProduct.targetSites,
        availableCount,
        missingCount: totalSites - availableCount,
        totalSitesCount: totalSites,
        allProductIds: existingProducts.map((p) => p.id),
      },
    });
  } catch (err: any) {
    console.error("[GET /api/products/:id/site-availability]", err);
    return NextResponse.json(
      { error: err.message || "Internal server error" },
      { status: 500 }
    );
  }
}

// POST /api/products/[id]/site-availability
// Linker action to add/publish this product to a target site
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = session.user.role;
    const userRoles: string[] = (session.user as any)?.roles || (role ? [role] : []);
    const canAdd =
      role === "LINKER" ||
      role === "ADMIN" ||
      role === "SUPER_ADMIN" ||
      role === "PRODUCT_RESEARCHER" ||
      userRoles.includes("LINKER") ||
      userRoles.includes("ADMIN") ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("PRODUCT_RESEARCHER");

    if (!canAdd) {
      return NextResponse.json(
        { error: "Access Denied: Only Linkers, Product Researchers, and Admins can add products to sites." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const productId = id?.trim() || "";

    const body = await req.json();
    const { targetSiteId, targetSiteIds, productName } = body;

    // Handle single or multiple site IDs
    const siteIdsToAdd: string[] = Array.isArray(targetSiteIds) && targetSiteIds.length > 0
      ? targetSiteIds.map(String)
      : targetSiteId
      ? [String(targetSiteId)]
      : [];

    if (siteIdsToAdd.length === 0) {
      return NextResponse.json(
        { error: "Target site ID(s) required." },
        { status: 400 }
      );
    }

    type SourceProductWithIncludes = {
      id: string;
      name: string;
      slug: string | null;
      country: string | null;
      isNative: boolean;
      source: string | null;
      siteId: string;
      targetSites: string | null;
      categoryId: string;
      productCategory: string | null;
      trendLink: string | null;
      trendLevel: string | null;
      affiliateName: string | null;
      previewLink: string | null;
      remarks: string | null;
      addedById: string | null;
      addedAt: Date;
      updatedAt: Date | null;
      category?: { id: string; name: string } | null;
      site?: { id: string; name: string } | null;
      addedBy?: { id: string; name: string; role: string | null } | null;
    };

    let sourceProduct: SourceProductWithIncludes | null = null;
    if (productId) {
      sourceProduct = await prisma.product.findUnique({
        where: { id: productId },
        include: {
          category: true,
          site: true,
          addedBy: { select: { id: true, name: true, role: true } },
        },
      });
    }

    if (!sourceProduct && productName) {
      const pName = String(productName).trim();
      sourceProduct = await prisma.product.findFirst({
        where: {
          OR: [
            { name: pName },
            { name: pName.toLowerCase() },
            { name: pName.toUpperCase() },
          ],
        },
        include: {
          category: true,
          site: true,
          addedBy: { select: { id: true, name: true, role: true } },
        },
        orderBy: { addedAt: "desc" },
      });
    }

    if (!sourceProduct) {
      return NextResponse.json({ error: "Source product not found." }, { status: 404 });
    }

    const createdList: any[] = [];
    const errors: string[] = [];

    let activeUserId: string = session.user.id ? String(session.user.id) : "";
    if (!activeUserId) {
      activeUserId = sourceProduct.addedById || "";
    }
    const existingUser = await prisma.user.findUnique({
      where: { id: activeUserId },
      select: { id: true },
    });
    if (!existingUser) {
      const fallbackUser = await prisma.user.findFirst({ select: { id: true } });
      if (fallbackUser) {
        activeUserId = fallbackUser.id;
      }
    }

    for (const sId of siteIdsToAdd) {
      const targetSite = await prisma.site.findUnique({
        where: { id: sId },
      });
      if (!targetSite) {
        errors.push(`Site #${sId} not found.`);
        continue;
      }

      // Check if product with same name already exists on this site
      const existing = await prisma.product.findFirst({
        where: {
          siteId: sId,
          name: { equals: sourceProduct.name.trim() },
        },
      });

      if (existing) {
        errors.push(`"${sourceProduct.name}" already exists on site "${targetSite.name}".`);
        continue;
      }

      // Find or connect category for this site
      let targetCategory = await prisma.category.findFirst({
        where: {
          id: sourceProduct.categoryId,
        },
        include: { sites: true },
      });

      if (!targetCategory && sourceProduct.category?.name) {
        targetCategory = await prisma.category.findFirst({
          where: { name: sourceProduct.category.name },
          include: { sites: true },
        });
      }

      // Connect category to this site if not connected
      if (targetCategory && !targetCategory.sites.some((s) => s.id === sId)) {
        await prisma.category.update({
          where: { id: targetCategory.id },
          data: {
            sites: { connect: { id: sId } },
          },
        });
      }

      const finalCategoryId = targetCategory ? targetCategory.id : sourceProduct.categoryId;

      // Create or assign product on target site
      let newProduct;
      const isSourceInResearch = sourceProduct.siteId === null || isResearchSite(sourceProduct.site?.name);
      if (isSourceInResearch && createdList.length === 0) {
        newProduct = await prisma.product.update({
          where: { id: sourceProduct.id },
          data: {
            siteId: sId,
            categoryId: finalCategoryId,
            updatedById: activeUserId,
          },
          include: {
            site: { select: { id: true, name: true, url: true } },
            category: { select: { id: true, name: true } },
            addedBy: { select: { id: true, name: true, role: true } },
            updatedBy: { select: { id: true, name: true, role: true } },
          },
        });
      } else {
        newProduct = await prisma.product.create({
          data: {
            name: sourceProduct.name,
            slug: sourceProduct.slug,
            country: sourceProduct.country,
            isNative: sourceProduct.isNative,
            source: sourceProduct.source,
            siteId: sId,
            targetSites: sourceProduct.targetSites,
            categoryId: finalCategoryId,
            productCategory: sourceProduct.productCategory,
            trendLink: sourceProduct.trendLink,
            trendLevel: sourceProduct.trendLevel,
            affiliateName: sourceProduct.affiliateName,
            previewLink: sourceProduct.previewLink,
            remarks: sourceProduct.remarks,
            // Preserve original researcher as addedBy and original research date
            addedById: sourceProduct.addedById,
            addedAt: sourceProduct.addedAt,
            // Record person who clicked "Add to Site" as updatedById
            updatedById: activeUserId,
          },
          include: {
            site: { select: { id: true, name: true, url: true } },
            category: { select: { id: true, name: true } },
            addedBy: { select: { id: true, name: true, role: true } },
            updatedBy: { select: { id: true, name: true, role: true } },
          },
        });
      }

      // Create PENDING article slot(s) respecting targetSite.articlesPerProduct & targetSite.countries
      let existingArticles = await prisma.article.findMany({
        where: { productId: newProduct.id },
      });
      const maxArticles = clampArticlesPerProduct(targetSite.articlesPerProduct ?? 1);
      const siteCountries = parseSiteCountries(targetSite.countries);

      if (existingArticles.length === 0) {
        if (newProduct.country && newProduct.country.trim()) {
          const createdOne = await prisma.article.create({
            data: {
              productId: newProduct.id,
              status: "PENDING",
              country: newProduct.country.trim().toUpperCase(),
            },
          });
          existingArticles = [createdOne];
        } else if (maxArticles > 1) {
          for (let i = 0; i < maxArticles; i++) {
            const createdSlot = await prisma.article.create({
              data: {
                productId: newProduct.id,
                status: "PENDING",
                country: siteCountries[i] || null,
              },
            });
            existingArticles.push(createdSlot);
          }
        } else {
          const createdOne = await prisma.article.create({
            data: {
              productId: newProduct.id,
              status: "PENDING",
              country: null,
            },
          });
          existingArticles = [createdOne];
        }
      }
      const newArticle = existingArticles[0];

      // Record in ArticleHistory for audit trail / site activity
      const adderName = session.user.name || "User";
      const originalResearcher = sourceProduct.addedBy?.name;
      await prisma.articleHistory.create({
        data: {
          articleId: newArticle.id,
          updatedById: activeUserId,
          newStatus: "PENDING",
          notes: `Product added to site "${targetSite.name}" by ${adderName}${
            originalResearcher ? ` (Researched by: ${originalResearcher})` : ""
          }`,
        },
      });

      // Send real-time notification to writers with access to this site
      const writerAccesses = await prisma.siteAccess.findMany({
        where: { siteId: sId, user: { role: "WRITER" } },
        select: { userId: true },
      });

      for (const wa of writerAccesses) {
        if (wa.userId === activeUserId) continue;
        const notif = await prisma.notification.create({
          data: {
            recipientId: wa.userId,
            senderId: activeUserId,
            type: "PRODUCT_ADDED",
            message: `New product "${newProduct.name}" added to site "${targetSite.name}". Assigned for writing.`,
          },
        });
        await sendRealtimeNotification(wa.userId, notif);
      }

      createdList.push({
        product: newProduct,
        article: newArticle,
        siteName: targetSite.name,
      });
    }

    if (createdList.length === 0 && errors.length > 0) {
      return NextResponse.json({ error: errors.join(" ") }, { status: 400 });
    }

    await Promise.all([
      delByPattern("products:*"),
      delByPattern("articles:*"),
      delByPattern("dashboard:*"),
    ]);

    return NextResponse.json({
      success: true,
      createdCount: createdList.length,
      created: createdList,
      errors: errors.length > 0 ? errors : undefined,
    });
  } catch (err: any) {
    console.error("[POST /api/products/:id/site-availability]", err);
    return NextResponse.json(
      { error: err.message || "Internal server error" },
      { status: 500 }
    );
  }
}

// DELETE /api/products/[id]/site-availability
// Linker / Admin action to unselect/remove product from a target site
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = session.user.role;
    const userRoles: string[] = (session.user as any)?.roles || (role ? [role] : []);
    const canManage =
      role === "LINKER" ||
      role === "ADMIN" ||
      role === "SUPER_ADMIN" ||
      role === "PRODUCT_RESEARCHER" ||
      userRoles.includes("LINKER") ||
      userRoles.includes("ADMIN") ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("PRODUCT_RESEARCHER");

    if (!canManage) {
      return NextResponse.json(
        { error: "Access Denied: You do not have permission to remove products from sites." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const baseProductId = id?.trim() || "";
    const body = await req.json();
    const { targetSiteId, targetProductId, force } = body;

    let prodToDelete: any = null;
    if (targetProductId) {
      prodToDelete = await prisma.product.findUnique({
        where: { id: String(targetProductId) },
        include: {
          site: { select: { id: true, name: true } },
          articles: {
            select: {
              id: true,
              status: true,
              articleLink: true,
              completedAt: true,
              startedAt: true,
              writerId: true,
              writer: { select: { id: true, name: true } },
            },
          },
          linkLogs: { select: { id: true } },
        },
      });
    } else if (targetSiteId) {
      const baseProduct = await prisma.product.findUnique({
        where: { id: baseProductId },
        select: { name: true },
      });
      if (baseProduct) {
        const trimmed = baseProduct.name.trim();
        prodToDelete = await prisma.product.findFirst({
          where: {
            siteId: String(targetSiteId),
            OR: [
              { name: trimmed },
              { name: trimmed.toLowerCase() },
              { name: trimmed.toUpperCase() },
            ],
          },
          include: {
            site: { select: { id: true, name: true } },
            articles: {
              select: {
                id: true,
                status: true,
                articleLink: true,
                completedAt: true,
                startedAt: true,
                writerId: true,
                writer: { select: { id: true, name: true } },
              },
            },
            linkLogs: { select: { id: true } },
          },
        });
      }
    }

    if (!prodToDelete) {
      return NextResponse.json(
        { error: "Product not found on this site." },
        { status: 404 }
      );
    }

    const prodArticles: any[] = Array.isArray(prodToDelete.articles) ? prodToDelete.articles : [];
    const writtenArt = prodArticles.find(
      (a) =>
        a.status === "COMPLETED" ||
        a.status === "APPROVED" ||
        a.status === "IN_PROGRESS" ||
        a.status === "REDO" ||
        a.articleLink ||
        a.completedAt ||
        a.writerId
    );
    const isArticleWritten = Boolean(writtenArt);
    const art = writtenArt || prodArticles[0];

    if (isArticleWritten && !force) {
      return NextResponse.json(
        {
          requiresConfirmation: true,
          isArticleWritten: true,
          articleStatus: art?.status,
          articleWriter: art?.writer?.name || "Unassigned",
          articleLink: art?.articleLink || null,
          siteName: prodToDelete.site?.name || "Site",
          productName: prodToDelete.name,
          targetProductId: prodToDelete.id,
          message: `An article is already ${
            art?.status === "COMPLETED" || art?.status === "APPROVED"
              ? "written/completed"
              : "in progress or assigned"
          } on ${prodToDelete.site?.name}. Removal requires confirming on own risk.`,
        },
        { status: 409 }
      );
    }

    const siteName = prodToDelete.site?.name || "site";
    const productName = prodToDelete.name;

    // Delete the product on this site (cascades article, reviews, link logs)
    await prisma.product.delete({
      where: { id: prodToDelete.id },
    });

    await Promise.all([
      delByPattern("products:*"),
      delByPattern("articles:*"),
      delByPattern("dashboard:*"),
    ]);

    return NextResponse.json({
      success: true,
      message: `Successfully removed "${productName}" from ${siteName}.`,
      deletedProductId: prodToDelete.id,
      deletedSiteId: prodToDelete.siteId,
      wasCurrentModalProduct: prodToDelete.id === baseProductId,
    });
  } catch (err: any) {
    console.error("[DELETE /api/products/:id/site-availability]", err);
    return NextResponse.json(
      { error: err.message || "Internal server error" },
      { status: 500 }
    );
  }
}
