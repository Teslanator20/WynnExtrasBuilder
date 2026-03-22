import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const GUILD_ID = '1104432054717927544'
const VIEWER_ROLE = '1265004033400242216'
const EDITOR_ROLE = '1265004033400242216'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Content-Type': 'application/json',
}

interface ProviderIdentity {
  provider?: string
  id?: string
}

function respond(body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), { status: 200, headers: corsHeaders })
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    let jwt = authHeader?.replace('Bearer ', '') ?? ''

    // Also accept JWT from request body (fallback when gateway rejects user JWT)
    if (!jwt || jwt === Deno.env.get('SUPABASE_ANON_KEY')) {
      try {
        const body = await req.json()
        if (body?.jwt) jwt = body.jwt
      } catch { /* no body */ }
    }

    if (!jwt) {
      return respond({ canView: false, canEdit: false, error: 'No auth' })
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )
    const { data: { user }, error: userError } = await supabase.auth.getUser(jwt)

    if (userError || !user) {
      return respond({ canView: false, canEdit: false, error: 'Invalid token' })
    }

    const identities = (user.identities ?? []) as ProviderIdentity[]
    const discordIdentity = identities.find((identity) => identity.provider === 'discord')
    if (!discordIdentity) {
      return respond({ canView: false, canEdit: false, error: 'No Discord linked' })
    }

    const discordUserId = discordIdentity.id

    const botToken = Deno.env.get('DISCORD_BOT_TOKEN')
    if (!botToken) {
      return respond({ canView: false, canEdit: false, error: 'Bot not configured' })
    }

    const memberRes = await fetch(
      `https://discord.com/api/v10/guilds/${GUILD_ID}/members/${discordUserId}`,
      { headers: { Authorization: `Bot ${botToken}` } },
    )

    if (!memberRes.ok) {
      const status = memberRes.status
      return respond({
        canView: false,
        canEdit: false,
        error: status === 404 ? 'Not in guild' : `Discord API error (${status})`,
      })
    }

    const member = await memberRes.json()
    const roles: string[] = member.roles ?? []
    const canView = roles.includes(VIEWER_ROLE) || roles.includes(EDITOR_ROLE)
    const canEdit = roles.includes(EDITOR_ROLE)

    return respond({ canView, canEdit })
  } catch (err) {
    console.error('[check-discord-roles]', (err as Error).message)
    return respond({ canView: false, canEdit: false, error: 'Internal error' })
  }
})
