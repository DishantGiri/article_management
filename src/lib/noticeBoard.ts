import { fuzzyMatchAny } from "@/lib/fuzzy";
import { isUserTargeted } from "@/lib/noticeUtils";

export type NoticeCategoryType =
  | "URGENT"
  | "IMPORTANT"
  | "ANNOUNCEMENT"
  | "SUGGESTION"
  | "GENERAL";

export type CategoryFilterType = "ALL" | NoticeCategoryType;

export type TargetRoleType = "ALL" | "WRITER" | "LINKER" | "TEAM_LEAD" | "ADMIN";

export interface NoticeAuthor {
  id: string;
  name: string;
  role: string;
  image?: string | null;
}

export interface NoticeItem {
  id: string;
  title: string;
  content: string;
  category: NoticeCategoryType | string;
  targetRoles?: string | null;
  createdAt: string;
  updatedAt?: string;
  createdBy: NoticeAuthor;
  isRead?: boolean;
  readAt?: string | null;
  totalAcknowledgments?: number;
}

export interface NoticeDetail extends NoticeItem {
  acknowledgments?: {
    id: string;
    readAt: string;
    user: { id: string; name: string; role: string; email: string };
  }[];
}

export interface CategoryMeta {
  key: NoticeCategoryType;
  label: string;
  accentHex: string;
  badgeClass: string;
  iconBgClass: string;
  headerTintClass: string;
  dotColor: string;
  selectedCardClass: string;
}

export const NOTICE_CATEGORY_ORDER: NoticeCategoryType[] = [
  "URGENT",
  "IMPORTANT",
  "ANNOUNCEMENT",
  "SUGGESTION",
  "GENERAL",
];

export const NOTICE_CATEGORIES: Record<NoticeCategoryType, CategoryMeta> = {
  URGENT: {
    key: "URGENT",
    label: "Urgent",
    accentHex: "#DC2626",
    badgeClass:
      "bg-red-50 text-red-700 border-red-200/80 dark:bg-red-950/40 dark:text-red-300 dark:border-red-800/50",
    iconBgClass:
      "bg-red-50 text-red-600 border-red-200/80 dark:bg-red-950/50 dark:text-red-300 dark:border-red-800/60",
    headerTintClass:
      "bg-red-50/80 dark:bg-red-950/30 border-red-200/70 dark:border-red-900/50",
    dotColor: "rgba(220, 38, 38, 0.10)",
    selectedCardClass:
      "border-red-500 bg-red-50/80 text-red-900 ring-2 ring-red-500/20 dark:bg-red-950/40 dark:text-red-100 dark:border-red-500/70",
  },
  IMPORTANT: {
    key: "IMPORTANT",
    label: "Important",
    accentHex: "#D97706",
    badgeClass:
      "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800/50",
    iconBgClass:
      "bg-amber-50 text-amber-600 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/60",
    headerTintClass:
      "bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/70 dark:border-amber-900/50",
    dotColor: "rgba(217, 119, 6, 0.11)",
    selectedCardClass:
      "border-amber-500 bg-amber-50/80 text-amber-950 ring-2 ring-amber-500/20 dark:bg-amber-950/40 dark:text-amber-100 dark:border-amber-500/70",
  },
  ANNOUNCEMENT: {
    key: "ANNOUNCEMENT",
    label: "Announcement",
    accentHex: "#4655DB",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800/50",
    iconBgClass:
      "bg-indigo-50 text-[#4655DB] border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/60",
    headerTintClass:
      "bg-indigo-50/85 dark:bg-indigo-950/35 border-indigo-200/70 dark:border-indigo-900/50",
    dotColor: "rgba(70, 85, 219, 0.11)",
    selectedCardClass:
      "border-[#4655DB] bg-indigo-50/80 text-indigo-950 ring-2 ring-[#4655DB]/20 dark:bg-indigo-950/40 dark:text-indigo-100 dark:border-indigo-500/70",
  },
  SUGGESTION: {
    key: "SUGGESTION",
    label: "Suggestion",
    accentHex: "#7C3AED",
    badgeClass:
      "bg-purple-50 text-purple-700 border-purple-200/80 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800/50",
    iconBgClass:
      "bg-purple-50 text-purple-600 border-purple-200/80 dark:bg-purple-950/50 dark:text-purple-300 dark:border-purple-800/60",
    headerTintClass:
      "bg-purple-50/80 dark:bg-purple-950/30 border-purple-200/70 dark:border-purple-900/50",
    dotColor: "rgba(124, 58, 237, 0.10)",
    selectedCardClass:
      "border-purple-500 bg-purple-50/80 text-purple-950 ring-2 ring-purple-500/20 dark:bg-purple-950/40 dark:text-purple-100 dark:border-purple-500/70",
  },
  GENERAL: {
    key: "GENERAL",
    label: "General",
    accentHex: "#0D9488",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800/50",
    iconBgClass:
      "bg-teal-50 text-teal-600 border-teal-200/80 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/60",
    headerTintClass:
      "bg-teal-50/80 dark:bg-teal-950/30 border-teal-200/70 dark:border-teal-900/50",
    dotColor: "rgba(13, 148, 136, 0.10)",
    selectedCardClass:
      "border-teal-500 bg-teal-50/80 text-teal-950 ring-2 ring-teal-500/20 dark:bg-teal-950/40 dark:text-teal-100 dark:border-teal-500/70",
  },
};

