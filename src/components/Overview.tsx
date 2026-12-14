import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  actualRecord, allPlayRecord, rankFrequency, saltScore, scheduleSwap, shakeup, summary, winPct,
} from "../stats";
import type { Record3, Team, Week } from "../types";
import { ordinal, showRecord, signedPct } from "../format";
import { Avatar } from "./Avatar";
import { Icon } from "./Icon";
import { Matchup } from "./Matchup";
import { SaltGauge, saltTier } from "./SaltGauge";
import { ShareSheet, type ShareCardData } from "./ShareSheet";
import { WeekSheet, weekCard, weekResult, type WeekResult } from "./WeekSheet";

type Tone = "good" | "bad";

interface Tile {
  label: string;
  value: string;
  note: (hideNames: boolean) => string;
  tone?: Tone;
}

interface ShareRequest {
  title: string;
  make: (hideNames: boolean) => ShareCardData;
}

function extremes(entries: [Team, Record3][]) {
  const sorted = [...entries].sort((a, b) => winPct(b[1]) - winPct(a[1]));
  return { best: sorted[0], worst: sorted[sorted.length - 1] };
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export function Overview({
  teams, weeks, me, league, weekPicker,
}: { teams: Team[]; weeks: Week[]; me: number; league: string; weekPicker: ReactNode }) {
  const team = teams.find((t) => t.rosterId === me)!;
  const [share, setShare] = useState<ShareRequest | null>(null);
  const [weekIdx, setWeekIdx] = useState<number | null>(null);
  const [matchup, setMatchup] = useState<Team | null>(null);
  const [copied, setCopied] = useState<{ ok: boolean; msg: string } | null>(null);
  const copiedTimer = useRef<number>(undefined);
  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  const s = useMemo(() => {
    const others = teams.filter((t) => t.rosterId !== me);
    const actual = actualRecord(me, weeks);
    const allPlay = allPlayRecord(me, weeks);
    const luck = winPct(actual) - winPct(allPlay);
    const totals = teams
      .map((t) => ({ id: t.rosterId, pf: weeks.reduce((sum, w) => sum + (w.scores[t.rosterId] ?? 0), 0) }))
      .sort((a, b) => b.pf - a.pf);
    const pf = totals.find((t) => t.id === me)!.pf;
    const pfRank = 1 + totals.filter((t) => t.pf > pf).length;

    const row = summary(teams, weeks).find((r) => r.rosterId === me)!;
    const freq = rankFrequency(teams, weeks)[me];
    const mostCommon = freq.indexOf(Math.max(...freq)) + 1;
    const results: WeekResult[] = weeks.filter((w) => w.scores[me] !== undefined).map((w) => weekResult(w, me, teams));
    const unluckyLosses = results.filter((r) => r.result === "loss" && r.rank <= 3).length;

    const tone: Tone | undefined = luck > 0.05 ? "good" : luck < -0.05 ? "bad" : undefined;
    const salt = saltScore(me, weeks).score;
    const tier = saltTier(salt);
    const otherSalt = others.map((t) => saltScore(t.rosterId, weeks).score);
    const saltierThan = otherSalt.filter((x) => x < salt).length;
    const lessSaltyThan = otherSalt.filter((x) => x > salt).length;

    const who = (t: Team, hide: boolean) => (hide ? "a leaguemate" : t.name);
    const whose = (t: Team, hide: boolean) => (hide ? "a leaguemate's" : `${t.name}'s`);
    // Head-to-head tiles need at least one other team to compare against.
    const comparisons = (): Tile[] => {
      const shake = shakeup(teams, weeks)[me];
      const shakeEx = extremes(others.map((t) => [t, shake[t.rosterId]]));
      const swap = scheduleSwap(teams, weeks);
      const swapEx = extremes(others.map((t) => [t, swap[me][t.rosterId]]));
      const myScheduleEx = extremes(others.map((t) => [t, swap[t.rosterId][me]]));
      return [
        {
          label: "Favorite victim", value: showRecord(shakeEx.best[1]), tone: "good",
          note: (h) => `Your record if you played ${who(shakeEx.best[0], h)} every week.`,
        },
        {
          label: "Kryptonite", value: showRecord(shakeEx.worst[1]), tone: "bad",
          note: (h) => `Your record if you played ${who(shakeEx.worst[0], h)} every week.`,
        },
        {
          label: "Dream schedule", value: showRecord(swapEx.best[1]), tone: "good",
          note: (h) => `Your record with ${whose(swapEx.best[0], h)} schedule.`,
        },
        {
          label: "Nightmare schedule", value: showRecord(swapEx.worst[1]), tone: "bad",
          note: (h) => `Your record with ${whose(swapEx.worst[0], h)} schedule.`,
        },
        {
          label: "Who'd do best with your schedule", value: showRecord(myScheduleEx.best[1]),
          note: (h) => `${h ? "A leaguemate" : myScheduleEx.best[0].name} with your opponents.`,
        },
      ];
    };
    const tiles: Tile[] = [
      ...(others.length ? comparisons() : []),
      {
        label: "Avg weekly rank", value: row.avgRank.toFixed(2),
        note: () => `Usual finish: ${ordinal(mostCommon)}. Top 3 in ${row.top3} weeks, bottom 3 in ${row.bottom3}.`,
      },
      {
        label: "Avg opponent rank", value: row.avgOppRank.toFixed(2),
        note: () => `You've faced a top-3 scorer ${row.oppTop3} times and lost ${row.lossesToTop3} of those.`,
      },
    ];
    return { actual, allPlay, luck, tone, salt, tier, saltierThan, lessSaltyThan, others: others.length, pf, pfRank, tiles, results, unluckyLosses };
  }, [teams, weeks, me]);

  // Ties count: "Saltiest" only when nobody else matches the score.
  const saltierLine =
    s.saltierThan === s.others ? "Saltiest team in the league"
    : s.lessSaltyThan === s.others ? "Least salty team in the league"
    : s.lessSaltyThan === 0 ? "Tied for saltiest in the league"
    : s.saltierThan === 0 ? "Tied for least salty in the league"
    : `Saltier than ${s.saltierThan} of ${s.others} ${s.others === 1 ? "team" : "teams"}`;
  const reportCard = (): ShareCardData => ({
    eyebrow: `${team.name} · Salt Score`,
    value: String(s.salt),
    tone: s.tier.tone || undefined,
    headline: `${s.tier.name}. ${s.tier.line}`,
    rows: [
      ["Actual record", showRecord(s.actual)],
      ["All-play record", showRecord(s.allPlay)],
      ["Salt rank", saltierLine],
      ["Points scored", `${s.pf.toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} (${ordinal(s.pfRank)})`],
    ],
    slug: "salt-report",
  });

  const shareReport = () => setShare({ title: "Salt report", make: reportCard });
  const shareTile = (t: Tile) =>
    setShare({
      title: t.label,
      make: (hide) => ({
        eyebrow: `${team.name} · ${t.label}`,
        value: t.value,
        tone: t.tone,
        headline: t.note(hide),
        rows: [["Actual record", showRecord(s.actual)]],
        slug: slugify(t.label),
      }),
    });

  async function copySummary() {
    const card = reportCard();
    const text = [
      `${card.eyebrow}: ${card.value}`,
      ...card.rows!.map(([k, v]) => `${k}: ${v}`),
      `${location.origin}${location.pathname}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied({ ok: true, msg: "Copied" });
    } catch {
      setCopied({ ok: false, msg: "Couldn't copy" });
    }
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(null), 1800);
  }

  // On phones, a one-line summary bar takes over once the hero scrolls away.
  const heroRef = useRef<HTMLDivElement>(null);
  const [heroGone, setHeroGone] = useState(false);
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setHeroGone(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const max = Math.max(1, ...s.results.flatMap((r) => [r.score, r.oppScore ?? 0])) * 1.04;
  const pct = (n: number) => `${(n / max) * 100}%`;

  return (
    <section className="overview">
      <div className={`mini-bar${heroGone ? " show" : ""}`} aria-hidden={!heroGone}>
        <Avatar team={team} size={30} />
        <div className="mini-text">
          <strong>{team.name} · {showRecord(s.actual)}</strong>
          <span>Salt Score <b className={s.tier.tone}>{s.salt}</b> · {s.tier.name}</span>
        </div>
        <button className="icon-btn primary" onClick={shareReport} aria-label="Share report" tabIndex={heroGone ? 0 : -1}>
          <Icon name="share" size={18} />
        </button>
      </div>

      <div className="card hero" ref={heroRef}>
        <div className="hero-head">
          <div>
            <span className="eyebrow">{team.name}</span>
            <h2>The salt report</h2>
          </div>
          {weekPicker}
        </div>
        <div className="salt-score">
          <SaltGauge score={s.salt} />
          <div className="salt-score-text">
            <span className="eyebrow">Salt Score</span>
            <strong className={`salt-tier ${s.tier.tone}`}>{s.tier.name}</strong>
            <p className="hero-line">{s.tier.line}</p>
            <p className="muted small">
              {s.others > 0 && <>{saltierLine.replace(/teams?$/, "$& in the league")}. </>}50 means your record matches your scores.
            </p>
          </div>
        </div>
        <div className="hero-stats">
          <div><span>Actual</span><strong>{showRecord(s.actual)}</strong></div>
          <div><span>All-play</span><strong>{showRecord(s.allPlay)}</strong></div>
          <div><span>Luck</span><strong className={s.tone ?? ""}>{signedPct(s.luck)}</strong></div>
        </div>
        <div className="hero-actions">
          <button className="primary" onClick={shareReport}><Icon name="share" size={18} /> Share report</button>
          <button className="ghost" onClick={copySummary} aria-label="Copy summary as text">
            {/* On phones only the icon shows, so it changes too. */}
            <Icon name={copied ? (copied.ok ? "check" : "close") : "copy"} size={18} />
            <span className="hide-sm">{copied?.msg ?? "Copy summary"}</span>
          </button>
          <span className="sr-only" role="status">{copied?.msg}</span>
        </div>
      </div>

      <div className="card chart-card">
        <div className="chart-head">
          <div>
            <h3>Week by week</h3>
            <p className="muted small">
              {s.unluckyLosses > 0
                ? `Lost ${s.unluckyLosses} ${s.unluckyLosses === 1 ? "week" : "weeks"} with a top-3 score. Tap a week.`
                : "Tap a week for the full scoreboard."}
            </p>
          </div>
          <div className="legend">
            <span><i className="sw win" />Win</span>
            <span><i className="sw loss" />Loss</span>
            <span><i className="sw opp" />Opponent</span>
          </div>
        </div>
        <div className="bars">
          {s.results.map((r, i) => (
            <button
              key={r.week.week}
              className={`bar-slot ${r.result}`}
              onClick={() => setWeekIdx(i)}
              aria-label={`Week ${r.week.week}: ${r.result} ${r.score.toFixed(2)}${r.oppScore !== undefined ? ` to ${r.oppScore.toFixed(2)}` : ""}`}
              title={`Week ${r.week.week}`}
            >
              <span className="bar" style={{ height: pct(r.score) }} />
              {r.oppScore !== undefined && <span className="opp-mark" style={{ bottom: pct(r.oppScore) }} />}
            </button>
          ))}
        </div>
        <div className="bar-labels" aria-hidden="true">
          {s.results.map((r) => <span key={r.week.week}>{r.week.week}</span>)}
        </div>
      </div>

      <div className="tiles">
        {s.tiles.map((t) => (
          <button key={t.label} className="card tile" onClick={() => shareTile(t)} aria-label={`Share: ${t.label} ${t.value}`}>
            <span className="tile-text">
              <span className="tile-label">{t.label}</span>
              <span className={`tile-value ${t.tone ?? ""}`}>{t.value}</span>
              <span className="tile-note">{t.note(false)}</span>
            </span>
            <span className="tile-share"><Icon name="share" size={16} /></span>
          </button>
        ))}
      </div>

      {weekIdx !== null && (
        <WeekSheet
          teams={teams}
          results={s.results}
          start={weekIdx}
          me={me}
          onClose={() => setWeekIdx(null)}
          onShare={(r) => {
            setWeekIdx(null);
            setShare({ title: `Week ${r.week.week}`, make: (hide) => weekCard(r, team, hide) });
          }}
          onMatchup={(opp) => {
            setWeekIdx(null);
            setMatchup(opp);
          }}
        />
      )}
      {share && <ShareSheet title={share.title} league={league} make={share.make} onClose={() => setShare(null)} />}
      {matchup && <Matchup x={team} y={matchup} weeks={weeks} onClose={() => setMatchup(null)} />}
    </section>
  );
}
