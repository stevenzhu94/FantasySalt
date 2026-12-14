import { useMemo, useState } from "react";
import { HEARTBREAK_MARGIN, saltAwards, type Award, type AwardId } from "../stats";
import type { Team, Week } from "../types";
import { ordinal } from "../format";
import { Icon } from "./Icon";
import { ShareSheet, type ShareCardData } from "./ShareSheet";

const pts = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const wins = (n: number) => `${Math.abs(n).toFixed(1)} ${Math.abs(n) === 1 ? "win" : "wins"}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Name, the short number for a share card, and the sentence under the winner. */
const AWARDS: Record<AwardId, { name: string; short: (a: Award) => string; stat: (a: Award) => string }> = {
  robbed: {
    name: "Most Robbed",
    short: (a) => `−${Math.abs(a.value).toFixed(1)}`,
    stat: (a) => `${wins(a.value)} short of what their scores earned.`,
  },
  luckyCharm: {
    name: "Lucky Charm",
    short: (a) => `+${a.value.toFixed(1)}`,
    stat: (a) => `${wins(a.value)} more than their scores earned.`,
  },
  paperTiger: {
    name: "Paper Tiger",
    short: (a) => `${ordinal(a.ranks!.record)}/${ordinal(a.ranks!.points)}`,
    stat: (a) => `${ordinal(a.ranks!.record)} in the standings, ${ordinal(a.ranks!.points)} in points scored.`,
  },
  heartbreaker: {
    name: "Heartbreaker",
    short: (a) => String(a.value),
    stat: (a) => `${plural(a.value, "loss", "losses")} by under ${HEARTBREAK_MARGIN} points.`,
  },
  photoFinish: {
    name: "Photo Finish",
    short: (a) => String(a.value),
    stat: (a) => `${plural(a.value, "win", "wins")} by under ${HEARTBREAK_MARGIN} points.`,
  },
  punchingBag: {
    name: "Punching Bag",
    short: (a) => Math.round(a.value).toLocaleString("en-US"),
    stat: (a) => `${pts(a.value)} points scored against them.`,
  },
  ironDefense: {
    name: "Iron Defense",
    short: (a) => Math.round(a.value).toLocaleString("en-US"),
    stat: (a) => `Only ${pts(a.value)} points scored against them.`,
  },
  benchWarmer: {
    name: "Bench Warmer",
    short: (a) => Math.round(a.value).toLocaleString("en-US"),
    stat: (a) => `${pts(a.value)} points left on the bench.`,
  },
  bagelMerchant: {
    name: "Bagel Merchant",
    short: (a) => String(a.value),
    stat: (a) => `${plural(a.value, "starter", "starters")} scored zero.`,
  },
  participation: {
    name: "Participation Trophy",
    short: (a) => String(a.value),
    stat: () => "Outside the playoff spots, and no other award. Thanks for showing up.",
  },
  oracle: {
    name: "Oracle",
    short: (a) => Math.round(a.value).toLocaleString("en-US"),
    stat: (a) => `Only ${pts(a.value)} points left on the bench.`,
  },
};

/**
 * Season superlatives for the whole league, through the chosen week. Most Robbed leads; tap any
 * award to share it, or share them all as one card.
 */
export function Awards({
  teams, weeks, me, season, league, playoffTeams,
}: { teams: Team[]; weeks: Week[]; me: number; season: string; league: string; playoffTeams?: number }) {
  const awards = useMemo(() => saltAwards(teams, weeks, playoffTeams), [teams, weeks, playoffTeams]);
  const [share, setShare] = useState<{ title: string; make: (hide: boolean) => ShareCardData } | null>(null);
  const name = (id: number) => teams.find((t) => t.rosterId === id)!.name;
  // "A", "A & B", "A, B & C". With names hidden, everyone but you becomes a count: "Chris & 2 leaguemates".
  const names = (a: Award, hide = false) => {
    let list = a.winners.map(name);
    if (hide) {
      const others = a.winners.filter((id) => id !== me).length;
      list = [
        ...(a.winners.includes(me) ? [name(me)] : []),
        ...(others ? [others === 1 ? "a leaguemate" : `${others} leaguemates`] : []),
      ];
      // Starts a sentence or a share-card row; your own team name is left as you wrote it.
      if (!a.winners.includes(me)) list[0] = list[0][0].toUpperCase() + list[0].slice(1);
    }
    return list.length > 1 ? `${list.slice(0, -1).join(", ")} & ${list[list.length - 1]}` : list[0];
  };
  const title = `${season} Salt Awards`;
  const lastWeek = weeks[weeks.length - 1]?.week;

  const awardCard = (a: Award, hide: boolean): ShareCardData => ({
    eyebrow: `${title} · ${AWARDS[a.id].name}`,
    value: AWARDS[a.id].short(a),
    tone: a.id === "robbed" ? "bad" : a.id === "luckyCharm" ? "good" : undefined,
    headline: `${names(a, hide)}: ${AWARDS[a.id].stat(a)}`,
    slug: `salt-award-${a.id}`,
  });
  const allCard = (hide: boolean): ShareCardData => {
    const [lead, ...rest] = awards;
    return {
      ...awardCard(lead, hide),
      eyebrow: title,
      headline: `${AWARDS[lead.id].name}: ${names(lead, hide)}, ${AWARDS[lead.id].stat(lead).replace(/\.$/, "")}.`,
      rows: rest.map((a) => [AWARDS[a.id].name, names(a, hide)]),
      slug: "salt-awards",
    };
  };

  return (
    <section>
      <div className="section-head">
        <div>
          <h2>{title}</h2>
          <p className="muted">
            Superlatives for the whole league{lastWeek ? `, through week ${lastWeek}` : ""}. Tap an award to share it.
          </p>
        </div>
        {awards.length > 0 && (
          <button className="primary" onClick={() => setShare({ title: "Salt Awards", make: allCard })}>
            <Icon name="share" size={18} /> Share the awards
          </button>
        )}
      </div>

      {awards.length === 0 ? (
        <p className="muted">Too early for awards. Check back after a few more weeks.</p>
      ) : (
        <ul className="awards">
          {awards.map((a, i) => {
            const mine = a.winners.includes(me);
            return (
              <li key={a.id} className={i === 0 && a.id === "robbed" ? "lead" : ""}>
                <button
                  className={`card tile award${mine ? " mine" : ""}`}
                  onClick={() => setShare({ title: AWARDS[a.id].name, make: (hide) => awardCard(a, hide) })}
                  aria-label={`${AWARDS[a.id].name}: ${names(a)}${mine ? " (you)" : ""}. ${AWARDS[a.id].stat(a)} Share this award.`}
                >
                  <span className="tile-text">
                    <span className="tile-label">{AWARDS[a.id].name}</span>
                    <span className="award-winner">
                      {names(a)}
                      {mine && <span className="you-pill">You</span>}
                    </span>
                    <span className="tile-note">{AWARDS[a.id].stat(a)}</span>
                  </span>
                  <span className="tile-share"><Icon name="share" size={16} /></span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {share && <ShareSheet title={share.title} league={league} make={share.make} onClose={() => setShare(null)} />}
    </section>
  );
}
