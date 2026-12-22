import { NextRequest, NextResponse } from "next/server";
import { mkdir, unlink, writeFile } from "fs/promises";
import path from "path";
import crypto from "crypto";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";
import {
  WALLPAPER_MAX_BYTES,
  WALLPAPER_MAX_PHOTOS_PER_USER,
  WALLPAPER_MAX_USER_STORAGE_BYTES,
  validateStaticImageBuffer,
} from "@/lib/chat/image-validator";

// Stored strictly outside public/ so personal backgrounds are never publicly served.
const WALLPAPER_DIR = path.join(process.cwd(), "data", "chat-wallpapers");

/**
 * GET /api/chat/wallpapers/photos
 * Lists only the authenticated user's private uploaded wallpaper photos.
 */
export async function GET() {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [photos, prefs] = await Promise.all([
      prisma.chatWallpaperPhoto.findMany({
        where: { userId: me.id, workspace: me.workspace },
        select: {
          id: true,
          mimeType: true,
          width: true,
          height: true,
          sizeBytes: true,
          thumbStorageKey: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.chatAppearancePreference.findMany({
        where: { userId: me.id, workspace: me.workspace },
        select: { scopeKey: true, configJson: true },
      }),
    ]);

    const referencedIds = new Set<string>();
    for (const p of prefs) {
      if (p.scopeKey === "GLOBAL_MOTION") continue;
      try {
        const cfg = JSON.parse(p.configJson);
        if (cfg?.wall === "photo" && typeof cfg?.photoId === "string") {
          referencedIds.add(cfg.photoId);
        }
      } catch {
        // Ignore malformed legacy entry
      }
    }

    const totalBytes = photos.reduce((sum, ph) => sum + ph.sizeBytes, 0);

    return NextResponse.json({
      photos: photos.map((ph) => ({
        id: ph.id,
        mimeType: ph.mimeType,
        width: ph.width,
        height: ph.height,
        sizeBytes: ph.sizeBytes,
        hasThumb: Boolean(ph.thumbStorageKey),
        inUse: referencedIds.has(ph.id),
        createdAt: ph.createdAt,
      })),
      quota: {
        count: photos.length,
        maxCount: WALLPAPER_MAX_PHOTOS_PER_USER,
        totalBytes,
        maxBytes: WALLPAPER_MAX_USER_STORAGE_BYTES,
      },
    });
  } catch (error) {
    console.error("[GET /api/chat/wallpapers/photos]", error);
    return NextResponse.json({ error: "Failed to load uploaded wallpapers" }, { status: 500 });
  }
}

/**
 * POST /api/chat/wallpapers/photos
 * Multipart upload: `file` (required) and optional `thumb`.
 * Validates magic bytes, dimensions (<= 20MP), size (<= 8 MiB), rejects animated formats/SVG,
 * enforces per-user quota, and stores outside public/. Never logs image contents.
 */
export async function POST(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let storagePath: string | null = null;
  let thumbPath: string | null = null;

  try {
    // Check user quota before processing bytes
    const existing = await prisma.chatWallpaperPhoto.aggregate({
      where: { userId: me.id, workspace: me.workspace },
      _count: { id: true },
      _sum: { sizeBytes: true },
    });

    if ((existing._count.id || 0) >= WALLPAPER_MAX_PHOTOS_PER_USER) {
      return NextResponse.json(
        { error: `Maximum ${WALLPAPER_MAX_PHOTOS_PER_USER} saved photos reached. Remove an old photo first.` },
        { status: 429 }
      );
    }

    const form = await req.formData();
    const file = form.get("file");
    const thumb = form.get("thumb");

    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: "Image file is required" }, { status: 400 });
    }

    if (file.size === 0 || file.size > WALLPAPER_MAX_BYTES) {
      return NextResponse.json({ error: "Image must be between 1 byte and 8 MiB" }, { status: 413 });
    }

    const fileBuf = Buffer.from(await file.arrayBuffer());
    const validated = validateStaticImageBuffer(fileBuf);
    if (!validated.ok) {
      return NextResponse.json({ error: validated.reason }, { status: 400 });
    }

    let thumbBuf: Buffer | null = null;
    if (thumb instanceof Blob && thumb.size > 0 && thumb.size <= 512 * 1024) {
      const candidate = Buffer.from(await thumb.arrayBuffer());
      const thumbCheck = validateStaticImageBuffer(candidate);
      if (thumbCheck.ok) {
        thumbBuf = candidate;
      }
    }

    const newTotalBytes = (existing._sum.sizeBytes || 0) + fileBuf.length + (thumbBuf?.length || 0);
    if (newTotalBytes > WALLPAPER_MAX_USER_STORAGE_BYTES) {
      return NextResponse.json(
        { error: "Storage quota exceeded (40 MiB max). Remove an older photo first." },
        { status: 413 }
      );
    }

    await mkdir(WALLPAPER_DIR, { recursive: true });
    const storageKey = `${crypto.randomUUID()}.bin`;
    storagePath = path.join(WALLPAPER_DIR, storageKey);
    await writeFile(storagePath, fileBuf);

    let thumbStorageKey: string | null = null;
    if (thumbBuf) {
      thumbStorageKey = `${crypto.randomUUID()}.thumb.bin`;
      thumbPath = path.join(WALLPAPER_DIR, thumbStorageKey);
      await writeFile(thumbPath, thumbBuf);
    }

    const record = await prisma.chatWallpaperPhoto.create({
      data: {
        userId: me.id,
        workspace: me.workspace,
        storageKey,
        thumbStorageKey,
        mimeType: validated.mimeType,
        width: validated.width,
        height: validated.height,
        sizeBytes: fileBuf.length + (thumbBuf?.length || 0),
      },
      select: {
        id: true,
        mimeType: true,
        width: true,
        height: true,
        sizeBytes: true,
        thumbStorageKey: true,
        createdAt: true,
      },
    });

    return NextResponse.json(
      {
        photo: {
          id: record.id,
          mimeType: record.mimeType,
          width: record.width,
          height: record.height,
          sizeBytes: record.sizeBytes,
          hasThumb: Boolean(record.thumbStorageKey),
          inUse: false,
          createdAt: record.createdAt,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    // Clean up orphaned disk files on failure
    if (storagePath) await unlink(storagePath).catch(() => {});
    if (thumbPath) await unlink(thumbPath).catch(() => {});
    console.error("[POST /api/chat/wallpapers/photos]", error instanceof Error ? error.message : "Upload error");
    return NextResponse.json({ error: "Failed to upload background photo" }, { status: 500 });
  }
}
