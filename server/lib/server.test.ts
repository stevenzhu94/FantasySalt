import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { seal, unseal } from "./session.js";
import { isAllowedReturn } from "./http.js";
import { isAllowedPath, type Tokens } from "./yahoo.js";
import { fantasy } from "./fantasy.js";
import { login } from "./login.js";
import { callback } from "./callback.js";
import { config as loginFunction } from "../functions/yahoo-login.js";
import { config as fantasyFunction } from "../functions/yahoo-fantasy.js";
import { config as callbackFunction } from "../functions/yahoo-callback.js";

const SECRET = "test-secret-that-is-at-least-32-characters-long";
const HOUR = 60 * 60 * 1000;

describe("sealed tokens", () => {
  test("round trip", async () => {
    const t = await seal("session", { access: "a", refresh: "r", expires: 1 }, SECRET);
    expect(await unseal("session", t, SECRET, HOUR)).toMatchObject({ access: "a", refresh: "r", expires: 1 });
  });

  test("rejects the wrong secret, the wrong kind, tampering and old tokens", async () => {
    const t = await seal("session", { access: "a" }, SECRET);
    expect(await unseal("session", t, SECRET.replace("t", "x"), HOUR)).toBeNull();
    expect(await unseal("login", t, SECRET, HOUR)).toBeNull();
    expect(await unseal("session", t.slice(0, -2) + (t.endsWith("A") ? "BB" : "AA"), SECRET, HOUR)).toBeNull();
    expect(await unseal("session", "garbage", SECRET, HOUR)).toBeNull();
    expect(await unseal("session", t, SECRET, -1)).toBeNull();
  });

  test("refuses a short secret", async () => {
    await expect(seal("session", {}, "short")).rejects.toThrow(/32 characters/);
  });
});

test("only read-only league paths are proxied", () => {
  expect(isAllowedPath("/users;use_login=1/games;game_codes=nfl/leagues")).toBe(true);
  expect(isAllowedPath("/league/449.l.12345")).toBe(true);
  expect(isAllowedPath("/league/449.l.12345/teams")).toBe(true);
  expect(isAllowedPath("/league/449.l.12345/settings")).toBe(true);
  expect(isAllowedPath("/league/449.l.12345/scoreboard;week=7")).toBe(true);
  expect(isAllowedPath("/league/449.l.12345/transactions")).toBe(false);
  expect(isAllowedPath("/users;use_login=1/profile")).toBe(false);
  expect(isAllowedPath("/league/449.l.12345/teams?x=1")).toBe(false);
  expect(isAllowedPath("/league/449.l.12345/../../users")).toBe(false);
  expect(isAllowedPath("")).toBe(false);
});

test("sign-in only returns to allowed sites", () => {
  const allowed = ["https://fantasysalt.com", "http://localhost:5173"];
  expect(isAllowedReturn("https://fantasysalt.com/", allowed)).toBe(true);
  expect(isAllowedReturn("http://localhost:5173/", allowed)).toBe(true);
  expect(isAllowedReturn("https://fantasysalt.com.evil.example/", allowed)).toBe(false);
  expect(isAllowedReturn("https://evil.example/?https://fantasysalt.com", allowed)).toBe(false);
  expect(isAllowedReturn("javascript:alert(1)", allowed)).toBe(false);
  expect(isAllowedReturn(null, allowed)).toBe(false);
});

