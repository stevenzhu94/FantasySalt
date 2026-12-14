import { useMemo, useState } from "react";
import { HEARTBREAK_MARGIN, saltAwards, type Award, type AwardId } from "../stats";
import type { Team, Week } from "../types";
import { ordinal, showRecord } from "../format";
import { Icon } from "./Icon";
import { ShareSheet, type ShareCardData } from "./ShareSheet";

const pts = (n: number) => n.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const wins = (n: number) => `${Math.abs(n).toFixed(1)} ${Math.abs(n) === 1 ? "win" : "wins"}`;
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

interface AwardText {
  name: string;
  /** The big number on a share card. */
  short: (a: Award) => string;
  /** The sentence under the winner. */
  stat: (a: Award) => string;
}

const AWARDS: Record<AwardId, AwardText> = {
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
  fairAndSquare: {
    name: "Fair and Square",
    short: () => "50",
    stat: () => "A Salt Score of exactly 50. Got exactly what their scores earned.",
  },
  daylightRobbery: {
    name: "Daylight Robbery",
    short: (a) => pts(a.value),
    // The week only makes sense for a single winner; a shared low score may come from different weeks.
    stat: (a) => `Won with just ${pts(a.value)} points${a.winners.length === 1 ? ` in week ${a.week}` : ""}, the lowest winning score of the season.`,
  },
  coinFlip: {
    name: "Coin Flip",
    short: (a) => (a.record ? showRecord(a.record) : ".500"),
    stat: (a) => `${a.record ? `Went ${showRecord(a.record)}` : "Finished at exactly .500"}. Perfectly balanced.`,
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
  heater: {
    name: "Heater",
    short: (a) => String(a.value),
    stat: (a) => `Won ${a.value} straight${a.winners.length === 1 ? `, weeks ${a.span!.from}–${a.span!.to}` : ""}.`,
  },
  coldSpell: {
    name: "Cold Spell",
    short: (a) => String(a.value),
    stat: (a) => `Lost ${a.value} straight${a.winners.length === 1 ? `, weeks ${a.span!.from}–${a.span!.to}` : ""}.`,
  },
  rollercoaster: {
    name: "Rollercoaster",
    short: (a) => `±${Math.round(a.value)}`,
    stat: (a) => `The most up-and-down scores in the league${a.winners.length === 1 ? `, from ${pts(a.range!.low)} to ${pts(a.range!.high)} points` : ""}.`,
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
    stat: () => "No other award. Thanks for showing up.",
  },
  oracle: {
    name: "Oracle",
    short: (a) => Math.round(a.value).toLocaleString("en-US"),
    stat: (a) => `Only ${pts(a.value)} points left on the bench.`,
  },
};

/** Sections of the awards page, in order. Awards nobody won are skipped, and so is an empty section. */
const GROUPS: { title: string; ids: AwardId[] }[] = [
  { title: "Luck", ids: ["robbed", "luckyCharm", "fairAndSquare", "paperTiger", "daylightRobbery"] },
  { title: "Wins and losses", ids: ["coinFlip", "heartbreaker", "photoFinish", "heater", "coldSpell"] },
  { title: "Points", ids: ["rollercoaster", "punchingBag", "ironDefense"] },
  { title: "Lineups", ids: ["benchWarmer", "oracle", "bagelMerchant"] },
  { title: "Everyone else", ids: ["participation"] },
];

/**
 * Season superlatives for the whole league, through the chosen week, in sections. Most Robbed
 * leads; tap any award to share it, or share them all as one card.
 */
export function Awards({
  teams, weeks, me, season, league,
}: { teams: Team[]; weeks: Week[]; me: number; season: string; league: string }) {
  const groups = useMemo(() => {
    const won = saltAwards(teams, weeks);
    return GROUPS
      .map((g) => ({ title: g.title, awards: g.ids.flatMap((id) => won.filter((a) => a.id === id)) }))
      .filter((g) => g.awards.length > 0);
  }, [teams, weeks]);
  const awards = groups.flatMap((g) => g.awards);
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
        groups.map((g) => (
          <section key={g.title} className="award-group" aria-labelledby={`awards-${slug(g.title)}`}>
            <h3 id={`awards-${slug(g.title)}`}>{g.title}</h3>
            <ul className="awards">
              {g.awards.map((a) => {
                const mine = a.winners.includes(me);
                return (
                  <li key={a.id} className={a.id === "robbed" ? "lead" : ""}>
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
          </section>
        ))
      )}
      {share && <ShareSheet title={share.title} league={league} make={share.make} onClose={() => setShare(null)} />}
    </section>
  );
}
