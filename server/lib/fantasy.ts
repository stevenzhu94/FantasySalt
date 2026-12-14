import { config, SESSION_MAX_AGE_MS } from "./config.js";
import { corsHeaders } from "./http.js";
import { seal, unseal } from "./session.js";
import { fetchFantasy, isAllowedPath, refreshTokens, type Tokens } from "./yahoo.js";

/**
 * GET /api/yahoo/fantasy?path=/league/449.l.12345/teams
 * Authorization: Bearer <sealed session>
 *
 * Fetches read-only league data from Yahoo for the signed-in user. Yahoo's API doesn't allow
 * browsers to call it directly, so the site goes through here. When the access token has been
 * refreshed, the new sealed session comes back in the X-Yahoo-Session header.
 */
export async function fantasy(request: Request) {
  // Read up front so a missing SESSION_SECRET fails loudly (500) instead of looking like "signed out".
  const secret = config.sessionSecret;
  const cors = corsHeaders(request);
  // Browsers ask first (a preflight) before sending the Authorization header cross-site.
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const json = (body: unknown, status: number, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", ...cors, ...extra },
    });

  const path = new URL(request.url).searchParams.get("path") ?? "";
  if (!isAllowedPath(path)) return json({ error: "That Yahoo request isn't allowed." }, 400);

  const sealed = request.headers.get("Authorization")?.match(/^Bearer (.+)$/)?.[1];
  let tokens = sealed ? await unseal<Tokens>("session", sealed, secret, SESSION_MAX_AGE_MS) : null;
  if (!tokens) return json({ error: "signed-out" }, 401);

  let refreshed = false;
  const refresh = async () => {
    tokens = await refreshTokens(tokens!);
    refreshed = true;
  };

  try {
    if (Date.now() >= tokens.expires) await refresh();
    let res = await fetchFantasy(path, tokens.access);
    // Yahoo can retire a token early; one refresh and retry covers that.
    if (res.status === 401 && !refreshed) {
      await refresh();
      res = await fetchFantasy(path, tokens.access);
    }
    if (res.status === 401) return json({ error: "signed-out" }, 401);
    const body = await res.text();
    // Shows up in Netlify's function logs. Only the path and Yahoo's error, never tokens.
    if (!res.ok) console.error(`Yahoo answered ${res.status} for ${path}: ${body.slice(0, 500)}`);
    const extra: Record<string, string> = refreshed
      ? { "X-Yahoo-Session": await seal("session", tokens, secret) }
      : {};
    return new Response(body, {
      status: res.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", ...cors, ...extra },
    });
  } catch {
    // A failed refresh means Yahoo revoked access; the user has to sign in again.
    return json({ error: "signed-out" }, 401);
  }
}
