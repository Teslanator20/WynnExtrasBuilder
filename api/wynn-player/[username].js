export default async function handler(req, res) {
  try {
    const username = req.query.username
    if (!username) {
      return res.status(400).json({ error: 'Missing username' })
    }
    const upstream = `https://api.wynncraft.com/v3/player/${encodeURIComponent(username)}?fullResult`
    const response = await fetch(upstream, {
      headers: { 'User-Agent': 'WynnPalace/1.0' },
    })
    const body = await response.text()
    res.status(response.status)
      .setHeader('Content-Type', response.headers.get('Content-Type') || 'application/json')
      .setHeader('Cache-Control', 's-maxage=30, stale-while-revalidate=60')
      .send(body)
  } catch (err) {
    res.status(502).json({ error: 'Upstream fetch failed', message: String(err) })
  }
}
