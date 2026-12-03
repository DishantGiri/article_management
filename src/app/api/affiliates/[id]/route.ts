import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { delByPattern } from "@/lib/redis";

// PATCH /api/affiliates/:id - update affiliate name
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
        { error: "Access Denied: Only Admins, Super Admins, Linkers, and Product Researchers can manage affiliates." },
        { status: 403 }
      );
    }

    const { id: idStr } = await params;
    const id = idStr?.trim() || "";
    if (!id) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }

    const body = await req.json();
    const { name, ownerName, ownerIds } = body;

    const currentItem = await prisma.affiliateName.findUnique({
      where: { id },
      include: {
        owners: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      },
    });

    if (!currentItem) {
      return NextResponse.json({ error: "Affiliate not found" }, { status: 404 });
    }

    const trimmedName =
      name !== undefined
        ? String(name).trim().replace(/\s+/g, " ")
        : currentItem.name.trim();
    if (!trimmedName) {
      return NextResponse.json({ error: "Affiliate name is required" }, { status: 400 });
    }

    if (!/^[a-zA-Z0-9 ]+$/.test(trimmedName)) {
      return NextResponse.json(
        { error: "Special characters are not allowed. Only letters, numbers, and spaces are permitted for affiliate names." },
        { status: 400 }
      );
    }

    if (trimmedName.length < 2 || trimmedName.length > 50) {
      return NextResponse.json(
        { error: "Affiliate name must be between 2 and 50 characters." },
        { status: 400 }
      );
    }

    const hasOwnerIds = Array.isArray(ownerIds);
    const cleanOwnerIds: string[] = hasOwnerIds
      ? Array.from(new Set(ownerIds.map((oid: any) => String(oid || "").trim()).filter(Boolean)))
      : currentItem.owners.map((o) => o.id);

    const selectedOwnerRows =
      hasOwnerIds && cleanOwnerIds.length > 0
        ? await prisma.affiliateOwner.findMany({
            where: { id: { in: cleanOwnerIds } },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
          })
        : [];

    const nextOwner = hasOwnerIds
      ? selectedOwnerRows.map((o) => o.name).join(", ") || null
      : ownerName !== undefined
      ? typeof ownerName === "string" && ownerName.trim()
        ? ownerName.trim().replace(/\s+/g, " ")
        : null
      : currentItem.ownerName?.trim() || null;

    const currentOwner = currentItem.ownerName?.trim() || null;
    const currentOwnerIds = currentItem.owners.map((o) => o.id).sort();
    const sortedNextOwnerIds = selectedOwnerRows.map((o) => o.id).sort();
    const ownersSame = hasOwnerIds
      ? currentOwnerIds.length === sortedNextOwnerIds.length &&
        currentOwnerIds.every((oid, idx) => oid === sortedNextOwnerIds[idx])
      : currentOwner === nextOwner;

    if (currentItem.name.trim() === trimmedName && ownersSame) {
      return NextResponse.json(
        { error: `Affiliate "${currentItem.name}" has no changes made.` },
        { status: 400 }
      );
    }

    const existing = await prisma.affiliateName.findFirst({
      where: {
        name: trimmedName,
        id: { not: id },
      },
    });

    if (existing) {
      return NextResponse.json(
        { error: `Affiliate "${existing.name}" already exists` },
        { status: 400 }
      );
    }

    const updated = await prisma.affiliateName.update({
      where: { id },
      data: {
        name: trimmedName,
        ...(hasOwnerIds
          ? {
              ownerName: nextOwner,
              owners: { set: selectedOwnerRows.map((o) => ({ id: o.id })) },
            }
          : ownerName !== undefined
          ? { ownerName: nextOwner }
          : {}),
      },
      include: {
        owners: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      },
    });

    await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);

    return NextResponse.json(updated);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to update affiliate" },
      { status: 500 }
    );
  }
}

// DELETE /api/affiliates/:id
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
        { error: "Access Denied: Only Admins, Super Admins, Linkers, and Product Researchers can manage affiliates." },
        { status: 403 }
      );
    }

    const { id: idStr } = await params;
    const id = idStr?.trim() || "";
    if (!id) {
      return NextResponse.json({ error: "Invalid ID" }, { status: 400 });
    }

    await prisma.affiliateName.delete({
      where: { id },
    });

    await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);

    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to delete affiliate" },
      { status: 500 }
    );
  }
}
