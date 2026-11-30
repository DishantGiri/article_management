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
