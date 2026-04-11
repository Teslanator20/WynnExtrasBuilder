export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const username = segments[segments.length - 1];

  if (!username) {
    return new Response(JSON.stringify({ error: 'Missing username' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const upstream = `https://api.wynncraft.com/v3/player/${encodeURIComponent(username)}?fullResult`;
  const response = await fetch(upstream, {
    headers: { 'User-Agent': 'WynnExtrasBuilder/1.0' },
  });

  return new Response(response.body, {
    status: response.status,
    headers: {
      'Content-Type': response.headers.get('Content-Type') || 'application/json',
      'Cache-Control': 's-maxage=30, stale-while-revalidate=60',
    },
  });
}
