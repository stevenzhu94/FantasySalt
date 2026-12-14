import { useMemo, useRef, useState } from "react";
import { formatRecord, scheduleSwap, winPct } from "../stats";
import type { Record3, Team, Week } from "../types";
import { RecordBars, revealTop } from "./RecordBars";
import { TeamSelect } from "./TeamSelect";

const wins = (r: Record3) => r.wins + r.ties / 2;
const ordinal = (n: number) => {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${s}`;
};
/** Within a twentieth of a win counts as no luck either way. */
const luckTone = (n: number) => (n < -0.05 ? "bad" : n > 0.05 ? "good" : "");
const signed = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : ""}${Math.abs(n).toFixed(1)}`;

/**
 * Schedule Swap: a team's record had it played another team's schedule. Shows one team at a
 * time (yours to start), then each team's schedule luck: real wins minus its average over
 * every schedule in the league.
 */
export function ScheduleSwap({ teams, weeks, me }: { teams: Team[]; weeks: Week[]; me: number }) {
  const data = useMemo(() => scheduleSwap(teams, weeks), [teams, weeks]);
  const [focusId, setFocusId] = useState(me);
  const top = useRef<HTMLElement>(null);
  const verdictRef = useRef<HTMLDivElement>(null);
  const focus = teams.find((t) => t.rosterId === focusId) ?? teams.find((t) => t.rosterId === me) ?? teams[0];

  const schedules = teams
    .map((y) => ({ y, rec: data[focus.rosterId][y.rosterId] }))
    .sort((a, b) => wins(b.rec) - wins(a.rec) || winPct(b.rec) - winPct(a.rec) || Number(b.y.rosterId === focus.rosterId) - Number(a.y.rosterId === focus.rosterId));
  const actual = data[focus.rosterId][focus.rosterId];
  // Ties with the real schedule count in its favor: "5th" means four schedules did strictly better.
  const actualPlace = 1 + schedules.filter((s) => wins(s.rec) > wins(actual)).length;
  const best = schedules[0];
  const worst = schedules[schedules.length - 1];

  const luck = useMemo(
    () =>
      teams
        .map((x) => {
          const recs = teams.map((y) => data[x.rosterId][y.rosterId]);
          const avg = recs.reduce((s, r) => s + wins(r), 0) / recs.length;
          return { x, luck: wins(data[x.rosterId][x.rosterId]) - avg };
        })
        // Unluckiest first: this is a salt app.
        .sort((a, b) => a.luck - b.luck),
    [teams, data],
  );
  const maxLuck = Math.max(0.5, ...luck.map((l) => Math.abs(l.luck)));
  const focusLuck = luck.find((l) => l.x.rosterId === focus.rosterId)!.luck;

  function focusOn(id: number) {
    setFocusId(id);
    revealTop(top.current, verdictRef.current);
  }

  const owner = (y: Team) => (y.rosterId === focus.rosterId ? "their own" : `${y.name}'s`);

  return (
    <section ref={top}>
      <div className="section-head">
        <div>
          <h2>Schedule Swap</h2>
          <p className="muted">Same scores, someone else's opponents. What would the record have been?</p>
        </div>
        <TeamSelect teams={teams} value={focus.rosterId} onChange={setFocusId} me={me} />
      </div>

      {/* The chosen team on the left, the league on the right; stacked on phones. */}
      <div className="rb-layout">
        <div>
          <div className="card verdict" ref={verdictRef} tabIndex={-1}>
            <p className="verdict-line">
              With their own schedule, <strong>{focus.name}</strong> went <strong>{formatRecord(actual)}</strong>,{" "}
              {actualPlace === 1 ? (
                <>the <strong className="good">best</strong></>
              ) : actualPlace === teams.length ? (
                <>the <strong className="bad">worst</strong></>
              ) : (
                <>the <strong>{ordinal(actualPlace)}</strong> best</>
              )}{" "}
              of {teams.length} schedules.
            </p>
            <p className="muted small verdict-sub">
              Best: <strong>{owner(best.y)}</strong> ({formatRecord(best.rec)}) · Worst: <strong>{owner(worst.y)}</strong>{" "}
              ({formatRecord(worst.rec)}) · Schedule luck:{" "}
              <strong className={luckTone(focusLuck)}>{signed(focusLuck)} wins</strong>
            </p>
          </div>
          <RecordBars
            rows={schedules.map(({ y, rec }) => ({
              id: y.rosterId,
              label: y.rosterId === focus.rosterId ? <>{y.name} <span className="muted small">(actual)</span></> : y.name,
              name: `${focus.name} with ${owner(y)} schedule`,
              rec,
              mark: y.rosterId === focus.rosterId,
            }))}
            legend={["Weeks won", "Tied", "Weeks lost"]}
          />
        </div>

        <div>
          <h3 className="rb-section">Schedule luck</h3>
          <p className="muted small">
            Real wins minus the average over every schedule in the league. Below zero: the schedule cost them wins.
            Tap a team to see its schedules.
          </p>
          <div className="legend rb-legend">
            <span><i className="sw rb-loss" />Schedule cost wins</span>
            <span><i className="sw rb-win" />Schedule added wins</span>
          </div>
          <ol className="card record-bars luck-bars">
            {luck.map(({ x, luck: l }) => (
              <li key={x.rosterId} className={x.rosterId === focus.rosterId ? "mark" : ""}>
                <button
                  className="rb-row"
                  onClick={() => focusOn(x.rosterId)}
                  aria-label={`${x.name}, schedule luck ${signed(l)} wins. Show this team's schedules.`}
                >
                  <span className="rb-name">{x.name}</span>
                  <span className="luck-bar" aria-hidden="true">
                    <span className={l < 0 ? "luck-neg" : "luck-pos"} style={{ width: `${(Math.abs(l) / maxLuck) * 50}%` }} />
                  </span>
                  <span className={`rb-rec ${luckTone(l)}`}>{signed(l)}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
