import assert from "node:assert/strict";
import {
  computeTeamAnalyticsSummary,
  filterAndSortTeamMembers,
  formatTurnaroundTime,
  type TeamMemberRecord,
} from "../src/lib/team-members-helpers";

function makeMember(
  id: string,
  name: string,
  totalArticles: number,
  avgWritingTimeMin: number,
  overrides: Partial<TeamMemberRecord> = {}
): TeamMemberRecord {
  return {
    id,
    name,
    email: `${id}@fishtailinfosolutions.com`,
    createdAt: "2026-01-15T00:00:00.000Z",
    teamLeads: [],
    activeArticle: null,
    stats: {
      totalArticles,
      avgWritingTimeMin,
      totalWritingTimeMin: totalArticles * avgWritingTimeMin,
      timedArticlesCount: avgWritingTimeMin > 0 ? totalArticles : 0,
      avgArticlesPerDay: Number((totalArticles / 30).toFixed(2)),
      avgArticlesPerWeek: Number((totalArticles / 4.3).toFixed(2)),
    },
    recentArticles: [],
    ...overrides,
  };
}

function runTests() {
  // 1. Zero writers
  const emptySummary = computeTeamAnalyticsSummary([]);
  assert.equal(emptySummary.activeWritersCount, 0);
  assert.equal(emptySummary.completedArticlesCount, 0);
  assert.equal(emptySummary.avgTurnaroundMin, null);
  assert.equal(emptySummary.topProducer.kind, "none");
  assert.equal(formatTurnaroundTime(emptySummary.avgTurnaroundMin), "—");

  // 2. 51 writers with zero completed articles -> must NEVER pick writer #1 as Top Producer
  const fiftyOneZero = Array.from({ length: 51 }, (_, i) =>
    makeMember(`w_${i}`, `Writer ${i}`, 0, 0)
  );
  const zeroWorkSummary = computeTeamAnalyticsSummary(fiftyOneZero);
  assert.equal(zeroWorkSummary.activeWritersCount, 51);
  assert.equal(zeroWorkSummary.completedArticlesCount, 0);
  assert.equal(zeroWorkSummary.avgTurnaroundMin, null);
  assert.equal(zeroWorkSummary.topProducer.kind, "none");
  assert.equal(zeroWorkSummary.cohortMaxArticles, 0);

  // 3. Positive tie between two writers -> must return tied, not arbitrary winner
  const tiedMembers = [
    makeMember("w_1", "Samira Rai", 12, 95),
    makeMember("w_2", "Samira Rai", 12, 110, {
      email: "samira.rai.very.long.email.address@fishtailinfosolutions.com",
    }),
    makeMember("w_3", "Bikash KC", 4, 60),
  ];
  const tieSummary = computeTeamAnalyticsSummary(tiedMembers);
  assert.equal(tieSummary.topProducer.kind, "tied");
  if (tieSummary.topProducer.kind === "tied") {
    assert.equal(tieSummary.topProducer.count, 12);
    assert.equal(tieSummary.topProducer.members.length, 2);
  }
  // Exact unrounded team turnaround: (12*95 + 12*110 + 4*60) / (12+12+4) = 2700 / 28 = 96.43 -> 96
  assert.equal(tieSummary.avgTurnaroundMin, 96);
  assert.equal(formatTurnaroundTime(tieSummary.avgTurnaroundMin), "1h 36m");

  // 4. Articles exist, but NO valid timing samples -> show actual count & em dash for duration
  const untimedMembers = [
    makeMember("w_u1", "Untimed One", 5, 0, {
      stats: {
        totalArticles: 5,
        avgWritingTimeMin: 0,
        totalWritingTimeMin: 0,
        timedArticlesCount: 0,
        avgArticlesPerDay: 0.2,
        avgArticlesPerWeek: 1.4,
      },
    }),
  ];
  const untimedSummary = computeTeamAnalyticsSummary(untimedMembers);
  assert.equal(untimedSummary.completedArticlesCount, 5);
  assert.equal(untimedSummary.avgTurnaroundMin, null);
  assert.equal(untimedSummary.timedArticlesCount, 0);
  assert.equal(untimedSummary.topProducer.kind, "single");

  // 5. Missing durations must NEVER rank as fastest in speed_fastest sort
  const speedSorted = filterAndSortTeamMembers(
    [
      makeMember("w_zero", "Zero Timing", 3, 0),
      makeMember("w_slow", "Slow Writer", 3, 180),
      makeMember("w_fast", "Fast Writer", 3, 45),
    ],
    { searchTerm: "", selectedTlId: "all", sortBy: "speed_fastest" }
  );
  assert.deepEqual(
    speedSorted.map((m) => m.id),
    ["w_fast", "w_slow", "w_zero"]
  );

  console.log("All Writer Performance & Team Analytics helper tests passed!");
}

runTests();
