# Hotspot: Persistence And Social Backend

## What This Covers

- The browser-side Supabase boundary
- How profile, favorites, publishing, and seq tie together
- The edge functions that feed permission and auth-adjacent behavior

## Read This When

- You are editing `src/lib/supabase.ts`
- You are changing auth, saved content, publish flows, or seq behavior
- You need the shortest map of the remote-facing surface

## Primary Entrypoints

- `src/lib/supabase.ts`
- `src/store/profileStore.ts`
- `src/store/favoritesStore.ts`
- `src/store/seqStore.ts`
- `supabase/functions/*`

## Browser-Side Domains In `supabase.ts`

The file groups remote helpers by domain:

- profile rows
- saved builds
- saved items
- saved recipes
- folders and recipe folders
- published builds
- seq threads and favorites

The same file also defines the main shared interfaces for published builds and seq threads.

## Store Interactions

- `profileStore` hydrates user identity, profile fields, and seq permissions.
- `favoritesStore` mirrors local saved content into remote rows after login.
- `seqStore` fetches and mutates threads plus per-user favorites.

## Edge Function Roles

- `discord-auth`: OAuth scope rewrite
- `check-discord-roles`: derive seq access from Discord roles
- `notify-login`: send Discord webhook notifications
- `refresh-seq-access`: recompute seq access for Discord-linked accounts

## Safe Edit Strategy

- Treat the store files and `supabase.ts` as one contract surface.
- Separate local persistence concerns from remote row-shape concerns.
- If a field is user-visible and persisted, check whether it exists in both local Zustand state and Supabase helpers.
- If seq permissions change, check both profile hydration and edge function behavior.

## Common Edit Risks

- Introducing mismatched naming between browser state and remote columns
- Forgetting that some behavior is local-first and only syncs later
- Breaking seq access by changing Discord-role assumptions in only one layer

## Related Docs

- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
- [../features/public-pages-and-community.md](../features/public-pages-and-community.md)
- [../architecture/integrations-and-ops.md](../architecture/integrations-and-ops.md)
