import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { slugifySite } from "@/lib/siteUtils";
import { delByPattern } from "@/lib/redis";
import {
  clampArticlesPerProduct,
  parseSiteCountries,
  serializeSiteCountries,
} from "@/lib/geo-constants";

// GET /api/sites/[id] - retrieve site details and all articles by ID or slug
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: identifier } = await params;
    const userRole = session.user.role;
    const userId = String(session.user.id);

    const rawRoles: string[] = (session.user as any)?.roles || [];
    const candidateRoles: string[] = [...rawRoles, userRole || ""].filter(Boolean);
    const normalizedUserRoles = Array.from(new Set(candidateRoles.map((r) => r.toUpperCase())));
    const requestedRole = req.nextUrl.searchParams.get("role") || req.nextUrl.searchParams.get("viewRole") || req.cookies.get("active_workspace_role")?.value;
    const effectiveRole = (requestedRole && (normalizedUserRoles.includes(requestedRole.toUpperCase()) || userRole === "SUPER_ADMIN" || userRole === "ADMIN"))
      ? requestedRole.toUpperCase()
      : (userRole || "");

    // 1. Locate the site either by ID or by slug/name
    let site = await prisma.site.findUnique({
      where: { id: identifier.trim() },
      include: {
        categories: { select: { id: true, name: true } },
      },
    });

    if (!site) {
      // Find all sites and match by slugified name or raw lowercase name
      const allSites = await prisma.site.findMany({
        include: {
          categories: { select: { id: true, name: true } },
        },
      });
      const targetSlug = identifier.trim().toLowerCase();
      site = allSites.find(
        (s) =>
          slugifySite(s.name) === targetSlug ||
          s.name.trim().toLowerCase() === targetSlug
      ) ?? null;
    }

    if (!site) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }

    // 2. Permission Check:
    // Admin & Super Admin can view all sites.
    // Team Lead and Writer can only view their assigned sites.
    if (effectiveRole === "WRITER" || effectiveRole === "TEAM_LEAD") {
      const access = await prisma.siteAccess.findUnique({
        where: {
          userId_siteId: {
            userId,
            siteId: site.id,
          },
        },
      });

      if (!access) {
        return NextResponse.json(
          {
            error: "Access Denied: You are not assigned to this site.",
            siteName: site.name,
            role: effectiveRole,
          },
          { status: 403 }
        );
      }
    }

    // 3. Fetch all articles for this site
    const articles = await prisma.article.findMany({
      where: {
        product: {
          siteId: site.id,
        },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            productCategory: true,
            trendLevel: true,
            trendLink: true,
            previewLink: true,
            affiliateName: true,
            addedAt: true,
            category: { select: { id: true, name: true } },
          },
        },
        writer: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            image: true,
          },
        },
      },
      orderBy: [
        { completedAt: "desc" },
        { updatedAt: "desc" },
      ],
    });

    // 4. Format articles and calculate stats
    const formattedArticles = articles.map((art) => ({
      id: art.id,
      articleName: art.product.name,
      articleLink: art.articleLink || null,
      status: art.status,
      writer: art.writer
        ? {
          id: art.writer.id,
          name: art.writer.name,
          email: art.writer.email,
          role: art.writer.role,
          image: art.writer.image,
        }
        : null,
      dateOfPosting: art.completedAt || art.productCreatedAt || null,
      startedAt: art.startedAt,
      completedAt: art.completedAt,
      updatedAt: art.updatedAt,
      addedAt: art.product.addedAt,
      productCategory: art.product.productCategory || art.product.category?.name || "General",
      productId: art.product.id,
    }));

    const stats = {
      total: articles.length,
      completed: articles.filter((a) => a.status === "COMPLETED" || a.status === "APPROVED").length,
      inProgress: articles.filter((a) => a.status === "IN_PROGRESS").length,
      pending: articles.filter((a) => a.status === "PENDING").length,
      redo: articles.filter((a) => a.status === "REDO").length,
    };

    return NextResponse.json({
      site: {
        id: site.id,
        name: site.name,
        slug: slugifySite(site.name),
        url: site.url,
        bridgeUrl: site.bridgeUrl,
        allowCountrySpecific: site.allowCountrySpecific ?? false,
        articlesPerProduct: site.articlesPerProduct ?? 1,
        countries: parseSiteCountries(site.countries),
        categories: site.categories,
        createdAt: site.createdAt,
      },
      stats,
      articles: formattedArticles,
    });
  } catch (err: any) {
    console.error("[GET /api/sites/[id]]", err);
    return NextResponse.json(
      { error: err.message || "Failed to load site articles" },
      { status: 500 }
    );
  }
}

