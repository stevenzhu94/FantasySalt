import { useEffect, useRef, useState, type FormEvent } from "react";
import { leaguesForUser, type LeagueSummary } from "../sleeper";
import { DEMO_LEAGUE_ID } from "../demo";
import { storage } from "../storage";

const USER_KEY = "fantasysalt:user";

export function Login({ onLeague, error }: { onLeague: (leagueId: string) => void; error?: string }) {
  // The last username looked up on this device, so "Change league" goes straight to that user's leagues.
  const [user, setUser] = useState<string | null>(() => storage.get(USER_KEY));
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
    if (user) lookUp(user, false);
    // Only on mount: later lookups are started by the form.
  }, []);

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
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
    <div className="card login">
      <h2>Find your league</h2>
      {user ? (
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
      {user && busy && <p className="muted">Loading leagues…</p>}
      {(lookupError || error) && <p className="error">{lookupError || error}</p>}
      {leagues && leagues.length > 0 && (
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
      <p className="muted small">
        No league handy? <button className="link" onClick={() => onLeague(DEMO_LEAGUE_ID)}>Try the demo league</button>
      </p>
    </div>
  );
}
