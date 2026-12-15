import type { Division, LeagueData, Team, TeamActivity, Week } from "./types";
import type { LeagueSummary } from "./sleeper";
import { storage } from "./storage";

// Yahoo's API needs a signed-in user and doesn't allow browsers to call it, so requests go
// through the small Netlify function in /server, which holds the Yahoo client secret.
export const YAHOO_API = (import.meta.env.VITE_YAHOO_API as string | undefined) ?? "https://api.fantasysalt.com";

/** Sealed session from the server. The browser can't read the Yahoo tokens inside it. */
const SESSION_KEY = "fantasysalt:yahoo";
const SOURCE_KEY = "fantasysalt:source";

/** League keys look like `yahoo:449.l.123456` (Yahoo's own game.l.league key). */
const KEY = /^yahoo:(\d+\.l\.\d+)$/;
export const isYahooKey = (key: string) => KEY.test(key);
const yahooKey = (leagueKey: string) => `yahoo:${leagueKey}`;

export class YahooSignedOut extends Error {
  constructor() {
    super("Sign in with Yahoo to see this league.");
  }
}

export const isSignedIn = () => storage.get(SESSION_KEY) !== null;
export const signOut = () => storage.set(SESSION_KEY, null);

/** Where the "Sign in with Yahoo" button goes. Yahoo sends the user back to this page afterwards. */
export const signInUrl = () =>
  `${YAHOO_API}/api/yahoo/login?return=${encodeURIComponent(location.origin + location.pathname)}`;

/**
 * Picks up the result of a Yahoo sign-in from the URL fragment (#yahoo-session=… or
 * #yahoo-error=…) and removes it from the address bar. Must run before the app reads the hash.
 * Returns an error message when sign-in didn't work.
 */
export function captureSignIn(): string | undefined {
  const params = new URLSearchParams(location.hash.slice(1));
  const session = params.get("yahoo-session");
  const error = params.get("yahoo-error");
  if (!session && !error) return;
  history.replaceState(null, "", location.pathname + location.search);
  storage.set(SOURCE_KEY, "yahoo");
  if (session) {
    storage.set(SESSION_KEY, session);
    return;
  }
  // "denied" can mean the user tapped Cancel, but Yahoo also sends it when it refuses the
  // sign-in itself (e.g. the account type or the app's access), so don't say they cancelled.
  return error === "denied"
    ? "Yahoo didn't give Fantasy Salt access. If you didn't cancel, make sure you signed in with a Yahoo account (not Google or Facebook), or try again later."
    : "Yahoo sign-in didn't work. Please try again.";
}

async function get(path: string): Promise<any> {
  const session = storage.get(SESSION_KEY);
  if (!session) throw new YahooSignedOut();
  const res = await fetch(`${YAHOO_API}/api/yahoo/fantasy?path=${encodeURIComponent(path)}`, {
    headers: { Authorization: `Bearer ${session}` },
  });
  // The server refreshed Yahoo's tokens; keep the new session.
  const renewed = res.headers.get("X-Yahoo-Session");
  if (renewed) storage.set(SESSION_KEY, renewed);
  if (res.status === 401) {
    signOut();
    throw new YahooSignedOut();
  }
  if (res.status === 429) throw new Error("Too many Yahoo requests at once. Please wait a minute and try again.");
  if (!res.ok) {
    const why = errorDetail(await res.text().catch(() => ""));
    const status = why ? `${res.status}: ${why}` : String(res.status);
    // Not a member of this league, or a sign-in without Fantasy Sports access.
    if (res.status === 403) throw new Error(`Yahoo didn't allow access (${status}). If this is your league, sign out of Yahoo and sign in again.`);
    throw new Error(`Yahoo request failed (${status})`);
  }
  return (await res.json()).fantasy_content;
}

/** Yahoo's reason for an error, from its JSON ({ error: { description } }) or XML/HTML body. */
export function errorDetail(body: string): string {
  try {
    const e = JSON.parse(body)?.error;
    const d = typeof e === "string" ? e : e?.description;
    if (typeof d === "string" && d.trim()) return d.trim().slice(0, 200);
  } catch {
    // Not JSON.
  }
  const desc = body.match(/<description>([\s\S]*?)<\/description>/i)?.[1];
  return (desc ?? body).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);
}

