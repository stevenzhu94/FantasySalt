import type { ReactNode } from "react";
import { showRecord } from "../format";
import type { Record3 } from "../types";

interface RecordBarRow {
  id: number;
  label: ReactNode;
  /** Plain-text name for screen readers and the button label. */
  name: string;
  rec: Record3;
  /** Replaces the W-L text, when the bar counts something other than games. */
  recText?: string;
  /** Shown under the record, e.g. "(actual)". */
  note?: string;
  /** Outlines the row, e.g. the real schedule or your own team. */
  mark?: boolean;
  onPick?: () => void;
  /** What tapping the row does, for screen readers. */
  pickLabel?: string;
}

/** A 100% bar split into wins (blue), ties (gray) and losses (orange). Decorative. */
export function RecordBar({ rec }: { rec: Record3 }) {
  const games = rec.wins + rec.losses + rec.ties || 1;
  return (
    <span className="rb-bar" aria-hidden="true">
      <span className="rb-win" style={{ width: `${(rec.wins / games) * 100}%` }} />
      <span className="rb-tie" style={{ width: `${(rec.ties / games) * 100}%` }} />
      <span className="rb-loss" style={{ width: `${(rec.losses / games) * 100}%` }} />
    </span>
  );
}

/**
 * One row per item: name, a 100% bar split into wins (blue), ties (gray) and losses (orange)
 * with a tick at .500, and the record. Rows with onPick are buttons.
 */
export function RecordBars({
  rows, legend = ["Win", "Tie", "Loss"],
}: {
  rows: RecordBarRow[];
  /** Labels for the blue, gray and orange parts of the bar. The gray one shows only when a row has ties. */
  legend?: [string, string, string];
}) {
  const hasTies = rows.some((r) => r.rec.ties > 0);
  return (
    <>
      <div className="legend rb-legend">
        <span><i className="sw rb-win" />{legend[0]}</span>
        {hasTies && <span><i className="sw rb-tie" />{legend[1]}</span>}
        <span><i className="sw rb-loss" />{legend[2]}</span>
      </div>
      <ol className="card record-bars">
        {rows.map((r) => {
          const text = r.recText ?? showRecord(r.rec);
          const body = (
            <>
              <span className="rb-name">{r.label}</span>
              <RecordBar rec={r.rec} />
              <span className="rb-rec">
                {text}
                {r.note && <span className="muted small block">{r.note}</span>}
              </span>
            </>
          );
          return (
            <li key={r.id} className={r.mark ? "mark" : ""}>
              {r.onPick ? (
                <button className="rb-row" onClick={r.onPick} aria-label={`${r.name}, ${text}. ${r.pickLabel ?? ""}`}>
                  {body}
                </button>
              ) : (
                <div className="rb-row">{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </>
  );
}

/**
 * After picking a team further down the page: scroll back up to `section` and move keyboard
 * focus to `target` (which needs tabIndex={-1}), so the next Tab continues from there. Jumps
 * instead of animating when the viewer prefers reduced motion.
 */
export function revealTop(section: HTMLElement | null, target: HTMLElement | null) {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  section?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  target?.focus({ preventScroll: true });
}
