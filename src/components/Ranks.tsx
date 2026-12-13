import type { Team, Week } from "../types";
import { RankFrequency } from "./RankFrequency";
import { Summary } from "./Summary";

export const RANK_VIEWS = [
  { id: "weekly", label: "Weekly" },
  { id: "opponent", label: "Opponent" },
  { id: "breakdown", label: "Breakdown" },
] as const;
export type RankView = (typeof RANK_VIEWS)[number]["id"];

/** Weekly Rank, Opponent Rank and Rank Breakdown, grouped under one tab. */
export function Ranks({
  teams, weeks, me, view, onView,
}: { teams: Team[]; weeks: Week[]; me: number; view: RankView; onView: (v: RankView) => void }) {
  return (
    <>
      <div className="segmented sub-views" role="group" aria-label="Rank view">
        {RANK_VIEWS.map((v) => (
          <button key={v.id} className={view === v.id ? "active" : ""} aria-pressed={view === v.id} onClick={() => onView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {view === "weekly" && <RankFrequency teams={teams} weeks={weeks} me={me} />}
      {view === "opponent" && <RankFrequency teams={teams} weeks={weeks} me={me} ofOpponent />}
      {view === "breakdown" && <Summary teams={teams} weeks={weeks} me={me} />}
    </>
  );
}