// Yahoo's JSON is awkward: collections are objects keyed "0", "1", … plus "count", and each
// resource is an array of one-key objects (sometimes nested in further arrays) instead of one object.

/** The items of a Yahoo collection, e.g. items(league.teams, "team"). */
export function items(collection: any, name: string): any[] {
  if (!collection || typeof collection !== "object") return [];
  return Object.keys(collection)
    .filter((k) => /^\d+$/.test(k))
    .sort((a, b) => Number(a) - Number(b))
    .map((k) => collection[k]?.[name])
    .filter((v) => v !== undefined);
}

/** Merges a Yahoo resource's array of one-key objects into a single plain object. */
export function flat(parts: any): Record<string, any> {
  const out: Record<string, any> = {};
  const walk = (p: any) => {
    if (Array.isArray(p)) p.forEach(walk);
    else if (p && typeof p === "object") Object.assign(out, p);
  };
  walk(parts);
  return out;
}

/** Yahoo's stock and uploaded logos are on its own image hosts; anything else is skipped. */
export function yahooLogo(url: unknown): string | null {
  if (typeof url !== "string") return null;
  try {
    const u = new URL(url);
    const ok = /(^|\.)yimg\.com$/.test(u.hostname) || u.hostname === "yahoofantasysports-res.cloudinary.com";
    return u.protocol === "https:" && ok ? url : null;
  } catch {
    return null;
  }
}

/** The signed-in user's NFL leagues, newest season first. */
export async function yahooLeagues(): Promise<LeagueSummary[]> {
  const content = await get("/users;use_login=1/games;game_codes=nfl/leagues");
  const user = flat(items(content.users, "user")[0]);
  const leagues = items(user.games, "game").flatMap((g) => items(flat(g).leagues, "league").map(flat));
  return leagues
    .map((l) => ({ leagueId: yahooKey(l.league_key), name: String(l.name), season: String(l.season) }))
    .sort((a, b) => Number(b.season) - Number(a.season));
}

/** Teams from a league's /teams resource. */
export function toTeams(teamsCollection: any, hasDivisions: boolean): Team[] {
  return items(teamsCollection, "team").map((raw) => {
    const t = flat(raw);
    const manager = (t.managers ?? []).map((m: any) => m?.manager).find(Boolean);
    const logo = (t.team_logos ?? []).map((l: any) => l?.team_logo?.url).find(Boolean);
    const nickname = manager?.nickname && manager.nickname !== "--hidden--" ? String(manager.nickname) : null;
    return {
      rosterId: Number(t.team_id),
      name: String(t.name),
      owner: nickname ?? String(t.name),
      avatar: yahooLogo(logo),
      division: hasDivisions && t.division_id ? Number(t.division_id) : undefined,
    };
  });
}

/**
 * Season totals per team from a league's /teams resource: trades, moves (adds) and, in FAAB
 * leagues, the FAAB left. Yahoo doesn't say how much was spent.
 */
export function yahooActivity(teamsCollection: any, usesFaab: boolean): Record<number, TeamActivity> {
  return Object.fromEntries(
    items(teamsCollection, "team").map((raw) => {
      const t = flat(raw);
      const left = t.faab_balance === undefined || t.faab_balance === "" ? NaN : Number(t.faab_balance);
      return [
        Number(t.team_id),
        {
          trades: Number(t.number_of_trades) || 0,
          adds: Number(t.number_of_moves) || 0,
          ...(usesFaab && Number.isFinite(left) && { faabLeft: left }),
        },
      ];
    }),
  );
}

/** The champion from a finished league's /standings teams: the team ranked 1st. */
export function yahooChampion(teamsCollection: any): number | undefined {
  const first = items(teamsCollection, "team").map(flat).find((t) => Number(t.team_standings?.rank) === 1);
  return first ? Number(first.team_id) : undefined;
}

