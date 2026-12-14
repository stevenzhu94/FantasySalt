import type { LeagueData } from "./types";
import { loadLeague as loadSleeperLeague } from "./sleeper";
import { isEspnKey, loadEspnLeague } from "./espn";
import { isYahooKey, loadYahooLeague } from "./yahoo";

/**
 * Loads a league from whichever site it lives on. Sleeper leagues are keyed by their bare ID
 * (so older shared links keep working); ESPN leagues by `espn:<leagueId>:<season>`; Yahoo
 * leagues by `yahoo:<game>.l.<league>`.
 */
export function loadLeague(key: string): Promise<LeagueData> {
  if (isEspnKey(key)) return loadEspnLeague(key);
  if (isYahooKey(key)) return loadYahooLeague(key);
  return loadSleeperLeague(key);
}
