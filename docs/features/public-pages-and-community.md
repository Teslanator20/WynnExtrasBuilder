# Public Pages And Community

## What This Covers

- `/`
- `/login`
- `/profile` and `/profile/:username`
- `/lootpool`
- `/gambits`
- `/seq`
- `/leaderboard`

## Read This When

- You are touching public-facing pages that are not part of the builder/crafter/library core
- You need the quickest route-to-responsibility map for community and live-data pages

## Primary Entrypoints

- `src/components/landing/LandingPage.tsx`
- `src/components/auth/LoginPage.tsx`
- `src/components/profile/ProfilePage.tsx`
- `src/components/lootpool/LootPoolPage.tsx`
- `src/components/gambits/GambitsPage.tsx`
- `src/components/seq/SeqPage.tsx`
- `src/components/leaderboard/GuildRaidLeaderboard.tsx`

## Surface Summary

| Route | Main job | Main data source |
| --- | --- | --- |
| `/` | Landing and feature entry | Static frontend content plus light teaser data |
| `/login` | Auth entry | Supabase auth |
| `/profile` | Wynncraft player lookup with tabbed views | Wynncraft API, linked-player helpers, WynnExtras player aspects |
| `/lootpool` | Raid and lootrun pool views, linked player aspects, reset countdowns | WynnExtras API plus linked player lookup |
| `/gambits` | Daily gambit list with reset countdown | WynnExtras API |
| `/seq` | Thread board with edit/favorite flows | Supabase tables and role flags |
| `/leaderboard` | Guild raid leaderboard and history chart | Generated static JSON plus live guild refresh lookups |

## Profile Page

The profile surface is a tabbed viewer over a fetched `WynnPlayer` payload. It auto-loads from:

- the route param
- a locally linked player
- the logged-in profile's linked Minecraft username

## Lootpool And Gambits

These pages are smaller but time-sensitive:

- both show reset countdowns
- `LootPoolPage` optionally links a player and uses their UUID to fetch player aspects
- `RaidPoolView` and `LootrunPoolView` are separate subviews

## Seq

`SeqPage` is the community board:

- loads threads and per-user favorites
- supports create/update/delete
- stores build links as hashes or URLs
- allows saving linked builds into the library

Seq permissions come from profile flags populated through Discord role checks.

## Guild Raid Leaderboard

This page reads generated leaderboard snapshots and also supports fresh per-player guild raid lookups. It is part static-data display, part live refresh tool, and it lazily loads `PlayerHistoryChart`.

## Common Edit Risks

- These pages depend on live APIs more than the builder/crafter surfaces do.
- Seq behavior crosses browser state, Supabase rows, and Discord-derived permission flags.
- Leaderboard changes can affect both the page and the data-generation script/workflow.

## Related Docs

- [../architecture/integrations-and-ops.md](../architecture/integrations-and-ops.md)
- [../reference/sharing-and-persistence.md](../reference/sharing-and-persistence.md)
- [../hotspots/persistence-and-social-backend.md](../hotspots/persistence-and-social-backend.md)
