import { config, LOGIN_COOKIE, LOGIN_MAX_AGE_MS } from "./config.js";
import { cookie, isAllowedReturn } from "./http.js";
import { b64url, seal } from "./session.js";
import { AUTH_URL } from "./yahoo.js";

/**
 * Step 1 of signing in: GET /api/yahoo/login?return=<page URL>
 * Sends the user to Yahoo's own sign-in page. A random `state` value, sealed into a short-lived
 * cookie, proves later that the callback belongs to a sign-in started here.
 */
export async function login(request: Request) {
  const returnTo = new URL(request.url).searchParams.get("return");
  if (!isAllowedReturn(returnTo)) return new Response("Unknown return address", { status: 400 });

  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const sealed = await seal("login", { state, returnTo }, config.sessionSecret);

  const auth = new URL(AUTH_URL);
  auth.searchParams.set("client_id", config.clientId);
  auth.searchParams.set("redirect_uri", config.redirectUri);
  auth.searchParams.set("response_type", "code");
  // Ask for Fantasy Sports read access explicitly. Without a scope, Yahoo grants the app's
  // default permissions, which may not include fantasy data (the API then answers 403).
  auth.searchParams.set("scope", "fspt-r");
  auth.searchParams.set("state", state);

  return new Response(null, {
    status: 302,
    headers: {
      Location: auth.toString(),
      "Set-Cookie": cookie(LOGIN_COOKIE, sealed, LOGIN_MAX_AGE_MS / 1000),
      "Cache-Control": "no-store",
    },
  });
}
