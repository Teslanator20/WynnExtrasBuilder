export const config = {
  runtime: 'edge',
};

const API_BASE = 'https://api.wynncraft.com/v3';

export default async function handler(request) {
  if (request.method === 'OPTIONS') {
    return new Response(null, {
      status: 200,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      },
    });
  }
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), { status: 405 });
  }

  const body = await request.json().catch(() => ({}));
  const names = Array.isArray(body.names) ? body.names : [];

  const results = [];
  const errors = [];
  const start = Date.now();
  let checked = 0;

  for (const name of names) {
    if (Date.now() - start > 25_000) break; // leave headroom for edge timeout

    try {
      const resp = await fetch(`${API_BASE}/player/${encodeURIComponent(name)}`, {
        headers: { 'User-Agent': 'TWP-SR-Checker/1.0' },
        signal: AbortSignal.timeout(8000),
      });
      checked++;
      if (resp.status === 200) {
        const data = await resp.json();
        const naSr = data?.ranking?.NASrPlayers;
        if (naSr != null) {
          const guild = data.guild;
          const pfx = guild ? (guild.prefix ?? '?') : 'N/A';
          const raids = data?.globalData?.raids ?? {};
          const unknownRaids = raids?.list?.unknown ?? 0;
          const totalRaids = raids?.total ?? 0;
          results.push({
            name: data.username ?? name,
            guild: pfx,
            NASrPlayers: naSr,
            unknownRaids,
            totalRaids,
          });
        }
      } else if (resp.status !== 404) {
        errors.push({ name, code: resp.status, detail: '' });
      }
    } catch (e) {
      errors.push({ name, code: 0, detail: String(e).slice(0, 100) });
    }
  }

  const respBody = {
    results,
    checked,
    total: names.length,
    elapsed: Math.round((Date.now() - start) / 100) / 10,
  };
  if (errors.length > 0) respBody.errors = errors.slice(0, 5);

  return new Response(JSON.stringify(respBody), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    },
  });
}
