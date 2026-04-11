const ALLOWED_ORIGINS = new Set([
  'https://wynnextras.vercel.app',
])
const PREVIEW_ORIGIN_RE = /^https:\/\/wynnextras(-[a-z0-9-]+)?-teslanator20s-projects\.vercel\.app$/

function buildCorsHeaders(origin: string | null): Record<string, string> {
  const allowed = origin && (ALLOWED_ORIGINS.has(origin) || PREVIEW_ORIGIN_RE.test(origin))
  return {
    'Access-Control-Allow-Origin': allowed ? origin! : 'https://wynnextras.vercel.app',
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
  }
}

Deno.serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req.headers.get('origin'))

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const webhookUrl = Deno.env.get('DISCORD_LOGIN_WEBHOOK')
    if (!webhookUrl) {
      return new Response(JSON.stringify({ ok: false }), { status: 200, headers: corsHeaders })
    }

    const body = await req.json()
    const provider = typeof body?.provider === 'string' ? body.provider.slice(0, 20) : 'unknown'
    const isNewUser = body?.isNewUser === true
    const rawName = typeof body?.username === 'string' ? body.username.slice(0, 100) : 'Anonymous'

    const providerEmoji: Record<string, string> = {
      google: '🔵',
      discord: '🟣',
      email: '📧',
    }
    const emoji = providerEmoji[provider] ?? '👤'
    const action = isNewUser ? '**New signup**' : 'Logged in'
    const name = rawName || 'Anonymous'

    const embed = {
      color: isNewUser ? 0x57F287 : 0x5865F2,
      description: `${emoji} ${action}: **${name}** (${provider})`,
      timestamp: new Date().toISOString(),
    }

    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: 'WynnExtras',
        embeds: [embed],
      }),
    })

    return new Response(JSON.stringify({ ok: true }), { status: 200, headers: corsHeaders })
  } catch {
    return new Response(JSON.stringify({ ok: false }), { status: 200, headers: corsHeaders })
  }
})
