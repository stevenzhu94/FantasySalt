import { useEffect, useState } from "react";
import type { LeagueSummary } from "../sleeper";
import { isSignedIn, signInUrl, signOut, yahooLeagues, YahooSignedOut } from "../yahoo";
import { YahooAttribution } from "./YahooAttribution";

type State =
  | { kind: "signed-out" }
  | { kind: "loading" }
  | { kind: "ready"; leagues: LeagueSummary[] }
  | { kind: "error"; message: string };

/** The Yahoo tab of "Find your league": sign in with Yahoo, then pick one of your leagues. */
export function YahooLogin({ onLeague }: { onLeague: (leagueId: string) => void }) {
  const [state, setState] = useState<State>(() => (isSignedIn() ? { kind: "loading" } : { kind: "signed-out" }));

  useEffect(() => {
    if (state.kind !== "loading") return;
    let cancelled = false;
    yahooLeagues().then(
      (leagues) => { if (!cancelled) setState({ kind: "ready", leagues }); },
      (e) => {
        if (cancelled) return;
        if (e instanceof YahooSignedOut) return setState({ kind: "signed-out" });
        // Logged and shown in full so testers can report what Yahoo sent that didn't fit.
        console.error("Loading Yahoo leagues failed", e);
        setState({ kind: "error", message: `Couldn't load your Yahoo leagues: ${e instanceof Error ? e.message : String(e)}` });
      },
    );
    return () => { cancelled = true; };
  }, [state.kind]);

  function leave() {
    signOut();
    setState({ kind: "signed-out" });
  }

  if (state.kind === "signed-out") {
    return (
      <>
        <p className="muted">
          Yahoo only shares leagues with their members, so sign in with your Yahoo account. You sign in on Yahoo's own
          page: Fantasy Salt never sees your password and can only read your fantasy leagues.
        </p>
        <a className="button" href={signInUrl()}>Sign in with Yahoo</a>
      </>
    );
  }

  if (state.kind === "loading") return <p className="muted">Loading your Yahoo leagues…</p>;

  if (state.kind === "error") {
    return (
      <>
        <p className="error">{state.message}</p>
        <button onClick={() => setState({ kind: "loading" })}>Try again</button>{" "}
        <button className="link" onClick={leave}>Sign out of Yahoo</button>
      </>
    );
  }

  return (
    <>
      <p className="muted">
        Signed in with Yahoo. <button className="link" onClick={leave}>Sign out of Yahoo</button>
      </p>
      {state.leagues.length === 0 ? (
        <p className="error">This Yahoo account isn't in any NFL leagues.</p>
      ) : (
        <ul className="pick-list">
          {state.leagues.map((l) => (
            <li key={l.leagueId}>
              <button className="ghost" onClick={() => onLeague(l.leagueId)}>
                {l.name} <span className="muted">{l.season}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="small"><YahooAttribution /></p>
    </>
  );
}
