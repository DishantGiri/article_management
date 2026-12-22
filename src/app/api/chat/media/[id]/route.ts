import { NextRequest, NextResponse } from "next/server";
import { readFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser, requireConversationMember } from "@/lib/chat/server";

const MEDIA_DIR = path.join(process.cwd(), "data", "chat-media");

// GET /api/chat/media/[id] - Authenticated download of opaque encrypted attachment bytes
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await params;
  const mediaId = id?.trim();
  if (!mediaId) return NextResponse.json({ error: "Invalid ID" }, { status: 400 });

  const record = await prisma.chatMedia.findUnique({ where: { id: mediaId } });
  if (!record) return NextResponse.json({ error: "Not found" }, { status: 404 });

  const myMember = await requireConversationMember(record.conversationId, me.id);
  if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  // Prevent path traversal
  const safeName = path.basename(record.storageKey);
  const fullPath = path.join(MEDIA_DIR, safeName);

  try {
    const bytes = await readFile(fullPath);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/octet-stream",
        "Cache-Control": "private, max-age=3600",
        "X-Chat-Media-Iv": record.iv,
        "X-Chat-Media-Mime": record.mimeType,
      },
    });
  } catch {
    return NextResponse.json({ error: "Media file unavailable" }, { status: 404 });
  }
}
