import type { Division, Record3, Team, TeamActivity, Week } from "./types";

const emptyRecord = (): Record3 => ({ wins: 0, losses: 0, ties: 0 });

function tally(rec: Record3, mine: number, theirs: number) {
  if (mine > theirs) rec.wins++;
  else if (mine < theirs) rec.losses++;
  else rec.ties++;
}

/**
 * Rank of every team in a week by points scored (1 = highest).
 * Tied scores share the better rank ("1, 2, 2, 4").
 */
export function weeklyRanks(week: Week): Record<number, number> {
  const entries = Object.entries(week.scores).map(([id, pts]) => [Number(id), pts] as const);
  const ranks: Record<number, number> = {};
  for (const [id, pts] of entries) {
    ranks[id] = 1 + entries.filter(([, other]) => other > pts).length;
  }
  return ranks;
}

/** Salt Shakeup: x's record if x played y every single week. */
export function shakeup(teams: Team[], weeks: Week[]): Record<number, Record<number, Record3>> {
  const out: Record<number, Record<number, Record3>> = {};
  for (const x of teams) {
    out[x.rosterId] = {};
    for (const y of teams) {
      if (x.rosterId === y.rosterId) continue;
      const rec = emptyRecord();
      for (const w of weeks) {
        const a = w.scores[x.rosterId];
        const b = w.scores[y.rosterId];
        if (a === undefined || b === undefined) continue;
        tally(rec, a, b);
      }
      out[x.rosterId][y.rosterId] = rec;
    }
  }
  return out;
}

/**
 * Schedule swap: x's record if x had played y's schedule.
 * Weeks where y faced x become x vs y.
 */
export function scheduleSwap(teams: Team[], weeks: Week[]): Record<number, Record<number, Record3>> {
  const out: Record<number, Record<number, Record3>> = {};
  for (const x of teams) {
    out[x.rosterId] = {};
    for (const y of teams) {
      const rec = emptyRecord();
      for (const w of weeks) {
        const opp = w.opponents[y.rosterId];
        if (opp === undefined) continue;
        const oppId = opp === x.rosterId ? y.rosterId : opp;
        const a = w.scores[x.rosterId];
        const b = w.scores[oppId];
        if (a === undefined || b === undefined) continue;
        tally(rec, a, b);
      }
      out[x.rosterId][y.rosterId] = rec;
    }
  }
  return out;
}

/**
 * Playoff seeds from records: best win % first (ties count half), then most points scored.
 * With `divisionWinnersFirst`, the best team in each division takes the top seeds (ordered the
 * same way among themselves), and everyone else follows. Teams without a division can't win one.
 */
function seedOrder(
  teams: Team[], records: Map<number, Record3>, points: Map<number, number>, divisionWinnersFirst = false,
): number[] {
  const order = teams
    .map((t) => t.rosterId)
    .sort((a, b) => winPct(records.get(b)!) - winPct(records.get(a)!) || points.get(b)! - points.get(a)!);
  if (!divisionWinnersFirst) return order;
  const divisionOf = new Map(teams.map((t) => [t.rosterId, t.division]));
  const seen = new Set<number>();
  // `order` is best first, so the first team seen from each division is its winner.
  const winners = order.filter((id) => {
    const d = divisionOf.get(id);
    if (d === undefined || seen.has(d)) return false;
    seen.add(d);
    return true;
  });
  return [...winners, ...order.filter((id) => !winners.includes(id))];
}

/**
 * How many teams make the playoffs: the league's own setting when it's sensible, otherwise
 * 4, or 6 in leagues of 12 or more.
 */
export function playoffSpots(teams: number, fromLeague?: number) {
  if (fromLeague && fromLeague >= 1 && fromLeague < teams) return fromLeague;
  return Math.max(1, Math.min(teams - 1, teams >= 12 ? 6 : 4));
}

export interface RobbedRow {
  rosterId: number;
  /** Seed with the real schedule (1 = top). */
  actualSeed: number;
  /** Schedule owner's rosterId -> this team's seed had it played that schedule. */
  seeds: Record<number, number>;
}

