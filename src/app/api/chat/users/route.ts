import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";

// GET /api/chat/users - List eligible approved users + their active device public keys for E2EE key wrapping
export async function GET(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = (new URL(req.url).searchParams.get("q") || "").trim();

  const users = await prisma.user.findMany({
    where: {
      approved: true,
      hasLeftCompany: false,
      ...(q
        ? {
            OR: [
              { name: { contains: q } },
              { email: { contains: q } },
            ],
          }
        : {}),
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      image: true,
      approved: true,
    },
    orderBy: { name: "asc" },
    take: 100,
  });

  const userIds = users.map((u) => u.id);
  const devices = userIds.length
    ? await prisma.chatDevice.findMany({
        where: {
          userId: { in: userIds },
          revokedAt: null,
        },
        select: {
          id: true,
          userId: true,
          publicKeyJwk: true,
          verified: true,
        },
      })
    : [];

  const devicesByUser = new Map<string, typeof devices>();
  for (const d of devices) {
    const list = devicesByUser.get(d.userId) || [];
    list.push(d);
    devicesByUser.set(d.userId, list);
  }

  return NextResponse.json({
    users: users.map((u) => ({
      ...u,
      role: u.role ? String(u.role) : null,
      devices: devicesByUser.get(u.id) || [],
    })),
  });
}
