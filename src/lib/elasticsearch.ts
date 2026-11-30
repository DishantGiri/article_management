import { Client } from "@elastic/elasticsearch";
import { prisma } from "@/lib/prisma";
import { buildPhoneticKeyString } from "@/lib/phonetic";

export type EsEntityType = "products" | "articles" | "links" | "trendmap_products";

const INDEX_PREFIX = (process.env.ELASTICSEARCH_INDEX_PREFIX || "article_mg").trim() || "article_mg";

export function getEsIndexName(entity: EsEntityType): string {
  return `${INDEX_PREFIX}_${entity}`;
}

const globalForEs = globalThis as unknown as {
  esClient?: Client;
  esCooldownUntil?: number;
  esInitializedIndices?: Set<string>;
  esPopulatedIndices?: Map<string, { populated: boolean; checkedAt: number }>;
};

const ES_COOLDOWN_MS = 30_000;
const POPULATED_TTL_MS = 30_000;

export function getEsClient(): Client | null {
  const nodeUrl = (process.env.ELASTICSEARCH_URL || "").trim();
  if (!nodeUrl) return null;

  if (globalForEs.esCooldownUntil && Date.now() < globalForEs.esCooldownUntil) {
    return null;
  }

  if (!globalForEs.esClient) {
    const auth =
      process.env.ELASTICSEARCH_API_KEY
        ? { apiKey: process.env.ELASTICSEARCH_API_KEY }
        : process.env.ELASTICSEARCH_USERNAME && process.env.ELASTICSEARCH_PASSWORD
        ? {
            username: process.env.ELASTICSEARCH_USERNAME,
            password: process.env.ELASTICSEARCH_PASSWORD,
          }
        : undefined;

    globalForEs.esClient = new Client({
      node: nodeUrl,
      ...(auth ? { auth } : {}),
      requestTimeout: 1500,
      maxRetries: 1,
    });
  }

  return globalForEs.esClient;
}

function enterEsCooldown(err: unknown, context: string) {
  globalForEs.esCooldownUntil = Date.now() + ES_COOLDOWN_MS;
  if (process.env.NODE_ENV !== "test") {
    const msg = (err as any)?.message || String(err);
    console.warn(`[Elasticsearch] ${context} fallback to DB:`, msg);
  }
}

export async function isEsHealthy(): Promise<{ connected: boolean; url: string; error?: string }> {
  const nodeUrl = (process.env.ELASTICSEARCH_URL || "").trim();
  if (!nodeUrl) {
    return { connected: false, url: "", error: "ELASTICSEARCH_URL is not configured" };
  }
  const client = new Client({
    node: nodeUrl,
    requestTimeout: 2000,
    maxRetries: 1,
  });
  try {
    const ok = await client.ping();
    if (ok) {
      globalForEs.esCooldownUntil = 0;
    }
    return { connected: Boolean(ok), url: nodeUrl };
  } catch (err: any) {
    return { connected: false, url: nodeUrl, error: err?.message || "Ping failed" };
  }
}

const INDEX_MAPPINGS: Record<EsEntityType, Record<string, any>> = {
  products: {
    properties: {
      id: { type: "keyword" },
      name: { type: "text", fields: { keyword: { type: "keyword", normalizer: undefined } } },
      nameExact: { type: "keyword" },
      slug: { type: "text" },
      slugExact: { type: "keyword" },
      siteId: { type: "keyword" },
      siteName: { type: "text" },
      categoryName: { type: "text" },
      productCategory: { type: "text" },
      source: { type: "text" },
      affiliateName: { type: "text" },
      addedByName: { type: "text" },
      phoneticKeys: { type: "text" },
      addedAt: { type: "date" },
    },
  },
  articles: {
    properties: {
      id: { type: "keyword" },
      productId: { type: "keyword" },
      productName: { type: "text" },
      productNameExact: { type: "keyword" },
      productSlug: { type: "text" },
      productSlugExact: { type: "keyword" },
      siteId: { type: "keyword" },
      siteName: { type: "text" },
      writerId: { type: "keyword" },
      writerName: { type: "text" },
      phoneticKeys: { type: "text" },
      status: { type: "keyword" },
      updatedAt: { type: "date" },
    },
  },
  links: {
    properties: {
      id: { type: "keyword" },
      productId: { type: "keyword" },
      productName: { type: "text" },
      productNameExact: { type: "keyword" },
      productSlug: { type: "text" },
      productSlugExact: { type: "keyword" },
      siteId: { type: "keyword" },
      siteName: { type: "text" },
      affiliateName: { type: "text" },
      geoAffiliateNames: { type: "text" },
      geos: { type: "text" },
      linkerRemarks: { type: "text" },
      addedById: { type: "keyword" },
      addedByName: { type: "text" },
      phoneticKeys: { type: "text" },
      status: { type: "keyword" },
      addedAt: { type: "date" },
    },
  },
  trendmap_products: {
    properties: {
      id: { type: "keyword" },
      name: { type: "text" },
      competitor: { type: "text" },
      category: { type: "text" },
      productUrl: { type: "text" },
      researchedBy: { type: "text" },
      phoneticKeys: { type: "text" },
      createdAt: { type: "date" },
    },
  },
};

