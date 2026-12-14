import { describe, expect, it } from "vitest";
import {
  allPlayRecord, actualRecord, divisionStrength, rankFrequency, robbed, scheduleSwap, shakeup, summary,
  matchupsVersus, playoffSpots, saltAwards, saltScore, sumRecords, weeklyRanks, winPct,
} from "./stats";
import { demoLeague } from "./demo";
import type { Team, Week } from "./types";

const teams: Team[] = [1, 2, 3, 4].map((id) => ({ rosterId: id, name: `T${id}`, owner: "", avatar: null }));

// Week 1: 1v2, 3v4. Week 2: 1v3, 2v4.
const weeks: Week[] = [
  { week: 1, scores: { 1: 100, 2: 90, 3: 120, 4: 80 }, bench: { 1: 20, 2: 30, 3: 10, 4: 40 }, opponents: { 1: 2, 2: 1, 3: 4, 4: 3 } },
  { week: 2, scores: { 1: 70, 2: 110, 3: 95, 4: 95 }, bench: { 1: 25, 2: 15, 3: 35, 4: 5 }, opponents: { 1: 3, 3: 1, 2: 4, 4: 2 } },
];

describe("weeklyRanks", () => {
  it("ranks by points with ties sharing the better rank", () => {
    expect(weeklyRanks(weeks[0])).toEqual({ 3: 1, 1: 2, 2: 3, 4: 4 });
    expect(weeklyRanks(weeks[1])).toEqual({ 2: 1, 3: 2, 4: 2, 1: 4 });
  });
});

describe("matchupsVersus", () => {
  it("lists x vs y each week with scores, bench and result", () => {
    expect(matchupsVersus(1, 4, weeks)).toEqual([
      { week: 1, x: { score: 100, bench: 20 }, y: { score: 80, bench: 40 }, result: "win" },
      { week: 2, x: { score: 70, bench: 25 }, y: { score: 95, bench: 5 }, result: "loss" },
    ]);
  });

  it("skips weeks either team has no score and reports ties", () => {
    const extra: Week[] = [
      ...weeks,
      { week: 3, scores: { 1: 50 }, bench: { 1: 1 }, opponents: {} },
      { week: 4, scores: { 3: 60, 4: 60 }, bench: {}, opponents: {} },
    ];
    expect(matchupsVersus(3, 4, extra).map((r) => [r.week, r.result])).toEqual([[1, "win"], [2, "tie"], [4, "tie"]]);
    expect(matchupsVersus(1, 4, extra)).toHaveLength(2);
  });
});

describe("shakeup", () => {
  it("compares x and y every week and mirrors", () => {
    const s = shakeup(teams, weeks);
    expect(s[1][2]).toEqual({ wins: 1, losses: 1, ties: 0 });
    expect(s[3][4]).toEqual({ wins: 1, losses: 0, ties: 1 });
    expect(s[4][3]).toEqual({ wins: 0, losses: 1, ties: 1 });
  });

  it("is symmetric across the demo league", () => {
    const { teams: t, weeks: w } = demoLeague();
    const s = shakeup(t, w);
    for (const x of t) for (const y of t) {
      if (x === y) continue;
      expect(s[x.rosterId][y.rosterId].wins).toBe(s[y.rosterId][x.rosterId].losses);
    }
  });
});

describe("scheduleSwap", () => {
  it("uses y's opponents, swapping in y when y played x", () => {
    // Team 1 with team 2's schedule: wk1 2 played 1 -> 1 vs 2 (100>90 W); wk2 2 played 4 -> 1 vs 4 (70<95 L).
    expect(scheduleSwap(teams, weeks)[1][2]).toEqual({ wins: 1, losses: 1, ties: 0 });
  });

  it("with your own schedule equals your actual record", () => {
    const { teams: t, weeks: w } = demoLeague();
    const s = scheduleSwap(t, w);
    for (const x of t) expect(s[x.rosterId][x.rosterId]).toEqual(actualRecord(x.rosterId, w));
  });
});

