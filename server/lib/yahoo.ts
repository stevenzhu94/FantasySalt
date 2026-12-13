import { config } from "./config.js";

export const AUTH_URL = "https://api.login.yahoo.com/oauth2/request_auth";
const TOKEN_URL = "https://api.login.yahoo.com/oauth2/get_token";
const API_URL = "https://fantasysports.yahooapis.com/fantasy/v2";

/** What a sealed session holds: Yahoo's access token, refresh token, and when the access token expires. */
export interface Tokens {
  access: string;
  refresh: string;
  expires: number;
}

async function tokenRequest(params: Record<string, string>, previousRefresh?: string): Promise<Tokens> {
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ ...params, redirect_uri: config.redirectUri }),
  });
  if (!res.ok) throw new Error(`Yahoo token request failed (${res.status})`);
  const t = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  return {
    access: t.access_token,
    refresh: t.refresh_token ?? previousRefresh ?? "",
    // Treat it as expired a minute early so it never runs out mid-request.
    expires: Date.now() + (t.expires_in - 60) * 1000,
  };
}

export const exchangeCode = (code: string) => tokenRequest({ grant_type: "authorization_code", code });
export const refreshTokens = (t: Tokens) => tokenRequest({ grant_type: "refresh_token", refresh_token: t.refresh }, t.refresh);

const LEAGUE = String.raw`\d+\.l\.\d+`;
/**
 * The only Yahoo API paths this proxy will fetch: read-only league data. Anything else is
 * refused, so a stolen session can't be used for other parts of the user's Yahoo account.
 */
const ALLOWED_PATHS = [
  /^\/users;use_login=1\/games;game_codes=nfl\/leagues$/,
  new RegExp(`^/league/${LEAGUE}$`),
  new RegExp(`^/league/${LEAGUE}/(settings|teams|standings)$`),
  new RegExp(`^/league/${LEAGUE}/scoreboard;week=\\d{1,2}$`),
];

export const isAllowedPath = (path: string) => ALLOWED_PATHS.some((re) => re.test(path));

export function fetchFantasy(path: string, access: string) {
  return fetch(`${API_URL}${path}?format=json`, { headers: { Authorization: `Bearer ${access}` } });
}
