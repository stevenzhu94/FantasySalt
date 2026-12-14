export interface Team {
  rosterId: number;
  name: string;
  owner: string;
  avatar: string | null;
  /** Division id (1-based), when the league uses divisions. */
  division?: number;
}

export interface Division {
  id: number;
  name: string;
}

/** One completed week: each team's score and who they actually played. */
export interface Week {
  week: number;
  scores: Record<number, number>;
  /** rosterId -> total points scored by players who weren't started. */
  bench: Record<number, number>;
  /** rosterId -> starters (including empty starting slots) who scored zero or less. Absent for Yahoo. */
  ghosts?: Record<number, number>;
  /** rosterId -> opponent rosterId (absent on a bye). */
  opponents: Record<number, number>;
}

/** A team's moves over a whole season. */
export interface TeamActivity {
  trades: number;
  /** Players added off waivers or free agency. */
  adds: number;
  /** FAAB spent, when the site reports it (Sleeper, ESPN). */
  faabSpent?: number;
  /** FAAB left, when that's all the site reports (Yahoo). */
  faabLeft?: number;
}

export interface LeagueData {
  leagueId: string;
  name: string;
  season: string;
  teams: Team[];
  /** Empty when the league has no divisions. */
  divisions: Division[];
  weeks: Week[];
  /** How many teams make the playoffs, when the site says. */
  playoffTeams?: number;
  /** True once the site reports the whole season, playoffs included, as finished. */
  seasonOver?: boolean;
  /** rosterId -> season totals of trades, pickups and FAAB. Only loaded once the season is over. */
  activity?: Record<number, TeamActivity>;
  /** rosterId of the league champion. Only loaded once the season is over. */
  champion?: number;
  /** Other seasons of the same league, newest first. */
  history: { leagueId: string; season: string }[];
}

export interface Record3 {
  wins: number;
  losses: number;
  ties: number;
}