describe("robbed", () => {
  it("seeds by record, then points scored", () => {
    // Records 1-1, 1-1, 2-0, 0-2; team 2 outscored team 1 (200 to 170).
    const seeds = Object.fromEntries(robbed(teams, weeks).map((r) => [r.rosterId, r.actualSeed]));
    expect(seeds).toEqual({ 3: 1, 2: 2, 1: 3, 4: 4 });
  });

  it("re-seeds the whole league when x and y trade schedules", () => {
    // Teams 1 and 2 trade: everyone goes 1-1, so points decide and team 1 (170) is last.
    const row = robbed(teams, weeks).find((r) => r.rosterId === 1)!;
    expect(row.seeds[2]).toBe(4);
    expect(row.seeds[1]).toBe(row.actualSeed);
  });

  it("gives every team a different real seed", () => {
    const { teams: t, weeks: w } = demoLeague();
    const seeds = robbed(t, w).map((r) => r.actualSeed).sort((a, b) => a - b);
    expect(seeds).toEqual(t.map((_, i) => i + 1));
  });
});

describe("records", () => {
  it("computes actual and all-play records", () => {
    expect(actualRecord(1, weeks)).toEqual({ wins: 1, losses: 1, ties: 0 });
    expect(allPlayRecord(4, weeks)).toEqual({ wins: 1, losses: 4, ties: 1 });
  });
});

describe("rankFrequency", () => {
  it("counts own and opponent weekly ranks", () => {
    expect(rankFrequency(teams, weeks)[1]).toEqual([0, 1, 0, 1]);
    expect(rankFrequency(teams, weeks, true)[1]).toEqual([0, 1, 1, 0]);
  });

  it("each column sums to the number of weeks (no ties in demo)", () => {
    const { teams: t, weeks: w } = demoLeague();
    const f = rankFrequency(t, w);
    for (let r = 0; r < t.length; r++) {
      expect(t.reduce((sum, x) => sum + f[x.rosterId][r], 0)).toBe(w.length);
    }
  });
});

describe("summary", () => {
  it("tracks top/bottom 3 and results against them", () => {
    const row = summary(teams, weeks).find((r) => r.rosterId === 1)!;
    expect(row.avgRank).toBe(3);
    expect(row.avgOppRank).toBe(2.5);
    expect(row.top3).toBe(1);
    // With 4 teams, "top 3" is ranks 1-3 and "bottom 3" is ranks 2-4.
    expect(row.bottom3).toBe(2);
    expect(row.oppTop3).toBe(2);
    expect(row.lossesToTop3).toBe(1);
    expect(row.winsVsBottom3).toBe(1);
  });
});

describe("divisionStrength", () => {
  const divTeams = teams.map((t) => ({ ...t, division: t.rosterId <= 2 ? 1 : 2 }));
  const divisions = [{ id: 1, name: "A" }, { id: 2, name: "B" }];

  it("compares each division against the others", () => {
    const [first, second] = divisionStrength(divTeams, weeks, divisions);
    // Division A (1,2) vs B (3,4): wk1 100,90 vs 120,80 -> 2-2; wk2 70,110 vs 95,95 -> 2-2.
    expect(first.vsOtherDivisions).toEqual({ wins: 4, losses: 4, ties: 0 });
    // Only week 2 had cross-division games (1v3, 2v4).
    const a = [first, second].find((d) => d.division.id === 1)!;
    expect(a.crossDivisionGames).toEqual({ wins: 1, losses: 1, ties: 0 });
    expect(a.avgPoints).toBe(92.5);
  });

  it("cross-division all-play records mirror each other", () => {
    const { teams: t, weeks: w, divisions: d } = demoLeague();
    const [x, y] = divisionStrength(t, w, d);
    expect(x.vsOtherDivisions.wins).toBe(y.vsOtherDivisions.losses);
    expect(x.crossDivisionGames.wins).toBe(y.crossDivisionGames.losses);
    expect(winPct(x.vsOtherDivisions)).toBeGreaterThanOrEqual(winPct(y.vsOtherDivisions));
  });
});

describe("sumRecords", () => {
  it("adds records", () => {
    expect(sumRecords([{ wins: 1, losses: 2, ties: 0 }, { wins: 3, losses: 0, ties: 1 }]))
      .toEqual({ wins: 4, losses: 2, ties: 1 });
  });
});

