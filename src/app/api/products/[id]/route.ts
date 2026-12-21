import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { delByPattern } from "@/lib/redis";
import { deleteProductFromEs, syncProductToEs } from "@/lib/elasticsearch";
import { broadcastRealtimeEvent } from "@/lib/notifier";

// GET /api/products/[id] - retrieve product details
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
    const product = await prisma.product.findUnique({
      where: { id },
      include: {
        site: { select: { id: true, name: true } },
        category: { select: { id: true, name: true } },
        addedBy: { select: { id: true, name: true, role: true } },
        updatedBy: { select: { id: true, name: true, role: true } },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Role site-access check for WRITER and TEAM_LEAD
    const userId = String(session.user.id);
    const userRole = session.user.role;
    const rawRoles: string[] = (session.user as any)?.roles || [];
    const candidateRoles: string[] = [...rawRoles, userRole || ""].filter(Boolean);
    const normalizedUserRoles = Array.from(new Set(candidateRoles.map((r) => r.toUpperCase())));
    const requestedRole = req.nextUrl.searchParams.get("role") || req.nextUrl.searchParams.get("viewRole") || req.cookies.get("active_workspace_role")?.value;
    const effectiveRole = (requestedRole && (normalizedUserRoles.includes(requestedRole.toUpperCase()) || userRole === "SUPER_ADMIN" || userRole === "ADMIN"))
      ? requestedRole.toUpperCase()
      : (userRole || "");

    if (effectiveRole === "WRITER" || effectiveRole === "TEAM_LEAD") {
      const hasAccess = await prisma.siteAccess.findUnique({
        where: {
          userId_siteId: {
            userId,
            siteId: product.siteId,
          },
        },
      });
      if (!hasAccess) {
        return NextResponse.json(
          { error: "Access Denied: You do not have access to products on this site." },
          { status: 403 }
        );
      }
    }

    return NextResponse.json(product);
  } catch (err) {
    console.error("[GET /api/products/:id]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// PATCH /api/products/[id] - update product details
export async function PATCH(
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
    const canUpdate =
      role === "LINKER" ||
      role === "ADMIN" ||
      role === "SUPER_ADMIN" ||
      role === "PRODUCT_RESEARCHER" ||
      userRoles.includes("LINKER") ||
      userRoles.includes("ADMIN") ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("PRODUCT_RESEARCHER");

    if (!canUpdate) {
      return NextResponse.json(
        { error: "Access Denied: Only Linkers, Product Researchers, Admins, and Super Admins can update products." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const body = await req.json();
    const {
      name,
      slug,
      siteId,
      categoryId,
      productCategory,
      trendLink,
      trendLevel,
      affiliateName,
      previewLink,
      remarks,
      isNative,
      source,
      allProductIds,
      addedById,
      syncHistory = true,
    } = body;

    const existing = await prisma.product.findUnique({
      where: { id },
      include: { site: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (name !== undefined) {
      if (!name || typeof name !== "string" || name.trim().length < 2) {
        return NextResponse.json(
          { error: "Product name must be at least 2 characters." },
          { status: 400 }
        );
      }
    }

    const oldName = existing.name.trim();
    const targetName = name !== undefined ? name.trim() : oldName;
    const explicitIds = Array.isArray(allProductIds)
      ? allProductIds.map((n: any) => String(n || "").trim()).filter(Boolean)
      : [];

    // Find all sibling product records representing this product across all sites
    const siblingProducts = await prisma.product.findMany({
      where: {
        OR: [
          ...(explicitIds.length > 0 ? [{ id: { in: explicitIds } }] : []),
          { id },
          { name: oldName },
          { name: oldName.toLowerCase() },
          { name: oldName.toUpperCase() },
        ],
      },
      select: {
        id: true,
        siteId: true,
        name: true,
        site: { select: { id: true, name: true } },
      },
    });

    const siblingIds = Array.from(new Set(siblingProducts.map((p) => p.id)));
    const siblingSiteIds = Array.from(new Set(siblingProducts.map((p) => p.siteId)));

    const isRenaming = targetName.toLowerCase() !== oldName.toLowerCase();
    const isSingleProduct = siblingIds.length <= 1;
    const targetSiteId = siteId !== undefined ? String(siteId) : existing.siteId;
    const isSiteChanging = isSingleProduct && targetSiteId !== existing.siteId;

    if (isRenaming) {
      // Check if targetName already exists on any of the sites this product is on
      const conflictProducts = await prisma.product.findMany({
        where: {
          id: { notIn: siblingIds },
          siteId: { in: siblingSiteIds },
          OR: [
            { name: targetName },
            { name: targetName.toLowerCase() },
            { name: targetName.toUpperCase() },
          ],
        },
        include: {
          site: { select: { name: true } },
          addedBy: { select: { name: true } },
        },
      });

      const matching = conflictProducts.filter(
        (p) => p.name.trim().toLowerCase() === targetName.toLowerCase()
      );

      if (matching.length > 0) {
        const addedByName = matching[0].addedBy?.name;
        const siteName = matching[0].site?.name;
        const siteSuffix = siteName ? ` on site ${siteName}` : "";
        const errorMsg = `Product "${targetName}" already added by ${addedByName || "another user"}${siteSuffix}.`;

        return NextResponse.json({ error: errorMsg }, { status: 400 });
      }
    }

    if (isSiteChanging) {
      // Check if targetName already exists on the new site
      const conflictOnNewSite = await prisma.product.findMany({
        where: {
          id: { notIn: siblingIds },
          siteId: targetSiteId,
          OR: [
            { name: targetName },
            { name: targetName.toLowerCase() },
            { name: targetName.toUpperCase() },
          ],
        },
        include: {
          site: { select: { name: true } },
          addedBy: { select: { name: true } },
        },
      });

      const matching = conflictOnNewSite.filter(
        (p) => p.name.trim().toLowerCase() === targetName.toLowerCase()
      );

      if (matching.length > 0) {
        const addedByName = matching[0].addedBy?.name;
        const siteName = matching[0].site?.name;
        return NextResponse.json(
          {
            error: `Product "${targetName}" already exists on site ${siteName || targetSiteId} (added by ${
              addedByName || "another user"
            }).`,
          },
          { status: 400 }
        );
      }
    }

    const sanitizedSlug =
      slug !== undefined
        ? slug
          ? slug
              .trim()
              .toLowerCase()
              .replace(/[^\w\s-]/g, "")
              .replace(/[\s_-]+/g, "-")
              .replace(/^-+|-+$/g, "")
          : null
        : name !== undefined
        ? targetName
            .toLowerCase()
            .replace(/[^\w\s-]/g, "")
            .replace(/[\s_-]+/g, "-")
            .replace(/^-+|-+$/g, "")
        : undefined;

    const activeUserId = session?.user?.id ? String(session.user.id) : null;

    let validatedAddedById: string | null | undefined = undefined;
    if (addedById !== undefined) {
      if (role !== "SUPER_ADMIN") {
        return NextResponse.json(
          { error: "Forbidden: Only Super Admin can change the product Added By user." },
          { status: 403 }
        );
      }
      const rawAddedBy = addedById === null ? "" : String(addedById).trim();
      if (!rawAddedBy || rawAddedBy.toUpperCase() === "NONE" || rawAddedBy.toUpperCase() === "NULL") {
        validatedAddedById = null;
      } else {
        const targetAddedUser = await prisma.user.findUnique({
          where: { id: rawAddedBy },
          select: { id: true, name: true },
        });
        if (!targetAddedUser) {
          return NextResponse.json({ error: "Selected Added By user not found." }, { status: 404 });
        }
        validatedAddedById = targetAddedUser.id;
      }
    }

    const updateData: any = {
      ...(name !== undefined ? { name: targetName } : {}),
      ...(sanitizedSlug !== undefined ? { slug: sanitizedSlug } : {}),
      ...(categoryId !== undefined ? { categoryId: String(categoryId) } : {}),
      ...(productCategory !== undefined ? { productCategory: productCategory ? productCategory.trim() : null } : {}),
      ...(source !== undefined ? { source: source ? source.trim() : null } : {}),
      ...(isNative !== undefined ? { isNative: Boolean(isNative) } : {}),
      ...(trendLink !== undefined ? { trendLink: trendLink || null } : {}),
      ...(trendLevel !== undefined ? { trendLevel: trendLevel || "HIGH" } : {}),
      ...(affiliateName !== undefined ? { affiliateName: affiliateName || null } : {}),
      ...(previewLink !== undefined ? { previewLink: previewLink || null } : {}),
      ...(remarks !== undefined ? { remarks: remarks || null } : {}),
      ...(validatedAddedById !== undefined ? { addedById: validatedAddedById } : {}),
      ...(activeUserId ? { updatedById: activeUserId } : {}),
    };

    if (isSingleProduct && isSiteChanging) {
      updateData.siteId = targetSiteId;
    }

    // Synchronize all instances of this product across all sites
    await prisma.product.updateMany({
      where: { id: { in: siblingIds } },
      data: updateData,
    });

    // If Super Admin changed addedById to another user, optionally synchronize matching "Added to site" history attribution
    if (validatedAddedById && validatedAddedById !== existing.addedById && syncHistory !== false) {
      const productArticles = await prisma.article.findMany({
        where: { productId: { in: siblingIds } },
        select: { id: true },
      });
      if (productArticles.length > 0 && existing.addedById) {
        await prisma.articleHistory.updateMany({
          where: {
            articleId: { in: productArticles.map((a) => a.id) },
            updatedById: existing.addedById,
            notes: { contains: "Added to site" },
          },
          data: { updatedById: validatedAddedById },
        });
      }
    }

    // If product name changed, also update denormalized productName on SpecialApproval
    if (isRenaming) {
      const articles = await prisma.article.findMany({
        where: { productId: { in: siblingIds } },
        select: { id: true },
      });
      if (articles.length > 0) {
        await prisma.specialApproval.updateMany({
          where: { articleId: { in: articles.map((a) => a.id) } },
          data: { productName: targetName },
        });
      }
    }

    const updated = await prisma.product.findUnique({
      where: { id },
      include: {
        site: { select: { name: true } },
        category: { select: { name: true } },
        addedBy: { select: { id: true, name: true, role: true } },
        updatedBy: { select: { id: true, name: true, role: true } },
      },
    });

    // Record audit trail entry in ArticleHistory for product changes / Added By reassignment
    if (activeUserId) {
      try {
        const prodChangeNotes: string[] = [];
        if (validatedAddedById !== undefined && validatedAddedById !== existing.addedById) {
          prodChangeNotes.push(
            `Product Added By changed to ${updated?.addedBy?.name || "user"}`
          );
        }
        if (isRenaming) {
          prodChangeNotes.push(`Product renamed from "${existing.name}" to "${targetName}"`);
        }
        if (isSiteChanging && updated?.site?.name) {
          prodChangeNotes.push(`Product site changed to ${updated.site.name}`);
        }
        if (prodChangeNotes.length === 0) {
          prodChangeNotes.push(`Product details updated for "${updated?.name || existing.name}"`);
        }
        const linkedArticles = await prisma.article.findMany({
          where: { productId: { in: siblingIds } },
          select: { id: true, status: true, articleLink: true },
        });
        if (linkedArticles.length > 0) {
          await prisma.articleHistory.createMany({
            data: linkedArticles.map((art) => ({
              articleId: art.id,
              updatedById: activeUserId,
              oldStatus: art.status,
              newStatus: art.status,
              oldLink: art.articleLink,
              newLink: art.articleLink,
              notes: prodChangeNotes.join(", "),
            })),
          });
        }
      } catch (histErr) {
        console.error("Failed to log product update in ArticleHistory:", histErr);
      }
    }

    await Promise.all([
      delByPattern("products:*"),
      delByPattern("articles:*"),
      delByPattern("dashboard:*"),
      delByPattern("history:*"),
      delByPattern("commissions:*"),
      delByPattern("reports:*"),
    ]);

    if (updated?.id) {
      syncProductToEs(updated.id).catch(() => {});
    }

    broadcastRealtimeEvent({
      id: updated?.id || id,
      type: "PRODUCT_UPDATED",
      senderId: activeUserId,
      data: {
        id: updated?.id || id,
        action: "UPDATED",
      },
    }).catch(() => {});

    return NextResponse.json(updated);
  } catch (err) {
    console.error("[PATCH /api/products/:id]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/products/[id] - delete a product (and cascade-deleted related articles and links)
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
    const canDelete =
      role === "LINKER" ||
      role === "ADMIN" ||
      role === "SUPER_ADMIN" ||
      role === "PRODUCT_RESEARCHER" ||
      userRoles.includes("LINKER") ||
      userRoles.includes("ADMIN") ||
      userRoles.includes("SUPER_ADMIN") ||
      userRoles.includes("PRODUCT_RESEARCHER");

    if (!canDelete) {
      return NextResponse.json(
        { error: "Access Denied: Only Linkers, Product Researchers, Admins, and Super Admins can delete products." },
        { status: 403 }
      );
    }

    const { id } = await params;
    const targetId = id?.trim() || "";
    if (!targetId) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const existing = await prisma.product.findUnique({
      where: { id: targetId },
      include: {
        site: { select: { name: true } },
      },
    });

    if (!existing) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    await prisma.product.delete({
      where: { id: targetId },
    });

    await Promise.all([
      delByPattern("products:*"),
      delByPattern("articles:*"),
      delByPattern("dashboard:*"),
    ]);

    deleteProductFromEs(targetId).catch(() => {});

    broadcastRealtimeEvent({
      id: targetId,
      type: "PRODUCT_UPDATED",
      senderId: String(session.user.id),
      data: {
        id: targetId,
        action: "DELETED",
      },
    }).catch(() => {});

    return NextResponse.json({
      success: true,
      message: `Product "${existing.name}" removed successfully.`,
    });
  } catch (err) {
    console.error("[DELETE /api/products/:id]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