export async function ensureEsIndex(entity: EsEntityType): Promise<boolean> {
  const client = getEsClient();
  if (!client) return false;

  const index = getEsIndexName(entity);
  if (!globalForEs.esInitializedIndices) {
    globalForEs.esInitializedIndices = new Set();
  }
  if (globalForEs.esInitializedIndices.has(index)) return true;

  try {
    const exists = await client.indices.exists({ index });
    if (!exists) {
      await client.indices.create({
        index,
        mappings: INDEX_MAPPINGS[entity] as any,
      });
    } else {
      // Ensure phoneticKeys mapping is present on pre-existing indices
      await client.indices
        .putMapping({
          index,
          properties: { phoneticKeys: { type: "text" } },
        })
        .catch(() => {});
    }
    globalForEs.esInitializedIndices.add(index);
    return true;
  } catch (err: any) {
    const type = err?.meta?.body?.error?.type;
    if (type === "resource_already_exists_exception") {
      globalForEs.esInitializedIndices.add(index);
      return true;
    }
    enterEsCooldown(err, `ensureEsIndex(${index})`);
    return false;
  }
}

async function isEsIndexPopulated(client: Client, index: string): Promise<boolean> {
  if (!globalForEs.esPopulatedIndices) {
    globalForEs.esPopulatedIndices = new Map();
  }
  const cachedEntry = globalForEs.esPopulatedIndices.get(index);
  if (cachedEntry && Date.now() - cachedEntry.checkedAt < POPULATED_TTL_MS) {
    return cachedEntry.populated;
  }

  try {
    const exists = await client.indices.exists({ index });
    if (!exists) {
      globalForEs.esPopulatedIndices.set(index, { populated: false, checkedAt: Date.now() });
      return false;
    }
    const countRes = await client.count({ index });
    const populated = (countRes.count || 0) > 0;
    globalForEs.esPopulatedIndices.set(index, { populated, checkedAt: Date.now() });
    return populated;
  } catch {
    return false;
  }
}

function markIndexPopulated(index: string) {
  if (!globalForEs.esPopulatedIndices) {
    globalForEs.esPopulatedIndices = new Map();
  }
  globalForEs.esPopulatedIndices.set(index, { populated: true, checkedAt: Date.now() });
}

/**
 * Searches an Elasticsearch index and returns matching document IDs ordered by relevance.
 * Returns `null` when Elasticsearch is unavailable or not yet indexed so callers cleanly fall back to Prisma SQL.
 */
