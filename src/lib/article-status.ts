/**
 * Normalizes article status when an article is still marked PENDING
 * despite already having a non-empty articleLink.
 * Non-PENDING statuses (APPROVED, COMPLETED, IN_PROGRESS, REDO, REDIRECTED, UPDATED)
 * are preserved as-is.
 */
export function normalizeArticleStatus(
  status?: string | null,
  articleLink?: string | null
): string {
  const raw = (status || "PENDING").trim().toUpperCase();
  if (raw === "PENDING" && articleLink && String(articleLink).trim().length > 0) {
    return "UPDATED";
  }
  return raw;
}

export function formatArticleStatusLabel(status?: string | null): string {
  const raw = (status || "PENDING").trim().toUpperCase();
  if (raw === "IN_PROGRESS") return "In Progress";
  if (raw === "UPDATED") return "Updated";
  return raw.charAt(0) + raw.slice(1).toLowerCase();
}

const ARTICLE_PRIORITY_RANK: Record<string, number> = {
  APPROVED: 6,
  COMPLETED: 5,
  UPDATED: 4,
  REDO: 3,
  IN_PROGRESS: 2,
  PENDING: 1,
  REDIRECTED: 0,
};

/**
 * Select the primary/representative article when a product has multiple articles
 * (keeps backward compatibility for single-article summaries and commissions).
 */
export function pickPrimaryArticle<T extends { status?: string | null; articleLink?: string | null; writerId?: string | null; completedAt?: Date | string | null }>(
  articles?: T[] | null
): T | null {
  if (!Array.isArray(articles) || articles.length === 0) return null;
  if (articles.length === 1) return articles[0];
  return [...articles].sort((a, b) => {
    const aStatus = normalizeArticleStatus(a.status, a.articleLink);
    const bStatus = normalizeArticleStatus(b.status, b.articleLink);
    const rankDiff = (ARTICLE_PRIORITY_RANK[bStatus] ?? 0) - (ARTICLE_PRIORITY_RANK[aStatus] ?? 0);
    if (rankDiff !== 0) return rankDiff;
    const aHasWriter = a.writerId ? 1 : 0;
    const bHasWriter = b.writerId ? 1 : 0;
    if (bHasWriter !== aHasWriter) return bHasWriter - aHasWriter;
    const aLink = a.articleLink ? 1 : 0;
    const bLink = b.articleLink ? 1 : 0;
    return bLink - aLink;
  })[0];
}
