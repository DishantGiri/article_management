/* eslint-disable @typescript-eslint/no-explicit-any */

export type ReportPreset =
  | "today"
  | "yesterday"
  | "this_week"
  | "this_month"
  | "all"
  | "custom";

export interface ReportScope {
  viewerId: string;
  targetUserId: string;
  targetRole: string;
  preset: ReportPreset;
  startDate: string;
  endDate: string;
  timezone: "Asia/Kathmandu";
}

const NPT_OFFSET_MINUTES = 345; // +05:45

export function formatNptYMD(date: Date = new Date()): string {
  const npt = new Date(date.getTime() + NPT_OFFSET_MINUTES * 60 * 1000);
  const y = npt.getUTCFullYear();
  const m = String(npt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(npt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function computePresetRangeNpt(
  preset: Exclude<ReportPreset, "custom">,
  now: Date = new Date()
): { startDate: string; endDate: string } {
  const npt = new Date(now.getTime() + NPT_OFFSET_MINUTES * 60 * 1000);
  const todayStr = formatNptYMD(now);

  if (preset === "today") {
    return { startDate: todayStr, endDate: todayStr };
  }
  if (preset === "yesterday") {
    const yest = new Date(npt);
    yest.setUTCDate(yest.getUTCDate() - 1);
    const y = yest.getUTCFullYear();
    const m = String(yest.getUTCMonth() + 1).padStart(2, "0");
    const d = String(yest.getUTCDate()).padStart(2, "0");
    const str = `${y}-${m}-${d}`;
    return { startDate: str, endDate: str };
  }
  if (preset === "this_week") {
    // Week starts Monday (matching existing reports/page.tsx logic)
    const day = npt.getUTCDay(); // 0=Sun..6=Sat
    const diffToMonday = day === 0 ? -6 : 1 - day;
    const monday = new Date(npt);
    monday.setUTCDate(monday.getUTCDate() + diffToMonday);
    const y = monday.getUTCFullYear();
    const m = String(monday.getUTCMonth() + 1).padStart(2, "0");
    const d = String(monday.getUTCDate()).padStart(2, "0");
    return { startDate: `${y}-${m}-${d}`, endDate: todayStr };
  }
  if (preset === "this_month") {
    const y = npt.getUTCFullYear();
    const m = String(npt.getUTCMonth() + 1).padStart(2, "0");
    return { startDate: `${y}-${m}-01`, endDate: todayStr };
  }
  return { startDate: "", endDate: "" };
}

export function buildReportScopeKey(scope: ReportScope): string {
  return [
    scope.viewerId || "anon",
    scope.targetUserId || "self",
    (scope.targetRole || "WRITER").toUpperCase(),
    scope.startDate || "all",
    scope.endDate || "all",
    scope.timezone,
  ].join(":");
}

export function formatPeriodLabel(startDate: string, endDate: string): string {
  if (startDate && endDate) {
    return startDate === endDate ? startDate : `${startDate} to ${endDate}`;
  }
  if (startDate) return `From ${startDate}`;
  if (endDate) return `Until ${endDate}`;
  return "All Time";
}

export function escapeHtml(str: string): string {
  return (str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeSafeUrl(rawUrl?: string | null): string | null {
  if (!rawUrl) return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`
    );
    if (
      parsed.protocol === "http:" ||
      parsed.protocol === "https:" ||
      parsed.protocol === "mailto:"
    ) {
      return parsed.href;
    }
  } catch {
    return null;
  }
  return null;
}

export function segmentGraphemes(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export interface CanonicalReportDocument {
  html: string;
  plainText: string;
  title: string;
  periodLabel: string;
  totalEntries: number;
  isEmpty: boolean;
  blocks: Array<{
    type: "h1" | "h2" | "p" | "ul";
    text?: string;
    items?: Array<{ text: string; url?: string | null; linkLabel?: string }>;
  }>;
}

export function buildCanonicalReportDocument(
  reportPayload: any,
  startDate: string,
  endDate: string
): CanonicalReportDocument {
  const caller = reportPayload?.caller || {};
  const targetUser = reportPayload?.targetUser || {};
  const reports = reportPayload?.reportData || {};
  const targetRole = (targetUser.role || "WRITER").toUpperCase();
  const periodLabel = formatPeriodLabel(startDate, endDate);
  const roleLabel = targetRole.replace(/_/g, " ");
  const title = `Work Report — ${targetUser.name || "User"}`;

  const blocks: CanonicalReportDocument["blocks"] = [];
  const htmlParts: string[] = [];
  const textParts: string[] = [];

  htmlParts.push(`<h1>${escapeHtml(title)}</h1>`);
  htmlParts.push(
    `<p><strong>Role:</strong> ${escapeHtml(roleLabel)} · <strong>Period:</strong> ${escapeHtml(periodLabel)} (NPT)</p>`
  );
  blocks.push({ type: "h1", text: title });
  blocks.push({ type: "p", text: `Role: ${roleLabel} · Period: ${periodLabel} (NPT)` });
  textParts.push(`${title} (${roleLabel})`);
  textParts.push(`Period: ${periodLabel} (NPT)\n`);

  const isWriter = targetRole === "WRITER";
  const isTeamLead = targetRole === "TEAM_LEAD";
  const isLinker = targetRole === "LINKER";
  const isResearcher = targetRole === "PRODUCT_RESEARCHER";
  const isAdmin = targetRole === "ADMIN" || targetRole === "SUPER_ADMIN";

  let totalEntries = 0;

  const pushGroup = (
    heading: string,
    items: Array<{ text: string; url?: string | null; linkLabel?: string }>
  ) => {
    if (items.length === 0) return;
    totalEntries += items.length;
    const hText = `${heading} (${items.length})`;
    blocks.push({ type: "h2", text: hText });
    blocks.push({ type: "ul", items });
    htmlParts.push(`<h2>${escapeHtml(hText)}</h2>`);
    htmlParts.push("<ul>");
    textParts.push(`${hText}:`);
    for (const item of items) {
      const safeHref = sanitizeSafeUrl(item.url);
      if (safeHref) {
        htmlParts.push(
          `<li>${escapeHtml(item.text)} — <a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(safeHref)}</a></li>`
        );
        textParts.push(`  - ${item.text} | ${safeHref}`);
      } else {
        htmlParts.push(`<li>${escapeHtml(item.text)}</li>`);
        textParts.push(`  - ${item.text}`);
      }
    }
    htmlParts.push("</ul>");
    textParts.push("");
  };

  if (isWriter || (isAdmin && reports.writer)) {
    const w = reports.writer || {};
    pushGroup(
      "New Articles",
      (w.newArticles || []).map((a: any) => ({
        text: `${a.productName} (${a.siteName}) [${a.status}]${
          caller.role !== "WRITER" && a.writingTimeMin ? ` · ${a.writingTimeMin} mins` : ""
        }`,
        url: a.articleLink,
      }))
    );
    pushGroup(
      "Updates",
      (w.updates || []).map((u: any) => ({
        text: `${u.productName} (${u.siteName})${u.notes ? ` — ${u.notes}` : ""}`,
        url: u.articleLink,
      }))
    );
    pushGroup(
      "Fixes (Redos Addressed)",
      (w.fixes || []).map((f: any) => ({
        text: `${f.productName} (${f.siteName})${f.notes ? ` — ${f.notes}` : ""}`,
        url: f.articleLink,
      }))
    );
  }

  if (isTeamLead || (isAdmin && reports.teamLead)) {
    const tl = reports.teamLead || {};
    pushGroup(
      "Checked Articles",
      (tl.reviews || []).map((r: any) => ({
        text: `[${r.verdict}] ${r.productName} (${r.siteName}) · Writer: ${r.writerName}${
          r.suggestion ? ` — Remarks: ${r.suggestion}` : ""
        }`,
        url: r.articleLink,
      }))
    );
    pushGroup(
      "Special Approvals",
      (tl.specialApprovals || []).map((sa: any) => ({
        text: `${sa.productName}${sa.siteName ? ` (${sa.siteName})` : ""} · Writer: ${sa.writerName} — ${sa.reason}`,
      }))
    );
  }

  if (isLinker || (isAdmin && reports.linker)) {
    const lk = reports.linker || {};
    pushGroup(
      "Links Added",
      (lk.linksAdded || []).map((l: any) => ({
        text: `${l.productName} (${l.siteName}) · ${l.affiliateName} [${l.status}]${
          l.buyLink ? ` · Buy: ${l.buyLink}` : ""
        }`,
        url: l.bridgePageLink,
      }))
    );
    pushGroup(
      "Links Updated",
      (lk.linksUpdated || []).map((u: any) => ({
        text: `${u.productName} (${u.siteName})${u.notes ? ` — ${u.notes}` : ""}`,
        url: u.newBridgeLink,
      }))
    );
    pushGroup(
      "Redirected Products",
      (lk.redirectedProducts || []).map((r: any) => ({
        text: `${r.productName} (${r.siteName})${r.affiliateName ? ` [${r.affiliateName}]` : ""}${
          r.notes ? ` — ${r.notes}` : ""
        }`,
        url: r.bridgePageLink,
      }))
    );
  }

  if (isResearcher && reports.researcher) {
    pushGroup(
      "Products Researched",
      (reports.researcher.productsAdded || []).map((p: any) => ({
        text: `${p.name} (${p.siteName} / ${p.categoryName}) [${p.trendLevel || "STANDARD"}]`,
      }))
    );
  }

  if (totalEntries === 0) {
    const emptyMsg = "No verified work entries were recorded for this reporting period.";
    blocks.push({ type: "p", text: emptyMsg });
    htmlParts.push(`<p>${escapeHtml(emptyMsg)}</p>`);
    textParts.push(emptyMsg);
  }

  return {
    html: htmlParts.join("\n"),
    plainText: textParts.join("\n").trim(),
    title,
    periodLabel,
    totalEntries,
    isEmpty: totalEntries === 0,
    blocks,
  };
}

/**
 * Converts edited rich HTML back into clean plain text while preserving real URLs on links.
 */
export function htmlToPlainTextWithLinks(html: string): string {
  if (!html) return "";
  // Replace anchor tags with "text (href)" when href differs from inner text
  const withLinks = html.replace(
    /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    (_m, href: string, inner: string) => {
      const cleanInner = inner.replace(/<[^>]+>/g, "").trim();
      const safe = sanitizeSafeUrl(href);
      if (!safe) return cleanInner;
      if (!cleanInner || cleanInner === safe) return safe;
      return `${cleanInner} (${safe})`;
    }
  );
  return withLinks
    .replace(/<\/(p|h1|h2|h3|blockquote|li|div)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "  - ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Sanitizes rich-text HTML to an allowlist of safe CMS tags and safe link protocols.
 */
export function sanitizeReportHtml(html: string): string {
  if (!html) return "";
  // Strip script/style/iframe/object blocks entirely
  const stripped = html
    .replace(/<(script|style|iframe|object|embed|svg)[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replace(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");

  return stripped.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (match, tagName: string, attrs: string) => {
    const tag = tagName.toLowerCase();
    const allowed = new Set([
      "p",
      "h1",
      "h2",
      "h3",
      "ul",
      "ol",
      "li",
      "blockquote",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "br",
      "a",
    ]);
    if (!allowed.has(tag)) return "";
    if (match.startsWith("</")) return `</${tag}>`;
    if (tag === "br") return "<br />";
    if (tag === "a") {
      const hrefMatch = attrs.match(/href\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      const rawHref = hrefMatch ? hrefMatch[1] || hrefMatch[2] : "";
      const safeHref = sanitizeSafeUrl(rawHref);
      if (!safeHref) return "<a>";
      return `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer">`;
    }
    return `<${tag}>`;
  });
}

export function buildVerifiedWorkCsv(reportPayload: any): {
  csvContent: string;
  filename: string;
} {
  const caller = reportPayload?.caller || {};
  const targetUser = reportPayload?.targetUser || {};
  const reports = reportPayload?.reportData || {};
  const targetRole = (targetUser.role || "WRITER").toUpperCase();

  const isWriter = targetRole === "WRITER";
  const isTeamLead = targetRole === "TEAM_LEAD";
  const isLinker = targetRole === "LINKER";
  const isProductResearcher = targetRole === "PRODUCT_RESEARCHER";

  let headers: string[] = [];
  const rows: string[][] = [];

  if (isWriter) {
    const showTime = caller.role !== "WRITER";
    headers = showTime
      ? ["Type", "Product", "Site", "Article Link", "Date", "Status / Notes", "Writing Time (Min)"]
      : ["Type", "Product", "Site", "Article Link", "Date", "Status / Notes"];
    (reports.writer?.newArticles || []).forEach((a: any) => {
      const row = [
        "New Article",
        a.productName,
        a.siteName,
        a.articleLink || "",
        new Date(a.date).toLocaleDateString(),
        a.status,
      ];
      if (showTime) row.push(a.writingTimeMin ? String(a.writingTimeMin) : "");
      rows.push(row);
    });
    (reports.writer?.updates || []).forEach((u: any) => {
      const row = [
        "Update",
        u.productName,
        u.siteName,
        u.articleLink || "",
        new Date(u.date).toLocaleDateString(),
        u.notes,
      ];
      if (showTime) row.push("");
      rows.push(row);
    });
    (reports.writer?.fixes || []).forEach((f: any) => {
      const row = [
        "Fix",
        f.productName,
        f.siteName,
        f.articleLink || "",
        new Date(f.date).toLocaleDateString(),
        f.notes,
      ];
      if (showTime) row.push("");
      rows.push(row);
    });
  } else if (isTeamLead) {
    headers = [
      "Type",
      "Product",
      "Site",
      "Writer",
      "Verdict",
      "Article Link",
      "Remarks / Reason",
      "Date",
    ];
    (reports.teamLead?.reviews || []).forEach((r: any) => {
      rows.push([
        "Checked Article",
        r.productName,
        r.siteName,
        r.writerName,
        r.verdict,
        r.articleLink || "",
        r.suggestion,
        new Date(r.reviewedAt).toLocaleDateString(),
      ]);
    });
    (reports.teamLead?.specialApprovals || []).forEach((sa: any) => {
      rows.push([
        "Special Approval",
        sa.productName,
        sa.siteName || "",
        sa.writerName,
        "Approved",
        "",
        sa.reason,
        new Date(sa.approvedAt).toLocaleDateString(),
      ]);
    });
  } else if (isLinker) {
    headers = [
      "Type",
      "Product",
      "Site",
      "Affiliate",
      "Bridge Page Link",
      "Buy Link",
      "Status / Notes",
      "Date",
    ];
    (reports.linker?.linksAdded || []).forEach((l: any) => {
      rows.push([
        "Add Link",
        l.productName,
        l.siteName,
        l.affiliateName,
        l.bridgePageLink || "",
        l.buyLink || "",
        l.status,
        new Date(l.addedAt).toLocaleDateString(),
      ]);
    });
    (reports.linker?.linksUpdated || []).forEach((u: any) => {
      rows.push([
        "Update Link",
        u.productName,
        u.siteName,
        u.affiliateName || "",
        u.newBridgeLink || "",
        u.newBuyLink || "",
        u.notes,
        new Date(u.updatedAt).toLocaleDateString(),
      ]);
    });
    (reports.linker?.redirectedProducts || []).forEach((r: any) => {
      rows.push([
        "Redirect Product",
        r.productName,
        r.siteName,
        r.affiliateName || "",
        r.bridgePageLink || "",
        "",
        r.notes,
        new Date(r.redirectedAt).toLocaleDateString(),
      ]);
    });
  } else if (isProductResearcher && reports.researcher) {
    headers = ["Type", "Product Name", "Site", "Category", "Trend Level", "Date"];
    (reports.researcher.productsAdded || []).forEach((p: any) => {
      rows.push([
        "Product Researched",
        p.name,
        p.siteName,
        p.categoryName,
        p.trendLevel || "STANDARD",
        new Date(p.createdAt).toLocaleDateString(),
      ]);
    });
  } else {
    headers = ["Section", "Product", "Site", "Details", "Date"];
    (reports.writer?.newArticles || []).forEach((a: any) => {
      rows.push([
        "New Article",
        a.productName,
        a.siteName,
        `${a.status} ${a.articleLink || ""}`.trim(),
        new Date(a.date).toLocaleDateString(),
      ]);
    });
    (reports.teamLead?.reviews || []).forEach((r: any) => {
      rows.push([
        "Checked Article",
        r.productName,
        r.siteName,
        `${r.verdict} (${r.writerName})`,
        new Date(r.reviewedAt).toLocaleDateString(),
      ]);
    });
    (reports.linker?.linksAdded || []).forEach((l: any) => {
      rows.push([
        "Add Link",
        l.productName,
        l.siteName,
        `${l.affiliateName} [${l.status}]`,
        new Date(l.addedAt).toLocaleDateString(),
      ]);
    });
    (reports.linker?.linksUpdated || []).forEach((u: any) => {
      rows.push([
        "Update Link",
        u.productName,
        u.siteName,
        u.notes,
        new Date(u.updatedAt).toLocaleDateString(),
      ]);
    });
    (reports.linker?.redirectedProducts || []).forEach((r: any) => {
      rows.push([
        "Redirect Product",
        r.productName,
        r.siteName,
        r.notes,
        new Date(r.redirectedAt).toLocaleDateString(),
      ]);
    });
  }

  const csvContent = [
    headers.join(","),
    ...rows.map((row) =>
      row.map((val) => `"${String(val || "").replace(/"/g, '""')}"`).join(",")
    ),
  ].join("\n");

  const filename = `work_report_${(targetUser.name || "user").replace(/\s+/g, "_")}_${formatNptYMD()}.csv`;
  return { csvContent, filename };
}
