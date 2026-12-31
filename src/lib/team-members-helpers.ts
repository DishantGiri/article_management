import { fuzzyMatchAny } from "@/lib/fuzzy";

export interface TeamMemberRecord {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  teamLead?: {
    id: string;
    name: string;
  } | null;
  teamLeads?: {
    id: string;
    name: string;
  }[];
  activeArticle?: {
    id: string;
    productName: string;
    status: string;
    startedAt: string | null;
  } | null;
  stats: {
    totalArticles: number;
    avgWritingTimeMin: number;
    totalWritingTimeMin?: number;
    timedArticlesCount?: number;
    avgArticlesPerDay: number;
    avgArticlesPerWeek: number;
  };
  recentArticles: Array<{
    id: string;
    productName: string;
    completedAt: string;
    writingTimeMin: number | null;
  }>;
}

export type TopProducerResult =
  | { kind: "none" }
  | { kind: "single"; member: TeamMemberRecord; count: number }
  | { kind: "tied"; members: TeamMemberRecord[]; count: number };

export interface TeamAnalyticsSummary {
  activeWritersCount: number;
  currentlyDraftingCount: number;
  completedArticlesCount: number;
  avgTurnaroundMin: number | null;
  timedArticlesCount: number;
  topProducer: TopProducerResult;
  cohortMaxArticles: number;
}

export function getMemberTeamLeads(
  m: Pick<TeamMemberRecord, "teamLead" | "teamLeads">
): { id: string; name: string }[] {
  if (Array.isArray(m.teamLeads) && m.teamLeads.length > 0) return m.teamLeads;
  return m.teamLead ? [m.teamLead] : [];
}

export function formatTurnaroundTime(mins: number | null | undefined): string {
  if (mins === null || mins === undefined || mins <= 0) return "-";
  const rounded = Math.round(mins);
  const h = Math.floor(rounded / 60);
  const m = rounded % 60;
  if (h > 0) {
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${m}m`;
}

export function computeTeamAnalyticsSummary(
  membersForMetrics: TeamMemberRecord[]
): TeamAnalyticsSummary {
  const activeWritersCount = membersForMetrics.length;
  if (activeWritersCount === 0) {
    return {
      activeWritersCount: 0,
      currentlyDraftingCount: 0,
      completedArticlesCount: 0,
      avgTurnaroundMin: null,
      timedArticlesCount: 0,
      topProducer: { kind: "none" },
      cohortMaxArticles: 0,
    };
  }

  let completedArticlesCount = 0;
  let currentlyDraftingCount = 0;
  let sumTotalWritingTimeMin = 0;
  let sumTimedArticlesCount = 0;
  let maxArticles = 0;

  // Fallback accumulators only used if additive backend fields are absent
  let fallbackWeightedMin = 0;
  let fallbackWeightedCount = 0;

  for (const m of membersForMetrics) {
    const count = m.stats.totalArticles || 0;
    completedArticlesCount += count;
    if (count > maxArticles) maxArticles = count;
    if (m.activeArticle) currentlyDraftingCount += 1;

    if (
      typeof m.stats.timedArticlesCount === "number" &&
      typeof m.stats.totalWritingTimeMin === "number"
    ) {
      sumTimedArticlesCount += m.stats.timedArticlesCount;
      sumTotalWritingTimeMin += m.stats.totalWritingTimeMin;
    } else if (m.stats.avgWritingTimeMin > 0 && count > 0) {
      fallbackWeightedMin += m.stats.avgWritingTimeMin * count;
      fallbackWeightedCount += count;
    }
  }

  let avgTurnaroundMin: number | null = null;
  let timedArticlesCount = sumTimedArticlesCount;

  if (sumTimedArticlesCount > 0) {
    avgTurnaroundMin = Math.round(sumTotalWritingTimeMin / sumTimedArticlesCount);
  } else if (fallbackWeightedCount > 0) {
    avgTurnaroundMin = Math.round(fallbackWeightedMin / fallbackWeightedCount);
    timedArticlesCount = fallbackWeightedCount;
  }

  let topProducer: TopProducerResult = { kind: "none" };
  if (maxArticles > 0) {
    const leaders = membersForMetrics.filter(
      (m) => (m.stats.totalArticles || 0) === maxArticles
    );
    if (leaders.length === 1) {
      topProducer = { kind: "single", member: leaders[0], count: maxArticles };
    } else if (leaders.length > 1) {
      topProducer = { kind: "tied", members: leaders, count: maxArticles };
    }
  }

  return {
    activeWritersCount,
    currentlyDraftingCount,
    completedArticlesCount,
    avgTurnaroundMin,
    timedArticlesCount,
    topProducer,
    cohortMaxArticles: maxArticles,
  };
}

export function filterAndSortTeamMembers(
  members: TeamMemberRecord[],
  opts: {
    searchTerm: string;
    selectedTlId: string;
    sortBy: string;
  }
): TeamMemberRecord[] {
  const { searchTerm, selectedTlId, sortBy } = opts;

  return members
    .filter((m) => {
      const memberTls = getMemberTeamLeads(m);
      const matchesSearch =
        !searchTerm.trim() ||
        fuzzyMatchAny(
          [m.name, m.email, ...memberTls.map((tl) => tl.name)],
          searchTerm
        );

      const matchesTl =
        selectedTlId === "all" ||
        memberTls.some((tl) => String(tl.id) === selectedTlId);

      return matchesSearch && matchesTl;
    })
    .sort((a, b) => {
      if (sortBy === "articles_desc") {
        return b.stats.totalArticles - a.stats.totalArticles;
      }
      if (sortBy === "articles_asc") {
        return a.stats.totalArticles - b.stats.totalArticles;
      }
      if (sortBy === "speed_fastest") {
        // Missing/zero durations must never rank as fastest
        const speedA =
          a.stats.avgWritingTimeMin > 0 ? a.stats.avgWritingTimeMin : Number.POSITIVE_INFINITY;
        const speedB =
          b.stats.avgWritingTimeMin > 0 ? b.stats.avgWritingTimeMin : Number.POSITIVE_INFINITY;
        return speedA - speedB;
      }
      if (sortBy === "daily_pace") {
        return b.stats.avgArticlesPerDay - a.stats.avgArticlesPerDay;
      }
      if (sortBy === "weekly_pace") {
        return b.stats.avgArticlesPerWeek - a.stats.avgArticlesPerWeek;
      }
      if (sortBy === "name_asc") {
        return a.name.localeCompare(b.name);
      }
      if (sortBy === "joined_desc") {
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
      return 0;
    });
}

export function getWriterInitials(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return (name || "W").slice(0, 2).toUpperCase();
}
