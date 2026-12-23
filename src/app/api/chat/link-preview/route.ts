import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedChatUser } from "@/lib/chat/server";

interface LinkPreviewData {
  url: string;
  title: string | null;
  description: string | null;
  image: string | null;
  favicon: string | null;
  siteName: string | null;
}

const previewCache = new Map<string, { data: LinkPreviewData; expiresAt: number }>();
const CACHE_TTL_MS = 15 * 60 * 1000;

function isPrivateOrBlockedHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    h === "localhost" ||
    h === "::1" ||
    h.endsWith(".local") ||
    h.endsWith(".internal") ||
    h.startsWith("127.") ||
    h.startsWith("10.") ||
    h.startsWith("192.168.") ||
    h.startsWith("169.254.") ||
    h.startsWith("0.")
  ) {
    return true;
  }
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .trim();
}

function extractMetaTag(html: string, keys: string[]): string | null {
  for (const key of keys) {
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const r1 = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i"
    );
    const m1 = html.match(r1);
    if (m1?.[1]) return decodeHtmlEntities(m1[1]);

    const r2 = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      "i"
    );
    const m2 = html.match(r2);
    if (m2?.[1]) return decodeHtmlEntities(m2[1]);
  }
  return null;
}

function resolveMaybeRelative(raw: string | null, base: URL): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw, base);
    if (u.protocol === "http:" || u.protocol === "https:") return u.toString();
    return null;
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  const me = await getAuthenticatedChatUser();
  if (!me) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const rawUrl = new URL(req.url).searchParams.get("url")?.trim() || "";
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return NextResponse.json({ error: "Unsupported protocol" }, { status: 400 });
  }
  if (isPrivateOrBlockedHost(parsed.hostname)) {
    return NextResponse.json({ error: "Blocked host" }, { status: 400 });
  }

  const cacheKey = parsed.toString();
  const cached = previewCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return NextResponse.json({ preview: cached.data });
  }

  const fallbackFavicon = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(
    parsed.hostname
  )}&sz=64`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);

  try {
    const res = await fetch(cacheKey, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; LinkPreviewBot/1.0; +https://dailyworkreport.com)",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    const contentType = res.headers.get("content-type") || "";
    if (!res.ok || !contentType.includes("text/html")) {
      const emptyData: LinkPreviewData = {
        url: cacheKey,
        title: null,
        description: null,
        image: null,
        favicon: fallbackFavicon,
        siteName: parsed.hostname.replace(/^www\./, ""),
      };
      return NextResponse.json({ preview: emptyData });
    }

    const rawText = await res.text();
    const html = rawText.slice(0, 150000);

    let title =
      extractMetaTag(html, ["og:title", "twitter:title"]) ||
      (() => {
        const tm = html.match(/<title[^>]*>([^<]+)<\/title>/i);
        return tm?.[1] ? decodeHtmlEntities(tm[1]) : null;
      })();

    // Clean common Google Docs/Sheets title suffixes
    if (title) {
      title = title
        .replace(/\s*-\s*Google Sheets$/i, "")
        .replace(/\s*-\s*Google Docs$/i, "")
        .replace(/\s*-\s*Google Slides$/i, "")
        .replace(/\s*-\s*Google Forms$/i, "")
        .replace(/\s*-\s*Google Drive$/i, "")
        .trim();
      if (/^Sign in\s*-\s*Google Accounts$/i.test(title) || /^Google Docs$/i.test(title)) {
        title = null;
      }
    }

    const description = extractMetaTag(html, ["og:description", "twitter:description", "description"]);
    const rawImage = extractMetaTag(html, ["og:image", "twitter:image", "twitter:image:src"]);
    const image = resolveMaybeRelative(rawImage, parsed);
    const siteName =
      extractMetaTag(html, ["og:site_name"]) || parsed.hostname.replace(/^www\./, "");

    const iconMatch = html.match(
      /<link[^>]+rel=["'](?:shortcut\s+)?icon["'][^>]+href=["']([^"']+)["']/i
    );
    const favicon = resolveMaybeRelative(iconMatch?.[1] || null, parsed) || fallbackFavicon;

    const data: LinkPreviewData = {
      url: cacheKey,
      title: title || null,
      description: description || null,
      image,
      favicon,
      siteName,
    };

    if (previewCache.size > 300) {
      const firstKey = previewCache.keys().next().value;
      if (firstKey) previewCache.delete(firstKey);
    }
    previewCache.set(cacheKey, { data, expiresAt: Date.now() + CACHE_TTL_MS });

    return NextResponse.json({ preview: data });
  } catch {
    return NextResponse.json({
      preview: {
        url: cacheKey,
        title: null,
        description: null,
        image: null,
        favicon: fallbackFavicon,
        siteName: parsed.hostname.replace(/^www\./, ""),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}
