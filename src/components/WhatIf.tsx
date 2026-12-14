import type { Division, Team, Week } from "../types";
import { ScheduleSwap } from "./ScheduleSwap";
import { Shakeup } from "./Shakeup";

export const WHAT_IF_VIEWS = [
  { id: "swap", label: "Swap" },
  { id: "shakeup", label: "Shakeup" },
] as const;
export type WhatIfView = (typeof WHAT_IF_VIEWS)[number]["id"];

/** Schedule Swap and Salt Shakeup: the season replayed with different opponents, under one tab. */
export function WhatIf({
  teams, weeks, divisions, me, view, onView,
}: {
  teams: Team[]; weeks: Week[]; divisions: Division[]; me: number; view: WhatIfView; onView: (v: WhatIfView) => void;
}) {
  return (
    <>
      <div className="segmented sub-views" role="group" aria-label="What if view">
        {WHAT_IF_VIEWS.map((v) => (
          <button key={v.id} className={view === v.id ? "active" : ""} aria-pressed={view === v.id} onClick={() => onView(v.id)}>
            {v.label}
          </button>
        ))}
      </div>
      {view === "shakeup" && <Shakeup teams={teams} weeks={weeks} divisions={divisions} me={me} />}
      {view === "swap" && <ScheduleSwap teams={teams} weeks={weeks} me={me} />}
    </>
  );
}
