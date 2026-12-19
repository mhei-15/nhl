// Cloudflare Worker for Hoki. Adds the CORS header browsers need and allows only
// these routes, so it can't be used as a general-purpose proxy:
//
//   /v1/score/YYYY-MM-DD           -> NHL scores for one night (passed through)
//   /v1/standings/now              -> NHL standings (passed through)
//   /nhl/skaters?season=20262027&sort=points[&nat=FIN][&mark=FIN]
//                                  -> the top 50 NHL skaters of a regular season,
//                                     sorted by points, goals or assists, trimmed
//                                     to a few fields. With nat, only players of
//                                     that nationality (each one then has nat set).
//                                     With mark, everyone is listed and the players
//                                     of that nationality have nat set.
//   /liiga/games?season=YYYY&team=kalpa
//                                  -> one team's Liiga games for a season (regular
//                                     season + playoffs), trimmed to a few fields.
//                                     Liiga only serves whole seasons (up to ~4 MB),
//                                     so the filtering happens here, not on the phone.
//   /liiga/standings?season=YYYY   -> the Liiga regular-season table, trimmed.

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders() });

    const url = new URL(request.url);

    const nhl = url.pathname.match(/^\/v1\/score\/(\d{4}-\d{2}-\d{2})$/);
    if (nhl) {
      const upstream = await fetch(`https://api-web.nhle.com/v1/score/${nhl[1]}`, {
        cf: { cacheTtl: 300, cacheEverything: true },
      });
      return new Response(upstream.body, { status: upstream.status, headers: jsonHeaders(300) });
    }

    if (url.pathname === '/v1/standings/now') {
      const upstream = await fetch('https://api-web.nhle.com/v1/standings/now', {
        cf: { cacheTtl: 300, cacheEverything: true },
      });
      return new Response(upstream.body, { status: upstream.status, headers: jsonHeaders(300) });
    }

    if (url.pathname === '/nhl/skaters') {
      const season = url.searchParams.get('season') || '';
      const sort = url.searchParams.get('sort') || 'points';
      const nat = url.searchParams.get('nat') || '';
      const mark = nat ? '' : url.searchParams.get('mark') || '';
      const isNat = (v) => !v || /^[A-Z]{3}$/.test(v);
      if (!/^\d{8}$/.test(season) || !SKATER_SORTS[sort] || !isNat(nat) || !isNat(mark)) {
        return new Response('Bad request', { status: 400, headers: corsHeaders() });
      }
      // The marked nationality's own top 50, sorted the same way, holds every one of
      // them in the overall top 50. If it fails, the list just goes out unmarked.
      const [res, marked] = await Promise.all([
        fetchSkaters(season, sort, nat),
        mark ? fetchSkaters(season, sort, mark).catch(() => null) : null,
      ]);
      if (!res.ok) return upstreamError('NHL stats', res);
      const data = await res.json();
      const markedIds = new Set();
      if (marked && marked.ok) {
        const m = await marked.json().catch(() => ({}));
        (m.data || []).forEach((p) => markedIds.add(p.playerId));
      }
      const players = (data.data || []).map((p) => ({
        id: p.playerId, name: p.skaterFullName, team: p.teamAbbrevs, pos: p.positionCode,
        gp: p.gamesPlayed, g: p.goals, a: p.assists, p: p.points,
        ...(nat ? { nat } : markedIds.has(p.playerId) ? { nat: mark } : {}),
      }));
      return new Response(JSON.stringify(players), { headers: jsonHeaders(600) });
    }

    if (url.pathname === '/liiga/standings') {
      const season = url.searchParams.get('season') || '';
      if (!/^\d{4}$/.test(season)) {
        return new Response('Bad request', { status: 400, headers: corsHeaders() });
      }
      const res = await fetch(`https://liiga.fi/api/v2/standings/?season=${season}`, {
        cf: { cacheTtl: 600, cacheEverything: true },
      });
      if (!res.ok) return new Response('Upstream error', { status: 502, headers: corsHeaders() });
      const data = await res.json();
      const teams = ((data && data.season) || []).map((t) => ({
        teamId: t.teamId, teamName: t.teamName, logos: t.teamLogos, ranking: t.ranking,
        games: t.games, points: t.points, goals: t.goals, goalsAgainst: t.goalsAgainst,
        wins: t.wins, overtimeWins: t.overtimeWins, losses: t.losses, overtimeLosses: t.overtimeLosses, ties: t.ties,
      }));
      return new Response(JSON.stringify(teams), { headers: jsonHeaders(600) });
    }

    if (url.pathname === '/liiga/games') {
      const season = url.searchParams.get('season') || '';
      const team = (url.searchParams.get('team') || '').toLowerCase();
      if (!/^\d{4}$/.test(season) || !/^[a-z0-9-]{1,30}$/.test(team)) {
        return new Response('Bad request', { status: 400, headers: corsHeaders() });
      }
      const lists = await Promise.all(['runkosarja', 'playoffs'].map(async (tournament) => {
        try {
          const res = await fetch(`https://liiga.fi/api/v2/games?tournament=${tournament}&season=${season}`, {
            cf: { cacheTtl: 600, cacheEverything: true },
          });
          if (!res.ok) return [];
          const data = await res.json();
          return Array.isArray(data) ? data : [];
        } catch (e) {
          return []; // e.g. no playoff games yet
        }
      }));
      const isTeam = (t) => t && String(t.teamId || '').toLowerCase().split(':').pop() === team;
      const games = lists.flat()
        .filter((g) => g && (isTeam(g.homeTeam) || isTeam(g.awayTeam)))
        .map((g) => ({
          id: g.id, season: g.season, serie: g.serie, start: g.start,
          started: g.started, ended: g.ended, finishedType: g.finishedType,
          homeTeam: slimTeam(g.homeTeam), awayTeam: slimTeam(g.awayTeam),
        }));
      return new Response(JSON.stringify(games), { headers: jsonHeaders(600) });
    }

    return new Response('Not found', { status: 404, headers: corsHeaders() });
  },
};

