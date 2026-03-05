// Proxy for Discord OAuth that strips the 'email' scope.
// GoTrue always adds 'email' to Discord scopes with no config to disable it.
// This edge function intercepts the authorize redirect and removes 'email'
// so the Discord consent screen only shows "access your username, avatar, and banner".

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const redirectTo = url.searchParams.get('redirect_to') || 'https://wynnextras.vercel.app'

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const gotrueUrl = `${supabaseUrl}/auth/v1/authorize?provider=discord&redirect_to=${encodeURIComponent(redirectTo)}`

  // Call GoTrue's authorize endpoint — it returns a 302 to Discord
  const res = await fetch(gotrueUrl, { redirect: 'manual' })
  const discordUrl = res.headers.get('location')

  if (!discordUrl) {
    return new Response('Failed to get Discord authorize URL', { status: 502 })
  }

  // Rewrite scope: remove 'email', keep only 'identify'
  const parsed = new URL(discordUrl)
  parsed.searchParams.set('scope', 'identify')

  return new Response(null, {
    status: 302,
    headers: { 'Location': parsed.toString() },
  })
})
