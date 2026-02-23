export default async function handler(req, res) {
  const segments = Array.isArray(req.query.path) ? req.query.path : [req.query.path ?? '']
  const url = new URL(req.url, `http://${req.headers.host}`)
  const upstream = `https://api.wynncraft.com/${segments.join('/')}${url.search}`
  const response = await fetch(upstream, {
    headers: { 'User-Agent': 'WynnPalace/1.0' },
  })
  const text = await response.text()
  res.status(response.status)
    .setHeader('Content-Type', response.headers.get('Content-Type') || 'application/json')
    .send(text)
}
