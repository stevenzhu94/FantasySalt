import { useEffect, useRef, useState, type FormEvent } from "react";
import { leaguesForUser, type LeagueSummary } from "../sleeper";
import { DEMO_LEAGUE_ID } from "../demo";
import { storage } from "../storage";
import { EspnError, findEspnLeague, lastEspnLeague } from "../espn";
import { YahooLogin } from "./YahooLogin";

const USER_KEY = "fantasysalt:user";
const SOURCE_KEY = "fantasysalt:source";

type Source = "sleeper" | "espn" | "yahoo";

/**
 * Yahoo sign-in is paused while Yahoo reviews our Fantasy API access application: meanwhile
 * Yahoo has been refusing other users' sign-ins (access_denied). Set to true once approved.
 */
const YAHOO_OPEN = false;

const SOURCES: readonly { id: Source; label: string; soon?: boolean }[] = [
  { id: "sleeper", label: "Sleeper" },
  { id: "espn", label: "ESPN" },
  { id: "yahoo", label: "Yahoo", soon: !YAHOO_OPEN },
];
const isSource = (v: string | null): v is Source => SOURCES.some((s) => s.id === v);

export function Login({ onLeague, error }: { onLeague: (leagueId: string) => void; error?: string }) {
  // The last username looked up on this device, so "Change league" goes straight to that user's leagues.
  const [source, setSource] = useState<Source>(() => {
    const saved = storage.get(SOURCE_KEY);
    return isSource(saved) ? saved : "sleeper";
  });
  // An `error` from the app (a failed Yahoo sign-in, a league that wouldn't load) is about the tab
  // this opened on, so it isn't shown on the other tabs.
  const [errorSource] = useState(source);
  const [user, setUser] = useState<string | null>(() => storage.get(USER_KEY));
  const [lastEspn] = useState(lastEspnLeague);
  const [query, setQuery] = useState("");
  const [leagues, setLeagues] = useState<LeagueSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string>();
  // Bumped on every lookup or reset, so a slow response for an abandoned lookup is ignored.
  const lookupId = useRef(0);

  async function lookUp(username: string, autoPick: boolean) {
    const id = ++lookupId.current;
    setBusy(true);
    setLookupError(undefined);
    try {
      const found = await leaguesForUser(username);
      if (id !== lookupId.current) return;
      setUser(username);
      storage.set(USER_KEY, username);
      // A fresh search with one league jumps straight in; a remembered user always sees the list,
      // or "Change league" would bounce them back into the league they just left.
      if (autoPick && found.length === 1) return onLeague(found[0].leagueId);
      setLeagues(found);
      if (!found.length) setLookupError("That user has no NFL leagues this season.");
    } catch {
      if (id !== lookupId.current) return;
      setLookupError("Couldn't find that Sleeper user or league.");
    } finally {
      if (id === lookupId.current) setBusy(false);
    }
  }

  useEffect(() => {
    if (user && source === "sleeper") lookUp(user, false);
    // Only on mount: later lookups are started by the form.
  }, []);

  function pickSource(next: Source) {
    if (next === source) return;
    lookupId.current++;
    setBusy(false);
    setSource(next);
    storage.set(SOURCE_KEY, next === "sleeper" ? null : next);
    setQuery("");
    setLookupError(undefined);
    // Back on Sleeper with a remembered user whose leagues weren't loaded (or the load was abandoned).
    if (next === "sleeper" && user && !leagues) lookUp(user, false);
  }

  async function openEspn(input: string) {
    const id = ++lookupId.current;
    setBusy(true);
    setLookupError(undefined);
    try {
      const league = await findEspnLeague(input);
      if (id === lookupId.current) onLeague(league.leagueId);
    } catch (e) {
      if (id !== lookupId.current) return;
      setLookupError(e instanceof EspnError ? e.message : "Couldn't reach ESPN. Check your connection and try again.");
    } finally {
      if (id === lookupId.current) setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    // A pasted ESPN link works from either tab.
    if (source === "espn" || /espn\.com/i.test(q)) return void openEspn(q);
    // Sleeper league IDs are long numeric strings; anything else is a username.
    if (/^\d{10,}$/.test(q)) return onLeague(q);
    lookUp(q, true);
  }

  function forgetUser() {
    lookupId.current++;
    setBusy(false);
    storage.set(USER_KEY, null);
    setUser(null);
    setLeagues(null);
    setLookupError(undefined);
  }

  return (
    <div className="card login" role="region" aria-label="Find your league">
      <div className="segmented source-pick" role="group" aria-label="League site">
        {SOURCES.map((s) => (
          <button
            key={s.id}
            className={[source === s.id ? "active" : "", s.soon ? "soon" : ""].join(" ").trim()}
            aria-pressed={source === s.id}
            onClick={() => pickSource(s.id)}
          >
            {s.label}
            {s.soon && <span className="soon-tag">Soon</span>}
          </button>
        ))}
      </div>
      {source === "yahoo" && !YAHOO_OPEN ? (
        <p className="muted">
          Yahoo leagues are coming soon. We're waiting on Yahoo to approve Fantasy Salt's access. In the meantime, Sleeper
          and ESPN leagues work now.
        </p>
      ) : source === "yahoo" ? (
        <YahooLogin onLeague={onLeague} />
      ) : source === "espn" ? (
        <>
          <p className="muted">
            Enter your ESPN league ID, or paste the link to your league page. The league must be public: in ESPN, a
            league manager can turn on <em>Make league viewable to public</em> in the league settings.
          </p>
          <form onSubmit={submit} className="row">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="ESPN league ID or link"
              aria-label="ESPN league ID or link"
              inputMode="url"
            />
            <button type="submit" disabled={busy}>{busy ? "Looking…" : "Go"}</button>
          </form>
          {lastEspn && (
            <ul className="pick-list">
              <li>
                <button className="ghost" disabled={busy} onClick={() => openEspn(lastEspn.leagueId)}>
                  {lastEspn.name} <span className="muted">Last opened</span>
                </button>
              </li>
            </ul>
          )}
        </>
      ) : user ? (
        <p className="muted">
          Showing leagues for <strong>{user}</strong>.{" "}
          <button className="link" onClick={forgetUser}>Use a different username</button>
        </p>
      ) : (
        <>
          <p className="muted">Enter your Sleeper username or league ID. No password needed.</p>
          <form onSubmit={submit} className="row">
            <input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Sleeper username or league ID"
              aria-label="Sleeper username or league ID"
            />
            <button type="submit" disabled={busy}>{busy ? "Looking…" : "Go"}</button>
          </form>
        </>
      )}
      {source === "sleeper" && user && busy && <p className="muted">Loading leagues…</p>}
      {/* While Yahoo is paused, its sign-in errors ("Sign in with Yahoo…") have nothing to act on. */}
      {(lookupError || (source === errorSource && error && (YAHOO_OPEN || source !== "yahoo"))) && (
        <p className="error">{lookupError || error}</p>
      )}
      {source === "sleeper" && leagues && leagues.length > 0 && (
        <ul className="pick-list">
          {leagues.map((l) => (
            <li key={l.leagueId}>
              <button className="ghost" onClick={() => onLeague(l.leagueId)}>
                {l.name} <span className="muted">{l.season}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="demo-cta">
        <span className="muted small">No league handy?</span>
        <button className="ghost" onClick={() => onLeague(DEMO_LEAGUE_ID)}>Try an example league</button>
      </div>
    </div>
  );
}
