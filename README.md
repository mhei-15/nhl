# Hoki

A one-page mobile web app that lists last night's NHL games, plus KalPa's Liiga game, without scores. Games are ranked by how worth watching they are. Other tabs show the NHL and Liiga standings, the NHL scoring leaders and, for now, the World Juniors.

## Files

- `index.html`: the whole app. No build step.
- `icon.svg`, `apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`, `manifest.webmanifest`: the app icon, used in the browser tab, the header and on the home screen (iPhone and Android).
- `proxy-worker.js`: a Cloudflare Worker. KalPa's games, the Liiga standings and the scoring leaders need it. NHL games and standings only need it if the NHL API blocks the browser. **After changing this file, deploy it again** (paste it into the worker in the Cloudflare dashboard and press Deploy), or the new tabs show "HTTP 404".

## Settings

At the top of the `<script>` in `index.html`:

```js
const CONFIG = {
  favourites: ['EDM', 'COL', 'TOR', 'ANA', 'MTL'], // NHL, most favourite first
  liigaTeam: 'kalpa',                               // Liiga team shown at the top
  proxy: '',                                        // your worker URL
  worldJuniors: {
    favourite: 'FIN',                               // gets the star and the highlight, no meter
    page: '2027_World_Junior_Ice_Hockey_Championships', // Wikipedia article
    utcOffset: '-06:00',                            // the article's local times
    until: '2027-01-12'                             // last day the tab is shown
  }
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

The worker only allows these routes:

- `/v1/score/YYYY-MM-DD`: NHL scores, cached for 5 minutes.
- `/v1/standings/now`: NHL standings, cached for 5 minutes.
- `/nhl/skaters?season=20262027&sort=points`: the top 50 skaters of an NHL regular season, sorted by `points`, `goals` or `assists`, cached for 10 minutes. Add `&nat=FIN` for players of one nationality only, or `&mark=FIN` to list everyone and mark the players of that nationality.
- `/liiga/games?season=YYYY&team=kalpa`: one team's regular-season and playoff games, cached for 10 minutes. Liiga seasons are named by the year they end, so 2026–27 is `2027`.
- `/liiga/standings?season=YYYY`: the Liiga regular-season table, cached for 10 minutes.

Without the proxy, the NHL games and standings still try to load directly, the KalPa section shows a short note instead, and the Liiga and Stats tabs say they need the proxy.

Team logos come from the NHL's and Liiga's own servers. The NHL logo on the tab bar comes from the NHL's server, and the Liiga logo from Wikimedia; if one can't load, the tab shows a plain list icon instead. They're all trademarks, so fine for personal use. Check before publishing the app.

## Tabs

The floating bar at the bottom of the screen switches between:

- **Games**: the nights, as described above.
- **WJC 2027** (temporary): the 2027 World Junior Championship. See below.
- **NHL**: the standings as one league table (the default), by division, or as the wild-card race (each division's top 3, then the rest of the conference). A line marks the playoff spots.
- **Liiga**: the regular-season table, with the same columns as the NHL (W counts overtime and shootout wins, L is losses in regulation, OT is overtime and shootout losses). Lines mark the quarter-final spots (1–6) and the first playoff round (7–10).
- **Stats**: the NHL scoring leaders: the top 50 skaters of the regular season by points, goals or assists. Finnish players (by nationality) are highlighted with a flag; tick "Finnish players only" to see just the Finns.

The address follows the tab (`#wjc`, `#nhl`, `#liiga`, `#stats`), so you can bookmark one. The NHL table always opens on League; the app remembers the last choice above the Stats list and the "Finnish players only" box. The pill behind the current tab and choice slides between them, and the page slides along with it. On the WJC 2027, NHL and Stats tabs, swipe left or right to move to the next or previous choice. Pull down to reload a table; tables also reload by themselves when they're over 5 minutes old.

Heads-up: the standings and stats include last night's results, so they can give away scores you haven't watched yet.

## World Juniors (temporary)

- **Games** lists the finished games by day, the latest day first, with the same interest bars and hidden scores as the Games tab. The days are the same Finnish days too. Finland's games have a star and a highlight and come first in their day, with no meter (like KalPa's). The games to come are at the end, with Finnish start times.
- **Groups** shows the two group tables, worked out from the results.
- The games come from the tournament's Wikipedia article, read straight from the browser, so this tab doesn't need the proxy. Volunteers fill in the results, so a new one can take a while to show up, and a big change to the article's layout could break the tab. If Wikipedia can't be reached, the last games that loaded are shown with a "Couldn't update" note.
- Heads-up: the group tables and the names of the teams in upcoming knockout games give away results.
- The tab hides itself after `worldJuniors.until`. To use it for another year, change `page`, `utcOffset` and `until`, and add any new countries to `COUNTRIES`.
