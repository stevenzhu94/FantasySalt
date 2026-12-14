import { useMemo, useState } from "react";
import { summary, type SummaryRow } from "../stats";
import type { Team, Week } from "../types";

type Key = Exclude<keyof SummaryRow, "rosterId">;

const COLUMNS: { key: Key; label: string; short: string; digits?: number }[] = [
  { key: "avgRank", label: "Avg weekly rank", short: "Avg rank", digits: 2 },
  { key: "avgOppRank", label: "Avg opponent rank", short: "Avg opp. rank", digits: 2 },
  { key: "top3", label: "Weeks in top 3", short: "Top 3" },
  { key: "bottom3", label: "Weeks in bottom 3", short: "Bottom 3" },
  { key: "oppBottom3", label: "Opponent in bottom 3", short: "Opp. bottom 3" },
  { key: "oppTop3", label: "Opponent in top 3", short: "Opp. top 3" },
  { key: "winsVsBottom3", label: "Wins vs bottom-3 opponents", short: "Beat bottom 3" },
  { key: "lossesToTop3", label: "Losses to top-3 opponents", short: "Lost to top 3" },
];

/** On phones each team is a card: averages in the header, the six weekly counts in a grid below. */
const CARD_STATS: Key[] = ["top3", "bottom3", "winsVsBottom3", "oppTop3", "oppBottom3", "lossesToTop3"];
const column = (key: Key) => COLUMNS.find((c) => c.key === key)!;
/** First sort on a stat: ranks low → high (1 is best), week counts high → low (most first). */
const startsHighToLow = (key: Key) => key !== "avgRank" && key !== "avgOppRank";
const fmt = (r: SummaryRow, key: Key) => r[key].toFixed(column(key).digits ?? 0);

export function Summary({ teams, weeks, me }: { teams: Team[]; weeks: Week[]; me: number }) {
  const rows = useMemo(() => summary(teams, weeks), [teams, weeks]);
  const [sort, setSort] = useState<{ key: Key; desc: boolean }>({ key: "avgRank", desc: false });
  const names = new Map(teams.map((t) => [t.rosterId, t.name]));
  const sorted = [...rows].sort((a, b) => (sort.desc ? b[sort.key] - a[sort.key] : a[sort.key] - b[sort.key]));
  const sortedOn = (key: Key) => (sort.key === key ? " sorted" : "");

  return (
    <section>
      <h2>Rank Breakdown</h2>
      <p className="muted">
        All ranks are relative, week by week (1 = top scorer that week), not overall standings.{" "}
        <span className="hide-sm">Click a column to sort.</span>
      </p>

      <div className="card scroll breakdown-table">
        <table className="matrix summary">
          <thead>
            <tr>
              <th className="left">Team</th>
              {COLUMNS.map((c) => (
                <th key={c.key}>
                  <button
                    className="sort"
                    onClick={() => setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : startsHighToLow(c.key) }))}
                  >
                    {c.label}
                    {sort.key === c.key && (sort.desc ? " ▼" : " ▲")}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.rosterId} className={r.rosterId === me ? "mine" : ""}>
                <th className="left">{names.get(r.rosterId)}</th>
                {COLUMNS.map((c) => <td key={c.key}>{fmt(r, c.key)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="breakdown-cards">
        <div className="breakdown-sort">
          <label className="week-pick">
            <span>Sort by</span>
            <select
              value={sort.key}
              onChange={(e) => {
                const key = e.target.value as Key;
                setSort({ key, desc: startsHighToLow(key) });
              }}
              aria-label="Sort by"
            >
              {COLUMNS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
            </select>
          </label>
          <button
            className="ghost breakdown-dir"
            onClick={() => setSort((s) => ({ ...s, desc: !s.desc }))}
            aria-label={sort.desc ? "Sorted high to low; switch to low to high" : "Sorted low to high; switch to high to low"}
          >
            {sort.desc ? "High → low" : "Low → high"}
          </button>
        </div>
        {sorted.map((r) => (
          <div key={r.rosterId} className={`card breakdown-card${r.rosterId === me ? " mine" : ""}`}>
            <div className="breakdown-head">
              <strong>{names.get(r.rosterId)}</strong>
              <span className="breakdown-avgs">
                <span className={sortedOn("avgRank")}>
                  <span className="muted small">avg rank </span>{fmt(r, "avgRank")}
                </span>
                <span className={sortedOn("avgOppRank")}>
                  <span className="muted small">opp. </span>{fmt(r, "avgOppRank")}
                </span>
              </span>
            </div>
            <dl className="breakdown-stats">
              {CARD_STATS.map((key) => (
                <div key={key} className={sortedOn(key)}>
                  <dt>{column(key).short}</dt>
                  <dd>{fmt(r, key)}</dd>
                </div>
              ))}
            </dl>
          </div>
        ))}
      </div>
    </section>
  );
}
