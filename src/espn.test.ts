import { describe, expect, test, vi } from "vitest";
import { benchPoints, espnActivity, espnChampion, espnLogo, espnSeasonOver, ghostStarters, isEspnKey, lastEspnLeague, rememberEspnLeague, parseEspnInput, toLeagueData, type EspnLeague, type EspnMatchup } from "./espn";

const side = (teamId: number, totalPoints: number, bench: number[] = []) => ({
  teamId,
  totalPoints,
  rosterForCurrentScoringPeriod: {
    entries: [
      { lineupSlotId: 0, playerPoolEntry: { appliedStatTotal: totalPoints } },
      ...bench.map((pts) => ({ lineupSlotId: 20, playerPoolEntry: { appliedStatTotal: pts } })),
      // IR doesn't count toward bench points.
      { lineupSlotId: 21, playerPoolEntry: { appliedStatTotal: 99 } },
    ],
  },
});

const matchup = (period: number, home: number, away: number | null, winner: EspnMatchup["winner"] = "HOME", tier = "NONE"): EspnMatchup => ({
  matchupPeriodId: period,
  playoffTierType: tier,
  winner,
  home: { teamId: home, totalPoints: 100 + home },
  away: away === null ? undefined : { teamId: away, totalPoints: 100 + away },
});

function league(overrides: Partial<EspnLeague> = {}): EspnLeague {
  return {
    id: 4242,
    seasonId: 2025,
    settings: { name: "Test League", scheduleSettings: { matchupPeriodCount: 3, divisions: [{ id: 0, name: "Only" }] } },
    status: { previousSeasons: [2023, 2024] },
    teams: [
      { id: 1, name: "Alpha", primaryOwner: "{A}", logo: "https://g.espncdn.com/lm-static/a.svg", divisionId: 0 },
      { id: 2, location: "Old", nickname: "Style", logo: "https://random-site.example/logo.png", primaryOwner: "{B}", divisionId: 0 },
      { id: 3, abbrev: "CCC", primaryOwner: "{C}", divisionId: 0 },
      { id: 4, name: "Delta", divisionId: 0 },
    ],
    members: [
      { id: "{A}", displayName: "alpha_owner" },
      { id: "{B}", firstName: "Bea", lastName: "Bee" },
      { id: "{C}", displayName: "" , firstName: "Cee" },
    ],
    schedule: [
      matchup(1, 1, 2), matchup(1, 3, 4),
      matchup(2, 1, 3, "TIE"), matchup(2, 2, null),
      // Week 3 is still being played.
      matchup(3, 1, 4), matchup(3, 2, 3, "UNDECIDED"),
      // Playoffs are left out.
      matchup(4, 1, 2, "HOME", "WINNERS_BRACKET"),
    ],
    ...overrides,
  };
}

describe("parseEspnInput", () => {
  test("bare IDs and league links", () => {
    expect(parseEspnInput(" 899513 ")).toEqual({ leagueId: "899513" });
    expect(parseEspnInput("https://fantasy.espn.com/football/league?leagueId=899513&seasonId=2024")).toEqual({ leagueId: "899513", season: 2024 });
    expect(parseEspnInput("https://fantasy.espn.com/football/team?seasonId=2025&leagueId=12&teamId=3")).toEqual({ leagueId: "12", season: 2025 });
    expect(parseEspnInput("https://fantasy.espn.com/football/league?leagueId=77")).toEqual({ leagueId: "77", season: undefined });
    expect(parseEspnInput("some username")).toBeNull();
  });

  test("keys tell ESPN leagues apart from Sleeper IDs", () => {
    expect(isEspnKey("espn:899513:2025")).toBe(true);
    expect(isEspnKey("1048372951234567890")).toBe(false);
  });
});

test("only ESPN CDN logos are used", () => {
  expect(espnLogo("https://g.espncdn.com/lm-static/x.svg")).toBe("https://g.espncdn.com/lm-static/x.svg");
  expect(espnLogo("https://mystique-api.fantasy.espncdn.com/x.png")).not.toBeNull();
  expect(espnLogo("https://www.officialwebnews.com/x.jpg")).toBeNull();
  expect(espnLogo("https://espncdn.com.evil.example/x.png")).toBeNull();
  expect(espnLogo("http://g.espncdn.com/x.svg")).toBeNull();
  expect(espnLogo("not a url")).toBeNull();
  expect(espnLogo(undefined)).toBeNull();
});

describe("benchPoints", () => {
  test("sums bench slots only, for both teams, and skips byes", () => {
    const m: EspnMatchup[] = [
      { matchupPeriodId: 1, playoffTierType: "NONE", winner: "HOME", home: side(1, 100, [10, 5.5]), away: side(2, 90, [3]) },
      { matchupPeriodId: 1, playoffTierType: "NONE", winner: "HOME", home: side(3, 80, []) },
    ];
    expect(benchPoints(m)).toEqual({ 1: 15.5, 2: 3, 3: 0 });
  });
});

describe("ghostStarters", () => {
  test("counts starters at zero or below, not bench or IR", () => {
    const m: EspnMatchup[] = [
      { matchupPeriodId: 1, playoffTierType: "NONE", winner: "HOME", home: side(1, 100, [0]), away: side(2, 0) },
      { matchupPeriodId: 1, playoffTierType: "NONE", winner: "HOME", home: side(3, -1.5) },
    ];
    expect(ghostStarters(m)).toEqual({ 1: 0, 2: 1, 3: 1 });
  });
});