describe("saltScore", () => {
  it("adds 10 per win short of the all-play expectation, from a neutral 50", () => {
    // Team 4: all-play 1-4-1 (.250) over 2 games = 0.5 expected wins, 0 real wins.
    expect(saltScore(4, weeks)).toEqual({ score: 55, expected: 0.5, actual: 0 });
    // Team 3: all-play 4-1-1 (.750) = 1.5 expected, 2 real: luckier than its scores.
    expect(saltScore(3, weeks).score).toBe(45);
  });

  it("stays within 0–100", () => {
    const { teams: t, weeks: w } = demoLeague();
    for (const team of t) {
      const { score } = saltScore(team.rosterId, w);
      expect(score).toBeGreaterThanOrEqual(0);
      expect(score).toBeLessThanOrEqual(100);
    }
  });
});

describe("saltAwards", () => {
  const byId = (id: string) => saltAwards(teams, weeks).find((a) => a.id === id);

  it("picks the unluckiest and luckiest teams", () => {
    expect(byId("robbed")).toMatchObject({ winners: [4], value: -0.5 });
    expect(byId("luckyCharm")).toMatchObject({ winners: [3], value: 0.5 });
  });

  it("leaves out awards nobody qualifies for", () => {
    // No game is decided by under 5 points, and no team's points rank trails its record rank by 2+.
    expect(byId("heartbreaker")).toBeUndefined();
    expect(byId("photoFinish")).toBeUndefined();
    expect(byId("paperTiger")).toBeUndefined();
  });

  it("names every team tied for an award", () => {
    expect(byId("punchingBag")).toMatchObject({ winners: [4], value: 230 });
    expect(byId("ironDefense")).toMatchObject({ winners: [3], value: 150 });
    // Every team left 45 points on the bench.
    expect(byId("benchWarmer")?.winners).toEqual([1, 2, 3, 4]);
  });

  it("gives a Participation Trophy to teams without another award, outside the playoff spots", () => {
    // With bench awards every team is named somewhere; without them, teams 1 and 2 aren't.
    expect(byId("participation")).toBeUndefined();
    const noBench = weeks.map((w) => ({ ...w, bench: {} }));
    const trophy = (playoffTeams?: number) => saltAwards(teams, noBench, playoffTeams).find((a) => a.id === "participation");
    // Standings: 3, 2, 1, 4. With 2 spots, team 2 is in and only team 1 gets it.
    expect(trophy(2)).toMatchObject({ winners: [1], value: 1 });
    expect(trophy(1)).toMatchObject({ winners: [1, 2] });
    expect(trophy(3)).toBeUndefined();
    // No league setting: a 4-team league falls back to 3 spots, like the Robbed tab.
    expect(trophy()).toBeUndefined();
  });

  it("gives Bagel Merchant to the most zero-point starters, only when lineups are known", () => {
    expect(byId("bagelMerchant")).toBeUndefined();
    const withGhosts = weeks.map((w, i) => ({ ...w, ghosts: { 1: 0, 2: i, 3: 1, 4: 0 } }));
    expect(saltAwards(teams, withGhosts).find((a) => a.id === "bagelMerchant")).toMatchObject({ winners: [3], value: 2 });
  });

  it("skips the bench awards without bench data", () => {
    const noBench = weeks.map((w) => ({ ...w, bench: {} }));
    const awards = saltAwards(teams, noBench);
    const ids = awards.map((a) => a.id);
    expect(ids).not.toContain("benchWarmer");
    expect(ids).not.toContain("oracle");
  });

  it("gives the demo league a Most Robbed team and consistent Paper Tiger ranks", () => {
    const { teams: t, weeks: w } = demoLeague();
    const awards = saltAwards(t, w);
    const tiger = awards.find((a) => a.id === "paperTiger");
    if (tiger) {
      expect(tiger.winners).toHaveLength(1);
      expect(tiger.ranks!.points - tiger.ranks!.record).toBe(tiger.value);
    }
    expect(awards.map((a) => a.id)).toContain("robbed");
  });
});

describe("playoffSpots", () => {
  it("uses the league's setting when it fits, otherwise 4, or 6 for 12+ teams", () => {
    expect(playoffSpots(10, 6)).toBe(6);
    expect(playoffSpots(10)).toBe(4);
    expect(playoffSpots(12)).toBe(6);
    expect(playoffSpots(10, 10)).toBe(4);
    expect(playoffSpots(4)).toBe(3);
  });
});
