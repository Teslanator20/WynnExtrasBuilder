# Integrations And Ops

## What This Covers

- External APIs and service boundaries
- Vercel and Supabase runtime surfaces
- Scheduled/offline data generation
- Current repo health and known verification status

## Read This When

- You are changing fetch behavior, auth, serverless code, or deployment config
- You need env var names or service boundaries
- You want the shortest ops map without reading implementation details

## Primary Entrypoints

- `vite.config.ts`
- `vercel.json`
- `api/`
- `supabase/functions/`
- `.github/workflows/guild-raid-leaderboard.yml`
- `scripts/generate_guild_raid_leaderboard.py`

## External Services

| Service | Used For | Access Path |
| --- | --- | --- |
| Wynncraft API | Player profiles, guild data, leaderboard source data | Dev proxy `/wynncraft/*`, prod via Vercel edge handlers for selected routes |
| WynnExtras API | Gambits, raid pools, lootrun pools, player aspects | Dev proxy `/wynnextras/*`, prod rewrite `/api/wynnextras/*` |
| Supabase | Auth, profiles, saved content, published builds, seq threads, edge functions | Browser client plus edge functions |

## Frontend Fetch Layers

- `src/api/wynnApi.ts`
  - Player fetch wrapper
  - Uses `/wynncraft/v3/player` in dev and `/api/wynn-player` in prod
- `src/api/wynnExtrasApi.ts`
  - Gambits, raid pools, lootrun pools, player aspects
  - Uses a module-level promise cache to avoid repeated fetches per page load

## Vercel Surface

Production Vercel config does three things:

- builds the Vite bundle
- rewrites `/api/wynnextras/:path*` to `https://wynnextras.com/:path*`
- rewrites all non-API routes to `index.html` for SPA routing

Production-specific edge handlers in `api/`:

- `wynn-player/[username].js`
- `wynn-guild/[name].js`

Both proxy Wynncraft, preserve upstream bodies, and add short CDN caching.

## Supabase Edge Functions

| Function | Purpose |
| --- | --- |
| `discord-auth` | Removes Discord `email` scope from the OAuth redirect flow |
| `check-discord-roles` | Resolves seq access flags from Discord guild roles |
| `notify-login` | Posts login/signup events to a Discord webhook |
| `refresh-seq-access` | Recomputes seq permissions for Discord-linked users |

## Scheduled Jobs

- GitHub Actions runs `scripts/generate_guild_raid_leaderboard.py` every two hours.
- The script fetches top guilds and raid leaderboard data from Wynncraft, writes `public/data/guild_raid_leaderboard.json`, and appends snapshot history files under `public/data/leaderboard_history/`.

## Environment

Browser-side env vars in local `.env`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

Server-side Supabase functions additionally rely on secrets such as:

- Supabase service role credentials
- Discord bot/webhook credentials

Those are intentionally not documented with values here.

## Current Verification Status

- `npm test`: passing
- `npm run build`: currently fails in `PlayerHistoryChart.tsx`
- `npm run lint`: currently fails with pre-existing issues in several React and Supabase-related files

Treat those failures as current-state notes unless you are explicitly fixing them.

## Common Edit Risks

- Dev and prod fetch paths are intentionally different; changing one side often requires changing the other.
- Edge functions and browser stores share implicit contracts through Supabase row shape and auth state.
- The leaderboard script writes tracked files under `public/data`, so data-generation changes are code changes.

## Related Docs

- [overview.md](overview.md)
- [state-and-data.md](state-and-data.md)
- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
