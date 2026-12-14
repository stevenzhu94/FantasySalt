import type { Division, Team, Week } from "../types";
import { Divisions } from "./Divisions";
import { RankFrequency } from "./RankFrequency";
import { Summary } from "./Summary";

export const RANK_VIEWS = [
  { id: "weekly", label: "Weekly" },
  { id: "opponent", label: "Opponent" },
  { id: "breakdown", label: "Breakdown" },
  { id: "divisions", label: "Divisions" },
] as const;
export type RankView = (typeof RANK_VIEWS)[number]["id"];

/** Weekly Rank, Opponent Rank, Rank Breakdown and (for leagues with divisions) Divisions, under one tab. */
export function Ranks({
  teams, weeks, divisions, me, view, onView,
}: { teams: Team[]; weeks: Week[]; divisions: Division[]; me: number; view: RankView; onView: (v: RankView) => void }) {
  const views = RANK_VIEWS.filter((v) => v.id !== "divisions" || divisions.length > 0);
  return (
    <>
      <div className="segmented sub-views" role="group" aria-label="Rank view">
        {views.map((v) => (
          <button key={v.id} className={view === v.id ? "active" : ""} aria-pressed={view === v.id} onClick={() => onView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {view === "weekly" && <RankFrequency teams={teams} weeks={weeks} me={me} />}
      {view === "opponent" && <RankFrequency teams={teams} weeks={weeks} me={me} ofOpponent />}
      {view === "breakdown" && <Summary teams={teams} weeks={weeks} me={me} />}
      {view === "divisions" && divisions.length > 0 && <Divisions teams={teams} weeks={weeks} divisions={divisions} me={me} />}
    </>
  );
}
