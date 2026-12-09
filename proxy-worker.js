// Cloudflare Worker for NHL Last Night. Adds the CORS header browsers need and
// allows only two routes, so it can't be used as a general-purpose proxy:
//
//   /v1/score/YYYY-MM-DD           -> NHL scores for one night (passed through)
//   /liiga/games?season=YYYY&team=kalpa
//                                  -> one team's Liiga games for a season (regular
//                                     season + playoffs), trimmed to a few fields.
//                                     Liiga only serves whole seasons (up to ~4 MB),
//                                     so the filtering happens here, not on the phone.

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

function slimTeam(t = {}) {
  return { teamId: t.teamId, teamName: t.teamName, goals: t.goals, logos: t.logos };
}

function jsonHeaders(maxAge) {
  return { ...corsHeaders(), 'content-type': 'application/json; charset=utf-8', 'cache-control': `public, max-age=${maxAge}` };
}

function corsHeaders() {
  return { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS' };
}
