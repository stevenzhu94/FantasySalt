import type { Division, LeagueData, Team, TeamActivity, Week } from "./types";
import { storage } from "./storage";

// ESPN's fantasy API is unofficial but public: leagues marked "viewable to public" can be read
// from any browser with no login, and it sends CORS headers for any origin.
const API = "https://lm-api-reads.fantasy.espn.com/apis/v3/games/ffl";
/** ESPN lineup slot for the bench (21 is IR, which doesn't count as bench points). */
const BENCH_SLOT = 20;
/** Seasons before this live under a different "leagueHistory" endpoint with another shape. */
const FIRST_SUPPORTED_SEASON = 2018;

/** League keys look like `espn:<leagueId>:<season>`; anything else is a Sleeper league ID. */
const KEY = /^espn:(\d+):(\d{4})$/;
export const isEspnKey = (key: string) => KEY.test(key);
export const espnKey = (leagueId: string, season: number | string) => `espn:${leagueId}:${season}`;

const LAST_KEY = "fantasysalt:espn";

/**
 * ESPN can't list a user's leagues the way Sleeper can, so the last ESPN league opened on this
 * device is remembered (by league ID, not season) and offered again after "Change league".
 */
export function rememberEspnLeague(data: LeagueData) {
  const match = data.leagueId.match(KEY);
  if (match) storage.set(LAST_KEY, JSON.stringify({ leagueId: match[1], name: data.name }));
}

export function lastEspnLeague(): { leagueId: string; name: string } | null {
  try {
    const v = JSON.parse(storage.get(LAST_KEY) ?? "null");
    return typeof v?.leagueId === "string" && /^\d+$/.test(v.leagueId) && typeof v.name === "string" ? v : null;
  } catch {
    return null;
  }
}

export class EspnError extends Error {
  constructor(message: string, readonly status?: number) {
    super(message);
  }
}

/**
 * ESPN's stock logos live on its CDN, but custom logos can point at any site on the web.
 * Only CDN logos are shown, so visitors' browsers never fetch from arbitrary third parties
 * (and share images, which must download every image, keep working).
 */
export function espnLogo(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)espncdn\.com$/.test(u.hostname) ? url : null;
  } catch {
    return null;
  }
}

interface EspnSide {
  teamId: number;
  totalPoints: number;
  rosterForCurrentScoringPeriod?: {
    entries: { lineupSlotId: number; playerPoolEntry?: { appliedStatTotal?: number } }[];
  };
}

export interface EspnMatchup {
  matchupPeriodId: number;
  playoffTierType: string;
  winner: "HOME" | "AWAY" | "TIE" | "UNDECIDED";
  home: EspnSide;
  /** Absent on a bye. */
  away?: EspnSide;
}

export interface EspnLeague {
  id: number;
  seasonId: number;
  settings: {
    name: string;
    scheduleSettings: {
      matchupPeriodCount: number;
      playoffTeamCount?: number;
      divisions?: { id: number; name: string }[];
      /** Matchup period -> the NFL weeks (scoring periods) it spans. */
      matchupPeriods?: Record<string, number[]>;
    };
    acquisitionSettings?: { isUsingAcquisitionBudget?: boolean };
  };
  status: { previousSeasons?: number[]; latestScoringPeriod?: number; finalScoringPeriod?: number };
  teams: {
    id: number;
    name?: string;
    location?: string;
    nickname?: string;
    abbrev?: string;
    logo?: string;
    divisionId?: number;
    primaryOwner?: string;
    /** Season move counts; acquisitions are waiver and free-agent adds. */
    transactionCounter?: { acquisitions?: number; trades?: number; acquisitionBudgetSpent?: number };
  }[];
  members?: { id: string; displayName?: string; firstName?: string; lastName?: string }[];
  schedule: EspnMatchup[];
}

