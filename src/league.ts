import type { LeagueData } from "./types";
import { loadLeague as loadSleeperLeague } from "./sleeper";
import { isEspnKey, loadEspnLeague } from "./espn";

/**
 * Loads a league from whichever site it lives on. Sleeper leagues are keyed by their bare ID
 * (so older shared links keep working); ESPN leagues by `espn:<leagueId>:<season>`.
 */
export function loadLeague(key: string): Promise<LeagueData> {
  return isEspnKey(key) ? loadEspnLeague(key) : loadSleeperLeague(key);
}
