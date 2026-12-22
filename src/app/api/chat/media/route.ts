import { NextRequest, NextResponse } from "next/server";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser, requireConversationMember } from "@/lib/chat/server";
import { CHAT_MAX_FILE_BYTES, isAllowedChatMime } from "@/lib/chat/types";

const MEDIA_DIR = path.join(process.cwd(), "data", "chat-media");

// POST /api/chat/media - Store an opaque client-encrypted binary attachment outside public/
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const form = await req.formData();
    const conversationId = String(form.get("conversationId") || "").trim();
    const mimeType = String(form.get("mimeType") || "").trim();
    const iv = String(form.get("iv") || "").trim();
    const keyVersion = Math.max(1, Number(form.get("keyVersion")) || 1);
    const durationMsRaw = form.get("durationMs");
    const durationMs = durationMsRaw ? Math.max(0, Math.round(Number(durationMsRaw))) : null;
    const file = form.get("file");

    if (!conversationId || !iv || !(file instanceof Blob)) {
      return NextResponse.json({ error: "conversationId, iv, and encrypted file are required" }, { status: 400 });
    }
    if (!isAllowedChatMime(mimeType)) {
      return NextResponse.json({ error: "Unsupported file type" }, { status: 400 });
    }

    const myMember = await requireConversationMember(conversationId, me.id);
    if (!myMember) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const buf = Buffer.from(await file.arrayBuffer());
    if (buf.length === 0 || buf.length > CHAT_MAX_FILE_BYTES + 1024) {
      return NextResponse.json({ error: "File exceeds 25 MB limit" }, { status: 413 });
    }

    await mkdir(MEDIA_DIR, { recursive: true });
    const isPlain = iv === "PLAIN";
    const storageKey = `${crypto.randomUUID()}.${isPlain ? "bin" : "enc"}`;
    await writeFile(path.join(MEDIA_DIR, storageKey), buf);

    const record = await prisma.chatMedia.create({
      data: {
        conversationId,
        uploaderId: me.id,
        storageKey,
        mimeType,
        sizeBytes: buf.length,
        keyVersion,
        iv,
        durationMs,
      },
    });

    return NextResponse.json(
      {
        media: {
          id: record.id,
          mimeType: record.mimeType,
          sizeBytes: record.sizeBytes,
          keyVersion: record.keyVersion,
          iv: record.iv,
          durationMs: record.durationMs,
          hasThumb: false,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("[POST /api/chat/media]", err);
    return NextResponse.json({ error: "Failed to upload encrypted media" }, { status: 500 });
  }
}