export function getCategoryMeta(category?: string | null): CategoryMeta {
  const key = (category || "GENERAL").toUpperCase() as NoticeCategoryType;
  return NOTICE_CATEGORIES[key] || NOTICE_CATEGORIES.GENERAL;
}

export interface AudienceOption {
  value: TargetRoleType;
  label: string;
  shortLabel: string;
  desc: string;
}

export const AUDIENCE_OPTIONS: AudienceOption[] = [
  { value: "ALL", label: "Everyone", shortLabel: "Everyone", desc: "All active team members" },
  { value: "WRITER", label: "Writers", shortLabel: "Writers", desc: "Writers & authors" },
  { value: "LINKER", label: "Linkers", shortLabel: "Linkers", desc: "Linkers & affiliates" },
  { value: "TEAM_LEAD", label: "Team Leads", shortLabel: "Team Leads", desc: "Lead reviewers" },
  { value: "ADMIN", label: "Admins", shortLabel: "Admins", desc: "Admins & Super Admins" },
];

export const ROLE_LABEL_MAP: Record<string, string> = {
  ALL: "Everyone",
  WRITER: "Writers",
  LINKER: "Linkers",
  TEAM_LEAD: "Team Leads",
  ADMIN: "Admins",
  SUPER_ADMIN: "Super Admins",
};

export function parseTargetRolesList(targetRolesRaw?: string | null): string[] {
  if (!targetRolesRaw || targetRolesRaw.trim() === "" || targetRolesRaw.trim().toUpperCase() === "ALL") {
    return ["ALL"];
  }
  const parts = targetRolesRaw
    .split(",")
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean);
  if (parts.length === 0 || parts.includes("ALL")) return ["ALL"];
  return Array.from(new Set(parts));
}

export function formatAudienceRecap(targetRoles: string[] | string | null | undefined): string {
  const list = Array.isArray(targetRoles)
    ? targetRoles.map((r) => r.trim().toUpperCase()).filter(Boolean)
    : parseTargetRolesList(targetRoles);

  if (list.length === 0) return "No audience selected";
  if (list.includes("ALL")) return "Everyone";

  const labels = list.map((r) => ROLE_LABEL_MAP[r] || r);
  if (labels.length === 1) return labels[0];
  if (labels.length === 2) return `${labels[0]} and ${labels[1]}`;
  return `${labels.slice(0, -1).join(", ")}, and ${labels[labels.length - 1]}`;
}

/**
 * Toggles an audience role in the composer.
 * - "ALL" (Everyone) is exclusive.
 * - Selecting a specific role removes "ALL".
 * - Deselecting the last role NEVER broadens back to "ALL" (returns []).
 */
export function toggleAudienceRole(current: string[], toggled: TargetRoleType): string[] {
  if (toggled === "ALL") {
    return current.includes("ALL") ? [] : ["ALL"];
  }
  const withoutAll = current.filter((r) => r !== "ALL");
  if (withoutAll.includes(toggled)) {
    return withoutAll.filter((r) => r !== toggled);
  }
  return [...withoutAll, toggled];
}

