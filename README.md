# 🧂 Fantasy Salt

Goofy "what if" stats for your Sleeper, ESPN or Yahoo fantasy football league. Managers enter their Sleeper username or league ID, an ESPN league ID or link, or sign in with Yahoo, then pick their team and see how they stack up:

- **Overview:** your Salt Score (0–100, how far your record falls short of what your scores earned), actual vs. all-play record, luck, favorite victim/kryptonite, dream/nightmare schedule.
- **What If:** Schedule Swap (your record with another team's schedule) and Salt Shakeup (your record if you played team X every single week).
- **Robbed:** how many of the league's schedules would have put you in the playoffs. In leagues with divisions, division winners take the top seeds (a switch turns that off).
- **Awards:** season superlatives for the whole league, like Most Robbed, Lucky Charm, Paper Tiger, Heartbreaker and Bagel Merchant. Once the season is over, a Season wrap-up section adds the champion (with their Salt Score) and the most trades, waiver pickups and FAAB spent.
- **Ranks:** how often you (or your opponent) finished 1st…Nth in weekly scoring, a rank breakdown, and division strength for leagues with divisions.

Every view can be limited to "through week N", and past seasons are reachable from the season dropdown.

It's a static site that talks directly to the free, public [Sleeper API](https://docs.sleeper.com/) and ESPN's unofficial fantasy API, so there's no backend and no passwords. ESPN leagues must be set to "viewable to public" (ESPN sets this per season, so older seasons that are still private are left out of the season picker). "Logging in" just remembers your league and team in the browser.

Yahoo is the exception: its API only works for a signed-in league member and can't be called from a browser, so Yahoo requests go through a small Netlify function (at api.fantasysalt.com) in [`server/`](server/README.md). Users sign in on Yahoo's own page; the site never sees their password, and the function only allows read-only league requests. Yahoo leagues show no bench points and skip the Bench Warmer, Oracle and Bagel Merchant awards (that would take one request per team per week).

## Development

```sh
npm install
npm run dev      # local dev server
npm test         # unit tests for the stat calculations
npm run build    # static build in dist/, deployable to GitHub Pages, Netlify, etc.
```

Use **Try an example league** on the start screen to try it without a league of your own.

## Services

Everything Fantasy Salt depends on to run, and where it's configured. All of it is on free tiers except the domain.

| Service | What it does | Where it's configured |
|---|---|---|
| **GitHub** (`stevenzhu94/FantasySalt`) | Source code, CI (`.github/workflows/ci.yml` on PRs and `develop`), and hosting the site on **GitHub Pages** (`.github/workflows/deploy.yml` on `master`) | Repo **Settings → Pages** (custom domain `fantasysalt.com`, HTTPS enforced) |
| **Netlify** (project `fantasysalt-api`) | Hosts the Yahoo sign-in API at <https://api.fantasysalt.com> from [`server/`](server/README.md). Deploys from `master` with base directory `server`, and skips commits that don't touch `server/` | Netlify project settings: environment variables (Yahoo client ID and secret, redirect URI, session secret, allowed origins). Visibility is private for deploy previews only, so production stays public. |
| **Porkbun** | Registrar and DNS for `fantasysalt.com`, plus email forwarding. The domain renews yearly, so watch Porkbun's renewal notices. | Porkbun DNS records (below) |
| **Yahoo Developer Network** | The OAuth app that lets users sign in with Yahoo and read their leagues (Fantasy Sports: Read) | developer.yahoo.com → My Apps. The redirect URI is `https://api.fantasysalt.com/api/yahoo/callback`. |
| **Sleeper API** | League data for Sleeper leagues. Free, public, no key. | Nothing to configure |
| **ESPN fantasy API** | League data for public ESPN leagues. Unofficial, no key. | Nothing to configure |

Secrets (the Yahoo client secret and `SESSION_SECRET`) live only in Netlify's environment variables, never in the repo.

### DNS records (Porkbun)

| Type | Host | Points to | For |
|---|---|---|---|
| A | `fantasysalt.com` | `185.199.108.153`, `.109.153`, `.110.153`, `.111.153` | GitHub Pages |
| AAAA | `fantasysalt.com` | `2606:50c0:8000::153` through `2606:50c0:8003::153` | GitHub Pages |
| CNAME | `www` | `stevenzhu94.github.io` | GitHub Pages (redirects to the bare domain) |
| CNAME | `api` | `fantasysalt-api.netlify.app` | Netlify (Yahoo API) |
| TXT | `subdomain-owner-verification` | value from Netlify | Netlify's proof that we own the domain. Keep it. |
| MX | `fantasysalt.com` | `fwd1.porkbun.com` (10), `fwd2.porkbun.com` (20) | Porkbun email forwarding |
| TXT (SPF) | `fantasysalt.com` | `v=spf1 include:_spf.porkbun.com ~all` | Porkbun email forwarding |

## Deployment

Every push to `master` runs the tests, builds the site, and publishes it to GitHub Pages at <https://fantasysalt.com> via `.github/workflows/deploy.yml`. (One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.)

The custom domain is set in **Settings → Pages → Custom domain**, not with a `CNAME` file, because Actions deploys ignore that file. The DNS records it relies on are listed under [Services](#services).

The Yahoo API in `server/` deploys separately: Netlify builds it from `master` on its own whenever `server/` changes. Setup and environment variables are in [`server/README.md`](server/README.md).

`public/robots.txt` turns away AI-training scrapers and SEO crawlers while letting search engines in.
