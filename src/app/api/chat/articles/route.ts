import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";

// GET /api/chat/articles?q=...&id=... - Viewer-authorized article lookup for /article, /review, and ARTICLE_REF cards.
// Never exposes unpublished bodies, secret preview tokens, or private URLs.
export async function GET(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sp = new URL(req.url).searchParams;
  const idParam = (sp.get("id") || "").trim();
  const q = (sp.get("q") || "").trim();

  const isGlobalManager =
    me.roles.includes("SUPER_ADMIN") ||
    me.roles.includes("ADMIN") ||
    me.roles.includes("TEAM_LEAD");

  const accessWhere = isGlobalManager
    ? {}
    : {
        OR: [
          { writerId: me.id },
          {
            product: {
              site: {
                siteAccess: {
                  some: { userId: me.id },
                },
              },
            },
          },
        ],
      };

  if (idParam) {
    const article = await prisma.article.findFirst({
      where: {
        id: idParam,
        ...accessWhere,
      },
      select: {
        id: true,
        status: true,
        country: true,
        updatedAt: true,
        product: {
          select: {
            id: true,
            name: true,
            site: { select: { id: true, name: true } },
            category: { select: { name: true } },
          },
        },
        writer: { select: { id: true, name: true } },
      },
    });

    if (!article) {
      return NextResponse.json({ available: false, article: null });
    }
    return NextResponse.json({
      available: true,
      article: {
        id: article.id,
        title: article.product?.name || "Article",
        status: article.status,
        siteName: article.product?.site?.name || "Site",
        categoryName: article.product?.category?.name || "",
        country: article.country || null,
        writerName: article.writer?.name || "Unassigned",
        updatedAt: article.updatedAt.toISOString(),
      },
    });
  }

  const rows = await prisma.article.findMany({
    where: {
      ...accessWhere,
      ...(q
        ? {
            product: {
              OR: [
                { name: { contains: q } },
                { site: { name: { contains: q } } },
              ],
            },
          }
        : {}),
    },
    select: {
      id: true,
      status: true,
      country: true,
      updatedAt: true,
      product: {
        select: {
          id: true,
          name: true,
          site: { select: { id: true, name: true } },
          category: { select: { name: true } },
        },
      },
      writer: { select: { id: true, name: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 25,
  });

  return NextResponse.json({
    articles: rows.map((a) => ({
      id: a.id,
      title: a.product?.name || "Article",
      status: a.status,
      siteName: a.product?.site?.name || "Site",
      categoryName: a.product?.category?.name || "",
      country: a.country || null,
      writerName: a.writer?.name || "Unassigned",
      updatedAt: a.updatedAt.toISOString(),
    })),
  });
}
