import { useState } from "react";
import type { Team } from "../types";

export function Avatar({ team, size = 32 }: { team: Team; size?: number }) {
  // A dead image link falls back to the team's initial instead of a broken-image icon.
  const [failed, setFailed] = useState<string | null>(null);
  if (team.avatar && failed !== team.avatar) {
    return <img className="avatar" src={team.avatar} width={size} height={size} alt="" onError={() => setFailed(team.avatar)} />;
  }
  return (
    <span className="avatar placeholder" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden>
      {team.name.slice(0, 1).toUpperCase()}
    </span>
  );
}