async function get<T>(leagueId: string, season: number, query: string, filter?: object): Promise<T> {
  const res = await fetch(`${API}/seasons/${season}/segments/0/leagues/${leagueId}?${query}`, {
    headers: filter ? { "X-Fantasy-Filter": JSON.stringify(filter) } : undefined,
  });
  if (res.status === 401 || res.status === 403) {
    throw new EspnError(
      "That ESPN league is private. Ask your league manager to turn on \"Make league viewable to public\" in the league settings.",
      res.status,
    );
  }
  if (res.status === 404) throw new EspnError(`ESPN has no league ${leagueId} for the ${season} season.`, 404);
  if (!res.ok) throw new EspnError(`ESPN request failed (${res.status}).`, res.status);
  return res.json() as Promise<T>;
}

/** The season ESPN is most likely on: a season runs September through early January. */
function likelySeason(now = new Date()) {
  return now.getMonth() < 2 ? now.getFullYear() - 1 : now.getFullYear();
}

/** Pulls a league ID (and season, if present) out of a bare ID or a pasted ESPN league URL. */
export function parseEspnInput(input: string): { leagueId: string; season?: number } | null {
  const q = input.trim();
  if (/^\d+$/.test(q)) return { leagueId: q };
  const id = q.match(/[?&]leagueId=(\d+)/i)?.[1];
  if (!id) return null;
  const season = q.match(/[?&]seasonId=(\d{4})/i)?.[1];
  return { leagueId: id, season: season ? Number(season) : undefined };
}

/**
 * Confirms an ESPN league exists and is public, and finds its newest season.
 * A league that hasn't been renewed for the new season yet falls back to last season.
 */