export async function searchEsIds(options: {
  entity: EsEntityType;
  query: string;
  exact?: boolean;
  fields: string[];
  exactFields?: string[];
  size?: number;
}): Promise<string[] | null> {
  const q = (options.query || "").trim();
  if (!q) return null;

  const client = getEsClient();
  if (!client) return null;

  const index = getEsIndexName(options.entity);

  try {
    const populated = await isEsIndexPopulated(client, index);
    if (!populated) return null;

    const size = Math.min(Math.max(options.size || 500, 1), 5000);

    if (options.exact && options.exactFields && options.exactFields.length > 0) {
      const exactLower = q.toLowerCase();
      const exactRes = await client.search({
        index,
        size,
        _source: false,
        query: {
          bool: {
            should: options.exactFields.map((field) => ({
              term: { [field]: exactLower },
            })),
            minimum_should_match: 1,
          },
        },
      });
      const exactIds = (exactRes.hits?.hits || []).map((h) => String(h._id)).filter(Boolean);
      if (exactIds.length > 0) {
        return exactIds;
      }
      // Mirror existing exact=true fallback to substring/fuzzy matching if no exact hit exists
    }

    const useFuzziness = q.length > 4 ? "AUTO" : "0";
    const escapedForWildcard = q.toLowerCase().replace(/[\\*?]/g, "\\$&");
    const queryPhonetic = buildPhoneticKeyString([q]);
    const phoneticTokens = queryPhonetic ? queryPhonetic.split(" ").filter(Boolean) : [];

    const shouldClauses: any[] = [
      {
        multi_match: {
          query: q,
          fields: options.fields,
          type: "best_fields",
          operator: "and",
          fuzziness: useFuzziness,
          prefix_length: 1,
          boost: 3,
        },
      },
      {
        multi_match: {
          query: q,
          fields: options.fields,
          type: "bool_prefix",
          boost: 2,
        },
      },
      {
        query_string: {
          query: `*${escapedForWildcard}*`,
          fields: options.fields,
          analyze_wildcard: true,
          default_operator: "AND",
        },
      },
    ];

    if (phoneticTokens.length > 0) {
      shouldClauses.push({
        match: {
          phoneticKeys: {
            query: queryPhonetic,
            operator: "or",
            minimum_should_match: phoneticTokens.length > 1 ? "75%" : "1",
            boost: 1.5,
          },
        },
      });

      if (phoneticTokens[0].length >= 3 && q.length >= 4) {
        shouldClauses.push({
          prefix: {
            phoneticKeys: {
              value: phoneticTokens[0].toLowerCase(),
              boost: 1.1,
            },
          },
        });
      }
    }

    const res = await client.search({
      index,
      size,
      _source: false,
      query: {
        bool: {
          should: shouldClauses,
          minimum_should_match: 1,
        },
      },
    });

    return (res.hits?.hits || []).map((h) => String(h._id)).filter(Boolean);
  } catch (err) {
    enterEsCooldown(err, `searchEsIds(${index})`);
    return null;
  }
}

// ─── Document Mappers & Single-Record Sync ────────────────────────────────────

function toProductDoc(p: any) {
  return {
    id: p.id,
    name: p.name || "",
    nameExact: (p.name || "").trim().toLowerCase(),
    slug: p.slug || "",
    slugExact: (p.slug || "").trim().toLowerCase(),
    siteId: p.siteId || "",
    siteName: p.site?.name || "",
    categoryName: p.category?.name || "",
    productCategory: p.productCategory || "",
    source: p.source || "",
    affiliateName: p.affiliateName || "",
    addedByName: p.addedBy?.name || "",
    phoneticKeys: buildPhoneticKeyString([
      p.name,
      p.slug,
      p.site?.name,
      p.category?.name,
      p.productCategory,
      p.source,
      p.affiliateName,
      p.addedBy?.name,
    ]),
    addedAt: p.addedAt ? new Date(p.addedAt).toISOString() : new Date().toISOString(),
  };
}

function toArticleDoc(a: any) {
  return {
    id: a.id,
    productId: a.productId,
    productName: a.product?.name || "",
    productNameExact: (a.product?.name || "").trim().toLowerCase(),
    productSlug: a.product?.slug || "",
    productSlugExact: (a.product?.slug || "").trim().toLowerCase(),
    siteId: a.product?.siteId || "",
    siteName: a.product?.site?.name || "",
    writerId: a.writerId || "",
    writerName: a.writer?.name || "",
    phoneticKeys: buildPhoneticKeyString([
      a.product?.name,
      a.product?.slug,
      a.product?.site?.name,
      a.writer?.name,
    ]),
    status: a.status || "",
    updatedAt: a.updatedAt ? new Date(a.updatedAt).toISOString() : new Date().toISOString(),
  };
}

function toLinkLogDoc(l: any) {
  const geoAffiliateNames = (l.geos || []).map((g: any) => g.affiliateName).filter(Boolean).join(" ");
  return {
    id: l.id,
    productId: l.productId,
    productName: l.product?.name || "",
    productNameExact: (l.product?.name || "").trim().toLowerCase(),
    productSlug: l.product?.slug || "",
    productSlugExact: (l.product?.slug || "").trim().toLowerCase(),
    siteId: l.product?.siteId || "",
    siteName: l.product?.site?.name || "",
    affiliateName: l.affiliateName || "",
    geoAffiliateNames,
    geos: (l.geos || []).map((g: any) => g.geo).filter(Boolean).join(" "),
    linkerRemarks: l.linkerRemarks || "",
    addedById: l.addedById || "",
    addedByName: l.addedBy?.name || "",
    phoneticKeys: buildPhoneticKeyString([
      l.product?.name,
      l.product?.slug,
      l.product?.site?.name,
      l.affiliateName,
      geoAffiliateNames,
      l.addedBy?.name,
      l.linkerRemarks,
    ]),
    status: l.status || "",
    addedAt: l.addedAt ? new Date(l.addedAt).toISOString() : new Date().toISOString(),
  };
}

