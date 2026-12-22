import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedChatUser } from "@/lib/chat/server";

const CRYPTO_BACKUP_SCOPE_KEY = "CRYPTO_BACKUP";

export interface EncryptedBackupEnvelope {
  version: 1;
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string; // base64
  iv: string; // base64
  ciphertext: string; // base64 AES-GCM-256 encrypted JSON of room keys (+ optional device keys)
  keyCount: number;
  updatedAt: string;
}

/**
 * GET /api/chat/devices/backup
 * Returns the authenticated user's encrypted key backup blob (ciphertext only — server never sees passphrase or keys).
 */
export async function GET() {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const row = await prisma.chatAppearancePreference.findUnique({
      where: {
        userId_workspace_scopeKey: {
          userId: me.id,
          workspace: me.workspace,
          scopeKey: CRYPTO_BACKUP_SCOPE_KEY,
        },
      },
      select: {
        configJson: true,
        updatedAt: true,
        version: true,
      },
    });

    if (!row) {
      return NextResponse.json({ exists: false, backup: null });
    }

    const parsed = JSON.parse(row.configJson) as EncryptedBackupEnvelope;
    return NextResponse.json({
      exists: true,
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
      backup: {
        version: 1,
        kdf: parsed.kdf || "PBKDF2-SHA-256",
        iterations: Number(parsed.iterations) || 310000,
        salt: String(parsed.salt || ""),
        iv: String(parsed.iv || ""),
        ciphertext: String(parsed.ciphertext || ""),
        keyCount: Number(parsed.keyCount) || 0,
        updatedAt: parsed.updatedAt || row.updatedAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("[GET /api/chat/devices/backup]", err);
    return NextResponse.json({ error: "Failed to load encrypted backup" }, { status: 500 });
  }
}

/**
 * PUT /api/chat/devices/backup
 * Stores strictly an encrypted PBKDF2 + AES-GCM-256 key backup blob created client-side.
 * Never accepts or stores plaintext encryption keys or recovery passphrases.
 */
export async function PUT(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const body = await req.json();
    const salt = typeof body?.salt === "string" ? body.salt.trim() : "";
    const iv = typeof body?.iv === "string" ? body.iv.trim() : "";
    const ciphertext = typeof body?.ciphertext === "string" ? body.ciphertext.trim() : "";
    const iterations = Math.min(1_000_000, Math.max(100_000, Number(body?.iterations) || 310_000));
    const keyCount = Math.max(0, Math.min(10_000, Number(body?.keyCount) || 0));

    if (!salt || !iv || !ciphertext) {
      return NextResponse.json({ error: "Encrypted backup fields are required" }, { status: 400 });
    }
    if (ciphertext.length > 512_000) {
      return NextResponse.json({ error: "Encrypted backup payload too large" }, { status: 413 });
    }

    const updatedAt = new Date().toISOString();
    const envelope: EncryptedBackupEnvelope = {
      version: 1,
      kdf: "PBKDF2-SHA-256",
      iterations,
      salt,
      iv,
      ciphertext,
      keyCount,
      updatedAt,
    };

    const saved = await prisma.chatAppearancePreference.upsert({
      where: {
        userId_workspace_scopeKey: {
          userId: me.id,
          workspace: me.workspace,
          scopeKey: CRYPTO_BACKUP_SCOPE_KEY,
        },
      },
      create: {
        userId: me.id,
        workspace: me.workspace,
        scopeKey: CRYPTO_BACKUP_SCOPE_KEY,
        configJson: JSON.stringify(envelope),
        version: 1,
      },
      update: {
        configJson: JSON.stringify(envelope),
        version: { increment: 1 },
      },
      select: { version: true, updatedAt: true },
    });

    return NextResponse.json({
      ok: true,
      version: saved.version,
      keyCount,
      updatedAt: saved.updatedAt.toISOString(),
    });
  } catch (err) {
    console.error("[PUT /api/chat/devices/backup]", err);
    return NextResponse.json({ error: "Failed to save encrypted backup" }, { status: 500 });
  }
}

/**
 * DELETE /api/chat/devices/backup
 * Removes the stored encrypted backup blob (does not delete any messages or local keys).
 */
export async function DELETE() {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    await prisma.chatAppearancePreference.deleteMany({
      where: {
        userId: me.id,
        workspace: me.workspace,
        scopeKey: CRYPTO_BACKUP_SCOPE_KEY,
      },
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[DELETE /api/chat/devices/backup]", err);
    return NextResponse.json({ error: "Failed to remove encrypted backup" }, { status: 500 });
  }
}