export async function findEspnLeague(input: string) {
  const parsed = parseEspnInput(input);
  if (!parsed) throw new EspnError("That doesn't look like an ESPN league ID or league link.");
  const seasons = parsed.season ? [parsed.season] : [likelySeason(), likelySeason() - 1];
  let lastError: unknown;
  for (const season of seasons) {
    try {
      const l = await get<EspnLeague>(parsed.leagueId, season, "view=mSettings");
      return { leagueId: espnKey(parsed.leagueId, l.seasonId), name: l.settings.name, season: String(l.seasonId) };
    } catch (e) {
      lastError = e;
      // Only a missing season is worth retrying; a private league is private in every season.
      if (!(e instanceof EspnError) || e.status !== 404) break;
    }
  }
  throw lastError;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Regular-season matchups whose games are final, grouped by matchup period. */
function completedRegularSeason(league: EspnLeague) {
  const lastRegular = league.settings.scheduleSettings.matchupPeriodCount;
  const byPeriod = new Map<number, EspnMatchup[]>();
  for (const m of league.schedule) {
    if (m.playoffTierType !== "NONE" || m.matchupPeriodId > lastRegular) continue;
    byPeriod.set(m.matchupPeriodId, [...(byPeriod.get(m.matchupPeriodId) ?? []), m]);
  }
  // A period counts only once every game in it is decided.
  return [...byPeriod].filter(([, ms]) => ms.every((m) => m.winner !== "UNDECIDED")).sort(([a], [b]) => a - b);
}

/** Bench points per team from boxscore matchups, which carry each roster's lineup slots. */
export function benchPoints(matchups: EspnMatchup[]): Record<number, number> {
  const bench: Record<number, number> = {};
  for (const m of matchups) {
    for (const side of [m.home, m.away]) {
      if (!side?.rosterForCurrentScoringPeriod) continue;
      const total = side.rosterForCurrentScoringPeriod.entries
        .filter((e) => e.lineupSlotId === BENCH_SLOT)
        .reduce((sum, e) => sum + (e.playerPoolEntry?.appliedStatTotal ?? 0), 0);
      bench[side.teamId] = (bench[side.teamId] ?? 0) + total;
    }
  }
  return bench;
}

/** ESPN lineup slot for injured reserve; neither a starter nor bench. */
const IR_SLOT = 21;

/** Starters per team who scored zero or less. */
export function ghostStarters(matchups: EspnMatchup[]): Record<number, number> {
  const ghosts: Record<number, number> = {};
  for (const m of matchups) {
    for (const side of [m.home, m.away]) {
      if (!side?.rosterForCurrentScoringPeriod) continue;
      const zeros = side.rosterForCurrentScoringPeriod.entries.filter(
        (e) => e.lineupSlotId !== BENCH_SLOT && e.lineupSlotId !== IR_SLOT && (e.playerPoolEntry?.appliedStatTotal ?? 0) <= 0,
      ).length;
      ghosts[side.teamId] = (ghosts[side.teamId] ?? 0) + zeros;
    }
  }
  return ghosts;
}

/**
 * Whether the whole season, playoffs included, is finished: every scheduled game is decided and
 * ESPN has reached its final scoring period (when it says what that is).
 */
export function espnSeasonOver(league: EspnLeague): boolean {
  const { latestScoringPeriod, finalScoringPeriod } = league.status;
  const reachedEnd = finalScoringPeriod === undefined || (latestScoringPeriod ?? 0) >= finalScoringPeriod;
  return reachedEnd && league.schedule.length > 0 && league.schedule.every((m) => m.winner !== "UNDECIDED");
}

/** Season totals of trades, adds and FAAB per team, from the team data ESPN already sends. */
export function espnActivity(league: EspnLeague): Record<number, TeamActivity> {
  const faab = league.settings.acquisitionSettings?.isUsingAcquisitionBudget === true;
  return Object.fromEntries(
    league.teams.map((t) => {
      const c = t.transactionCounter ?? {};
      return [t.id, { trades: c.trades ?? 0, adds: c.acquisitions ?? 0, ...(faab && { faabSpent: c.acquisitionBudgetSpent ?? 0 }) }];
    }),
  );
}

/**
 * The champion: the winner of the winners bracket's last game. Undefined if that game isn't
 * decided, or if the last bracket week has more than one game and the title game can't be told apart.
 */
export function espnChampion(league: EspnLeague): number | undefined {
  const bracket = league.schedule.filter((m) => m.playoffTierType === "WINNERS_BRACKET");
  if (!bracket.length) return undefined;
  const last = Math.max(...bracket.map((m) => m.matchupPeriodId));
  const finals = bracket.filter((m) => m.matchupPeriodId === last);
  if (finals.length !== 1) return undefined;
  const [f] = finals;
  return f.winner === "HOME" ? f.home.teamId : f.winner === "AWAY" ? f.away?.teamId : undefined;
}

/** `seasonOver`, plus the season's moves and champion once it is. */
function seasonEnd(league: EspnLeague): Pick<LeagueData, "seasonOver" | "activity" | "champion"> {
  const seasonOver = espnSeasonOver(league);
  if (!seasonOver) return { seasonOver };
  const champion = espnChampion(league);
  return { seasonOver, activity: espnActivity(league), ...(champion !== undefined && { champion }) };
}

/** Turns an ESPN league (plus bench points and zero-point starters per matchup period) into the app's league shape. */
export function toLeagueData(
  league: EspnLeague,
  benchByPeriod: Map<number, Record<number, number>>,
  viewableSeasons: number[] = [league.seasonId],
  ghostsByPeriod: Map<number, Record<number, number>> = new Map(),
): LeagueData {
  const leagueId = String(league.id);
  const members = new Map((league.members ?? []).map((m) => [m.id, m]));
  const espnDivisions = league.settings.scheduleSettings.divisions ?? [];
  const hasDivisions = espnDivisions.length > 1;

  const teams: Team[] = league.teams.map((t) => {
    const m = t.primaryOwner ? members.get(t.primaryOwner) : undefined;
    const owner = m?.displayName || [m?.firstName, m?.lastName].filter(Boolean).join(" ") || "Unknown owner";
    return {
      rosterId: t.id,
      // Older seasons split the name into location + nickname.
      name: t.name || [t.location, t.nickname].filter(Boolean).join(" ") || t.abbrev || `Team ${t.id}`,
      owner,
      avatar: espnLogo(t.logo),
      // ESPN division IDs start at 0; the app's start at 1.
      division: hasDivisions && t.divisionId != null ? t.divisionId + 1 : undefined,
    };
  });

  const divisions: Division[] = hasDivisions ? espnDivisions.map((d) => ({ id: d.id + 1, name: d.name })) : [];

  const weeks: Week[] = completedRegularSeason(league).map(([period, matchups]) => {
    const scores: Record<number, number> = {};
    const opponents: Record<number, number> = {};
    for (const m of matchups) {
      scores[m.home.teamId] = m.home.totalPoints;
      if (!m.away) continue;
      scores[m.away.teamId] = m.away.totalPoints;
      opponents[m.home.teamId] = m.away.teamId;
      opponents[m.away.teamId] = m.home.teamId;
    }
    const raw = benchByPeriod.get(period) ?? {};
    const bench = Object.fromEntries(Object.entries(raw).map(([id, pts]) => [id, round2(pts)]));
    const ghosts = ghostsByPeriod.get(period);
    return { week: period, scores, bench, ...(ghosts && { ghosts }), opponents };
  });

  const seasons = [...new Set([league.seasonId, ...viewableSeasons])].sort((a, b) => b - a);

  return {
    leagueId: espnKey(leagueId, league.seasonId),
    name: league.settings.name,
    season: String(league.seasonId),
    teams,
    divisions,
    weeks,
    playoffTeams: league.settings.scheduleSettings.playoffTeamCount || undefined,
    ...seasonEnd(league),
    history: seasons.map((s) => ({ leagueId: espnKey(leagueId, s), season: String(s) })),
  };
}

/**
 * Past seasons that can be opened. ESPN sets public visibility per season, so a league that is
 * public now can still have private older seasons; listing those would only lead to an error.
 */
async function viewablePastSeasons(leagueId: string, league: EspnLeague): Promise<number[]> {
  const past = (league.status.previousSeasons ?? []).filter((s) => s >= FIRST_SUPPORTED_SEASON && s !== league.seasonId);
  const checks = await Promise.all(
    past.map((s) => get(leagueId, s, "view=mStatus").then(() => s, () => null)),
  );
  return checks.filter((s): s is number => s !== null);
}

export async function loadEspnLeague(key: string): Promise<LeagueData> {
  const match = key.match(KEY);
  if (!match) throw new EspnError(`Not an ESPN league key: ${key}`);
  const [, leagueId, seasonText] = match;
  const season = Number(seasonText);

  const league = await get<EspnLeague>(leagueId, season, "view=mTeam&view=mSettings&view=mMatchupScore&view=mStatus");
  const pastSeasons = viewablePastSeasons(leagueId, league);

  // Bench points need each week's boxscore. Filtering to that week's matchups keeps each
  // response around 80 KB instead of over 1 MB.
  const periods = completedRegularSeason(league).map(([p]) => p);
  const spans = league.settings.scheduleSettings.matchupPeriods ?? {};
  const lineups = await Promise.all(
      periods.map(async (period) => {
        const scoringPeriods = spans[period] ?? [period];
        const parts = await Promise.all(
          scoringPeriods.map((sp) =>
            get<{ schedule: EspnMatchup[] }>(leagueId, season, `view=mMatchupScore&view=mBoxscore&scoringPeriodId=${sp}`, {
              schedule: { filterMatchupPeriodIds: { value: [period] } },
            }),
          ),
        );
        const bench: Record<number, number> = {};
        const ghosts: Record<number, number> = {};
        const add = (into: Record<number, number>, from: Record<number, number>) => {
          for (const [id, n] of Object.entries(from)) into[Number(id)] = (into[Number(id)] ?? 0) + n;
        };
        for (const part of parts) {
          const matchups = part.schedule.filter((m) => m.matchupPeriodId === period);
          add(bench, benchPoints(matchups));
          add(ghosts, ghostStarters(matchups));
        }
        return { period, bench, ghosts };
      }),
  );
  const benchByPeriod = new Map(lineups.map((l) => [l.period, l.bench]));
  const ghostsByPeriod = new Map(lineups.map((l) => [l.period, l.ghosts]));

  return toLeagueData(league, benchByPeriod, [season, ...(await pastSeasons)], ghostsByPeriod);
}
