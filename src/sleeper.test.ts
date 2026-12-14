import { describe, expect, test } from "vitest";
import { sleeperActivity, sleeperChampion, toWeek, type SleeperMatchup, type SleeperTransaction } from "./sleeper";

describe("toWeek", () => {
  test("bench is every non-starter; ghosts are starters (or empty slots) scoring zero or less", () => {
    const m: SleeperMatchup[] = [
      { roster_id: 1, matchup_id: 1, points: 20, starters: ["a", "b", "0"], players_points: { a: 20, b: 0, c: 7.5 } },
      { roster_id: 2, matchup_id: 1, points: 15, starters: ["d"], players_points: { d: 15, e: 3 } },
    ];
    expect(toWeek(1, m)).toEqual({
      week: 1,
      scores: { 1: 20, 2: 15 },
      bench: { 1: 7.5, 2: 3 },
      ghosts: { 1: 2, 2: 0 },
      opponents: { 1: 2, 2: 1 },
    });
  });
});

describe("sleeperActivity", () => {
  const tx = (type: string, roster_ids: number[], adds: Record<string, number> | null = null, status = "complete"): SleeperTransaction =>
    ({ type, status, roster_ids, adds });

  test("counts completed trades and adds per roster, and FAAB used in FAAB leagues", () => {
    const rosters = [{ roster_id: 1, settings: { waiver_budget_used: 37 } }, { roster_id: 2 }];
    const transactions = [
      tx("trade", [1, 2]),
      tx("waiver", [1], { p1: 1 }),
      tx("free_agent", [2], { p2: 2, p3: 2 }),
      // Failed claims and commissioner moves don't count.
      tx("waiver", [1], { p4: 1 }, "failed"),
      tx("commissioner", [1], { p5: 1 }),
    ];
    expect(sleeperActivity(rosters, transactions, true)).toEqual({
      1: { trades: 1, adds: 1, faabSpent: 37 },
      2: { trades: 1, adds: 2, faabSpent: 0 },
    });
    expect(sleeperActivity(rosters, transactions, false)[1]).toEqual({ trades: 1, adds: 1 });
  });
});

describe("sleeperChampion", () => {
  test("the winner of the 1st-place game, once it's played", () => {
    const bracket = [
      { r: 1, w: 3, p: null },
      { r: 2, w: 5, p: 3 },
      { r: 2, w: 3, p: 1 },
    ];
    expect(sleeperChampion(bracket)).toBe(3);
    expect(sleeperChampion([{ r: 2, w: null, p: 1 }])).toBeUndefined();
    expect(sleeperChampion([])).toBeUndefined();
  });
});
