import { useEffect, useMemo, useState } from "react";
import { loadLeague } from "./league";
import { rememberEspnLeague } from "./espn";
import { isYahooKey, YahooSignedOut } from "./yahoo";
import { YahooAttribution, YahooDataContext } from "./components/YahooAttribution";
import { DEMO_LEAGUE_ID, demoLeague } from "./demo";
import { SOURCE_KEY, storage } from "./storage";
import type { LeagueData } from "./types";
import { Landing } from "./components/Landing";
import { TeamPicker } from "./components/TeamPicker";
import { Overview } from "./components/Overview";
import { WhatIf, type WhatIfView } from "./components/WhatIf";
import { Awards } from "./components/Awards";
import { Ranks, type RankView } from "./components/Ranks";
import { Robbed } from "./components/Robbed";
import { Avatar } from "./components/Avatar";
import { Icon, type IconName } from "./components/Icon";
import { Logo } from "./components/Logo";

type Tab = "me" | "whatif" | "robbed" | "awards" | "ranks";
const TABS: readonly { id: Tab; label: string; icon: IconName }[] = [
  { id: "me", label: "Overview", icon: "overview" },
  { id: "whatif", label: "What If", icon: "swap" },
  { id: "robbed", label: "Robbed", icon: "trophy" },
  { id: "awards", label: "Awards", icon: "medal" },
  { id: "ranks", label: "Ranks", icon: "ranks" },
];
type Theme = "light";

const LEAGUE_KEY = "fantasysalt:league";
/** Also read by the inline script in index.html. */
const THEME_KEY = "fantasysalt:theme";
const teamKey = (leagueId: string) => `fantasysalt:team:${leagueId}`;

/** League ID from a shared link (#123…) or the last league used on this device. */
function initialLeague() {
  return location.hash.slice(1) || storage.get(LEAGUE_KEY) || null;
}

