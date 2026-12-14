# 🧂 Fantasy Salt

Goofy "what if" stats for your Sleeper, ESPN or Yahoo fantasy football league. Managers enter their Sleeper username or league ID, an ESPN league ID or link, or sign in with Yahoo, then pick their team and see how they stack up:

- **My Team:** actual vs. all-play record, luck, favorite victim/kryptonite, dream/nightmare schedule.
- **Salt Shakeup:** your record if you played team X every single week.
- **Schedule Swap:** your record if you'd had another team's schedule.
- **Weekly Rank / Opponent Rank:** how often you (or your opponent) finished 1st…Nth in weekly scoring.
- **Rank Breakdown:** average ranks, weeks in the top/bottom 3, and results against them.

Every view can be limited to "through week N", and past seasons are reachable from the season dropdown.

It's a static site that talks directly to the free, public [Sleeper API](https://docs.sleeper.com/) and ESPN's unofficial fantasy API, so there's no backend and no passwords. ESPN leagues must be set to "viewable to public" (ESPN sets this per season, so older seasons that are still private are left out of the season picker). "Logging in" just remembers your league and team in the browser.

Yahoo is the exception: its API only works for a signed-in league member and can't be called from a browser, so Yahoo requests go through a small Netlify function (at api.fantasysalt.com) in [`server/`](server/README.md). Users sign in on Yahoo's own page; the site never sees their password, and the function only allows read-only league requests. Yahoo leagues show no bench points (that would take one request per team per week).

## Development

```sh
npm install
npm run dev      # local dev server
npm test         # unit tests for the stat calculations
npm run build    # static build in dist/, deployable to GitHub Pages, Netlify, etc.
```

Use the **demo league** link on the start screen to try it without a Sleeper league.

## Deployment

Every push to `master` runs the tests, builds the site, and publishes it to GitHub Pages at <https://fantasysalt.com> via `.github/workflows/deploy.yml`. (One-time setup: in the repo's **Settings → Pages**, set **Source** to **GitHub Actions**.)

The custom domain is set in **Settings → Pages → Custom domain**, not with a `CNAME` file, because Actions deploys ignore that file. DNS (at Porkbun) has four A records on the bare domain pointing to GitHub Pages (`185.199.108.153` through `185.199.111.153`), the matching AAAA records, and a `www` CNAME to `stevenzhu94.github.io`. HTTPS is enforced.

`public/robots.txt` turns away AI-training scrapers and SEO crawlers while letting search engines in.
