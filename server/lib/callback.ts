import { config, LOGIN_COOKIE, LOGIN_MAX_AGE_MS } from "./config.js";
import { cookie, readCookie, redirect } from "./http.js";
import { seal, unseal } from "./session.js";
import { exchangeCode } from "./yahoo.js";

/**
 * Step 2 of signing in: Yahoo sends the user here with a one-time code.
 * The code is swapped for tokens using the client secret, the tokens are sealed into a session
 * only this server can open, and the user goes back to the site with that session in the URL
 * fragment (fragments are never sent to servers, and the site removes it right away).
 */
export async function callback(request: Request) {
  const params = new URL(request.url).searchParams;
  const sealed = readCookie(request, LOGIN_COOKIE);
  const login = sealed
    ? await unseal<{ state: string; returnTo: string }>("login", sealed, config.sessionSecret, LOGIN_MAX_AGE_MS)
    : null;
  const clear = { "Set-Cookie": cookie(LOGIN_COOKIE, "", 0) };

  // Without a matching state this isn't a sign-in we started (or it took too long).
  if (!login || params.get("state") !== login.state) {
    return new Response("This sign-in link has expired. Go back to Fantasy Salt and try again.", { status: 400, headers: clear });
  }

  const code = params.get("code");
  if (!code) return redirect(`${login.returnTo}#yahoo-error=${params.get("error") === "access_denied" ? "denied" : "failed"}`, clear);

  try {
    const tokens = await exchangeCode(code);
    const session = await seal("session", tokens, config.sessionSecret);
    return redirect(`${login.returnTo}#yahoo-session=${session}`, clear);
  } catch {
    return redirect(`${login.returnTo}#yahoo-error=failed`, clear);
  }
}
