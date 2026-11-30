import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { deleteTrendmapFromEs, syncTrendmapToEs } from "@/lib/elasticsearch";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const targetId = id?.trim() || "";
    if (!targetId) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const product = await prisma.trendmapProduct.findUnique({
      where: { id: targetId },
      include: {
        addedBy: {
          select: { id: true, name: true, email: true },
        },
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json(product);
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to fetch Trendmap product", details: error.message },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const targetId = id?.trim() || "";
    if (!targetId) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const body = await req.json();

    const data: any = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.productUrl !== undefined) data.productUrl = body.productUrl;
    if (body.competitor !== undefined) data.competitor = body.competitor;
    if (body.searchDemand !== undefined) data.searchDemand = body.searchDemand;
    if (body.demandScore !== undefined) data.demandScore = body.demandScore;
    if (body.demandLevel !== undefined) data.demandLevel = body.demandLevel;
    if (body.category !== undefined) data.category = body.category;
    if (body.market !== undefined) data.market = body.market;
    if (body.researchedBy !== undefined && body.researchedBy !== null && body.researchedBy.trim() !== "") {
      data.researchedBy = body.researchedBy.trim();
    }
    if (body.notes !== undefined) data.notes = body.notes;
    if (body.status !== undefined) data.status = body.status;
    if (body.addedToCatalog !== undefined) data.addedToCatalog = Boolean(body.addedToCatalog);
    if (body.catalogProductId !== undefined) data.catalogProductId = body.catalogProductId ? String(body.catalogProductId) : null;

    const updated = await prisma.trendmapProduct.update({
      where: { id: targetId },
      data,
    });

    // Synchronize all duplicate opportunities for the same product name
    if (body.addedToCatalog !== undefined && updated.name) {
      const syncStatus = Boolean(body.addedToCatalog);
      await prisma.trendmapProduct.updateMany({
        where: {
          name: updated.name,
          id: { not: targetId },
        },
        data: {
          addedToCatalog: syncStatus,
          status: syncStatus ? "ADDED" : "PENDING",
          ...(body.catalogProductId !== undefined ? { catalogProductId: body.catalogProductId ? String(body.catalogProductId) : null } : {}),
        },
      });
    }

    syncTrendmapToEs(updated.id).catch(() => {});

    return NextResponse.json({
      success: true,
      product: updated,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to update Trendmap product", details: error.message },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const targetId = id?.trim() || "";
    if (!targetId) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    // ONLY removes from TrendmapProduct; NEVER removes or affects the catalog Product table!
    await prisma.trendmapProduct.delete({
      where: { id: targetId },
    });

    deleteTrendmapFromEs(targetId).catch(() => {});

    return NextResponse.json({
      success: true,
      message: "Removed opportunity from Trendmap",
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: "Failed to remove product from Trendmap", details: error.message },
      { status: 500 }
    );
  }
}
