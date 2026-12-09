# NHL Last Night

A one-page mobile web app that lists last night's NHL games without scores, ranked by how worth watching they are.

## Files

- `index.html`: the whole app. No build step.
- `proxy-worker.js`: optional Cloudflare Worker, only needed if the NHL API blocks the browser (see below).

## Settings

At the top of the `<script>` in `index.html`:

```js
const CONFIG = {
  favourites: ['EDM', 'COL', 'TOR', 'ANA', 'MTL'], // most favourite first
  proxy: ''                                         // proxy URL, if you need one
};
```

## How the interest rating works (0–100)

| Part | Points |
|---|---|
| Favourite team playing | #1 40, #2 34, #3 28, #4 22, #5 16 (both teams added together) |
| Total goals | 6 per goal above 5, max 30 (10 goals = 30) |
| Goal margin | 6 per goal above a 2-goal margin, max 30 (6-goal margin = 24) |

A shootout winner's extra goal isn't counted as a goal. To tune the rating, change `FAV_POINTS` and the numbers in `rateGame()` in `index.html`.

The meter shows 10 bars, one per 10 points. It's orange at 70+, amber at 40–69, and grey below 40. Games involving your teams are listed first, under "Your teams".

## Using it

- Swipe right or tap ‹ for earlier nights. Swipe left or tap › to go forward.
- "Show scores" reveals all scores. It always starts hidden.
- The date is in the address (`#2026-12-08`), so you can bookmark a night.
- "Last night" means yesterday in North American Eastern time. On a Helsinki morning, that's the night whose games just ended.
- Finished nights are saved on the phone, so going back to them is instant.

## Hosting on GitHub Pages

1. Put `index.html` in a repo (as `index.html` at the root or in `/docs`).
2. Settings → Pages → deploy from that branch and folder.
3. On your phone, open the page and use "Add to Home Screen".

## If you see "Couldn't load the games"

The NHL API is unofficial and may not allow browser requests from other websites (CORS). If the page loads but games never appear, deploy the proxy:

1. Create a free Cloudflare account → Workers & Pages → Create → Worker.
2. Replace the starter code with `proxy-worker.js` and deploy.
3. Copy the worker URL (like `https://nhl-proxy.yourname.workers.dev`) into `CONFIG.proxy`.

The proxy only forwards the score endpoint and caches each response for 5 minutes.

Team logos come from the NHL's own servers (`assets.nhle.com`). They're NHL trademarks, so fine for personal use. Check before publishing the app.
