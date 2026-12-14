import { describe, expect, test } from "vitest";
import { errorDetail, flat, items, isYahooKey, playoffTeams, toTeams, toWeek, yahooActivity, yahooChampion, yahooLogo } from "./yahoo";

// Shapes follow Yahoo's JSON: numbered collections with a count, and resources as arrays of
// one-key objects with the metadata nested one array deeper.
const team = (id: number, name: string, nickname: string, extra: object[] = [], tail: object = {}) => [
  [
    { team_key: `449.l.1.t.${id}` },
    { team_id: String(id) },
    { name },
    [],
    { team_logos: [{ team_logo: { size: "large", url: `https://s.yimg.com/cv/apiv2/default/nfl/nfl_${id}.png` } }] },
    ...extra,
    { managers: [{ manager: { manager_id: String(id), nickname } }] },
  ],
  tail,
];

const collection = (name: string, list: unknown[]) =>
  Object.fromEntries([...list.map((v, i) => [String(i), { [name]: v }]), ["count", list.length]]);

const matchup = (a: [number, number], b: [number, number], status = "postevent", playoffs = "0") => ({
  week: "1",
  status,
  is_playoffs: playoffs,
  is_consolation: "0",
  "0": {
    teams: collection("team", [
      team(a[0], `T${a[0]}`, "x", [], { team_points: { coverage_type: "week", week: "1", total: String(a[1]) } }),
      team(b[0], `T${b[0]}`, "x", [], { team_points: { coverage_type: "week", week: "1", total: String(b[1]) } }),
    ]),
  },
});

const scoreboard = (...ms: object[]) => ({ "0": { matchups: collection("matchup", ms) }, week: 1 });

describe("Yahoo JSON helpers", () => {
  test("items reads numbered collections in order and ignores count", () => {
    expect(items({ count: 2, "1": { x: "b" }, "0": { x: "a" } }, "x")).toEqual(["a", "b"]);
    expect(items(undefined, "x")).toEqual([]);
    expect(items([], "x")).toEqual([]);
  });

  test("flat merges nested one-key objects and skips empty arrays", () => {
    expect(flat([[{ a: 1 }, [], { b: 2 }], { c: [3] }])).toEqual({ a: 1, b: 2, c: [3] });
  });

  test("league keys", () => {
    expect(isYahooKey("yahoo:449.l.123456")).toBe(true);
    expect(isYahooKey("yahoo:449")).toBe(false);
    expect(isYahooKey("espn:1:2025")).toBe(false);
  });

  test("only Yahoo-hosted logos are used", () => {
    expect(yahooLogo("https://s.yimg.com/cv/apiv2/default/nfl/nfl_1.png")).not.toBeNull();
    expect(yahooLogo("https://yahoofantasysports-res.cloudinary.com/image/upload/x.jpg")).not.toBeNull();
    expect(yahooLogo("https://example.com/x.png")).toBeNull();
    expect(yahooLogo("https://yimg.com.evil.example/x.png")).toBeNull();
    expect(yahooLogo(undefined)).toBeNull();
  });
});

describe("toTeams", () => {
  test("names, managers, logos and divisions", () => {
    const teams = toTeams(collection("team", [team(1, "Alpha", "al", [{ division_id: "2" }]), team(2, "Beta", "--hidden--")]), true);
    expect(teams).toEqual([
      { rosterId: 1, name: "Alpha", owner: "al", avatar: "https://s.yimg.com/cv/apiv2/default/nfl/nfl_1.png", division: 2 },
      // Yahoo hides some managers' names; the team name stands in.
      { rosterId: 2, name: "Beta", owner: "Beta", avatar: "https://s.yimg.com/cv/apiv2/default/nfl/nfl_2.png", division: undefined },
    ]);
  });

  test("divisions are ignored when the league has none", () => {
    expect(toTeams(collection("team", [team(1, "Alpha", "al", [{ division_id: "1" }])]), false)[0].division).toBeUndefined();
  });
});

describe("toWeek", () => {
  test("a finished week gives scores and opponents, without bench points", () => {
    expect(toWeek(1, scoreboard(matchup([1, 101.5], [2, 99]), matchup([3, 80], [4, 120])))).toEqual({
      week: 1,
      scores: { 1: 101.5, 2: 99, 3: 80, 4: 120 },
      bench: {},
      opponents: { 1: 2, 2: 1, 3: 4, 4: 3 },
    });
  });

  test("unfinished weeks, playoff weeks and empty scoreboards are skipped", () => {
    expect(toWeek(1, scoreboard(matchup([1, 10], [2, 20]), matchup([3, 0], [4, 0], "midevent")))).toBeNull();
    expect(toWeek(15, scoreboard(matchup([1, 10], [2, 20], "postevent", "1")))).toBeNull();
    expect(toWeek(1, { "0": { matchups: { count: 0 } } })).toBeNull();
  });
});

test("errorDetail reads Yahoo's reason from JSON, XML or plain text", () => {
  expect(errorDetail('{"error":{"lang":"en-US","description":"Please provide valid credentials."}}')).toBe("Please provide valid credentials.");
  expect(errorDetail('<?xml version="1.0"?><error><description>You are not allowed to view this page.</description></error>')).toBe("You are not allowed to view this page.");
  expect(errorDetail("<html><body><h1>Forbidden</h1></body></html>")).toBe("Forbidden");
  expect(errorDetail("")).toBe("");
});

test("playoff spots only when the league has playoffs", () => {
  expect(playoffTeams({ uses_playoff: "1", num_playoff_teams: "6" })).toBe(6);
  expect(playoffTeams({ uses_playoff: "0", num_playoff_teams: "6" })).toBeUndefined();
  expect(playoffTeams({ uses_playoff: "1" })).toBeUndefined();
});

describe("yahooActivity", () => {
  test("trades, moves and, in FAAB leagues, the FAAB left", () => {
    const teams = collection("team", [
      team(1, "Alpha", "al", [{ number_of_moves: "14" }, { number_of_trades: 2 }, { faab_balance: "37" }]),
      team(2, "Beta", "be"),
    ]);
    expect(yahooActivity(teams, true)).toEqual({
      1: { trades: 2, adds: 14, faabLeft: 37 },
      // No balance reported: no FAAB figure rather than a made-up one.
      2: { trades: 0, adds: 0 },
    });
    expect(yahooActivity(teams, false)[1]).toEqual({ trades: 2, adds: 14 });
  });
});

describe("yahooChampion", () => {
  test("the team ranked 1st in the final standings", () => {
    const standings = collection("team", [
      team(1, "Alpha", "al", [], { team_standings: { rank: "2" } }),
      team(2, "Beta", "be", [], { team_standings: { rank: "1" } }),
    ]);
    expect(yahooChampion(standings)).toBe(2);
    expect(yahooChampion(collection("team", [team(1, "Alpha", "al")]))).toBeUndefined();
  });
});
