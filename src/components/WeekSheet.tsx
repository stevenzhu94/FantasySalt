import { useState } from "react";
import { weeklyRanks } from "../stats";
import type { Team, Week } from "../types";
import { ordinal, pts } from "../format";
import { Icon } from "./Icon";
import { Sheet } from "./Sheet";
import type { ShareCardData } from "./ShareSheet";

export interface WeekResult {
  week: Week;
  rank: number;
  /** Teams scoring that week. */
  teamCount: number;
  /** How many other teams this score beat. */
  beat: number;
  score: number;
  opponent?: Team;
  oppScore?: number;
  result: "win" | "loss" | "tie" | "bye";
}

export function weekResult(week: Week, me: number, teams: Team[]): WeekResult {
  const ranks = weeklyRanks(week);
  const score = week.scores[me];
  const scores = Object.values(week.scores);
  const oppId = week.opponents[me];
  const oppScore = oppId === undefined ? undefined : week.scores[oppId];
  return {
    week,
    rank: ranks[me],
    teamCount: scores.length,
    beat: scores.filter((s) => s < score).length,
    score,
    opponent: teams.find((t) => t.rosterId === oppId),
    oppScore,
    result: oppScore === undefined ? "bye" : score > oppScore ? "win" : score < oppScore ? "loss" : "tie",
  };
}

const LABEL = { win: "Win", loss: "Loss", tie: "Tie", bye: "Bye" } as const;

export function weekCard(r: WeekResult, me: Team, hideNames: boolean): ShareCardData {
  const opp = hideNames ? "a leaguemate" : r.opponent?.name ?? "their opponent";
  return {
    eyebrow: `${me.name} · Week ${r.week.week}`,
    value: pts(r.score),
    tone: r.result === "win" ? "good" : r.result === "loss" ? "bad" : undefined,
    headline:
      r.result === "bye" ? "Bye week."
      : `${LABEL[r.result]} vs ${opp}, ${pts(r.score)}–${pts(r.oppScore!)}.`,
    rows: [
      ["Weekly rank", `${ordinal(r.rank)} of ${r.teamCount}`],
      ["Would have beaten", `${r.beat} of ${r.teamCount - 1} teams`],
    ],
    slug: `week-${r.week.week}`,
  };
}

function verdict(r: WeekResult) {
  const others = r.teamCount - 1;
  if (r.result === "loss" && r.rank <= 3) {
    return `${ordinal(r.rank)}-highest score of the week. You'd have beaten ${r.beat} of ${others} teams and drew one that beat you.`;
  }
  if (r.result === "win" && r.rank > r.teamCount / 2) {
    return `Only the ${ordinal(r.rank)}-highest score, and you still won. You'd have beaten ${r.beat} of ${others} teams.`;
  }
  return `${ordinal(r.rank)}-highest score of the week. You'd have beaten ${r.beat} of ${others} teams.`;
}

export function WeekSheet({
  teams, results, start, me, onClose, onShare, onMatchup,
}: {
  teams: Team[];
  results: WeekResult[];
  start: number;
  me: number;
  onClose: () => void;
  onShare: (r: WeekResult) => void;
  onMatchup: (opp: Team) => void;
}) {
  const [i, setI] = useState(start);
  const r = results[i];
  const names = new Map(teams.map((t) => [t.rosterId, t.name]));
  const ranked = Object.entries(r.week.scores)
    .map(([id, score]) => ({ id: Number(id), score }))
    .sort((a, b) => b.score - a.score);
  const ranks = weeklyRanks(r.week);

  return (
    <Sheet
      label={`Week ${r.week.week} details`}
      onClose={onClose}
      title={
        <div className="week-nav">
          <button className="icon-btn" onClick={() => setI(i - 1)} disabled={i === 0} aria-label="Previous week">
            <Icon name="left" />
          </button>
          <h2>Week {r.week.week}</h2>
          <button className="icon-btn" onClick={() => setI(i + 1)} disabled={i === results.length - 1} aria-label="Next week">
            <Icon name="right" />
          </button>
        </div>
      }
    >
      <div className="week-result">
        <span className={`badge ${r.result}`}>{LABEL[r.result]}</span>
        <span className="week-score">
          {pts(r.score)}{r.oppScore !== undefined && <> – {pts(r.oppScore)}</>}
        </span>
      </div>
      <p className="week-verdict">{verdict(r)}</p>

      <table className="week-table">
        <thead>
          <tr><th scope="col">Rank</th><th scope="col" className="left">Team</th><th scope="col" className="num">Score</th></tr>
        </thead>
        <tbody>
          {ranked.map((row) => (
            <tr key={row.id} className={row.id === me ? "mine" : ""}>
              <td>{ranks[row.id]}</td>
              <th scope="row" className="left">
                {names.get(row.id)}
                {row.id === r.opponent?.rosterId && <span className="muted small"> (opponent)</span>}
              </th>
              <td className="num">{pts(row.score)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="sheet-actions">
        <button className="primary" onClick={() => onShare(r)}><Icon name="share" /> Share week</button>
        {r.opponent && (
          <button className="ghost" onClick={() => onMatchup(r.opponent!)}>
            {names.get(me)} vs {r.opponent.name}
          </button>
        )}
      </div>
    </Sheet>
  );
}
