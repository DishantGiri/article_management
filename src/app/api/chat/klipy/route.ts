import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getAuthenticatedChatUser } from "@/lib/chat/server";
import type { ContentFilterLevel, KlipyMediaItem, KlipyMediaKind } from "@/lib/chat/klipy-types";

const KLIPY_BASE = "https://api.klipy.com/api/v1";

const ENDPOINT_MAP = {
  gifs: { segment: "gifs", kind: "gif" as KlipyMediaKind },
  stickers: { segment: "stickers", kind: "sticker" as KlipyMediaKind },
  memes: { segment: "static-memes", kind: "meme" as KlipyMediaKind },
} as const;

const ALLOWED_FILTERS = new Set<ContentFilterLevel>(["high", "medium", "low", "off"]);

interface KlipyRendition {
  url?: string;
  width?: number;
  height?: number;
}

interface KlipyRawItem {
  id?: string | number;
  slug?: string;
  title?: string;
  blur_preview?: string;
  file?: {
    hd?: Record<string, KlipyRendition>;
    md?: Record<string, KlipyRendition>;
    sm?: Record<string, KlipyRendition>;
    xs?: Record<string, KlipyRendition>;
  };
}

function isSafeHttpsUrl(raw?: string): raw is string {
  if (!raw || typeof raw !== "string") return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function pickRendition(
  tier: Record<string, KlipyRendition> | undefined,
  order: string[]
): KlipyRendition | null {
  if (!tier) return null;
  for (const fmt of order) {
    const candidate = tier[fmt];
    if (candidate && isSafeHttpsUrl(candidate.url)) {
      return candidate;
    }
  }
  return null;
}

function normalizeKlipyItem(raw: KlipyRawItem, kind: KlipyMediaKind): KlipyMediaItem | null {
  if (!raw?.id || !raw.file) return null;

  // Lightweight rendition for fast grid scrolling
  const preview =
    kind === "meme"
      ? pickRendition(raw.file.sm, ["webp", "png"]) || pickRendition(raw.file.md, ["webp", "png"])
      : pickRendition(raw.file.sm, ["webp", "gif", "png"]) ||
        pickRendition(raw.file.xs, ["webp", "gif", "png"]) ||
        pickRendition(raw.file.md, ["webp", "gif", "png"]);

  // Balanced high-quality rendition for message bubbles
  const full =
    kind === "meme"
      ? pickRendition(raw.file.md, ["webp", "png"]) || pickRendition(raw.file.hd, ["webp", "png"])
      : pickRendition(raw.file.md, ["webp", "gif", "png"]) ||
        pickRendition(raw.file.hd, ["webp", "gif", "png"]) ||
        preview;

  const still =
    pickRendition(raw.file.sm, ["jpg", "png"]) ||
    pickRendition(raw.file.md, ["jpg", "png"]);

  if (!preview?.url || !full?.url) return null;

  return {
    id: String(raw.id),
    slug: String(raw.slug || raw.id),
    title: String(raw.title || kind.toUpperCase()).slice(0, 120),
    kind,
    previewUrl: preview.url,
    fullUrl: full.url,
    stillUrl: still?.url || undefined,
    width: Math.max(1, Number(full.width || preview.width) || 320),
    height: Math.max(1, Number(full.height || preview.height) || 240),
    provider: "KLIPY",
  };
}

/**
 * GET /api/chat/klipy?kind=gifs|stickers|memes&q=...&page=1&per_page=24&content_filter=medium
 * Authenticated server-side proxy to KLIPY API.
 * - Keeps KLIPY_API_KEY strictly on the server.
 * - Never sends private chat messages or conversation history.
 * - Sends an anonymized customer_id hash only.
 */
export async function GET(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const apiKey = process.env.KLIPY_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "KLIPY_API_KEY is not configured on the server." },
      { status: 503 }
    );
  }

  const sp = req.nextUrl.searchParams;
  const rawKind = (sp.get("kind") || "gifs").toLowerCase();
  const mapping =
    rawKind === "stickers"
      ? ENDPOINT_MAP.stickers
      : rawKind === "memes"
      ? ENDPOINT_MAP.memes
      : ENDPOINT_MAP.gifs;

  const q = (sp.get("q") || "").trim().slice(0, 100);
  const page = Math.min(50, Math.max(1, Math.round(Number(sp.get("page")) || 1)));
  const perPage = Math.min(40, Math.max(8, Math.round(Number(sp.get("per_page")) || 24)));
  const rawFilter = (sp.get("content_filter") || "medium").toLowerCase() as ContentFilterLevel;
  const contentFilter: ContentFilterLevel = ALLOWED_FILTERS.has(rawFilter) ? rawFilter : "medium";

  // Anonymize user identity so KLIPY never receives internal user IDs or emails
  const anonCustomerId = crypto.createHash("sha256").update(`${me.id}:klipy`).digest("hex").slice(0, 16);

  const action = q ? "search" : "trending";
  const url = new URL(`${KLIPY_BASE}/${encodeURIComponent(apiKey)}/${mapping.segment}/${action}`);
  url.searchParams.set("page", String(page));
  url.searchParams.set("per_page", String(perPage));
  url.searchParams.set("customer_id", anonCustomerId);
  url.searchParams.set("content_filter", contentFilter);
  if (q) {
    url.searchParams.set("q", q);
  }

  try {
    const upstream = await fetch(url.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
      cache: "no-store",
    });

    if (upstream.status === 429) {
      return NextResponse.json({ error: "KLIPY rate limit reached. Please try again shortly." }, { status: 429 });
    }
    if (!upstream.ok) {
      return NextResponse.json({ error: "Failed to fetch media from KLIPY" }, { status: 502 });
    }

    const json = await upstream.json();
    const rawList: KlipyRawItem[] = Array.isArray(json?.data?.data) ? json.data.data : [];
    const items = rawList
      .map((item) => normalizeKlipyItem(item, mapping.kind))
      .filter((x): x is KlipyMediaItem => Boolean(x));

    const hasMore = Boolean(json?.data?.has_next ?? rawList.length >= perPage);

    return NextResponse.json({
      items,
      page,
      perPage,
      hasMore,
      provider: "KLIPY",
    });
  } catch (error) {
    console.error("[GET /api/chat/klipy]", error instanceof Error ? error.message : "Network error");
    return NextResponse.json({ error: "Could not reach KLIPY service" }, { status: 502 });
  }
}
