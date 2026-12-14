import { useMemo } from "react";
import { rankFrequency } from "../stats";
import type { Team, Week } from "../types";

/** Height in px of the tallest bar; the column leaves room above it for the count. */
const BAR_MAX = 36;

/**
 * One small column chart per team on a shared rank axis: bar height is how many weeks the team
 * (or its opponent) finished at that rank. Teams are sorted by average rank, best first.
 */
export function RankFrequency({
  teams, weeks, me, ofOpponent = false,
}: { teams: Team[]; weeks: Week[]; me: number; ofOpponent?: boolean }) {
  const counts = useMemo(() => rankFrequency(teams, weeks, ofOpponent), [teams, weeks, ofOpponent]);
  const n = teams.length;
  const max = Math.max(1, ...Object.values(counts).flat());
  const ranks = teams.map((_, i) => i + 1);
  const zone = (rank: number) => (rank <= 3 ? "top" : rank > n - 3 ? "bottom" : "mid");

  const rows = teams
    .map((t) => {
      const c = counts[t.rosterId];
      const total = c.reduce((s, x) => s + x, 0);
      const avg = total ? c.reduce((s, x, i) => s + x * (i + 1), 0) / total : Infinity;
      return { t, c, avg };
    })
    .sort((a, b) => a.avg - b.avg);

  return (
    <section>
      <h2>{ofOpponent ? "How Good Were Your Opponents?" : "Weekly Ranking Frequency"}</h2>
      <p className="muted">
        {ofOpponent
          ? "Where the team you faced ranked among that week's scores. Blue: you ran into a top scorer. " +
            "Orange: you drew a dud. Toughest schedules (lowest average) first."
          : "How often each team finished at each place in that week's scoring (1 = highest score). Best average first."}
      </p>
      <div className="legend rank-legend">
        <span><i className="sw rank-top" />{ofOpponent ? "Opponent in top 3 (tough)" : "Top 3"}</span>
        <span><i className="sw rank-mid" />Middle</span>
        <span><i className="sw rank-bottom" />{ofOpponent ? "Opponent in bottom 3 (easy)" : "Bottom 3"}</span>
      </div>
      <div className="rank-cards">
        {rows.map(({ t, c, avg }) => (
          <div key={t.rosterId} className={`card rank-card${t.rosterId === me ? " mine" : ""}`}>
            <div className="rank-card-head">
              <span className="rank-team">{t.name}</span>
              <span className="rank-avg">
                <span className="rank-avg-label">{ofOpponent ? "avg opp. rank " : "avg rank "}</span>
                {Number.isFinite(avg) ? avg.toFixed(1) : "–"}
              </span>
            </div>
            <div
              className="hist"
              style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}
              role="img"
              aria-label={`${t.name}: ${c.map((x, i) => `rank ${i + 1}, ${x} ${x === 1 ? "week" : "weeks"}`).join("; ")}`}
            >
              {c.map((x, i) => (
                <span key={i} className="hist-col" title={`Rank ${i + 1}: ${x} ${x === 1 ? "week" : "weeks"}`}>
                  <span className="hist-count">{x || ""}</span>
                  <span className={`hist-bar rank-${zone(i + 1)}`} style={{ height: `${(x / max) * BAR_MAX}px` }} />
                </span>
              ))}
            </div>
            <div className="hist hist-axis" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }} aria-hidden="true">
              {ranks.map((r) => <span key={r}>{r}</span>)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