// PATCH /api/sites/[id] - update site (Admin / Super Admin / Linker)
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
    if (role !== "SUPER_ADMIN" && role !== "ADMIN" && role !== "LINKER") {
      return NextResponse.json({ error: "Forbidden: Site modification is restricted to Admin and Linker roles" }, { status: 403 });
    }

    const { id: idStr } = await params;
    const siteId = idStr?.trim() || "";
    if (!siteId) {
      return NextResponse.json({ error: "Invalid site ID" }, { status: 400 });
    }

    const body = await req.json();
    const { name, url, bridgeUrl, categoryIds, allowCountrySpecific, articlesPerProduct, countries } = body;

    const currentSite = await prisma.site.findUnique({
      where: { id: siteId },
      include: { categories: { select: { id: true } } },
    });

    if (!currentSite) {
      return NextResponse.json({ error: "Site not found" }, { status: 404 });
    }

    if (name !== undefined) {
      const checkName = typeof name === "string" ? name.trim().replace(/\s+/g, " ") : "";
      if (!checkName) {
        return NextResponse.json({ error: "Site name is required" }, { status: 400 });
      }
      if (!/^[a-zA-Z0-9 ]+$/.test(checkName)) {
        return NextResponse.json(
          { error: "Special characters are not allowed. Only letters, numbers, and spaces are permitted for site names." },
          { status: 400 }
        );
      }
    }

    const trimmedName = name !== undefined ? (typeof name === "string" ? name.trim().replace(/\s+/g, " ") : currentSite.name) : currentSite.name;
    const trimmedUrl = url !== undefined ? (url ? url.trim() : null) : currentSite.url;
    const trimmedBridgeUrl = bridgeUrl !== undefined ? (typeof bridgeUrl === "string" && bridgeUrl.trim() ? bridgeUrl.trim() : null) : currentSite.bridgeUrl;
    const currentCatIds = currentSite.categories.map((c) => c.id).sort();
    const newCatIds = Array.isArray(categoryIds)
      ? [...categoryIds].map(String).sort()
      : currentCatIds;

    const nameSame = trimmedName === currentSite.name;
    const urlSame = (trimmedUrl || null) === (currentSite.url || null);
    const bridgeUrlSame = (trimmedBridgeUrl || null) === (currentSite.bridgeUrl || null);
    const categoriesSame =
      currentCatIds.length === newCatIds.length &&
      currentCatIds.every((cid, idx) => cid === newCatIds[idx]);
    const nextArticlesPerProduct =
      articlesPerProduct !== undefined
        ? clampArticlesPerProduct(articlesPerProduct)
        : (currentSite.articlesPerProduct ?? 1);
    const currentCountries = parseSiteCountries(currentSite.countries);
    const nextCountries =
      countries !== undefined ? parseSiteCountries(countries) : currentCountries;
    const nextSerializedCountries = serializeSiteCountries(nextCountries);
    const nextCountrySpecific =
      allowCountrySpecific !== undefined
        ? Boolean(allowCountrySpecific) || nextArticlesPerProduct > 1 || nextCountries.length > 0
        : Boolean(currentSite.allowCountrySpecific) || nextArticlesPerProduct > 1 || nextCountries.length > 0;

    const countrySpecificSame =
      nextCountrySpecific === Boolean(currentSite.allowCountrySpecific);
    const articlesPerProductSame =
      nextArticlesPerProduct === (currentSite.articlesPerProduct ?? 1);
    const countriesSame =
      currentCountries.length === nextCountries.length &&
      currentCountries.every((c, idx) => c === nextCountries[idx]);

    if (
      nameSame &&
      urlSame &&
      bridgeUrlSame &&
      categoriesSame &&
      countrySpecificSame &&
      articlesPerProductSame &&
      countriesSame
    ) {
      return NextResponse.json({ error: "No changes made." }, { status: 400 });
    }

    const updated = await prisma.site.update({
      where: { id: siteId },
      data: {
        ...(name ? { name: trimmedName } : {}),
        ...(url !== undefined ? { url: trimmedUrl } : {}),
        ...(bridgeUrl !== undefined ? { bridgeUrl: trimmedBridgeUrl } : {}),
        allowCountrySpecific: nextCountrySpecific,
        articlesPerProduct: nextArticlesPerProduct,
        ...(countries !== undefined ? { countries: nextSerializedCountries } : {}),
        ...(Array.isArray(categoryIds)
          ? { categories: { set: categoryIds.map((cid: string) => ({ id: String(cid) })) } }
          : {}),
      },
    });

    await Promise.all([
      delByPattern("sites:*"),
      delByPattern("dashboard:*"),
      delByPattern("articles:*"),
      delByPattern("products:*"),
      delByPattern("commissions:*"),
    ]);

    return NextResponse.json({
      ...updated,
      articlesPerProduct: updated.articlesPerProduct ?? 1,
      countries: parseSiteCountries(updated.countries),
    });
  } catch (err) {
    console.error("[PATCH /api/sites/[id]]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// DELETE /api/sites/[id] - delete site (Admin / Super Admin / Linker)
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
    if (role !== "SUPER_ADMIN" && role !== "ADMIN" && role !== "LINKER") {
      return NextResponse.json({ error: "Forbidden: Site deletion is restricted to Admin and Linker roles" }, { status: 403 });
    }

    const { id } = await params;

    await prisma.site.delete({
      where: { id: id.trim() },
    });

    await Promise.all([
      delByPattern("sites:*"),
      delByPattern("dashboard:*"),
      delByPattern("commissions:*"),
    ]);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("[DELETE /api/sites/[id]]", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
