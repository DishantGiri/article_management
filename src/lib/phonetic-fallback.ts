import { prisma } from "@/lib/prisma";
import { cached } from "@/lib/redis";
import type { EsEntityType } from "@/lib/elasticsearch";
import { extractPhoneticWords, getTextPhoneticCodes, getWordPhonetics, matchPhoneticCodeGroups } from "@/lib/phonetic";

interface PhoneticIndexEntry {
  id: string;
  codes: string[];
}

const CACHE_TTL_SECONDS = 120;

const CACHE_KEY_BY_ENTITY: Record<EsEntityType, string> = {
  products: "products:phonetic-index",
  articles: "articles:phonetic-index",
  links: "links:phonetic-index",
  trendmap_products: "trendmap:phonetic-index",
};

async function loadPhoneticIndex(entity: EsEntityType): Promise<PhoneticIndexEntry[]> {
  return cached(CACHE_KEY_BY_ENTITY[entity], CACHE_TTL_SECONDS, async () => {
    if (entity === "products") {
      const rows = await prisma.product.findMany({
        select: {
          id: true,
          name: true,
          slug: true,
          affiliateName: true,
          source: true,
          site: { select: { name: true } },
          category: { select: { name: true } },
          addedBy: { select: { name: true } },
        },
      });
      return rows.map((p) => ({
        id: p.id,
        codes: getTextPhoneticCodes(
          [p.name, p.slug, p.affiliateName, p.source, p.site?.name, p.category?.name, p.addedBy?.name]
            .filter(Boolean)
            .join(" ")
        ),
      }));
    }

    if (entity === "articles") {
      const rows = await prisma.article.findMany({
        select: {
          id: true,
          writer: { select: { name: true } },
          product: {
            select: {
              name: true,
              slug: true,
              site: { select: { name: true } },
            },
          },
        },
      });
      return rows.map((a) => ({
        id: a.id,
        codes: getTextPhoneticCodes(
          [a.product?.name, a.product?.slug, a.writer?.name, a.product?.site?.name]
            .filter(Boolean)
            .join(" ")
        ),
      }));
    }

    if (entity === "links") {
      const rows = await prisma.linkLog.findMany({
        select: {
          id: true,
          affiliateName: true,
          linkerRemarks: true,
          addedBy: { select: { name: true } },
          geos: { select: { affiliateName: true } },
          product: {
            select: {
              name: true,
              slug: true,
              site: { select: { name: true } },
            },
          },
        },
      });
      return rows.map((l) => ({
        id: l.id,
        codes: getTextPhoneticCodes(
          [
            l.product?.name,
            l.product?.slug,
            l.affiliateName,
            l.geos.map((g) => g.affiliateName).filter(Boolean).join(" "),
            l.product?.site?.name,
            l.addedBy?.name,
            l.linkerRemarks,
          ]
            .filter(Boolean)
            .join(" ")
        ),
      }));
    }

    // trendmap_products
    const rows = await prisma.trendmapProduct.findMany({
      select: {
        id: true,
        name: true,
        competitor: true,
        category: true,
        researchedBy: true,
      },
    });
    return rows.map((t) => ({
      id: t.id,
      codes: getTextPhoneticCodes(
        [t.name, t.competitor, t.category, t.researchedBy].filter(Boolean).join(" ")
      ),
    }));
  });
}

/**
 * Fallback phonetic ID lookup using Double Metaphone when Elasticsearch is offline/unpopulated.
 * Returns matching record IDs so SQL fallback queries include sounds-like results.
 */
export async function findPhoneticFallbackIds(
  entity: EsEntityType,
  query: string,
  limit = 500
): Promise<string[]> {
  const qWords = extractPhoneticWords(query);
  if (qWords.length === 0) return [];

  const queryGroups = qWords.map((w) => getWordPhonetics(w)).filter((g) => g.length > 0);
  if (queryGroups.length === 0) return [];

  const joinedCodes =
    qWords.length >= 2 && qWords.length <= 4 ? getWordPhonetics(qWords.join("")) : [];

  try {
    const entries = await loadPhoneticIndex(entity);
    const matchedIds: string[] = [];

    for (const entry of entries) {
      if (entry.codes.length === 0) continue;
      const isDirectMatch = matchPhoneticCodeGroups(entry.codes, queryGroups, true);
      const isJoinedMatch =
        !isDirectMatch &&
        joinedCodes.length > 0 &&
        joinedCodes.some((jc) => entry.codes.includes(jc));

      if (isDirectMatch || isJoinedMatch) {
        matchedIds.push(entry.id);
        if (matchedIds.length >= limit) break;
      }
    }

    return matchedIds;
  } catch (err) {
    console.warn(`[PhoneticFallback] Failed for ${entity}:`, (err as Error)?.message || err);
    return [];
  }
}