/**
 * Robbed: for every team x and every schedule y, x and y trade schedules (as in Schedule Swap,
 * so y gets x's) and the whole league is re-seeded. Everyone else's games against x or y change
 * opponent too, so each scenario is a complete, consistent season. y = x is the real season.
 * With `divisionWinnersFirst`, each scenario's division winners take the top seeds.
 */
export function robbed(teams: Team[], weeks: Week[], divisionWinnersFirst = false): RobbedRow[] {
  const points = new Map(teams.map((t) => [t.rosterId, 0]));
  for (const w of weeks) {
    for (const t of teams) points.set(t.rosterId, points.get(t.rosterId)! + (w.scores[t.rosterId] ?? 0));
  }
  return teams.map((x) => {
    const seeds: Record<number, number> = {};
    for (const y of teams) {
      const slot = (id: number) => (id === x.rosterId ? y.rosterId : id === y.rosterId ? x.rosterId : id);
      const records = new Map(teams.map((t) => [t.rosterId, emptyRecord()]));
      for (const w of weeks) {
        for (const t of teams) {
          const real = w.opponents[slot(t.rosterId)];
          if (real === undefined) continue;
          const mine = w.scores[t.rosterId];
          const theirs = w.scores[slot(real)];
          if (mine === undefined || theirs === undefined) continue;
          tally(records.get(t.rosterId)!, mine, theirs);
        }
      }
      seeds[y.rosterId] = seedOrder(teams, records, points, divisionWinnersFirst).indexOf(x.rosterId) + 1;
    }
    return { rosterId: x.rosterId, actualSeed: seeds[x.rosterId], seeds };
  });
}

export interface MatchupRow {
  week: number;
  /** bench is undefined when the league's source has no bench points (Yahoo). */
  x: { score: number; bench?: number };
  y: { score: number; bench?: number };
  result: "win" | "loss" | "tie";
}

/** Week-by-week view of x playing y, from x's side. Weeks either team has no score are skipped. */
export function matchupsVersus(x: number, y: number, weeks: Week[]): MatchupRow[] {
  const rows: MatchupRow[] = [];
  for (const w of weeks) {
    const a = w.scores[x];
    const b = w.scores[y];
    if (a === undefined || b === undefined) continue;
    rows.push({
      week: w.week,
      x: { score: a, bench: w.bench[x] },
      y: { score: b, bench: w.bench[y] },
      result: a > b ? "win" : a < b ? "loss" : "tie",
    });
  }
  return rows;
}

/** Actual head-to-head record from the real schedule. */
export function actualRecord(rosterId: number, weeks: Week[]): Record3 {
  const rec = emptyRecord();
  for (const w of weeks) {
    const opp = w.opponents[rosterId];
    if (opp === undefined) continue;
    tally(rec, w.scores[rosterId], w.scores[opp]);
  }
  return rec;
}

/** All-play: record if you played every other team every week. */
export function allPlayRecord(rosterId: number, weeks: Week[]): Record3 {
  const rec = emptyRecord();
  for (const w of weeks) {
    const mine = w.scores[rosterId];
    if (mine === undefined) continue;
    for (const [id, pts] of Object.entries(w.scores)) {
      if (Number(id) !== rosterId) tally(rec, mine, pts);
    }
  }
  return rec;
}

/**
 * counts[rosterId][rank-1] = number of weeks the team (or, with
 * `ofOpponent`, the team's actual opponent) finished with that weekly rank.
 */
export function rankFrequency(
  teams: Team[],
  weeks: Week[],
  ofOpponent = false,
): Record<number, number[]> {
  const out: Record<number, number[]> = {};
  for (const t of teams) out[t.rosterId] = new Array(teams.length).fill(0);
  for (const w of weeks) {
    const ranks = weeklyRanks(w);
    for (const t of teams) {
      const subject = ofOpponent ? w.opponents[t.rosterId] : t.rosterId;
      const rank = subject === undefined ? undefined : ranks[subject];
      if (rank !== undefined) out[t.rosterId][rank - 1]++;
    }
  }
  return out;
}

