import { useMemo } from "react";
import { demoLeague } from "../demo";
import { halfWins, scheduleSwap } from "../stats";
import { showRecord } from "../format";
import type { Record3 } from "../types";
import { Login } from "./Login";
import { RecordBar } from "./RecordBars";

/**
 * The demo league's biggest schedule swing: the team whose record improves the most when it
 * takes another team's schedule. Shown to first-time visitors as an example of what they'll get.
 */
function biggestSwing() {
  const { teams, weeks } = demoLeague();
  const swap = scheduleSwap(teams, weeks);
  let best: { team: string; other: string; actual: Record3; swapped: Record3; gain: number } | null = null;
  for (const x of teams) {
    const actual = swap[x.rosterId][x.rosterId];
    for (const y of teams) {
      const gain = halfWins(swap[x.rosterId][y.rosterId]) - halfWins(actual);
      if (!best || gain > best.gain) best = { team: x.name, other: y.name, actual, swapped: swap[x.rosterId][y.rosterId], gain };
    }
  }
  return best!;
}

/** A thin win/loss bar with its record, for the example. */
function SwingBar({ label, rec }: { label: string; rec: Record3 }) {
  return (
    <div className="swing-bar">
      <span className="swing-bar-label">{label}</span>
      <RecordBar rec={rec} />
      <span className="rb-rec">{showRecord(rec)}</span>
    </div>
  );
}

/** First screen for a visitor without a league: a short pitch with an example, then the league search. */
export function Landing({ onLeague, error }: { onLeague: (leagueId: string) => void; error?: string }) {
  const ex = useMemo(biggestSwing, []);
  return (
    <div className="landing">
      <section className="card landing-intro" aria-labelledby="landing-title">
        <h2 id="landing-title" className="landing-title">Were you unlucky, or just bad?</h2>
        <p className="muted">See how much of your season came down to luck.</p>
        <p className="landing-example">
          <span className="eyebrow">Example</span> <strong>{ex.team}</strong> went{" "}
          <span className="nowrap">{showRecord(ex.actual)}</span>. With {ex.other}'s schedule:{" "}
          <strong className="good nowrap">{showRecord(ex.swapped)}</strong>.
        </p>
        <div className="swing-bars" aria-hidden="true">
          <SwingBar label="Real" rec={ex.actual} />
          <SwingBar label={`${ex.other}'s`} rec={ex.swapped} />
        </div>
      </section>
      <Login onLeague={onLeague} error={error} />
    </div>
  );
}
