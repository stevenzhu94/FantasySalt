import type { Team } from "../types";

/** Picks which team a view is about. Your team is listed first and marked. */
export function TeamSelect({
  teams, value, onChange, me,
}: { teams: Team[]; value: number; onChange: (id: number) => void; me: number }) {
  const ordered = [...teams].sort((a, b) => (a.rosterId === me ? -1 : b.rosterId === me ? 1 : a.name.localeCompare(b.name)));
  return (
    <label className="week-pick">
      <span>Team</span>
      <select value={value} onChange={(e) => onChange(Number(e.target.value))} aria-label="Team">
        {ordered.map((t) => (
          <option key={t.rosterId} value={t.rosterId}>
            {t.name}{t.rosterId === me ? " (you)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}
