import { config } from "./config.js";

/** True for a URL on one of the sites allowed to use this API. */
export function isAllowedReturn(url: string | null, allowed = config.allowedOrigins): url is string {
  if (!url) return false;
  try {
    return allowed.includes(new URL(url).origin);
  } catch {
    return false;
  }
}

/** CORS headers for an allowed site; none for anyone else, so their browsers can't read responses. */
export function corsHeaders(request: Request): Record<string, string> {
  const origin = request.headers.get("Origin");
  if (!origin || !config.allowedOrigins.includes(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "Authorization",
    "Access-Control-Expose-Headers": "X-Yahoo-Session",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

export function redirect(location: string, headers: Record<string, string> = {}) {
  return new Response(null, { status: 302, headers: { Location: location, "Cache-Control": "no-store", ...headers } });
}

export function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("Cookie") ?? "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

export function cookie(name: string, value: string, maxAgeSeconds: number) {
  return `${name}=${value}; Path=/api/yahoo; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=Lax`;
}
