import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { delByPattern } from "@/lib/redis";

function canManageAffiliates(session: any): boolean {
  const role = session?.user?.role;
  const userRoles: string[] = session?.user?.roles || (role ? [role] : []);
  return (
    role === "LINKER" ||
    role === "ADMIN" ||
    role === "SUPER_ADMIN" ||
    role === "PRODUCT_RESEARCHER" ||
    userRoles.includes("LINKER") ||
    userRoles.includes("ADMIN") ||
    userRoles.includes("SUPER_ADMIN") ||
    userRoles.includes("PRODUCT_RESEARCHER")
  );
}

async function syncAffiliateOwnerNames(affiliateIds: string[]) {
  if (affiliateIds.length === 0) return;
  const affiliates = await prisma.affiliateName.findMany({
    where: { id: { in: affiliateIds } },
    include: {
      owners: {
        select: { name: true },
        orderBy: { name: "asc" },
      },
    },
  });
  await Promise.all(
    affiliates.map((aff) =>
      prisma.affiliateName.update({
        where: { id: aff.id },
        data: {
          ownerName: aff.owners.map((o) => o.name).join(", ") || null,
        },
      })
    )
  );
}

// PATCH /api/affiliate-owners/:id - rename an affiliate owner
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canManageAffiliates(session)) {
      return NextResponse.json(
        { error: "Access Denied: You do not have permission to manage affiliate owners." },
        { status: 403 }
      );
    }

    const { id: rawId } = await params;
    const id = rawId?.trim() || "";
    if (!id) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }

    const body = await req.json();
    const trimmedName = typeof body.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
    if (!trimmedName) {
      return NextResponse.json({ error: "Affiliate owner name is required" }, { status: 400 });
    }
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      return NextResponse.json(
        { error: "Affiliate owner name must be between 2 and 80 characters." },
        { status: 400 }
      );
    }

    const current = await prisma.affiliateOwner.findUnique({
      where: { id },
      include: { affiliates: { select: { id: true } } },
    });
    if (!current) {
      return NextResponse.json({ error: "Affiliate owner not found" }, { status: 404 });
    }
    if (current.name.trim() === trimmedName) {
      return NextResponse.json({ error: "No changes made." }, { status: 400 });
    }

    const others = await prisma.affiliateOwner.findMany({
      where: { id: { not: id } },
      select: { name: true },
    });
    const dup = others.find(
      (o) => o.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (dup) {
      return NextResponse.json(
        { error: `Affiliate owner "${dup.name}" already exists.` },
        { status: 400 }
      );
    }

    const updated = await prisma.affiliateOwner.update({
      where: { id },
      data: { name: trimmedName },
    });

    await syncAffiliateOwnerNames(current.affiliates.map((a) => a.id));
    await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);

    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update affiliate owner" },
      { status: 500 }
    );
  }
}

// DELETE /api/affiliate-owners/:id - delete an affiliate owner
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!canManageAffiliates(session)) {
      return NextResponse.json(
        { error: "Access Denied: You do not have permission to manage affiliate owners." },
        { status: 403 }
      );
    }

    const { id: rawId } = await params;
    const id = rawId?.trim() || "";
    if (!id) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }

    const existing = await prisma.affiliateOwner.findUnique({
      where: { id },
      include: { affiliates: { select: { id: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Affiliate owner not found" }, { status: 404 });
    }

    const linkedAffiliateIds = existing.affiliates.map((a) => a.id);

    await prisma.affiliateOwner.delete({ where: { id } });
    await syncAffiliateOwnerNames(linkedAffiliateIds);
    await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete affiliate owner" },
      { status: 500 }
    );
  }
}