describe("toLeagueData", () => {
  const data = toLeagueData(league(), new Map([[1, { 1: 12.345, 2: 7 }]]), [2025, 2024]);

  test("teams use the best name and owner ESPN has", () => {
    expect(data.teams.map((t) => [t.name, t.owner, t.avatar])).toEqual([
      ["Alpha", "alpha_owner", "https://g.espncdn.com/lm-static/a.svg"],
      ["Old Style", "Bea Bee", null],
      ["CCC", "Cee", null],
      ["Delta", "Unknown owner", null],
    ]);
  });

  test("a single division means no divisions", () => {
    expect(data.divisions).toEqual([]);
    expect(data.teams.every((t) => t.division === undefined)).toBe(true);
  });

  test("only finished regular-season weeks count", () => {
    expect(data.weeks.map((w) => w.week)).toEqual([1, 2]);
    expect(data.weeks[0]).toEqual({
      week: 1,
      scores: { 1: 101, 2: 102, 3: 103, 4: 104 },
      bench: { 1: 12.35, 2: 7 },
      opponents: { 1: 2, 2: 1, 3: 4, 4: 3 },
    });
    // Team 2 had a bye: it scored but had no opponent.
    expect(data.weeks[1].scores[2]).toBe(102);
    expect(data.weeks[1].opponents[2]).toBeUndefined();
  });

  test("league and seasons are keyed for ESPN", () => {
    expect(data.leagueId).toBe("espn:4242:2025");
    expect(data.history).toEqual([
      { leagueId: "espn:4242:2025", season: "2025" },
      { leagueId: "espn:4242:2024", season: "2024" },
    ]);
  });

  test("playoff spots come from the schedule settings, when ESPN has them", () => {
    expect(data.playoffTeams).toBeUndefined();
    const l = league();
    l.settings.scheduleSettings.playoffTeamCount = 6;
    expect(toLeagueData(l, new Map()).playoffTeams).toBe(6);
  });

  test("multiple divisions are numbered from 1", () => {
    const l = league();
    l.settings.scheduleSettings.divisions = [{ id: 0, name: "East" }, { id: 1, name: "West" }];
    l.teams[1].divisionId = 1;
    const d = toLeagueData(l, new Map());
    expect(d.divisions).toEqual([{ id: 1, name: "East" }, { id: 2, name: "West" }]);
    expect(d.teams.map((t) => t.division)).toEqual([1, 2, 1, 1]);
  });
});

test("remembers the last ESPN league by ID, not season, and ignores Sleeper leagues", () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  try {
    expect(lastEspnLeague()).toBeNull();
    const data = toLeagueData(league(), new Map());
    rememberEspnLeague(data);
    expect(lastEspnLeague()).toEqual({ leagueId: "4242", name: "Test League" });
    rememberEspnLeague({ ...data, leagueId: "1048372951234567890", name: "A Sleeper league" });
    expect(lastEspnLeague()).toEqual({ leagueId: "4242", name: "Test League" });
    store.set("fantasysalt:espn", "{not json");
    expect(lastEspnLeague()).toBeNull();
  } finally {
    vi.unstubAllGlobals();
  }
});

describe("season over and activity", () => {
  test("over only once every game is decided and the final scoring period is reached", () => {
    // The default test league still has an undecided week-3 game.
    expect(espnSeasonOver(league())).toBe(false);
    const decided = league().schedule.map((m) => ({ ...m, winner: m.winner === "UNDECIDED" ? ("HOME" as const) : m.winner }));
    expect(espnSeasonOver(league({ schedule: decided }))).toBe(true);
    expect(espnSeasonOver(league({ schedule: decided, status: { latestScoringPeriod: 16, finalScoringPeriod: 17 } }))).toBe(false);
    expect(espnSeasonOver(league({ schedule: decided, status: { latestScoringPeriod: 17, finalScoringPeriod: 17 } }))).toBe(true);
  });

  test("activity reads each team's transaction counter, with FAAB only when the league uses it", () => {
    const base = league();
    const teams = base.teams.map((t, i) => ({ ...t, transactionCounter: { trades: i, acquisitions: 10 + i, acquisitionBudgetSpent: 5 * i } }));
    expect(espnActivity({ ...base, teams })[2]).toEqual({ trades: 1, adds: 11 });
    const faab = { ...base, teams, settings: { ...base.settings, acquisitionSettings: { isUsingAcquisitionBudget: true } } };
    expect(espnActivity(faab)[3]).toEqual({ trades: 2, adds: 12, faabSpent: 10 });
  });
});

describe("espnChampion", () => {
  const bracket = (...games: EspnMatchup[]) => league({ schedule: [matchup(1, 1, 2), ...games] });

  test("the winner of the winners bracket's last game", () => {
    expect(espnChampion(bracket(
      matchup(4, 1, 2, "HOME", "WINNERS_BRACKET"), matchup(4, 3, 4, "AWAY", "WINNERS_BRACKET"),
      matchup(5, 1, 4, "AWAY", "WINNERS_BRACKET"),
      // Consolation games don't count.
      matchup(5, 2, 3, "HOME", "WINNERS_CONSOLATION_LADDER"),
    ))).toBe(4);
  });

  test("nothing when the final isn't decided, or can't be told apart", () => {
    expect(espnChampion(bracket(matchup(5, 1, 4, "UNDECIDED", "WINNERS_BRACKET")))).toBeUndefined();
    expect(espnChampion(bracket(matchup(5, 1, 4, "HOME", "WINNERS_BRACKET"), matchup(5, 2, 3, "HOME", "WINNERS_BRACKET")))).toBeUndefined();
    expect(espnChampion(league())).toBe(1);
    expect(espnChampion(league({ schedule: [matchup(1, 1, 2)] }))).toBeUndefined();
  });
});