// Sort orders for /nhl/skaters. Ties go to fewer games played, then the player id.
// The NHL stats API only accepts the sorts nhl.com itself uses: anything else is
// "400 Unsupported request (SORT)".
const skaterSort = (stat) => [
  { property: stat, direction: 'DESC' }, { property: 'gamesPlayed', direction: 'ASC' }, { property: 'playerId', direction: 'ASC' },
];
const SKATER_SORTS = { points: skaterSort('points'), goals: skaterSort('goals'), assists: skaterSort('assists') };

// The top 50 skaters of a regular season from the NHL stats API, optionally of one nationality.
function fetchSkaters(season, sort, nat) {
  const query = new URLSearchParams({
    isAggregate: 'false', isGame: 'false', start: '0', limit: '50',
    sort: JSON.stringify(SKATER_SORTS[sort]),
    factCayenneExp: 'gamesPlayed>=1',
    // The terms must be in this order, or it's "400 Unsupported request (CANONICAL_ORDER)".
    cayenneExp: `gameTypeId=2 and ${nat ? `nationalityCode="${nat}" and ` : ''}seasonId<=${season} and seasonId>=${season}`,
  });
  return fetch(`https://api.nhle.com/stats/rest/en/skater/summary?${query}`, {
    headers: UPSTREAM_HEADERS,
    cf: { cacheTtl: 600, cacheEverything: true },
  });
}

// Some APIs refuse requests without a User-Agent, which Workers don't send by default.
const UPSTREAM_HEADERS = { 'user-agent': 'Mozilla/5.0 (compatible; hoki-proxy)', accept: 'application/json' };

// A 502 that says what the upstream answered, so the app can show it.
async function upstreamError(name, res) {
  const body = (await res.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 120);
  return new Response(`${name} answered ${res.status}${body ? ': ' + body : ''}`, { status: 502, headers: corsHeaders() });
}

function slimTeam(t = {}) {
  return { teamId: t.teamId, teamName: t.teamName, goals: t.goals, logos: t.logos };
}

function jsonHeaders(maxAge) {
  return { ...corsHeaders(), 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}` };
}

function corsHeaders() {
  return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' };
}