function toTrendmapDoc(t: any) {
  return {
    id: t.id,
    name: t.name || "",
    competitor: t.competitor || "",
    category: t.category || "",
    productUrl: t.productUrl || "",
    researchedBy: t.researchedBy || "",
    phoneticKeys: buildPhoneticKeyString([t.name, t.competitor, t.category, t.researchedBy]),
    createdAt: t.createdAt ? new Date(t.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function syncProductToEs(productId: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    if (!(await ensureEsIndex("products"))) return;

    const p = await prisma.product.findUnique({
      where: { id: productId },
      select: {
        id: true,
        name: true,
        slug: true,
        siteId: true,
        productCategory: true,
        source: true,
        affiliateName: true,
        addedAt: true,
        site: { select: { name: true } },
        category: { select: { name: true } },
        addedBy: { select: { name: true } },
      },
    });
    if (!p) return;

    const index = getEsIndexName("products");
    await client.index({ index, id: p.id, document: toProductDoc(p), refresh: true });
    markIndexPopulated(index);
  } catch (err) {
    enterEsCooldown(err, "syncProductToEs");
  }
}

export async function deleteProductFromEs(productId: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    await client.delete({ index: getEsIndexName("products"), id: productId, refresh: true }).catch(() => {});
  } catch (err) {
    enterEsCooldown(err, "deleteProductFromEs");
  }
}

export async function syncArticleToEs(articleId: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    if (!(await ensureEsIndex("articles"))) return;

    const a = await prisma.article.findUnique({
      where: { id: articleId },
      select: {
        id: true,
        productId: true,
        writerId: true,
        status: true,
        updatedAt: true,
        writer: { select: { name: true } },
        product: {
          select: {
            name: true,
            slug: true,
            siteId: true,
            site: { select: { name: true } },
          },
        },
      },
    });
    if (!a) return;

    const index = getEsIndexName("articles");
    await client.index({ index, id: a.id, document: toArticleDoc(a), refresh: true });
    markIndexPopulated(index);
  } catch (err) {
    enterEsCooldown(err, "syncArticleToEs");
  }
}

export async function deleteArticleFromEs(articleId: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    await client.delete({ index: getEsIndexName("articles"), id: articleId, refresh: true }).catch(() => {});
  } catch (err) {
    enterEsCooldown(err, "deleteArticleFromEs");
  }
}

export async function syncLinkLogToEs(linkLogId: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    if (!(await ensureEsIndex("links"))) return;

    const l = await prisma.linkLog.findUnique({
      where: { id: linkLogId },
      select: {
        id: true,
        productId: true,
        affiliateName: true,
        linkerRemarks: true,
        addedById: true,
        status: true,
        addedAt: true,
        addedBy: { select: { name: true } },
        geos: { select: { geo: true, affiliateName: true } },
        product: {
          select: {
            name: true,
            slug: true,
            siteId: true,
            site: { select: { name: true } },
          },
        },
      },
    });
    if (!l) return;

    const index = getEsIndexName("links");
    await client.index({ index, id: l.id, document: toLinkLogDoc(l), refresh: true });
    markIndexPopulated(index);
  } catch (err) {
    enterEsCooldown(err, "syncLinkLogToEs");
  }
}

export async function deleteLinkLogFromEs(linkLogId: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    await client.delete({ index: getEsIndexName("links"), id: linkLogId, refresh: true }).catch(() => {});
  } catch (err) {
    enterEsCooldown(err, "deleteLinkLogFromEs");
  }
}

export async function syncTrendmapToEs(id: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    if (!(await ensureEsIndex("trendmap_products"))) return;

    const t = await prisma.trendmapProduct.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        competitor: true,
        category: true,
        productUrl: true,
        researchedBy: true,
        createdAt: true,
      },
    });
    if (!t) return;

    const index = getEsIndexName("trendmap_products");
    await client.index({ index, id: t.id, document: toTrendmapDoc(t), refresh: true });
    markIndexPopulated(index);
  } catch (err) {
    enterEsCooldown(err, "syncTrendmapToEs");
  }
}

export async function deleteTrendmapFromEs(id: string): Promise<void> {
  try {
    const client = getEsClient();
    if (!client) return;
    await client.delete({ index: getEsIndexName("trendmap_products"), id, refresh: true }).catch(() => {});
  } catch (err) {
    enterEsCooldown(err, "deleteTrendmapFromEs");
  }
}

async function bulkIndexBatch(client: Client, index: string, docs: Array<{ id: string; [k: string]: any }>) {
  if (docs.length === 0) return;
  const operations: any[] = [];
  for (const doc of docs) {
    operations.push({ index: { _index: index, _id: doc.id } });
    operations.push(doc);
  }
  await client.bulk({ operations });
}

