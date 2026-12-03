import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { sortAffiliatesWithTopPriority } from "@/lib/utils";
import { CANONICAL_AFFILIATES } from "@/lib/canonical-affiliates";
import { delByPattern } from "@/lib/redis";

const DEFAULT_AFFILIATES = [...CANONICAL_AFFILIATES];

// GET /api/affiliates - retrieve all affiliates (and seed defaults if missing)
export async function GET() {
  try {
    let affiliates = await prisma.affiliateName.findMany({
      include: {
        owners: {
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        },
      },
      orderBy: { name: "asc" },
    });

    if (affiliates.length === 0) {
      for (const name of DEFAULT_AFFILIATES) {
        await prisma.affiliateName.create({
          data: { name },
        });
      }
      affiliates = await prisma.affiliateName.findMany({
        include: {
          owners: {
            select: { id: true, name: true },
            orderBy: { name: "asc" },
          },
        },
        orderBy: { name: "asc" },
      });
    }

    const sorted = sortAffiliatesWithTopPriority(affiliates);
    return NextResponse.json(sorted);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to fetch affiliates" },
      { status: 500 }
    );
  }
}

// POST /api/affiliates - add new affiliate name
export async function POST(req: NextRequest) {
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

    const body = await req.json();
    const { name, ownerName, ownerIds, upsertOwner } = body;

    if (!name || !name.trim()) {
      return NextResponse.json(
        { error: "Affiliate name is required" },
        { status: 400 }
      );
    }

    const trimmedName = name.trim().replace(/\s+/g, " ");
    const cleanOwnerIds: string[] = Array.isArray(ownerIds)
      ? Array.from(new Set(ownerIds.map((oid: any) => String(oid || "").trim()).filter(Boolean)))
      : [];

    const selectedOwnerRows =
      cleanOwnerIds.length > 0
        ? await prisma.affiliateOwner.findMany({
            where: { id: { in: cleanOwnerIds } },
            select: { id: true, name: true },
            orderBy: { name: "asc" },
          })
        : [];

    const trimmedOwner =
      selectedOwnerRows.length > 0
        ? selectedOwnerRows.map((o) => o.name).join(", ")
        : typeof ownerName === "string" && ownerName.trim()
        ? ownerName.trim().replace(/\s+/g, " ")
        : null;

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

    const existing = await prisma.affiliateName.findFirst({
      where: { name: trimmedName },
    });

    if (existing) {
      if (upsertOwner) {
        const updated = await prisma.affiliateName.update({
          where: { id: existing.id },
          data: {
            ownerName: trimmedOwner,
            ...(Array.isArray(ownerIds)
              ? { owners: { set: selectedOwnerRows.map((o) => ({ id: o.id })) } }
              : {}),
          },
          include: {
            owners: { select: { id: true, name: true }, orderBy: { name: "asc" } },
          },
        });
        await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);
        return NextResponse.json(updated, { status: 200 });
      }
      return NextResponse.json(
        { error: `Affiliate "${existing.name}" already exists` },
        { status: 400 }
      );
    }

    const created = await prisma.affiliateName.create({
      data: {
        name: trimmedName,
        ownerName: trimmedOwner,
        ...(selectedOwnerRows.length > 0
          ? { owners: { connect: selectedOwnerRows.map((o) => ({ id: o.id })) } }
          : {}),
      },
      include: {
        owners: { select: { id: true, name: true }, orderBy: { name: "asc" } },
      },
    });

    await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to save affiliate" },
      { status: 500 }
    );
  }
}
