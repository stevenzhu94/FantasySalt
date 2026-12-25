import { useMemo, useState } from "react";
import { playoffSpots, robbed, type RobbedRow } from "../stats";
import type { Division, Team, Week } from "../types";

type Verdict = { label: string; cls: "win" | "loss" | "" };

/** Robbed: missed but most schedules got in. Lucky: got in but most schedules didn't. */
function verdict(row: RobbedRow, spots: number, schedules: number): Verdict {
  const made = row.actualSeed <= spots;
  const mostly = madeCount(row, spots) * 2 >= schedules;
  if (!made && mostly) return { label: "Robbed", cls: "loss" };
  if (made && !mostly) return { label: "Lucky", cls: "win" };
  return made ? { label: "Earned it", cls: "" } : { label: "No excuses", cls: "" };
}

const madeCount = (row: RobbedRow, spots: number) => Object.values(row.seeds).filter((s) => s <= spots).length;

/**
 * How many of the league's schedules would put each team in the playoffs. Playoff spots start at
 * the league's own setting, or a common default when the site didn't say. In leagues with
 * divisions, the division winners take the top seeds unless that's switched off: many leagues
 * seed that way, and the sites' settings for it can't be read reliably.
 */
export function Robbed({
  teams, weeks, divisions, me, playoffTeams,
}: {
  teams: Team[];
  weeks: Week[];
  divisions: Division[];
  me: number;
  playoffTeams?: number;
}) {
  const hasDivisions = divisions.length > 0;
  const [winnersFirst, setWinnersFirst] = useState(hasDivisions);
  const divisionWinnersFirst = hasDivisions && winnersFirst;
  const rows = useMemo(() => robbed(teams, weeks, divisionWinnersFirst), [teams, weeks, divisionWinnersFirst]);
  const [spots, setSpots] = useState(() => playoffSpots(teams.length, playoffTeams));
  const names = new Map(teams.map((t) => [t.rosterId, t.name]));
  const n = teams.length;
  const sorted = [...rows].sort((a, b) => madeCount(b, spots) - madeCount(a, spots) || a.actualSeed - b.actualSeed);
  const mine = rows.find((r) => r.rosterId === me);
  // My seed with each schedule, best first; my real schedule wins a tie.
  const mySchedules = mine
    ? teams
        .map((y) => ({ y, seed: mine.seeds[y.rosterId] }))
        .sort((a, b) => a.seed - b.seed || Number(b.y.rosterId === me) - Number(a.y.rosterId === me))
    : [];

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>Robbed</h2>
          <p className="muted">
            How many of the league's schedules would have put each team in the playoffs.{" "}
            {divisionWinnersFirst
              ? "Division winners take the top seeds, then everyone else follows. Seeded by record, then points scored."
              : "Seeded by record, then points scored."}
          </p>
        </div>
        <div className="view-controls">
          <label className="week-pick">
            <span>Playoff spots</span>
            <select value={spots} onChange={(e) => setSpots(Number(e.target.value))} aria-label="Playoff spots">
              {Array.from({ length: n - 1 }, (_, i) => i + 1).map((k) => <option key={k} value={k}>{k}</option>)}
            </select>
          </label>
          {hasDivisions && (
            <label className="week-pick">
              <span>Division winners first</span>
              <input
                type="checkbox"
                className="switch"
                checked={winnersFirst}
                onChange={(e) => setWinnersFirst(e.target.checked)}
              />
            </label>
          )}
        </div>
      </div>

      <div className="card scroll robbed-table">
        <table className="matrix">
          <thead>
            <tr>
              <th className="left">Team</th>
              <th>Seed</th>
              <th>Makes playoffs with</th>
              <th>Verdict</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => {
              const v = verdict(r, spots, n);
              const made = madeCount(r, spots);
              return (
                <tr key={r.rosterId} className={r.rosterId === me ? "mine" : ""}>
                  <th className="left">{names.get(r.rosterId)}</th>
                  <td className={r.actualSeed <= spots ? "good" : "bad"}>{r.actualSeed}</td>
                  <td>
                    <span className="odds">
                      <span className="odds-bar" aria-hidden="true">
                        <span style={{ width: `${(made / n) * 100}%` }} />
                      </span>
                      {made} of {n} schedules
                    </span>
                  </td>
                  <td><span className={`badge ${v.cls}`}>{v.label}</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Phones: the table above is too wide, so each team is a two-line row instead. */}
      <ol className="card robbed-list">
        {sorted.map((r) => {
          const v = verdict(r, spots, n);
          const made = madeCount(r, spots);
          return (
            <li key={r.rosterId} className={r.rosterId === me ? "mine" : ""}>
              <div className="robbed-list-head">
                <strong>{names.get(r.rosterId)}</strong>
                <span className={`badge ${v.cls}`}>{v.label}</span>
              </div>
              <div className="odds">
                <span className="odds-bar" aria-hidden="true">
                  <span style={{ width: `${(made / n) * 100}%` }} />
                </span>
                <span className="muted small">
                  {made} of {n} schedules · seed{" "}
                  <span className={r.actualSeed <= spots ? "good" : "bad"}>{r.actualSeed}</span>
                </span>
              </div>
            </li>
          );
        })}
      </ol>

      {mine && (
        <div className="card robbed-mine">
          <h3>{names.get(me)} with each schedule</h3>
          <p className="muted small">
            Your seed if you'd played that team's schedule. Makes the playoffs with {madeCount(mine, spots)} of {n}.
          </p>
          <ul className="seed-tiles">
            {mySchedules.map(({ y, seed }) => (
              <li key={y.rosterId} className={`seed-tile ${seed <= spots ? "win" : "loss"}${y.rosterId === me ? " actual" : ""}`}>
                <span className="seed-num">#{seed}</span>
                <span className="seed-name">{y.name}</span>
                {y.rosterId === me && <span className="muted small">Your real schedule</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