/**
 * Re-indexes all Products, Articles, LinkLogs, and TrendmapProducts from MySQL into Elasticsearch.
 */
export async function reindexAllToElasticsearch(): Promise<{
  success: boolean;
  counts: Record<EsEntityType, number>;
  error?: string;
}> {
  const health = await isEsHealthy();
  if (!health.connected) {
    return {
      success: false,
      counts: { products: 0, articles: 0, links: 0, trendmap_products: 0 },
      error: health.error || "Elasticsearch is not reachable",
    };
  }

  const client = getEsClient();
  if (!client) {
    return {
      success: false,
      counts: { products: 0, articles: 0, links: 0, trendmap_products: 0 },
      error: "Elasticsearch client could not be initialized",
    };
  }

  const counts: Record<EsEntityType, number> = {
    products: 0,
    articles: 0,
    links: 0,
    trendmap_products: 0,
  };

  const BATCH = 500;

  // 1. Products
  await ensureEsIndex("products");
  const prodIdx = getEsIndexName("products");
  for (let skip = 0; ; skip += BATCH) {
    const rows = await prisma.product.findMany({
      skip,
      take: BATCH,
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        slug: true,
        siteId: true,
        productCategory: true,
        source: true,
        affiliateName: true,
        addedAt: true,
        site: { select: { name: true } },
        category: { select: { name: true } },
        addedBy: { select: { name: true } },
      },
    });
    if (rows.length === 0) break;
    await bulkIndexBatch(client, prodIdx, rows.map(toProductDoc));
    counts.products += rows.length;
    if (rows.length < BATCH) break;
  }
  await client.indices.refresh({ index: prodIdx });
  if (counts.products > 0) markIndexPopulated(prodIdx);

  // 2. Articles
  await ensureEsIndex("articles");
  const artIdx = getEsIndexName("articles");
  for (let skip = 0; ; skip += BATCH) {
    const rows = await prisma.article.findMany({
      skip,
      take: BATCH,
      orderBy: { id: "asc" },
      select: {
        id: true,
        productId: true,
        writerId: true,
        status: true,
        updatedAt: true,
        writer: { select: { name: true } },
        product: {
          select: {
            name: true,
            slug: true,
            siteId: true,
            site: { select: { name: true } },
          },
        },
      },
    });
    if (rows.length === 0) break;
    await bulkIndexBatch(client, artIdx, rows.map(toArticleDoc));
    counts.articles += rows.length;
    if (rows.length < BATCH) break;
  }
  await client.indices.refresh({ index: artIdx });
  if (counts.articles > 0) markIndexPopulated(artIdx);

  // 3. LinkLogs
  await ensureEsIndex("links");
  const linkIdx = getEsIndexName("links");
  for (let skip = 0; ; skip += BATCH) {
    const rows = await prisma.linkLog.findMany({
      skip,
      take: BATCH,
      orderBy: { id: "asc" },
      select: {
        id: true,
        productId: true,
        affiliateName: true,
        linkerRemarks: true,
        addedById: true,
        status: true,
        addedAt: true,
        addedBy: { select: { name: true } },
        geos: { select: { geo: true, affiliateName: true } },
        product: {
          select: {
            name: true,
            slug: true,
            siteId: true,
            site: { select: { name: true } },
          },
        },
      },
    });
    if (rows.length === 0) break;
    await bulkIndexBatch(client, linkIdx, rows.map(toLinkLogDoc));
    counts.links += rows.length;
    if (rows.length < BATCH) break;
  }
  await client.indices.refresh({ index: linkIdx });
  if (counts.links > 0) markIndexPopulated(linkIdx);

  // 4. Trendmap Products
  await ensureEsIndex("trendmap_products");
  const tmIdx = getEsIndexName("trendmap_products");
  for (let skip = 0; ; skip += BATCH) {
    const rows = await prisma.trendmapProduct.findMany({
      skip,
      take: BATCH,
      orderBy: { id: "asc" },
      select: {
        id: true,
        name: true,
        competitor: true,
        category: true,
        productUrl: true,
        researchedBy: true,
        createdAt: true,
      },
    });
    if (rows.length === 0) break;
    await bulkIndexBatch(client, tmIdx, rows.map(toTrendmapDoc));
    counts.trendmap_products += rows.length;
    if (rows.length < BATCH) break;
  }
  await client.indices.refresh({ index: tmIdx });
  if (counts.trendmap_products > 0) markIndexPopulated(tmIdx);

  return { success: true, counts };
}