describe("handlers", () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    process.env.YAHOO_CLIENT_ID = "client-id";
    process.env.YAHOO_CLIENT_SECRET = "client-secret";
    process.env.YAHOO_REDIRECT_URI = "https://api.fantasysalt.com/api/yahoo/callback";
    process.env.SESSION_SECRET = SECRET;
    process.env.ALLOWED_ORIGINS = "https://fantasysalt.com";
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const proxy = (session: string | null, path = "/league/449.l.1/teams", origin = "https://fantasysalt.com") =>
    fantasy(
      new Request(`https://api.fantasysalt.com/api/yahoo/fantasy?path=${encodeURIComponent(path)}`, {
        headers: { Origin: origin, ...(session ? { Authorization: `Bearer ${session}` } : {}) },
      }),
    );
  const session = (t: Partial<Tokens>) => seal("session", { access: "A1", refresh: "R1", expires: Date.now() + HOUR, ...t }, SECRET);
  const yahooOk = () => new Response(JSON.stringify({ fantasy_content: { ok: true } }), { status: 200 });
  const tokenOk = () => new Response(JSON.stringify({ access_token: "A2", refresh_token: "R2", expires_in: 3600 }), { status: 200 });

  test("proxies with the user's access token and allows only our site to read it", async () => {
    fetchMock.mockResolvedValueOnce(yahooOk());
    const res = await proxy(await session({}));
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://fantasysalt.com");
    expect(res.headers.get("X-Yahoo-Session")).toBeNull();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://fantasysports.yahooapis.com/fantasy/v2/league/449.l.1/teams?format=json");
    expect(init.headers.Authorization).toBe("Bearer A1");

    fetchMock.mockResolvedValueOnce(yahooOk());
    const other = await proxy(await session({}), undefined, "https://evil.example");
    expect(other.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  test("no session or a bad path never reaches Yahoo", async () => {
    expect((await proxy(null)).status).toBe(401);
    expect((await proxy("forged")).status).toBe(401);
    expect((await proxy(await session({}), "/users;use_login=1/profile")).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test("an expired access token is refreshed and the new session returned", async () => {
    fetchMock.mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(yahooOk());
    const res = await proxy(await session({ expires: Date.now() - 1 }));
    expect(res.status).toBe(200);
    const [tokenUrl, tokenInit] = fetchMock.mock.calls[0];
    expect(tokenUrl).toBe("https://api.login.yahoo.com/oauth2/get_token");
    expect(tokenInit.headers.Authorization).toBe(`Basic ${btoa("client-id:client-secret")}`);
    expect(String(tokenInit.body)).toContain("grant_type=refresh_token");
    expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer A2");
    const renewed = res.headers.get("X-Yahoo-Session")!;
    expect(await unseal("session", renewed, SECRET, HOUR)).toMatchObject({ access: "A2", refresh: "R2" });
  });

  test("Yahoo rejecting the token triggers one refresh and retry; a failed refresh signs out", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 })).mockResolvedValueOnce(tokenOk()).mockResolvedValueOnce(yahooOk());
    expect((await proxy(await session({}))).status).toBe(200);

    fetchMock.mockReset();
    fetchMock.mockResolvedValueOnce(new Response("", { status: 401 })).mockResolvedValueOnce(new Response("", { status: 400 }));
    expect((await proxy(await session({}))).status).toBe(401);
  });

  test("full sign-in: login sets state, callback checks it and returns a session", async () => {
    const start = await login(new Request(`https://api.fantasysalt.com/api/yahoo/login?return=${encodeURIComponent("https://fantasysalt.com/")}`));
    expect(start.status).toBe(302);
    const auth = new URL(start.headers.get("Location")!);
    expect(auth.origin + auth.pathname).toBe("https://api.login.yahoo.com/oauth2/request_auth");
    expect(auth.searchParams.get("client_id")).toBe("client-id");
    expect(auth.searchParams.get("scope")).toBe("fspt-r");
    const state = auth.searchParams.get("state")!;
    const stateCookie = start.headers.get("Set-Cookie")!.split(";")[0];
    expect(start.headers.get("Set-Cookie")).toMatch(/HttpOnly; Secure; SameSite=Lax/);

    // A different state (someone else's sign-in link) is refused.
    const forged = await callback(new Request(`https://api.fantasysalt.com/api/yahoo/callback?code=c&state=other`, { headers: { Cookie: stateCookie } }));
    expect(forged.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(tokenOk());
    const done = await callback(new Request(`https://api.fantasysalt.com/api/yahoo/callback?code=c&state=${state}`, { headers: { Cookie: stateCookie } }));
    expect(done.status).toBe(302);
    const back = done.headers.get("Location")!;
    expect(back).toMatch(/^https:\/\/fantasysalt\.com\/#yahoo-session=/);
    const sealed = back.split("#yahoo-session=")[1];
    expect(await unseal("session", sealed, SECRET, HOUR)).toMatchObject({ access: "A2", refresh: "R2" });
    expect(String(fetchMock.mock.calls[0][1].body)).toContain("grant_type=authorization_code");
  });

  test("answers the browser's preflight for our site only", async () => {
    const pre = (origin: string) =>
      fantasy(new Request("https://api.fantasysalt.com/api/yahoo/fantasy", { method: "OPTIONS", headers: { Origin: origin } }));
    const ok = await pre("https://fantasysalt.com");
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Headers")).toBe("Authorization");
    expect((await pre("https://evil.example")).headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  test("a missing SESSION_SECRET is an error, not a silent sign-out", async () => {
    delete process.env.SESSION_SECRET;
    await expect(proxy("anything")).rejects.toThrow(/SESSION_SECRET/);
  });

  test("login refuses to send users back to other sites", async () => {
    const res = await login(new Request(`https://api.fantasysalt.com/api/yahoo/login?return=${encodeURIComponent("https://evil.example/")}`));
    expect(res.status).toBe(400);
  });
});

test("Netlify routes, and per-IP rate limits on sign-in and the Yahoo proxy", () => {
  expect(loginFunction.path).toBe("/api/yahoo/login");
  expect(callbackFunction.path).toBe("/api/yahoo/callback");
  expect(fantasyFunction.path).toBe("/api/yahoo/fantasy");
  expect(loginFunction.rateLimit).toEqual({ windowLimit: 10, windowSize: 60, aggregateBy: ["ip", "domain"] });
  // A league load is ~20 requests; the limit must leave room for several.
  expect(fantasyFunction.rateLimit.windowLimit).toBeGreaterThanOrEqual(100);
  expect(fantasyFunction.rateLimit.windowSize).toBeLessThanOrEqual(180);
});
