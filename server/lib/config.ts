// All settings come from Vercel environment variables (Project → Settings → Environment Variables).
// Nothing secret is ever sent to the browser.

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing environment variable ${name}`);
  return value;
}

export const config = {
  get clientId() { return required("YAHOO_CLIENT_ID"); },
  get clientSecret() { return required("YAHOO_CLIENT_SECRET"); },
  /** Must match a Redirect URI registered on the Yahoo app exactly. */
  get redirectUri() { return required("YAHOO_REDIRECT_URI"); },
  /** Long random string used to encrypt sessions. Changing it signs everyone out. */
  get sessionSecret() { return required("SESSION_SECRET"); },
  /** Sites allowed to use this API, comma-separated, e.g. "https://fantasysalt.com,http://localhost:5173". */
  get allowedOrigins() {
    return (process.env.ALLOWED_ORIGINS ?? "https://fantasysalt.com").split(",").map((o) => o.trim()).filter(Boolean);
  },
};

/** Short-lived cookie that ties Yahoo's callback to the sign-in this server started. */
export const LOGIN_COOKIE = "fs_yahoo_login";

/** How long a sign-in lasts before the user has to sign in with Yahoo again. */
export const SESSION_MAX_AGE_MS = 60 * 24 * 60 * 60 * 1000;
/** How long the user has to finish signing in on Yahoo's page. */
export const LOGIN_MAX_AGE_MS = 10 * 60 * 1000;
