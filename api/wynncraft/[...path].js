export default async function handler(req, res) {
  try {
    const segments = Array.isArray(req.query.path) ? req.query.path : [req.query.path ?? '']
    const qs = req.url?.split('?')[1] || ''
    const upstream = `https://api.wynncraft.com/${segments.join('/')}${qs ? '?' + qs : ''}`
    const response = await fetch(upstream, {
      headers: { 'User-Agent': 'WynnPalace/1.0' },
    })
    const body = await response.text()
    res.status(response.status)
      .setHeader('Content-Type', response.headers.get('Content-Type') || 'application/json')
      .send(body)
  } catch (err) {
    res.status(502).json({ error: 'Upstream fetch failed', message: String(err) })
  }
}