export interface SummaryRow {
  rosterId: number;
  avgRank: number;
  avgOppRank: number;
  top3: number;
  bottom3: number;
  oppBottom3: number;
  oppTop3: number;
  winsVsBottom3: number;
  lossesToTop3: number;
}

export function summary(teams: Team[], weeks: Week[]): SummaryRow[] {
  const n = teams.length;
  const isTop3 = (r: number) => r <= 3;
  const isBottom3 = (r: number) => r > n - 3;
  return teams.map((t) => {
    const id = t.rosterId;
    let rankSum = 0, rankWeeks = 0, oppRankSum = 0, oppWeeks = 0;
    const row: SummaryRow = {
      rosterId: id, avgRank: 0, avgOppRank: 0, top3: 0, bottom3: 0,
      oppBottom3: 0, oppTop3: 0, winsVsBottom3: 0, lossesToTop3: 0,
    };
    for (const w of weeks) {
      const ranks = weeklyRanks(w);
      const r = ranks[id];
      if (r === undefined) continue;
      rankSum += r;
      rankWeeks++;
      if (isTop3(r)) row.top3++;
      if (isBottom3(r)) row.bottom3++;
      const opp = w.opponents[id];
      if (opp === undefined) continue;
      const or = ranks[opp];
      oppRankSum += or;
      oppWeeks++;
      const won = w.scores[id] > w.scores[opp];
      const lost = w.scores[id] < w.scores[opp];
      if (isBottom3(or)) {
        row.oppBottom3++;
        if (won) row.winsVsBottom3++;
      }
      if (isTop3(or)) {
        row.oppTop3++;
        if (lost) row.lossesToTop3++;
      }
    }
    row.avgRank = rankWeeks ? rankSum / rankWeeks : 0;
    row.avgOppRank = oppWeeks ? oppRankSum / oppWeeks : 0;
    return row;
  });
}

/** Win percentage with ties counted as half a win. */
export const winPct = (r: Record3) => {
  const games = r.wins + r.losses + r.ties;
  return games ? (r.wins + r.ties / 2) / games : 0;
};

export interface DivisionStrength {
  division: Division;
  teams: Team[];
  avgPoints: number;
  /** Every team vs every other team in the league, every week. */
  allPlay: Record3;
  /** Every team vs every team in other divisions, every week. */
  vsOtherDivisions: Record3;
  /** Real games played against other divisions. */
  crossDivisionGames: Record3;
  /** Team-weeks finishing in the league's weekly top 3. */
  top3: number;
}

/** Divisions ranked strongest first, by win % against the other divisions. */
export function divisionStrength(teams: Team[], weeks: Week[], divisions: Division[]): DivisionStrength[] {
  const divisionOf = new Map(teams.map((t) => [t.rosterId, t.division]));
  return divisions
    .map((division) => {
      const members = teams.filter((t) => t.division === division.id);
      const row: DivisionStrength = {
        division, teams: members, avgPoints: 0, allPlay: emptyRecord(),
        vsOtherDivisions: emptyRecord(), crossDivisionGames: emptyRecord(), top3: 0,
      };
      let pointSum = 0, teamWeeks = 0;
      for (const w of weeks) {
        const ranks = weeklyRanks(w);
        for (const t of members) {
          const mine = w.scores[t.rosterId];
          if (mine === undefined) continue;
          pointSum += mine;
          teamWeeks++;
          if (ranks[t.rosterId] <= 3) row.top3++;
          for (const [id, pts] of Object.entries(w.scores)) {
            const other = Number(id);
            if (other === t.rosterId) continue;
            tally(row.allPlay, mine, pts);
            if (divisionOf.get(other) !== division.id) tally(row.vsOtherDivisions, mine, pts);
          }
          const opp = w.opponents[t.rosterId];
          if (opp !== undefined && divisionOf.get(opp) !== division.id) {
            tally(row.crossDivisionGames, mine, w.scores[opp]);
          }
        }
      }
      row.avgPoints = teamWeeks ? pointSum / teamWeeks : 0;
      return row;
    })
    .sort((a, b) => winPct(b.vsOtherDivisions) - winPct(a.vsOtherDivisions));
}

