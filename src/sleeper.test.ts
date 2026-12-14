import { describe, expect, test } from "vitest";
import { toWeek, type SleeperMatchup } from "./sleeper";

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
