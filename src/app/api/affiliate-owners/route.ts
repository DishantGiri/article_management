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

// GET /api/affiliate-owners - list all affiliate owners
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const owners = await prisma.affiliateOwner.findMany({
      include: {
        affiliates: {
          select: { id: true, name: true },
          orderBy: { name: "asc" },
        },
      },
      orderBy: { name: "asc" },
    });

    return NextResponse.json(owners);
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to fetch affiliate owners" },
      { status: 500 }
    );
  }
}

// POST /api/affiliate-owners - create a new standalone affiliate owner
export async function POST(req: NextRequest) {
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

    const allExisting = await prisma.affiliateOwner.findMany({
      select: { id: true, name: true },
    });
    const dup = allExisting.find(
      (o) => o.name.trim().toLowerCase() === trimmedName.toLowerCase()
    );
    if (dup) {
      return NextResponse.json(
        { error: `Affiliate owner "${dup.name}" already exists.` },
        { status: 400 }
      );
    }

    const created = await prisma.affiliateOwner.create({
      data: { name: trimmedName },
    });

    await Promise.all([delByPattern("commissions:*"), delByPattern("affiliates:*")]);

    return NextResponse.json(created, { status: 201 });
  } catch (err: any) {
    return NextResponse.json(
      { error: err.message || "Failed to create affiliate owner" },
      { status: 500 }
    );
  }
}