export const sumRecords = (records: Record3[]): Record3 =>
  records.reduce(
    (acc, r) => ({ wins: acc.wins + r.wins, losses: acc.losses + r.losses, ties: acc.ties + r.ties }),
    emptyRecord(),
  );

/** Wins with ties counted as half a win. */
export const halfWins = (r: Record3) => r.wins + r.ties / 2;

/** Points added to the Salt Score per win a team's record is short of what its scores earned. */
const SALT_PER_WIN = 10;

export interface SaltScore {
  /** 0–100: 50 means the record matches the scores; higher means unluckier. */
  score: number;
  /** Wins the scores earned: all-play win % times games played. */
  expected: number;
  /** Real wins, ties counting half. */
  actual: number;
}

/**
 * How robbed a team has been: wins its scores earned (all-play win % times games played)
 * minus the wins it actually has, scaled so each missing win adds 10 to a neutral 50.
 */
export function saltScore(rosterId: number, weeks: Week[]): SaltScore {
  const actual = actualRecord(rosterId, weeks);
  const played = actual.wins + actual.losses + actual.ties;
  const expected = winPct(allPlayRecord(rosterId, weeks)) * played;
  const wins = halfWins(actual);
  const score = Math.max(0, Math.min(100, Math.round(50 + SALT_PER_WIN * (expected - wins))));
  return { score, expected, actual: wins };
}

export type AwardId =
  | "robbed" | "luckyCharm" | "fairAndSquare" | "paperTiger" | "daylightRobbery"
  | "coinFlip" | "heartbreaker" | "photoFinish" | "heater" | "coldSpell"
  | "rollercoaster" | "punchingBag" | "ironDefense" | "benchWarmer" | "oracle" | "bagelMerchant"
  | "champion" | "wheelerDealer" | "waiverWireAddict" | "bigSpender" | "participation";

export interface Award {
  id: AwardId;
  /** Every team tied for the award. */
  winners: number[];
  /** The winning number: wins short or over, losses, points, or for Paper Tiger the rank gap. */
  value: number;
  /** Paper Tiger only: the winner's record and points ranks. */
  ranks?: { record: number; points: number };
  /** Coin Flip only: the record, when every winner has the same one (7-7 and 6-6-2 are both .500). */
  record?: Record3;
  /** Rollercoaster only: the first winner's lowest and highest weekly scores. */
  range?: { low: number; high: number };
  /** Daylight Robbery only: the week of the first winner's win. */
  week?: number;
  /** Heater and Cold Spell only: the first winner's streak, first and last week. */
  span?: { from: number; to: number };
  /** Big Spender only: `value` is the FAAB left (lowest wins), because that's all the site reports. */
  faabLeft?: boolean;
  /** Champion only (`value` is their Salt Score): real wins minus the wins their scores earned. */
  luck?: number;
}

/** What's known once the season is over. */
export interface SeasonEnd {
  activity?: Record<number, TeamActivity>;
  /** rosterId of the champion. */
  champion?: number;
}

/** Shortest win or loss streak that earns Heater or Cold Spell. */
const STREAK_MIN = 3;

/** Weeks of scores a team needs before Rollercoaster measures its swings. */
const ROLLERCOASTER_MIN_WEEKS = 3;

/** Games decided by less than this many points count toward Heartbreaker and Photo Finish. */
export const HEARTBREAK_MARGIN = 5;

/**
 * Season superlatives. An award is left out when nobody qualifies: no one short of their
 * scores, no close games, no rank gap of at least 2, or no bench or lineup data (Yahoo).
 * Tied teams share an award, and every team named in none gets the Participation Trophy.
 * `end` is given only for the final results, once the season is over. It adds the season
 * wrap-up awards: the champion and moves, plus Fair and Square, Coin Flip and the Participation
 * Trophy, which only make sense as a final verdict (mid-season they'd change hands every week).
 */
