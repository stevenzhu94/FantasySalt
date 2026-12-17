import { useMemo, useRef, useState } from "react";
import { shakeup, sumRecords, winPct } from "../stats";
import { showRecord } from "../format";
import type { Division, Record3, Team, Week } from "../types";
import { Matchup } from "./Matchup";
import { RecordBars, revealTop } from "./RecordBars";
import { TeamSelect } from "./TeamSelect";

/** Best matchup first: win %, then more wins. */
const byRecord = (a: { rec: Record3 }, b: { rec: Record3 }) => winPct(b.rec) - winPct(a.rec) || b.rec.wins - a.rec.wins;

/**
 * Salt Shakeup: a team's record if it played the same opponent every week. Shows one team at a
 * time (yours to start), then a league-wide count of how many teams each team would beat.
 */
export function Shakeup({
  teams, weeks, divisions, me,
}: { teams: Team[]; weeks: Week[]; divisions: Division[]; me: number }) {
  const data = useMemo(() => shakeup(teams, weeks), [teams, weeks]);
  const [focusId, setFocusId] = useState(me);
  const [divisionOnly, setDivisionOnly] = useState(false);
  const [picked, setPicked] = useState<Team | null>(null);
  const top = useRef<HTMLElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);

  const focus = teams.find((t) => t.rosterId === focusId) ?? teams.find((t) => t.rosterId === me) ?? teams[0];
  const hasDivisions = divisions.length > 0 && focus.division !== undefined;
  const inDivision = divisionOnly && hasDivisions;
  // The teams a given team is measured against: everyone, or its own division.
  const rivals = (x: Team) =>
    teams.filter((y) => y.rosterId !== x.rosterId && (!inDivision || y.division === x.division));

  const opponents = rivals(focus).map((y) => ({ y, rec: data[focus.rosterId][y.rosterId] })).sort(byRecord);
  const beats = opponents.filter((o) => o.rec.wins > o.rec.losses).length;
  const loses = opponents.filter((o) => o.rec.wins < o.rec.losses).length;
  const best = opponents[0];
  const worst = opponents[opponents.length - 1];
  const total = sumRecords(opponents.map((o) => o.rec));

  // League-wide: how many rivals each team would beat (as a W-T-L "record" of teams, not games).
  // In Division only, just the chosen team's division: counts from different divisions don't compare.
  const league = (inDivision ? teams.filter((t) => t.division === focus.division) : teams)
    .map((x) => {
      const recs = rivals(x).map((y) => data[x.rosterId][y.rosterId]);
      const tally: Record3 = {
        wins: recs.filter((r) => r.wins > r.losses).length,
        losses: recs.filter((r) => r.wins < r.losses).length,
        ties: recs.filter((r) => r.wins === r.losses).length,
      };
      return { x, tally, of: recs.length, games: sumRecords(recs) };
    })
    .sort((a, b) => b.tally.wins - a.tally.wins || winPct(b.games) - winPct(a.games));

  function focusOn(id: number) {
    setFocusId(id);
    revealTop(top.current, verdictRef.current);
  }

  const rivalWord = inDivision ? "division rival" : "team";
  const divisionName = divisions.find((d) => d.id === focus.division)?.name ?? "the division";

  return (
    <section ref={top}>
      <div className="section-head">
        <div>
          <h2>Salt Shakeup</h2>
          <p className="muted">What if you played the same team every week, all season? Tap a row for the week-by-week.</p>
        </div>
        <div className="view-controls">
          <TeamSelect teams={teams} value={focus.rosterId} onChange={setFocusId} me={me} />
          {hasDivisions && (
            <div className="segmented" role="group" aria-label="Opponents">
              <button className={divisionOnly ? "" : "active"} aria-pressed={!divisionOnly} onClick={() => setDivisionOnly(false)}>
                All teams
              </button>
              <button className={divisionOnly ? "active" : ""} aria-pressed={divisionOnly} onClick={() => setDivisionOnly(true)}>
                Division only
              </button>
            </div>
          )}
        </div>
      </div>

      {/* The chosen team on the left, the league on the right; stacked on phones. */}
      <div className="rb-layout">
        <div>
          {opponents.length > 0 && (
            <div className="card verdict" ref={verdictRef} tabIndex={-1}>
              <p className="verdict-line">
                Playing each {rivalWord} every week, <strong>{focus.name}</strong> beats{" "}
                <strong className="good">{beats}</strong>
                {opponents.length - beats - loses > 0 && <>, ties <strong>{opponents.length - beats - loses}</strong></>} and
                loses to <strong className="bad">{loses}</strong>.
              </p>
              <p className="muted small verdict-sub">
                Favorite victim: <strong>{best.y.name}</strong> ({showRecord(best.rec)}) · Toughest:{" "}
                <strong>{worst.y.name}</strong> ({showRecord(worst.rec)})
                {inDivision && <> · Overall vs. the division: <strong>{showRecord(total)}</strong></>}
              </p>
            </div>
          )}
          <RecordBars
            rows={opponents.map(({ y, rec }) => ({
              id: y.rosterId,
              label: y.name,
              name: `${focus.name} versus ${y.name}`,
              rec,
              mark: y.rosterId === me,
              onPick: () => setPicked(y),
              pickLabel: "Show week by week.",
            }))}
            legend={["Weeks won", "Tied", "Weeks lost"]}
          />
        </div>

        <div>
          <h3 className="rb-section">
            {inDivision ? `Who beats the most rivals in ${divisionName}` : "Who beats the most teams"}
          </h3>
          <p className="muted small">
            How many {rivalWord}s each team would beat by playing them every week. Tap a team to see its matchups.
          </p>
          <RecordBars
            rows={league.map(({ x, tally, of }) => ({
              id: x.rosterId,
              label: x.name,
              name: x.name,
              rec: tally,
              recText: `${tally.wins} of ${of}`,
              mark: x.rosterId === focus.rosterId,
              onPick: () => focusOn(x.rosterId),
              pickLabel: "Show this team's matchups.",
            }))}
            legend={["Would beat", "Even", "Would lose to"]}
          />
        </div>
      </div>

      {picked && <Matchup x={focus} y={picked} weeks={weeks} onClose={() => setPicked(null)} />}
    </section>
  );
}
