import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";

// GET /api/affiliates/stats - overview of affiliates, product volume by affiliate, and linker contribution
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = session.user.role;
    // Allow SUPER_ADMIN, ADMIN, and LINKER
    if (role !== "SUPER_ADMIN" && role !== "ADMIN" && role !== "LINKER") {
      return NextResponse.json(
        { error: "Access Denied: Only Admins, Super Admins, and Linkers can view affiliate analytics." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    const siteIdParam = searchParams.get("siteId");
    const siteId = siteIdParam && siteIdParam.trim() ? siteIdParam.trim() : undefined;
    const startDateParam = searchParams.get("startDate");
    const endDateParam = searchParams.get("endDate");

    const dateFilter: { gte?: Date; lte?: Date } = {};
    if (startDateParam) {
      const parts = startDateParam.split("-").map(Number);
      if (parts.length === 3) {
        dateFilter.gte = new Date(parts[0], parts[1] - 1, parts[2], 0, 0, 0, 0);
      } else {
        const start = new Date(startDateParam);
        start.setHours(0, 0, 0, 0);
        dateFilter.gte = start;
      }
    }
    if (endDateParam) {
      const parts = endDateParam.split("-").map(Number);
      if (parts.length === 3) {
        dateFilter.lte = new Date(parts[0], parts[1] - 1, parts[2], 23, 59, 59, 999);
      } else {
        const end = new Date(endDateParam);
        end.setHours(23, 59, 59, 999);
        dateFilter.lte = end;
      }
    }

    const productWhere: any = {};
    if (siteId) productWhere.siteId = siteId;
    if (dateFilter.gte || dateFilter.lte) productWhere.addedAt = dateFilter;

    const [affiliateNames, products, sites, affiliateOwners] = await Promise.all([
      prisma.affiliateName.findMany({
        include: {
          owners: {
            select: { id: true, name: true },
            orderBy: { name: "asc" },
          },
        },
        orderBy: { name: "asc" },
      }),
      prisma.product.findMany({
        where: productWhere,
        include: {
          site: { select: { id: true, name: true } },
          addedBy: { select: { id: true, name: true, email: true, role: true } },
          updatedBy: { select: { id: true, name: true, email: true, role: true } },
          linkLogs: {
            select: {
              id: true,
              status: true,
              affiliateName: true,
              addedById: true,
              addedBy: { select: { id: true, name: true, role: true } },
            },
          },
        },
        orderBy: { addedAt: "desc" },
      }),
      prisma.site.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
      prisma.affiliateOwner.findMany({
        select: { id: true, name: true },
        orderBy: { name: "asc" },
      }),
    ]);

    const affiliateMap = new Map<string, {
      id: string;
      name: string;
      ownerName: string | null;
      owners: Array<{ id: string; name: string }>;
      productCount: number;
      linkersMap: Map<string, {
        userId: string;
        userName: string;
        userEmail?: string;
        userRole: string;
        count: number;
      }>;
      products: Array<{
        id: string;
        name: string;
        slug: string | null;
        siteName: string;
        addedByName: string;
        addedById: string;
        addedByRole: string;
        addedAt: Date;
        updatedByName?: string | null;
        updatedById?: string | null;
        updatedByRole?: string | null;
        updatedAt?: Date | null;
        previewLink: string | null;
        trendLink: string | null;
      }>;
    }>();

    // Initialize all registered affiliate networks
    for (const aff of affiliateNames) {
      const ownersArr = (aff.owners || []).map((o) => ({ id: o.id, name: o.name }));
      const joinedOwnerName =
        ownersArr.length > 0
          ? ownersArr.map((o) => o.name).join(", ")
          : aff.ownerName?.trim() || null;
      affiliateMap.set(aff.name.toLowerCase().trim(), {
        id: aff.id,
        name: aff.name,
        ownerName: joinedOwnerName,
        owners: ownersArr,
        productCount: 0,
        linkersMap: new Map(),
        products: [],
      });
    }

    let totalAffiliateProducts = 0;
    let unassignedProductsCount = 0;
    const linkerMap = new Map<string, {
      userId: string;
      userName: string;
      userEmail?: string;
      userRole: string;
      totalProducts: number;
      affiliateProductsCount: number;
      affiliatesMap: Map<string, number>;
    }>();

    for (const p of products) {
      const rawAff = p.affiliateName ? p.affiliateName.trim() : null;
      const addedByUser = p.addedBy;
      const linkerId = addedByUser?.id || p.addedById || "no-user";
      const linkerName = addedByUser?.name || "No User";
      const linkerRole = addedByUser?.role || "USER";

      if (rawAff) {
        totalAffiliateProducts++;
        const lowerAff = rawAff.toLowerCase();
        let affData = affiliateMap.get(lowerAff);
        if (!affData) {
          const newAffData = {
            id: `unregistered:${lowerAff}`,
            name: rawAff,
            ownerName: null as string | null,
            owners: [] as Array<{ id: string; name: string }>,
            productCount: 0,
            linkersMap: new Map<string, {
              userId: string;
              userName: string;
              userEmail?: string;
              userRole: string;
              count: number;
            }>(),
            products: [] as Array<{
              id: string;
              name: string;
              slug: string | null;
              siteName: string;
              addedByName: string;
              addedById: string;
              addedByRole: string;
              addedAt: Date;
              updatedByName?: string | null;
              updatedById?: string | null;
              updatedByRole?: string | null;
              updatedAt?: Date | null;
              previewLink: string | null;
              trendLink: string | null;
            }>,
          };
          affiliateMap.set(lowerAff, newAffData);
          affData = newAffData;
        }

        affData.productCount++;
        affData.products.push({
          id: p.id,
          name: p.name,
          slug: p.slug,
          siteName: p.site?.name || "Unassigned",
          addedByName: linkerName,
          addedById: linkerId,
          addedByRole: linkerRole,
          addedAt: p.addedAt,
          updatedByName: p.updatedBy?.name || null,
          updatedById: p.updatedBy?.id || null,
          updatedByRole: p.updatedBy?.role || null,
          updatedAt: p.updatedAt || null,
          previewLink: p.previewLink,
          trendLink: p.trendLink,
        });

        // Track linker in this affiliate
        const currentLinkerEntry = affData.linkersMap.get(linkerId) || {
          userId: linkerId,
          userName: linkerName,
          userEmail: addedByUser?.email,
          userRole: linkerRole,
          count: 0,
        };
        currentLinkerEntry.count++;
        affData.linkersMap.set(linkerId, currentLinkerEntry);

        // Track linker overall
        if (!linkerMap.has(linkerId)) {
          linkerMap.set(linkerId, {
            userId: linkerId,
            userName: linkerName,
            userEmail: addedByUser?.email,
            userRole: linkerRole,
            totalProducts: 0,
            affiliateProductsCount: 0,
            affiliatesMap: new Map(),
          });
        }
        const lData = linkerMap.get(linkerId)!;
        lData.affiliateProductsCount++;
        lData.affiliatesMap.set(
          rawAff,
          (lData.affiliatesMap.get(rawAff) || 0) + 1
        );
      } else {
        unassignedProductsCount++;
      }

      if (linkerId) {
        if (!linkerMap.has(linkerId)) {
          linkerMap.set(linkerId, {
            userId: linkerId,
            userName: linkerName,
            userEmail: addedByUser?.email,
            userRole: linkerRole,
            totalProducts: 0,
            affiliateProductsCount: 0,
            affiliatesMap: new Map(),
          });
        }
        linkerMap.get(linkerId)!.totalProducts++;
      }
    }

    const affiliatesList = Array.from(affiliateMap.values())
      .map((a) => ({
        id: a.id,
        name: a.name,
        ownerName: a.ownerName,
        owners: a.owners,
        productCount: a.productCount,
        percentage:
          totalAffiliateProducts > 0
            ? Math.round((a.productCount / totalAffiliateProducts) * 100)
            : 0,
        linkers: Array.from(a.linkersMap.values()).sort((x, y) => y.count - x.count),
        products: a.products,
      }))
      .sort((a, b) => b.productCount - a.productCount);

    // Build Affiliate Owners aggregation (includes standalone registered owners with 0 networks yet)
    const ownerMap = new Map<
      string,
      {
        id: string;
        ownerName: string;
        affiliates: Array<{ id: string; name: string; productCount: number }>;
        productCount: number;
        products: typeof affiliatesList[0]["products"];
      }
    >();

    for (const registeredOwner of affiliateOwners) {
      const key = registeredOwner.name.toLowerCase().trim();
      ownerMap.set(key, {
        id: registeredOwner.id,
        ownerName: registeredOwner.name,
        affiliates: [],
        productCount: 0,
        products: [],
      });
    }

    for (const aff of affiliatesList) {
      const ownerEntries =
        aff.owners && aff.owners.length > 0
          ? aff.owners.map((o) => ({ id: o.id, name: o.name }))
          : aff.ownerName
          ? aff.ownerName
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean)
              .map((name) => ({ id: `legacy:${name.toLowerCase()}`, name }))
          : [];

      for (const ownerObj of ownerEntries) {
        const key = ownerObj.name.toLowerCase().trim();
        if (!ownerMap.has(key)) {
          ownerMap.set(key, {
            id: ownerObj.id,
            ownerName: ownerObj.name,
            affiliates: [],
            productCount: 0,
            products: [],
          });
        }
        const entry = ownerMap.get(key)!;
        if (!entry.affiliates.some((a) => a.name === aff.name)) {
          entry.affiliates.push({ id: aff.id, name: aff.name, productCount: aff.productCount });
          entry.productCount += aff.productCount;
          entry.products.push(...aff.products);
        }
      }
    }

    const ownersList = Array.from(ownerMap.values())
      .map((o) => ({
        id: o.id,
        ownerName: o.ownerName,
        affiliatesCount: o.affiliates.length,
        affiliates: o.affiliates.sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name)),
        productCount: o.productCount,
        percentage:
          totalAffiliateProducts > 0
            ? Math.round((o.productCount / totalAffiliateProducts) * 100)
            : 0,
        products: o.products,
      }))
      .sort((a, b) => b.productCount - a.productCount || b.affiliatesCount - a.affiliatesCount || a.ownerName.localeCompare(b.ownerName));

    const allOwners = affiliateOwners.map((o) => ({ id: o.id, name: o.name }));

    const linkersList = Array.from(linkerMap.values())
      .map((l) => ({
        userId: l.userId,
        userName: l.userName,
        userEmail: l.userEmail,
        userRole: l.userRole,
        totalProducts: l.totalProducts,
        affiliateProductsCount: l.affiliateProductsCount,
        affiliates: Array.from(l.affiliatesMap.entries())
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count),
      }))
      .sort((a, b) => b.affiliateProductsCount - a.affiliateProductsCount);

    const activeAffiliatesCount = affiliatesList.filter((a) => a.productCount > 0).length;
    const unownedAffiliatesCount = affiliatesList.filter(
      (a) => (!a.owners || a.owners.length === 0) && !a.ownerName
    ).length;
    const topAffiliate = affiliatesList.length > 0 ? affiliatesList[0] : null;

    return NextResponse.json({
      summary: {
        totalAffiliates: affiliateNames.length,
        activeAffiliatesCount,
        totalOwners: ownersList.length,
        unownedAffiliatesCount,
        totalAffiliateProducts,
        totalAllProducts: products.length,
        unassignedProductsCount,
        totalContributingLinkers: linkersList.filter((l) => l.affiliateProductsCount > 0).length,
        topAffiliate: topAffiliate && topAffiliate.productCount > 0 ? {
          name: topAffiliate.name,
          count: topAffiliate.productCount,
          percentage: topAffiliate.percentage,
        } : null,
      },
      affiliates: affiliatesList,
      owners: ownersList,
      allOwners,
      linkers: linkersList,
      sites,
    });
  } catch (err: any) {
    console.error("[GET /api/affiliates/stats]", err);
    return NextResponse.json(
      { error: err.message || "Failed to fetch affiliate statistics" },
      { status: 500 }
    );
  }
}