/** One week from a /scoreboard;week=N resource, or null unless it's a finished regular-season week. */
export function toWeek(week: number, scoreboard: any): Week | null {
  const matchups = items(items(scoreboard, "matchups")[0], "matchup");
  if (!matchups.length) return null;
  const scores: Record<number, number> = {};
  const opponents: Record<number, number> = {};
  for (const m of matchups) {
    if (m.status !== "postevent" || String(m.is_playoffs) === "1" || String(m.is_consolation) === "1") return null;
    const sides = items(items(m, "teams")[0], "team").map(flat);
    for (const s of sides) scores[Number(s.team_id)] = Number(s.team_points?.total ?? 0);
    if (sides.length === 2) {
      const [a, b] = sides.map((s) => Number(s.team_id));
      opponents[a] = b;
      opponents[b] = a;
    }
  }
  // Bench points would take a roster request per team per week, so Yahoo leagues go without.
  return { week, scores, bench: {}, opponents };
}

/** Yahoo links seasons through `renew`, e.g. "423_123456" is league 423.l.123456. */
const previousKey = (renew: unknown) => {
  const m = typeof renew === "string" ? renew.match(/^(\d+)_(\d+)$/) : null;
  return m ? `${m[1]}.l.${m[2]}` : null;
};

async function seasonHistory(meta: Record<string, any>) {
  const history = [{ leagueId: yahooKey(meta.league_key), season: String(meta.season) }];
  let prev = previousKey(meta.renew);
  while (prev && history.length < 10) {
    try {
      const l = flat((await get(`/league/${prev}`)).league);
      history.push({ leagueId: yahooKey(l.league_key), season: String(l.season) });
      prev = previousKey(l.renew);
    } catch {
      break;
    }
  }
  return history;
}

/** How many teams make the playoffs, from a league's flattened settings. Yahoo sends numbers as strings. */
export function playoffTeams(settings: any): number | undefined {
  if (String(settings.uses_playoff) !== "1") return undefined;
  return Number(settings.num_playoff_teams) || undefined;
}

export async function loadYahooLeague(key: string): Promise<LeagueData> {
  const match = key.match(KEY);
  if (!match) throw new Error(`Not a Yahoo league key: ${key}`);
  const leagueKey = match[1];

  // One request on its own first: if the session needs refreshing, it happens once here
  // rather than in every parallel request below.
  const league = flat((await get(`/league/${leagueKey}/settings`)).league);
  const settings = flat(league.settings);

  const yahooDivisions: any[] = (settings.divisions ?? []).map((d: any) => d?.division).filter(Boolean);
  const hasDivisions = yahooDivisions.length > 1;
  const divisions: Division[] = hasDivisions
    ? yahooDivisions.map((d) => ({ id: Number(d.division_id), name: String(d.name) }))
    : [];

  const start = Number(league.start_week) || 1;
  const end = Number(league.end_week) || 17;
  const regularEnd = String(settings.uses_playoff) === "1" && Number(settings.playoff_start_week) > start
    ? Number(settings.playoff_start_week) - 1
    : end;
  const seasonOver = String(league.is_finished) === "1";
  const last = seasonOver ? regularEnd : Math.min(regularEnd, Number(league.current_week) || 0);
  const weekNums = Array.from({ length: Math.max(0, last - start + 1) }, (_, i) => start + i);

  const [teamsRes, weeks, history, standingsRes] = await Promise.all([
    get(`/league/${leagueKey}/teams`),
    Promise.all(weekNums.map(async (w) => toWeek(w, flat((await get(`/league/${leagueKey}/scoreboard;week=${w}`)).league).scoreboard))),
    seasonHistory(league),
    // Final standings name the champion; only needed, and optional, once the season is over.
    seasonOver ? get(`/league/${leagueKey}/standings`).catch(() => null) : Promise.resolve(null),
  ]);
  const champion = standingsRes ? yahooChampion(flat(flat(standingsRes.league).standings).teams) : undefined;

  return {
    leagueId: yahooKey(leagueKey),
    name: String(league.name),
    season: String(league.season),
    teams: toTeams(flat(teamsRes.league).teams, hasDivisions),
    seasonOver,
    ...(seasonOver && { activity: yahooActivity(flat(teamsRes.league).teams, String(settings.uses_faab) === "1") }),
    ...(champion !== undefined && { champion }),
    divisions,
    weeks: weeks.filter((w): w is Week => w !== null),
    playoffTeams: playoffTeams(settings),
    history,
  };
}
