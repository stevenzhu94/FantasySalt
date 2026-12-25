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

  // Divisions {1, 4} and {2, 3}.
  const split = teams.map((t) => ({ ...t, division: t.rosterId === 1 || t.rosterId === 4 ? 1 : 2 }));
  const realSeeds = (t: Team[], first: boolean) =>
    Object.fromEntries(robbed(t, weeks, first).map((r) => [r.rosterId, r.actualSeed]));

  it("can give division winners the top seeds", () => {
    // By record: 3, 2, 1, 4. Team 1 (1-1, 170 pts) wins division 1, so it jumps team 2 (1-1, 200 pts).
    expect(realSeeds(split, false)).toEqual({ 3: 1, 2: 2, 1: 3, 4: 4 });
    expect(realSeeds(split, true)).toEqual({ 3: 1, 1: 2, 2: 3, 4: 4 });
  });

  it("re-picks the division winners in every swapped schedule", () => {
    // Teams 1 and 2 trade: everyone goes 1-1 and points decide (3: 215, 2: 200, 4: 175, 1: 170).
    // Team 4 (175) now wins division 1 instead of team 1 and takes the 2 seed, so team 2 drops to 3.
    const row = (id: number) => robbed(split, weeks, true).find((r) => r.rosterId === id)!;
    expect(row(2).seeds[1]).toBe(3);
    expect(row(1).seeds[2]).toBe(4);
  });

  it("ignores division winners when teams have no divisions", () => {
    expect(realSeeds(teams, true)).toEqual(realSeeds(teams, false));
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
    // 1 beats 2 by 3 and 3 beats 4 by 1: both losers share Heartbreaker, both winners Photo Finish.
    const close: Week[] = [{ week: 1, scores: { 1: 100, 2: 97, 3: 90, 4: 89 }, bench: {}, opponents: { 1: 2, 2: 1, 3: 4, 4: 3 } }];
    const awards = saltAwards(teams, close);
    expect(awards.find((a) => a.id === "heartbreaker")?.winners).toEqual([2, 4]);
    expect(awards.find((a) => a.id === "photoFinish")?.winners).toEqual([1, 3]);
  });

  // The final results, once the season is over: no champion or moves, but the end-only awards.
  const final = (w: Week[]) => saltAwards(teams, w, {});

  it("keeps Fair and Square, Coin Flip and the Participation Trophy for the final results", () => {
    const week1 = weeks.slice(0, 1).map((w) => ({ ...w, bench: {} }));
    const ids = saltAwards(teams, week1).map((a) => a.id);
    expect(ids).not.toContain("fairAndSquare");
    expect(ids).not.toContain("coinFlip");
    expect(ids).not.toContain("participation");
  });

  it("gives a Participation Trophy to every team without another award", () => {
    // Over both weeks every team is named somewhere.
    expect(final(weeks).find((a) => a.id === "participation")).toBeUndefined();
    // Week 1 alone, no bench data: team 2 is the only team without an award (team 1 has Daylight
    // Robbery, 3 and 4 Fair and Square and the points awards).
    const week1 = weeks.slice(0, 1).map((w) => ({ ...w, bench: {} }));
    expect(final(week1).find((a) => a.id === "participation")).toMatchObject({ winners: [2], value: 1 });
  });

  it("gives Fair and Square only to Salt Scores of exactly 50", () => {
    expect(final(weeks).find((a) => a.id === "fairAndSquare")).toBeUndefined();
    // Week 1 alone: team 3 (all-play 3-0, won) and team 4 (0-3, lost) got exactly what they earned.
    expect(final(weeks.slice(0, 1)).find((a) => a.id === "fairAndSquare")).toMatchObject({ winners: [3, 4] });
  });

  it("gives Coin Flip to every .500 team", () => {
    expect(final(weeks).find((a) => a.id === "coinFlip")).toMatchObject({ winners: [1, 2], record: { wins: 1, losses: 1, ties: 0 } });
    expect(final(weeks.slice(0, 1)).find((a) => a.id === "coinFlip")).toBeUndefined();
    // Different .500 records (1-1 and 0-0-1) share it without naming a record.
    const mixed: Week[] = [
      { week: 1, scores: { 1: 100, 2: 90, 3: 95, 4: 95 }, bench: {}, opponents: { 1: 2, 2: 1, 3: 4, 4: 3 } },
      { week: 2, scores: { 1: 80, 2: 90 }, bench: {}, opponents: { 1: 2, 2: 1 } },
    ];
    const coin = final(mixed).find((a) => a.id === "coinFlip");
    expect(coin?.winners).toEqual([1, 2, 3, 4]);
    expect(coin?.record).toBeUndefined();
    const split: Week[] = [{ week: 1, scores: { 1: 100, 2: 90, 3: 95, 4: 95 }, bench: {}, opponents: { 1: 2, 2: 1, 3: 4, 4: 3 } }];
    // Team 1 is 1-0, team 2 0-1, teams 3 and 4 tied 0-0-1: both .500 with the same record.
    expect(final(split).find((a) => a.id === "coinFlip")).toMatchObject({ winners: [3, 4], record: { wins: 0, losses: 0, ties: 1 } });
  });

  // Week 3: 1 beats 4 (130-90), 2 beats 3 (110-100).
  const threeWeeks: Week[] = [
    ...weeks,
    { week: 3, scores: { 1: 130, 2: 110, 3: 100, 4: 90 }, bench: {}, opponents: { 1: 4, 4: 1, 2: 3, 3: 2 } },
  ];

  it("gives Rollercoaster to the widest weekly swings once there are 3 weeks", () => {
    expect(byId("rollercoaster")).toBeUndefined();
    // Team 1: 100, 70, 130.
    expect(saltAwards(teams, threeWeeks).find((a) => a.id === "rollercoaster")).toMatchObject({
      winners: [1], range: { low: 70, high: 130 },
    });
  });

  // 1 wins every week; 2 loses every week. Week 2: 4 beats 2 with 96. Week 3: 3 beats 2 with 88.
  const streaky: Week[] = [
    { week: 1, scores: { 1: 110, 2: 100, 3: 90, 4: 80 }, bench: {}, opponents: { 1: 2, 2: 1, 3: 4, 4: 3 } },
    { week: 2, scores: { 1: 120, 2: 95, 3: 100, 4: 96 }, bench: {}, opponents: { 1: 3, 3: 1, 2: 4, 4: 2 } },
    { week: 3, scores: { 1: 105, 2: 85, 3: 88, 4: 70 }, bench: {}, opponents: { 1: 4, 4: 1, 2: 3, 3: 2 } },
  ];

  it("gives Heater and Cold Spell to streaks of 3 or more, with their weeks", () => {
    const awards = saltAwards(teams, streaky);
    expect(awards.find((a) => a.id === "heater")).toMatchObject({ winners: [1], value: 3, span: { from: 1, to: 3 } });
    expect(awards.find((a) => a.id === "coldSpell")).toMatchObject({ winners: [2], value: 3, span: { from: 1, to: 3 } });
    // Two weeks in, nobody has a 3-game streak.
    expect(byId("heater")).toBeUndefined();
    expect(byId("coldSpell")).toBeUndefined();
  });

  it("ends a streak on a tie", () => {
    const tied = streaky.map((w) => (w.week === 2 ? { ...w, scores: { ...w.scores, 1: 100 } } : w));
    expect(saltAwards(teams, tied).find((a) => a.id === "heater")).toBeUndefined();
  });

  it("gives Daylight Robbery to the lowest winning score", () => {
    expect(saltAwards(teams, streaky).find((a) => a.id === "daylightRobbery")).toMatchObject({ winners: [3], value: 88, week: 3 });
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

describe("front office awards", () => {
  const find = (id: string, activity?: NonNullable<Parameters<typeof saltAwards>[2]>["activity"]) =>
    saltAwards(teams, weeks, activity && { activity }).find((a) => a.id === id);

  it("only appear with season activity", () => {
    expect(find("wheelerDealer")).toBeUndefined();
    expect(find("waiverWireAddict")).toBeUndefined();
    expect(find("bigSpender")).toBeUndefined();
  });

  it("go to the most trades, adds and FAAB spent", () => {
    const activity = {
      1: { trades: 3, adds: 10, faabSpent: 40 },
      2: { trades: 1, adds: 22, faabSpent: 95 },
      3: { trades: 3, adds: 5, faabSpent: 0 },
      4: { trades: 0, adds: 8, faabSpent: 12 },
    };
    expect(find("wheelerDealer", activity)).toMatchObject({ winners: [1, 3], value: 3 });
    expect(find("waiverWireAddict", activity)).toMatchObject({ winners: [2], value: 22 });
    expect(find("bigSpender", activity)).toMatchObject({ winners: [2], value: 95 });
  });

  it("skips trades nobody made and FAAB nobody spent", () => {
    const none = { 1: { trades: 0, adds: 0, faabSpent: 0 }, 2: { trades: 0, adds: 0, faabSpent: 0 } };
    expect(find("wheelerDealer", none)).toBeUndefined();
    expect(find("waiverWireAddict", none)).toBeUndefined();
    expect(find("bigSpender", none)).toBeUndefined();
  });

  it("uses the least FAAB left when that's all the site gives, unless nobody has spent", () => {
    const left = { 1: { trades: 0, adds: 0, faabLeft: 60 }, 2: { trades: 0, adds: 0, faabLeft: 12 }, 3: { trades: 0, adds: 0, faabLeft: 100 } };
    expect(find("bigSpender", left)).toMatchObject({ winners: [2], value: 12, faabLeft: true });
    const untouched = { 1: { trades: 0, adds: 0, faabLeft: 100 }, 2: { trades: 0, adds: 0, faabLeft: 100 } };
    expect(find("bigSpender", untouched)).toBeUndefined();
  });

  it("has no Big Spender when the league doesn't use FAAB", () => {
    expect(find("bigSpender", { 1: { trades: 2, adds: 3 }, 2: { trades: 0, adds: 1 } })).toBeUndefined();
  });
});

describe("Champion award", () => {
  it("names the champion with their Salt Score, only when one is given", () => {
    expect(saltAwards(teams, weeks).find((a) => a.id === "champion")).toBeUndefined();
    // Team 4: Salt Score 55, half a win short of what its scores earned.
    expect(saltAwards(teams, weeks, { champion: 4 }).find((a) => a.id === "champion")).toMatchObject({ winners: [4], value: 55, luck: -0.5 });
  });

  it("ignores a champion that isn't in the league", () => {
    expect(saltAwards(teams, weeks, { champion: 99 }).find((a) => a.id === "champion")).toBeUndefined();
  });
});