export default function App({ yahooError }: { yahooError?: string }) {
  const [leagueId, setLeagueId] = useState<string | null>(initialLeague);
  const [data, setData] = useState<LeagueData | null>(null);
  const [seasons, setSeasons] = useState<LeagueData["history"]>([]);
  const [error, setError] = useState<string | undefined>(yahooError);
  const [me, setMe] = useState<number | null>(null);
  const [through, setThrough] = useState(0);
  const [tab, setTab] = useState<Tab>("me");
  const [rankView, setRankView] = useState<RankView>("weekly");
  const [whatIfView, setWhatIfView] = useState<WhatIfView>("swap");
  // index.html applies a saved light theme before first paint; this keeps it in sync after toggles.
  const [theme, setTheme] = useState<Theme | null>(() => (storage.get(THEME_KEY) === "light" ? "light" : null));

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", theme === "light" ? "#F5F6F8" : "#0D0F14");
    storage.set(THEME_KEY, theme);
  }, [theme]);

  // Dark unless the user has switched to light; the system setting is ignored.
  const toggleTheme = () => setTheme((t) => (t === "light" ? null : "light"));

  useEffect(() => {
    history.replaceState(null, "", leagueId ? `#${leagueId}` : location.pathname);
    storage.set(LEAGUE_KEY, leagueId);
    if (!leagueId) return;
    let cancelled = false;
    setError(undefined);
    const load = leagueId === DEMO_LEAGUE_ID ? Promise.resolve(demoLeague()) : loadLeague(leagueId);
    load.then(
      (d) => {
        if (cancelled) return;
        // Switching seasons: follow the same manager into the other season.
        const prevOwner = data?.teams.find((t) => t.rosterId === me)?.owner;
        const saved = Number(storage.get(teamKey(d.leagueId)));
        const match = d.teams.find((t) => t.owner === prevOwner) ?? d.teams.find((t) => t.rosterId === saved);
        setData(d);
        rememberEspnLeague(d);
        setMe(match?.rosterId ?? null);
        setSeasons((h) => (h.some((s) => s.leagueId === d.leagueId) ? h : d.history));
        setThrough(d.weeks.length ? d.weeks[d.weeks.length - 1].week : 0);
        // A season without divisions has no Divisions view to stay on.
        if (!d.divisions.length) setRankView((v) => (v === "divisions" ? "weekly" : v));
      },
      (e: Error) => {
        if (cancelled) return;
        // A Yahoo league needs a Yahoo sign-in: send them to the Yahoo tab to do that.
        if (isYahooKey(leagueId)) storage.set(SOURCE_KEY, "yahoo");
        if (!(e instanceof YahooSignedOut)) console.error("Loading league failed", leagueId, e);
        setError(e instanceof YahooSignedOut ? e.message : `Couldn't load that league: ${e.message}`);
        setLeagueId(null);
      },
    );
    return () => { cancelled = true; };
    // `data` and `me` are read only to carry the team across a season switch.
  }, [leagueId]);

  const weeks = useMemo(() => data?.weeks.filter((w) => w.week <= through) ?? [], [data, through]);
  // Final results only once the site says the whole season is finished, and only with every week
  // shown: with "Thru wk" set earlier, the awards are the race as it stood then.
  const lastWeek = data?.weeks[data.weeks.length - 1]?.week;
  const seasonEnd = useMemo(
    () => (data?.seasonOver && through === lastWeek ? { activity: data.activity, champion: data.champion } : undefined),
    [data, through, lastWeek],
  );

  function pickTeam(rosterId: number | null) {
    setMe(rosterId);
    if (data) storage.set(teamKey(data.leagueId), rosterId === null ? null : String(rosterId));
  }

  function signOut() {
    if (data) storage.set(teamKey(data.leagueId), null);
    setLeagueId(null);
    setData(null);
    setSeasons([]);
    setMe(null);
  }

  const loading = leagueId !== null && data?.leagueId !== leagueId;
  const myTeam = data?.teams.find((t) => t.rosterId === me);
  const weekPicker = data && (
    <label className="week-pick">
      <span>Thru wk</span>
      <select value={through} onChange={(e) => setThrough(Number(e.target.value))} aria-label="Through week">
        {data.weeks.map((w) => <option key={w.week} value={w.week}>{w.week}</option>)}
      </select>
    </label>
  );

  const yahooData = !!data && !loading && isYahooKey(data.leagueId);

  return (
    <YahooDataContext.Provider value={yahooData}>
    <div className="app">
      <header className="topbar">
        <h1><Logo size={28} /> Fantasy Salt</h1>
        <div className="league-meta">
          {data && !loading && (
            <>
              <span className="league-name">{data.name}</span>
              {seasons.length > 1 ? (
                <select value={data.leagueId} onChange={(e) => setLeagueId(e.target.value)} aria-label="Season">
                  {seasons.map((s) => <option key={s.leagueId} value={s.leagueId}>{s.season}</option>)}
                </select>
              ) : (
                <span className="muted">{data.season}</span>
              )}
              {myTeam && (
                <button className="ghost me-chip" onClick={() => pickTeam(null)} title="Switch team" aria-label={`Switch team (${myTeam.name})`}>
                  <Avatar team={myTeam} size={36} /> <span className="hide-sm">{myTeam.name}</span>
                </button>
              )}
              <button className="link" onClick={signOut}>Change league</button>
            </>
          )}
        </div>
        <button className="icon-btn theme-btn" onClick={toggleTheme} aria-label="Toggle light and dark theme" title="Toggle theme">
          <Icon name={theme === "light" ? "moon" : "sun"} size={18} />
        </button>
      </header>

      <main>
        {!leagueId && <Landing onLeague={setLeagueId} error={error} />}
        {loading && <p className="muted center">Loading league…</p>}
        {data && !loading && me === null && <TeamPicker teams={data.teams} onPick={pickTeam} />}
        {data && !loading && me !== null && (
          data.weeks.length === 0 ? (
            <div className="card login">
              <h2>No games yet</h2>
              <p className="muted">This season has no completed weeks. Check back after week 1, or pick an earlier season.</p>
            </div>
          ) : (
            <>
              <div className="view-bar">
              <nav className="views" aria-label="Views">
                {TABS.map((t) => (
                  <button
                    key={t.id}
                    aria-current={tab === t.id ? "page" : undefined}
                    className={tab === t.id ? "active" : ""}
                    onClick={() => { setTab(t.id); window.scrollTo({ top: 0 }); }}
                  >
                    <Icon name={t.icon} size={22} />
                    <span>{t.label}</span>
                  </button>
                ))}
              </nav>
              {tab !== "me" && weekPicker}
              </div>
              {tab === "me" && (
                <Overview teams={data.teams} weeks={weeks} me={me} league={`${data.name} · ${data.season}`} weekPicker={weekPicker} />
              )}
              {tab === "whatif" && (
                <WhatIf
                  teams={data.teams} weeks={weeks} divisions={data.divisions} me={me} view={whatIfView} onView={setWhatIfView}
                />
              )}
              {tab === "robbed" && (
                <Robbed
                  key={data.leagueId} teams={data.teams} weeks={weeks} divisions={data.divisions} me={me}
                  playoffTeams={data.playoffTeams}
                />
              )}
              {tab === "awards" && (
                <Awards
                  teams={data.teams} weeks={weeks} me={me} season={data.season} league={`${data.name} · ${data.season}`}
                  seasonEnd={seasonEnd}
                />
              )}
              {tab === "ranks" && (
                <Ranks teams={data.teams} weeks={weeks} divisions={data.divisions} me={me} view={rankView} onView={setRankView} />
              )}
            </>
          )
        )}
      </main>

      <footer className="site-footer">
        {yahooData && <p><YahooAttribution /></p>}
        <p>© {new Date().getFullYear()} Steven Zhu. All rights reserved.</p>
        <p>Shoutout to Yannick Vela, whose original Excel sheets and manual data tracking inspired this site.</p>
        <p><a href="privacy.html">Privacy</a></p>
      </footer>
    </div>
    </YahooDataContext.Provider>
  );
}
