import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const GUILD_ID = '1104432054717927544'
const VIEWER_ROLE = '1265004033400242216'
const EDITOR_ROLE = '1265004033400242216'

interface ProviderIdentity {
  provider?: string
  id?: string
}

interface DiscordLinkedUser {
  id: string
  identities?: ProviderIdentity[]
}

Deno.serve(async (req) => {
  // Only allow invocation with the service role key (cron or manual)
  const authHeader = req.headers.get('Authorization') ?? ''
  const token = authHeader.replace('Bearer ', '')
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!

  // Accept service role key or anon key (for cron via pg_net)
  if (token !== serviceKey && token !== anonKey) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
  }

  const botToken = Deno.env.get('DISCORD_BOT_TOKEN')
  if (!botToken) {
    return new Response(JSON.stringify({ error: 'Bot not configured' }), { status: 500 })
  }

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    serviceKey,
  )

  // Get all users with Discord identity
  const { data: users, error: listError } = await supabase.auth.admin.listUsers({ perPage: 1000 })
  if (listError) {
    return new Response(JSON.stringify({ error: listError.message }), { status: 500 })
  }

  const discordUsers = ((users?.users ?? []) as DiscordLinkedUser[]).filter(
    (user) => user.identities?.some((identity) => identity.provider === 'discord'),
  )

  let updated = 0
  let errors = 0

  for (const user of discordUsers) {
    const discordIdentity = user.identities?.find((identity) => identity.provider === 'discord')
    if (!discordIdentity) continue

    const discordUserId = discordIdentity.id

    try {
      // Rate limit: 1 request per 200ms to stay well under Discord limits
      await new Promise((r) => setTimeout(r, 200))

      const memberRes = await fetch(
        `https://discord.com/api/v10/guilds/${GUILD_ID}/members/${discordUserId}`,
        { headers: { Authorization: `Bot ${botToken}` } },
      )

      let canView = false
      let canEdit = false

      if (memberRes.ok) {
        const member = await memberRes.json()
        const roles: string[] = member.roles ?? []
        canView = roles.includes(VIEWER_ROLE) || roles.includes(EDITOR_ROLE)
        canEdit = roles.includes(EDITOR_ROLE)
      }
      // If 404 (not in guild) or other error, canView/canEdit stay false

      await supabase
        .from('profiles')
        .update({ seq_can_view: canView, seq_can_edit: canEdit })
        .eq('user_id', user.id)

      updated++
    } catch {
      errors++
    }
  }

  return new Response(
    JSON.stringify({ ok: true, checked: discordUsers.length, updated, errors }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )
})