export function saltAwards(teams: Team[], weeks: Week[], end?: SeasonEnd): Award[] {
  const activity = end?.activity;
  const rows = teams.map((t) => {
    const id = t.rosterId;
    let pf = 0, pa = 0, bench = 0, ghosts = 0, closeLosses = 0, closeWins = 0;
    const weekly: number[] = [];
    /** Lowest winning score, and its week. */
    let cheapest: { score: number; week: number } | undefined;
    const streak = { win: { len: 0, from: 0 }, loss: { len: 0, from: 0 } };
    const best = { win: { len: 0, from: 0, to: 0 }, loss: { len: 0, from: 0, to: 0 } };
    for (const w of [...weeks].sort((a, b) => a.week - b.week)) {
      const mine = w.scores[id];
      if (mine === undefined) continue;
      pf += mine;
      weekly.push(mine);
      bench += w.bench[id] ?? 0;
      ghosts += w.ghosts?.[id] ?? 0;
      const opp = w.opponents[id];
      const theirs = opp === undefined ? undefined : w.scores[opp];
      if (theirs === undefined) continue;
      pa += theirs;
      if (mine < theirs && theirs - mine < HEARTBREAK_MARGIN) closeLosses++;
      if (mine > theirs && mine - theirs < HEARTBREAK_MARGIN) closeWins++;
      if (mine > theirs && (!cheapest || mine < cheapest.score)) cheapest = { score: mine, week: w.week };
      // A win extends the win streak and ends the losing one, and the reverse; a tie ends both.
      for (const kind of ["win", "loss"] as const) {
        const hit = kind === "win" ? mine > theirs : mine < theirs;
        if (!hit) { streak[kind].len = 0; continue; }
        if (streak[kind].len === 0) streak[kind].from = w.week;
        streak[kind].len++;
        if (streak[kind].len > best[kind].len) best[kind] = { len: streak[kind].len, from: streak[kind].from, to: w.week };
      }
    }
    const salt = saltScore(id, weeks);
    const record = actualRecord(id, weeks);
    const mean = weekly.reduce((a, b) => a + b, 0) / (weekly.length || 1);
    const spread = Math.sqrt(weekly.reduce((a, b) => a + (b - mean) ** 2, 0) / (weekly.length || 1));
    return {
      id, pf, pa, bench, ghosts, closeLosses, closeWins, record, weekly, spread, cheapest, streaks: best,
      salt: salt.score, luck: salt.actual - salt.expected, pct: winPct(record),
    };
  });
  type Row = (typeof rows)[number];
  const recordRank = (r: Row) => 1 + rows.filter((o) => o.pct > r.pct || (o.pct === r.pct && o.pf > r.pf)).length;
  const pointsRank = (r: Row) => 1 + rows.filter((o) => o.pf > r.pf).length;

  const awards: Award[] = [];
  /** The rows tied for the highest `score` (empty when there are none). */
  function leaders(candidates: Row[], score: (r: Row) => number): Row[] {
    if (!candidates.length) return [];
    const best = Math.max(...candidates.map(score));
    return candidates.filter((r) => Math.abs(score(r) - best) < 1e-9);
  }
  /** Awards every team tied for the highest `score`, if it reaches `min`. */
  function top(id: AwardId, score: (r: Row) => number, min: number, value = score) {
    const winners = leaders(rows, score);
    if (!winners.length || !(score(winners[0]) >= min)) return;
    awards.push({ id, winners: winners.map((r) => r.id), value: value(winners[0]) });
  }

  top("robbed", (r) => -r.luck, 0.5, (r) => r.luck);
  top("luckyCharm", (r) => r.luck, 0.5);
  // Exactly even: only awarded when someone lands right on it, and only in the final results.
  const fair = end ? rows.filter((r) => r.salt === 50 && r.weekly.length > 0) : [];
  if (fair.length) awards.push({ id: "fairAndSquare", winners: fair.map((r) => r.id), value: 50 });
  // One Paper Tiger: the biggest gap between points rank and standings, ties going to the better record.
  const tiger = rows
    .map((r) => ({ r, gap: pointsRank(r) - recordRank(r), record: recordRank(r) }))
    .sort((a, b) => b.gap - a.gap || a.record - b.record)[0];
  if (tiger && tiger.gap >= 2) {
    awards.push({ id: "paperTiger", winners: [tiger.r.id], value: tiger.gap, ranks: { record: tiger.record, points: pointsRank(tiger.r) } });
  }
  // Exactly .500, also only when someone lands right on it, in the final results.
  const even = end ? rows.filter((r) => r.pct === 0.5 && r.record.wins + r.record.losses + r.record.ties > 0) : [];
  if (even.length) {
    const same = even.every((r) => r.record.wins === even[0].record.wins && r.record.ties === even[0].record.ties);
    awards.push({ id: "coinFlip", winners: even.map((r) => r.id), value: 0.5, ...(same && { record: even[0].record }) });
  }
  top("heartbreaker", (r) => r.closeLosses, 1);
  top("photoFinish", (r) => r.closeWins, 1);
  for (const [id, kind] of [["heater", "win"], ["coldSpell", "loss"]] as const) {
    const runners = leaders(rows, (r) => r.streaks[kind].len);
    const run = runners[0]?.streaks[kind];
    if (run && run.len >= STREAK_MIN) {
      awards.push({ id, winners: runners.map((r) => r.id), value: run.len, span: { from: run.from, to: run.to } });
    }
  }
  // The cheapest win of the season: the lowest score that still won a game.
  const robbers = leaders(rows.filter((r) => r.cheapest), (r) => -r.cheapest!.score);
  if (robbers.length) {
    const c = robbers[0].cheapest!;
    awards.push({ id: "daylightRobbery", winners: robbers.map((r) => r.id), value: c.score, week: c.week });
  }
  // Rollercoaster: the biggest typical swing (standard deviation of weekly scores), not one outlier week.
  const riders = leaders(rows.filter((r) => r.weekly.length >= ROLLERCOASTER_MIN_WEEKS), (r) => r.spread);
  if (riders.length) {
    awards.push({
      id: "rollercoaster", winners: riders.map((r) => r.id), value: riders[0].spread,
      range: { low: Math.min(...riders[0].weekly), high: Math.max(...riders[0].weekly) },
    });
  }
  top("punchingBag", (r) => r.pa, Number.MIN_VALUE);
  top("ironDefense", (r) => -r.pa, -Infinity, (r) => r.pa);
  if (weeks.some((w) => Object.keys(w.bench).length > 0)) {
    top("benchWarmer", (r) => r.bench, Number.MIN_VALUE);
    top("oracle", (r) => -r.bench, -Infinity, (r) => r.bench);
  }
  if (weeks.some((w) => w.ghosts)) top("bagelMerchant", (r) => r.ghosts, 1);

  const champ = rows.find((r) => r.id === end?.champion);
  if (champ) awards.push({ id: "champion", winners: [champ.id], value: champ.salt, luck: champ.luck });

  if (activity) {
    const moves = (r: Row) => activity[r.id];
    top("wheelerDealer", (r) => moves(r)?.trades ?? 0, 1);
    top("waiverWireAddict", (r) => moves(r)?.adds ?? 0, 1);
    if (rows.some((r) => moves(r)?.faabSpent !== undefined)) {
      top("bigSpender", (r) => moves(r)?.faabSpent ?? 0, Number.MIN_VALUE);
    } else if (rows.some((r) => moves(r)?.faabLeft !== undefined)) {
      // Everyone starts with the same budget, so the least left is the most spent. If every team
      // has the same amount left, nobody has spent anything that stands out.
      const bidders = rows.filter((r) => moves(r)?.faabLeft !== undefined);
      const spenders = leaders(bidders, (r) => -moves(r)!.faabLeft!);
      if (spenders.length && spenders.length < bidders.length) {
        awards.push({ id: "bigSpender", winners: spenders.map((r) => r.id), value: moves(spenders[0])!.faabLeft!, faabLeft: true });
      }
    }
  }

  // In the final results, every team not named above gets one anyway.
  const named = new Set(awards.flatMap((a) => a.winners));
  const leftOut = rows.filter((r) => !named.has(r.id)).map((r) => r.id);
  if (end && awards.length > 0 && leftOut.length > 0) awards.push({ id: "participation", winners: leftOut, value: leftOut.length });
  return awards;
}
