import { useMemo, type CSSProperties, type ReactNode } from "react";
import { allPlayRecord, divisionStrength, winPct, type DivisionStrength } from "../stats";
import { showRecord } from "../format";
import type { Division, Team, Week } from "../types";

const pct = (n: number) => `${(n * 100).toFixed(1)}%`;

/** One row of the comparison: `value` ranks the divisions (higher is better), `show` renders a cell. */
const METRICS: { label: string; value: (d: DivisionStrength) => number; show: (d: DivisionStrength) => ReactNode }[] = [
  {
    label: "Vs. other divisions (all-play)",
    value: (d) => winPct(d.vsOtherDivisions),
    show: (d) => (
      <>
        <span className="stat-value">{pct(winPct(d.vsOtherDivisions))}</span>
        <span className="muted small block">{showRecord(d.vsOtherDivisions)}</span>
      </>
    ),
  },
  { label: "Real cross-division games", value: (d) => winPct(d.crossDivisionGames), show: (d) => showRecord(d.crossDivisionGames) },
  {
    label: "All-play vs. whole league",
    value: (d) => winPct(d.allPlay),
    show: (d) => (
      <>
        {showRecord(d.allPlay)}
        <span className="muted small block">{pct(winPct(d.allPlay))}</span>
      </>
    ),
  },
  { label: "Avg points per week", value: (d) => d.avgPoints, show: (d) => d.avgPoints.toFixed(1) },
  { label: "Weekly top-3 finishes", value: (d) => d.top3, show: (d) => d.top3 },
];

export function Divisions({
  teams, weeks, divisions, me,
}: { teams: Team[]; weeks: Week[]; divisions: Division[]; me: number }) {
  const rows = useMemo(() => divisionStrength(teams, weeks, divisions), [teams, weeks, divisions]);
  const standings = useMemo(
    () =>
      teams
        .map((t) => ({ t, rec: allPlayRecord(t.rosterId, weeks) }))
        .sort((a, b) => winPct(b.rec) - winPct(a.rec)),
    [teams, weeks],
  );
  const divisionName = new Map(divisions.map((d) => [d.id, d.name]));
  const myDivision = teams.find((t) => t.rosterId === me)?.division;
  const strongest = rows[0];
  const weakest = rows[rows.length - 1];

  return (
    <section>
      <h2>Division Strength</h2>
      <p className="muted">
        Ranked by how each division's teams score against every team in the other divisions, every week.
        Schedule luck doesn't count here.
      </p>
      <p>
        <strong>{strongest.division.name}</strong> is beast.{" "}
        <strong>{weakest.division.name}</strong> is weak.
      </p>

      {/* Side by side on wide screens, stacked on phones. */}
      <div className="div-layout">
        <div>
          <h3>Division comparison</h3>
          {/* Each stat's label sits on its own line above the divisions' values, so it never
              has to squeeze into a narrow first column. */}
          <div className="card div-compare" style={{ "--div-cols": rows.length } as CSSProperties}>
            <div className="div-compare-head">
              {rows.map((d, i) => (
                <span key={d.division.id} className={d.division.id === myDivision ? "mine-col" : ""}>
                  <span className="rank-badge">#{i + 1}</span>
                  <span className="div-compare-name">{d.division.name}</span>
                </span>
              ))}
            </div>
            <dl>
              {METRICS.map((m) => {
                // Only a clear winner is highlighted; a tie for best highlights nothing.
                const values = rows.map(m.value);
                const best = Math.max(...values);
                const clear = values.filter((v) => v === best).length === 1;
                return (
                  <div key={m.label} className="div-metric">
                    <dt>{m.label}</dt>
                    {rows.map((d) => (
                      <dd key={d.division.id} className={clear && m.value(d) === best ? "best" : ""}>
                        <span className="sr-only">{d.division.name}: </span>
                        {m.show(d)}
                      </dd>
                    ))}
                  </div>
                );
              })}
            </dl>
          </div>
        </div>

        <div>
          <h3>Every team, by all-play record</h3>
          {/* Two columns, each with a second line, so it fits any phone without scrolling sideways. */}
          <ol className="card div-standings">
            {standings.map(({ t, rec }) => (
              <li key={t.rosterId} className={t.rosterId === me ? "mine" : ""}>
                <span className="div-standings-team">
                  <strong>{t.name}</strong>
                  {t.division !== undefined && (
                    <span className={`div-tag${t.division === myDivision ? " mine" : ""}`}>{divisionName.get(t.division)}</span>
                  )}
                </span>
                <span className="div-standings-rec">
                  <strong>{showRecord(rec)}</strong>
                  <span className="muted small">{pct(winPct(rec))}</span>
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
