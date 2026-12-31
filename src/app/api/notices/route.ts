import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { broadcastRealtimeNotification } from "@/lib/notifier";
import { NoticeCategory } from "@/generated/prisma/client";
import { isUserTargeted } from "@/lib/noticeUtils";
import { fuzzyFilter } from "@/lib/fuzzy";

function normalizeTargetRoles(input: unknown): string | null {
  if (input === "ALL") return "ALL";
  if (Array.isArray(input)) {
    const valid = input
      .map((r) => String(r ?? "").trim().toUpperCase())
      .filter(Boolean);
    if (valid.length === 0) return null;
    if (valid.includes("ALL")) return "ALL";
    return Array.from(new Set(valid)).join(",");
  }
  if (typeof input === "string") {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const parts = trimmed
      .split(",")
      .map((r) => r.trim().toUpperCase())
      .filter(Boolean);
    if (parts.length === 0) return null;
    if (parts.includes("ALL")) return "ALL";
    return Array.from(new Set(parts)).join(",");
  }
  return null;
}

// GET /api/notices - retrieve notices with category filter, role filter & read state
export async function GET(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const currentUserId = String(session.user.id);

    const dbUser = await prisma.user.findUnique({
      where: { id: currentUserId },
      select: { id: true, role: true },
    });

    const currentUserRole = dbUser?.role || session.user.role;
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category");
    const targetRole = searchParams.get("targetRole");
    const search = searchParams.get("search");

    const isAdmin = currentUserRole === "ADMIN" || currentUserRole === "SUPER_ADMIN";

    const where: Record<string, unknown> = {};

    if (category && category !== "ALL") {
      where.category = category as NoticeCategory;
    }

    if (isAdmin && targetRole && targetRole !== "ALL") {
      if (targetRole === "GLOBAL_ALL" || targetRole === "NULL") {
        where.OR = [{ targetRoles: null }, { targetRoles: "ALL" }];
      } else {
        where.targetRoles = { contains: targetRole };
      }
    }

    const notices = await prisma.notice.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        createdBy: {
          select: { id: true, name: true, role: true, image: true },
        },
        acknowledgments: {
          where: { userId: currentUserId },
          select: { id: true, readAt: true },
        },
        _count: {
          select: { acknowledgments: true },
        },
      },
    });

    // If not Admin, filter strictly by targeted roles
    let filteredNotices = isAdmin
      ? notices
      : notices.filter((n) => isUserTargeted(n.targetRoles, currentUserRole));

    // Apply Fuse.js + Double Metaphone + Prefix search across title, content, author & category
    if (search && search.trim()) {
      filteredNotices = fuzzyFilter(filteredNotices, search.trim(), (n) => [
        n.title,
        n.content,
        n.createdBy?.name,
        n.category,
      ]);
    }

    const formatted = filteredNotices.map((notice) => ({
      id: notice.id,
      title: notice.title,
      content: notice.content,
      category: notice.category,
      targetRoles: notice.targetRoles || "ALL",
      createdAt: notice.createdAt,
      updatedAt: notice.updatedAt,
      createdBy: notice.createdBy,
      isRead: notice.acknowledgments.length > 0,
      readAt: notice.acknowledgments[0]?.readAt || null,
      totalAcknowledgments: notice._count.acknowledgments,
    }));

    return NextResponse.json(formatted);
  } catch (err: unknown) {
    console.error("[GET /api/notices]", err);
    const message = err instanceof Error ? err.message : "Failed to fetch notices";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/notices - create a new notice (Admin / Super Admin only)
export async function POST(req: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session || !session.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const role = session.user.role;
    if (role !== "ADMIN" && role !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Forbidden: Only Admins and Super Admins can publish notices." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { title, content, category, targetRoles, targetRole } = body;

    if (!title || !title.trim()) {
      return NextResponse.json({ error: "Notice title is required" }, { status: 400 });
    }

    if (!content || !content.trim()) {
      return NextResponse.json({ error: "Notice content is required" }, { status: 400 });
    }

    const validCategories = ["IMPORTANT", "GENERAL", "SUGGESTION", "URGENT", "ANNOUNCEMENT"];
    const targetCategory = validCategories.includes(category) ? (category as NoticeCategory) : NoticeCategory.GENERAL;

    const rawAudience = targetRoles !== undefined ? targetRoles : targetRole;
    const normalizedRoles =
      rawAudience === undefined ? "ALL" : normalizeTargetRoles(rawAudience);
    if (!normalizedRoles) {
      return NextResponse.json(
        { error: "At least one target audience role must be selected" },
        { status: 400 }
      );
    }

    const created = await prisma.notice.create({
      data: {
        title: title.trim(),
        content: content.trim(),
        category: targetCategory,
        targetRoles: normalizedRoles,
        createdById: String(session.user.id),
      },
      include: {
        createdBy: {
          select: { id: true, name: true, role: true, image: true },
        },
      },
    });

    // Broadcast notice via real-time WebSocket to active users
    await broadcastRealtimeNotification({
      type: "NOTICE_PUBLISHED",
      message: `New Notice: ${created.title}`,
      senderId: String(session.user.id),
      data: {
        id: created.id,
        title: created.title,
        content: created.content,
        category: created.category,
        targetRoles: created.targetRoles,
        createdAt: created.createdAt,
        createdBy: created.createdBy,
      },
    });

    return NextResponse.json(created, { status: 201 });
  } catch (err: unknown) {
    console.error("[POST /api/notices]", err);
    const message = err instanceof Error ? err.message : "Failed to create notice";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
