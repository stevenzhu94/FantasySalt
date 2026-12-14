# Fantasy Salt API (Yahoo sign-in)

Three small functions that let fantasysalt.com read Yahoo leagues. The site itself stays on
GitHub Pages. Only this folder runs on Netlify, at `https://api.fantasysalt.com`.

| Endpoint | What it does |
|---|---|
| `GET /api/yahoo/login?return=<page>` | Sends the user to Yahoo's sign-in page. |
| `GET /api/yahoo/callback` | Yahoo returns here with a one-time code. The code is exchanged for tokens using the client secret, and the tokens are sealed (AES-GCM) into a session only this server can open. The user goes back to the site with that session in the URL fragment. |
| `GET /api/yahoo/fantasy?path=…` | With `Authorization: Bearer <session>`, fetches read-only league data from Yahoo. It refreshes expired tokens and returns the new session in `X-Yahoo-Session`. |

**Security**
- The Yahoo client secret exists only in Netlify's environment variables.
- The browser holds only the sealed session, and can't read the Yahoo tokens inside it.
- Only the read-only league paths listed in `lib/yahoo.ts` are proxied.
- Sign-in only returns to sites in `ALLOWED_ORIGINS`, and only those sites can read responses.
- A random `state` value, kept in a short-lived HttpOnly cookie, protects the sign-in flow.
- Netlify rate-limits each IP address to 10 sign-ins and 150 Yahoo data requests per minute, and answers 429 beyond that. The limits are set in `functions/yahoo-login.ts` and `functions/yahoo-fantasy.ts`. The free plan allows only two such rules, so the callback has none: it rejects anything that isn't a real sign-in without calling Yahoo.

## Layout: easy to move hosts later

- `lib/`: all the logic, written as plain `Request → Response` functions. It has nothing specific to Netlify.
- `functions/`: Netlify's thin layer. Each file is three lines that attach a `lib/` handler to a path.
- `netlify.toml`: Netlify's build settings.

To move to Vercel, Cloudflare Workers or similar:
1. Replace `functions/` and `netlify.toml` with that host's equivalent.
2. Copy over the environment variables.
3. Point the `api` DNS record at the new host.

The site, the Yahoo redirect URI and users' existing sign-ins all stay the same, as long as `SESSION_SECRET` is unchanged.

## One-time setup

### 1. Create the Netlify site

1. In Netlify, go to **Add new project → Import an existing project → GitHub**, and pick `stevenzhu94/FantasySalt`.
2. Enter these settings:
   - **Branch to deploy:** `develop`, or `master` once this has reached it.
   - **Base directory:** `server`
   - **Build command** and **Publish directory:** leave them as they are. `netlify.toml` sets them.
3. Name the project something like `fantasysalt-api`.

### 2. Add environment variables

In **Project configuration → Environment variables**, add these. Mark the secret ones **Contains secret values**.

| Name | Value |
|---|---|
| `YAHOO_CLIENT_ID` | From the Yahoo app. |
| `YAHOO_CLIENT_SECRET` | From the Yahoo app. **Secret.** |
| `YAHOO_REDIRECT_URI` | `https://api.fantasysalt.com/api/yahoo/callback` |
| `SESSION_SECRET` | A random string of at least 32 characters. Generate one with `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`. **Secret.** Changing it signs everyone out. |
| `ALLOWED_ORIGINS` | `https://fantasysalt.com,http://localhost:5173` (the localhost entry allows testing from `npm run dev`). |

Then go to **Deploys → Trigger deploy** so the functions pick up the variables.

### 3. Point `api.fantasysalt.com` at Netlify

1. In **Domain management → Add a domain**, enter `api.fantasysalt.com`. When Netlify offers to set up its DNS, choose external DNS instead.
2. At Porkbun, add a **CNAME** record: host `api`, answer `fantasysalt-api.netlify.app` (your project's own `.netlify.app` address).
3. Netlify issues the HTTPS certificate automatically once the record works. This can take a few minutes.

### 4. Set up the Yahoo app

1. At developer.yahoo.com, set the **Redirect URI** to exactly `https://api.fantasysalt.com/api/yahoo/callback`.
2. Make sure the app's API permissions include **Fantasy Sports: Read**.

### 5. Check it

`https://api.fantasysalt.com` should show a one-line "Fantasy Salt API" page.

## Development

- The site calls `https://api.fantasysalt.com` unless `VITE_YAHOO_API` is set, for example in `.env.local`.
- Tests run with the rest of the repo (`npm test`).
- Type-check with `npx tsc -p server`.
- Netlify skips deploys for commits that don't touch `server/` (see `ignore` in `netlify.toml`).
