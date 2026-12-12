# Hoki

A one-page mobile web app that lists last night's NHL games, plus KalPa's Liiga game, without scores. Games are ranked by how worth watching they are.

## Files

- `index.html`: the whole app. No build step.
- `icon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `manifest.webmanifest`: the app icon, used in the browser tab, the header and on the home screen (iPhone and Android).
- `proxy-worker.js`: a Cloudflare Worker. KalPa's games need it. NHL games only need it if the NHL API blocks the browser.

## Settings

At the top of the `<script>` in `index.html`:

```js
const CONFIG = {
  favourites: ['EDM', 'COL', 'TOR', 'ANA', 'MTL'], // NHL, most favourite first
  liigaTeam: 'kalpa',                               // Liiga team shown at the top
  proxy: ''                                         // your worker URL
};
```

## How the interest rating works (0–10 bars)

The rating is tuned to these examples (no favourite playing):

| Score | 2–1 | 4–1 | 3–0 | 5–4 | 6–0 | 7–6 | 9–2 | 10–3 |
|---|---|---|---|---|---|---|---|---|
| Bars | 1 | 2 | 2 | 3 | 6 | 7 | 8 | 9 |

How it's worked out:

- **Goals part:** 6 × ((total goals − 3) ÷ 10)². It grows faster the more goals there are.
- **Margin part:** 4.5 × ((margin − 1) ÷ 5)^1.6. It grows faster for bigger blowouts.
- **Combined:** 1 + the bigger part + 30% of the smaller part.
- **Favourites:** +2 bars when at least one of your favourite NHL teams plays (once per game). The total is capped at 10.

A shootout winner's extra goal isn't counted as a goal. To tune the rating, change `rateScore()` and `FAV_BONUS` in `index.html`.

The meter is orange at 7+ bars, amber at 4–6, and grey at 3 or fewer.

The list order is: KalPa's game (always first, with no meter), then your NHL teams' games in the order of `favourites` (Oilers first) whatever their rating, then the rest of the NHL by rating. When two favourites play each other, the higher-ranked one decides the spot.

## Using it

- Swipe right or tap ‹ for earlier nights. Swipe left or tap › to go forward. The list follows your finger and slides to the new night; let go early and it springs back.
- The latest night (the one the app opens on) has a "Today" tag next to the date. On other nights, a "Go to today" button at the top jumps back to it.
- The "Show scores" button floats at the bottom of the screen, within easy reach of your thumb. It reveals all scores and always starts hidden.
- The date is in the address (`#2026-12-12`, a Finnish day), so you can bookmark a day.
- Each page is a day in Finland: the games you'd watch that day. "Sat, Dec 12" shows the NHL games from Friday night North American time (they end on Saturday morning in Finland) and KalPa's Saturday evening game. The page after today holds tonight's NHL games while they're being played.
- The app keeps itself up to date: whenever it's back on screen, and once a minute while it is, it moves to the new day after midnight and reloads the page if some of its games weren't finished. Pull down at the top of the page to reload it yourself.
- Finished NHL nights are saved on the phone, so going back to them is instant.

## Hosting on GitHub Pages

1. Put `index.html` in a repo (as `index.html` at the root or in `/docs`).
2. Settings → Pages → deploy from that branch and folder.
3. On your phone, open the page and use "Add to Home Screen".

## Setting up the proxy

Liiga's API only returns a whole season at once (up to ~4 MB) and doesn't allow browser requests from other sites. The worker fetches the season, keeps only KalPa's games and returns a small list. It does the same pass-through for NHL scores in case the NHL API blocks the browser.

1. Create a free Cloudflare account → Workers & Pages → Create → Worker.
2. Replace the starter code with `proxy-worker.js` and deploy.
3. Copy the worker URL (like `https://nhl-proxy.yourname.workers.dev`) into `CONFIG.proxy`.

The worker only allows these two routes:

- `/v1/score/YYYY-MM-DD`: NHL scores, cached for 5 minutes.
- `/liiga/games?season=YYYY&team=kalpa`: one team's regular-season and playoff games, cached for 10 minutes. Liiga seasons are named by the year they end, so 2026–27 is `2027`.

Without the proxy, the NHL games still try to load directly, and the KalPa section shows a short note instead.

Team logos come from the NHL's and Liiga's own servers. They're trademarks, so fine for personal use. Check before publishing the app.