export interface NoticeFilterParams {
  search: string;
  category: CategoryFilterType;
  role: string;
  unreadOnly: boolean;
  isAdmin: boolean;
  userRole?: string | null;
}

export interface NoticeAggregationResult<T extends NoticeItem> {
  authorizedNotices: T[];
  inboxUnreadCount: number;
  baseFilteredNotices: T[];
  categoryCounts: Record<CategoryFilterType, number>;
  filteredNotices: T[];
}

export function computeNoticeAggregations<T extends NoticeItem>(
  notices: T[],
  params: NoticeFilterParams
): NoticeAggregationResult<T> {
  const authorizedNotices = params.isAdmin
    ? notices
    : notices.filter((n) => isUserTargeted(n.targetRoles, params.userRole));

  const inboxUnreadCount = authorizedNotices.filter((n) => !n.isRead).length;

  const baseFilteredNotices = authorizedNotices.filter((n) => {
    if (params.role && params.role !== "ALL") {
      const raw = (n.targetRoles || "ALL").trim().toUpperCase();
      if (params.role === "GLOBAL_ALL") {
        if (raw !== "ALL" && raw !== "") return false;
      } else {
        const roles = parseTargetRolesList(raw);
        if (!roles.includes("ALL") && !roles.includes(params.role.toUpperCase())) {
          return false;
        }
      }
    }

    if (params.unreadOnly && n.isRead) {
      return false;
    }

    if (params.search && params.search.trim()) {
      const matches = fuzzyMatchAny(
        [n.title, n.content, n.createdBy?.name || "", getCategoryMeta(n.category).label],
        params.search.trim()
      );
      if (!matches) return false;
    }

    return true;
  });

  const categoryCounts: Record<CategoryFilterType, number> = {
    ALL: baseFilteredNotices.length,
    URGENT: 0,
    IMPORTANT: 0,
    ANNOUNCEMENT: 0,
    SUGGESTION: 0,
    GENERAL: 0,
  };

  for (const n of baseFilteredNotices) {
    const cat = (n.category || "GENERAL").toUpperCase() as NoticeCategoryType;
    if (cat in categoryCounts) {
      categoryCounts[cat] += 1;
    } else {
      categoryCounts.GENERAL += 1;
    }
  }

  const filteredNotices =
    params.category === "ALL"
      ? baseFilteredNotices
      : baseFilteredNotices.filter(
          (n) => (n.category || "GENERAL").toUpperCase() === params.category
        );

  return {
    authorizedNotices,
    inboxUnreadCount,
    baseFilteredNotices,
    categoryCounts,
    filteredNotices,
  };
}

/**
 * Deduplicate notices by ID while preserving existing order or prepending new live notices.
 */
export function mergeNoticeQueue<T extends { id: string }>(
  existing: T[],
  incoming: T[],
  mode: "prepend" | "append" = "append"
): T[] {
  const seen = new Set(existing.map((n) => n.id));
  const uniqueIncoming = incoming.filter((n) => {
    if (!n?.id || seen.has(n.id)) return false;
    seen.add(n.id);
    return true;
  });
  return mode === "prepend"
    ? [...uniqueIncoming, ...existing]
    : [...existing, ...uniqueIncoming];
}

export interface ContentSegment {
  type: "text" | "link";
  value: string;
}

const URL_REGEX = /(https?:\/\/[^\s<>"')\]}]+)/gi;

export function parseNoticeParagraphs(content: string): ContentSegment[][] {
  if (!content) return [];
  const paragraphs = content.split(/\n{2,}/);
  return paragraphs.map((para) => {
    const segments: ContentSegment[] = [];
    let lastIndex = 0;
    URL_REGEX.lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = URL_REGEX.exec(para)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ type: "text", value: para.slice(lastIndex, match.index) });
      }
      segments.push({ type: "link", value: match[0] });
      lastIndex = match.index + match[0].length;
    }
    if (lastIndex < para.length) {
      segments.push({ type: "text", value: para.slice(lastIndex) });
    }
    if (segments.length === 0) {
      segments.push({ type: "text", value: para });
    }
    return segments;
  });
}

export function formatNoticeTime(dateInput?: string | Date | null): string {
  if (!dateInput) return "";
  const d = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getInitials(name?: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}
