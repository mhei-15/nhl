# NHL Last Night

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

## How the interest rating works (0–100)

| Part | Points |
|---|---|
| Favourite team playing | NHL: #1 40, #2 34, #3 28, #4 22, #5 16 (both teams added together). KalPa: 40 |
| Total goals | 6 per goal above 5, max 30 (10 goals = 30) |
| Goal margin | 6 per goal above a 2-goal margin, max 30 (6-goal margin = 24) |

A shootout winner's extra goal isn't counted as a goal. To tune the rating, change `FAV_POINTS`, `LIIGA_FAV_POINTS` and the numbers in `rateScore()` in `index.html`.

The meter shows 10 bars, one per 10 points. It's orange at 70+, amber at 40–69, and grey below 40.

The list order is: KalPa's game, your NHL teams' games, then the rest of the NHL.

## Using it

- Swipe right or tap ‹ for earlier nights. Swipe left or tap › to go forward.
- "Show scores" reveals all scores. It always starts hidden.
- The date is in the address (`#2026-12-08`), so you can bookmark a night.
- "Last night" means yesterday in North American Eastern time. On a Helsinki morning, that's the night whose games just ended.
- A night's KalPa game is the one played that evening in Finland. For example, "Tue, Dec 8" shows KalPa's Tuesday evening game and the NHL games from Tuesday night.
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
