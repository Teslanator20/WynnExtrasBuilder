import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// Dev-only: implement Vercel edge functions locally so /api/* works under `vite dev`.
// In production these are served by the real edge functions in api/.
function devApiPlugin(): Plugin {
  return {
    name: 'dev-api',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/twp/check', async (req, res) => {
        if (req.method === 'OPTIONS') {
          res.writeHead(200, {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
          })
          res.end()
          return
        }
        if (req.method !== 'POST') {
          res.writeHead(405, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ error: 'Method not allowed' }))
          return
        }

        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        let body: { names?: unknown } = {}
        try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}') } catch { /* ignore */ }
        const names = Array.isArray(body.names) ? (body.names as string[]) : []

        const results: unknown[] = []
        const errors: { name: string; code: number; detail: string }[] = []
        const start = Date.now()
        let checked = 0
        for (const name of names) {
          if (Date.now() - start > 25_000) break
          try {
            const r = await fetch(`https://api.wynncraft.com/v3/player/${encodeURIComponent(name)}`, {
              headers: { 'User-Agent': 'TWP-SR-Checker-Dev/1.0' },
              signal: AbortSignal.timeout(8000),
            })
            checked++
            if (r.status === 200) {
              const data = await r.json() as Record<string, unknown>
              const naSr = (data?.ranking as Record<string, unknown> | undefined)?.NASrPlayers
              if (naSr != null) {
                const guild = data.guild as Record<string, unknown> | undefined
                const pfx = guild ? (guild.prefix ?? '?') : 'N/A'
                const raids = ((data.globalData as Record<string, unknown> | undefined)?.raids as Record<string, unknown> | undefined) ?? {}
                const unknownRaids = ((raids.list as Record<string, unknown> | undefined)?.unknown as number | undefined) ?? 0
                const totalRaids = (raids.total as number | undefined) ?? 0
                results.push({
                  name: data.username ?? name,
                  guild: pfx,
                  NASrPlayers: naSr,
                  unknownRaids,
                  totalRaids,
                })
              }
            } else if (r.status !== 404) {
              errors.push({ name, code: r.status, detail: '' })
            }
          } catch (e) {
            errors.push({ name, code: 0, detail: String(e).slice(0, 100) })
          }
        }

        const respBody: Record<string, unknown> = {
          results,
          checked,
          total: names.length,
          elapsed: Math.round((Date.now() - start) / 100) / 10,
        }
        if (errors.length > 0) respBody.errors = errors.slice(0, 5)

        res.writeHead(200, {
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
        })
        res.end(JSON.stringify(respBody))
      })
    },
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), devApiPlugin()],
  resolve: {
    alias: {
      '@': '/src',
    },
  },
  server: {
    host: true,
    port: 5957,
    proxy: {
      '/wynnextras': {
        target: 'https://wynnextras.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/wynnextras/, ''),
      },
      '/wynncraft': {
        target: 'https://api.wynncraft.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/wynncraft/, ''),
      },
    },
  },
})
