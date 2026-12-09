// Cloudflare Worker: passes the NHL score endpoint through and adds the CORS
// header browsers need. Only /v1/score/YYYY-MM-DD is allowed, so it can't be
// used as a general-purpose proxy.

export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders() });
    }

    const url = new URL(request.url);
    const match = url.pathname.match(/^\/v1\/score\/(\d{4}-\d{2}-\d{2})$/);
    if (!match) {
      return new Response('Not found', { status: 404, headers: corsHeaders() });
    }

    const upstream = await fetch(`https://api-web.nhle.com/v1/score/${match[1]}`, {
      cf: { cacheTtl: 300, cacheEverything: true },
    });

    return new Response(upstream.body, {
      status: upstream.status,
      headers: {
        ...corsHeaders(),
        'content-type': 'application/json; charset=utf-8',
        'cache-control': 'public, max-age=300',
      },
    });
  },
};

function corsHeaders() {
  return {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET, OPTIONS',
  };
}
