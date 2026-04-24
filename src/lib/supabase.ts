import { createClient } from '@supabase/supabase-js'
import type { FavoritedBuild, FavoritedItem, FavoritedRecipe, Folder } from '../store/favoritesStore'
import type { ClassType } from '../data/items'

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL as string)?.trim()
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY as string)?.replace(/\s/g, '')

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    // Bypass the Web Locks API — avoids 10s timeout when multiple tabs compete
    // for the auth token lock or when the browser (e.g. incognito) doesn't
    // release stale locks cleanly.
    lock: async <R>(_name: string, _timeout: number, fn: () => Promise<R>): Promise<R> => fn(),
  },
})

// --- Profile ---

export interface ProfileRow {
  user_id: string
  display_name: string | null
  minecraft_username: string | null
  library_public: boolean
  share_aspects: boolean
}

interface SavedBuildRow {
  id: string
  name: string
  hash: string
  class_type: ClassType
  level: number
  saved_at: string
  tags: string[] | null
  archetypes: string[] | null
  description: string | null
  weapon_name: string | null
  folder_ids: string[] | null
  published_id: string | null
  data_source: string | null
}

interface SavedItemRow {
  name: string
  display_name: string | null
  rarity: FavoritedItem['rarity']
  type: FavoritedItem['type']
  level: number
  is_crafted: boolean
  cr_hash: string | null
  saved_at: string
}

interface SavedRecipeRow {
  recipe_id: number | string
  name: string
  skill: string
  type: string
  cr_hash: string
  saved_at: string
  folder_id: string | null
}

interface FolderRow {
  id: string
  name: string
  created_at: string
}

interface PublishedBuildRow {
  id: string
  author_id: string | null
  author_name: string | null
  name: string
  hash: string
  class_type: string
  level: number | null
  tags: string[] | null
  description: string | null
  archetypes: string[] | null
  weapon_name: string | null
  upvotes: number | null
  saves: number | null
  published_at: string
}

export async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .single()
  if (error && error.code !== 'PGRST116') console.error('[fetchProfile]', error.message)
  return data as ProfileRow | null
}

export async function upsertProfile(userId: string, patch: Partial<Omit<ProfileRow, 'user_id'>>) {
  const { error } = await supabase
    .from('profiles')
    .upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' })
  if (error) console.error('[upsertProfile]', error.message)
}

// --- Builds ---

export async function fetchBuilds(userId: string): Promise<FavoritedBuild[]> {
  const { data, error } = await supabase
    .from('saved_builds')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
  if (error) { console.error('[fetchBuilds]', error.message); return [] }
  if (!data) return []
  const rows = data as SavedBuildRow[]
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    hash: r.hash,
    classType: r.class_type,
    level: r.level,
    savedAt: new Date(r.saved_at).getTime(),
    tags: r.tags ?? [],
    archetypes: r.archetypes ?? undefined,
    description: r.description ?? undefined,
    weaponName: r.weapon_name ?? undefined,
    folderIds: r.folder_ids ?? [],
    publishedId: r.published_id ?? undefined,
    // 'beta' is a legacy DB value from before the rename (beta → production).
    // Default to 'production' for any unrecognized/null value so new builds
    // written as 'production' round-trip correctly.
    dataSource: r.data_source === 'beta' ? 'production' : r.data_source === 'legacy' ? 'legacy' : 'production',
  }))
}

export async function upsertBuild(userId: string, build: FavoritedBuild): Promise<string | null> {
  const { error } = await supabase.from('saved_builds').upsert(
    {
      id: build.id,
      user_id: userId,
      name: build.name,
      hash: build.hash,
      class_type: build.classType,
      level: build.level,
      saved_at: new Date(build.savedAt).toISOString(),
      tags: build.tags ?? [],
      archetypes: build.archetypes ?? null,
      description: build.description ?? null,
      weapon_name: build.weaponName ?? null,
      folder_ids: build.folderIds ?? [],
      published_id: build.publishedId ?? null,
      data_source: build.dataSource ?? null,
    },
    { onConflict: 'id' },
  )
  if (error) { console.error('[upsertBuild]', error.message); return error.message }
  return null
}

export async function deleteBuild(userId: string, buildId: string) {
  const { error } = await supabase.from('saved_builds').delete().eq('user_id', userId).eq('id', buildId)
  if (error) console.error('[deleteBuild]', error.message)
}

// --- Items ---

export async function fetchItems(userId: string): Promise<FavoritedItem[]> {
  const { data, error } = await supabase
    .from('saved_items')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
  if (error) { console.error('[fetchItems]', error.message); return [] }
  if (!data) return []
  const rows = data as SavedItemRow[]
  return rows.map((r) => ({
    name: r.name,
    displayName: r.display_name ?? undefined,
    rarity: r.rarity,
    type: r.type,
    level: r.level,
    isCrafted: r.is_crafted,
    crHash: r.cr_hash ?? undefined,
    savedAt: new Date(r.saved_at).getTime(),
  }))
}

export async function upsertItem(userId: string, item: FavoritedItem) {
  const { error } = await supabase.from('saved_items').upsert(
    {
      user_id: userId,
      name: item.name,
      display_name: item.displayName ?? null,
      rarity: item.rarity,
      type: item.type,
      level: item.level,
      is_crafted: item.isCrafted ?? false,
      cr_hash: item.crHash ?? null,
      saved_at: new Date(item.savedAt).toISOString(),
    },
    { onConflict: 'user_id, name' },
  )
  if (error) console.error('[upsertItem]', error.message)
}

export async function deleteItem(userId: string, name: string) {
  const { error } = await supabase.from('saved_items').delete().eq('user_id', userId).eq('name', name)
  if (error) console.error('[deleteItem]', error.message)
}

// --- Recipes ---

export async function fetchRecipes(userId: string): Promise<FavoritedRecipe[]> {
  const { data, error } = await supabase
    .from('saved_recipes')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
  if (error) { console.error('[fetchRecipes]', error.message); return [] }
  if (!data) return []
  const rows = data as SavedRecipeRow[]
  return rows.map((r) => ({
    recipeId: Number(r.recipe_id),
    name: r.name,
    skill: r.skill,
    type: r.type,
    crHash: r.cr_hash,
    savedAt: new Date(r.saved_at).getTime(),
    folderId: r.folder_id ?? undefined,
  }))
}

export async function upsertRecipe(userId: string, recipe: FavoritedRecipe) {
  const { error } = await supabase.from('saved_recipes').upsert(
    {
      user_id: userId,
      recipe_id: String(recipe.recipeId),
      name: recipe.name,
      skill: recipe.skill,
      type: recipe.type,
      cr_hash: recipe.crHash,
      saved_at: new Date(recipe.savedAt).toISOString(),
      folder_id: recipe.folderId ?? null,
    },
    { onConflict: 'user_id, cr_hash' },
  )
  if (error) console.error('[upsertRecipe]', error.message)
}

export async function deleteRecipe(userId: string, crHash: string) {
  const { error } = await supabase.from('saved_recipes').delete().eq('user_id', userId).eq('cr_hash', crHash)
  if (error) console.error('[deleteRecipe]', error.message)
}

// --- Folders ---

export async function fetchFolders(userId: string): Promise<Folder[]> {
  const { data, error } = await supabase
    .from('saved_folders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) { console.error('[fetchFolders]', error.message); return [] }
  if (!data) return []
  const rows = data as FolderRow[]
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    createdAt: new Date(r.created_at).getTime(),
  }))
}

export async function upsertFolder(userId: string, folder: Folder): Promise<void> {
  const { error } = await supabase.from('saved_folders').upsert(
    {
      id: folder.id,
      user_id: userId,
      name: folder.name,
      created_at: new Date(folder.createdAt).toISOString(),
    },
    { onConflict: 'id' },
  )
  if (error) console.error('[upsertFolder]', error.message)
}

export async function deleteFolder(userId: string, folderId: string): Promise<void> {
  const { error } = await supabase.from('saved_folders').delete().eq('user_id', userId).eq('id', folderId)
  if (error) console.error('[deleteFolder]', error.message)
}

// --- Recipe Folders ---

export async function fetchRecipeFolders(userId: string): Promise<Folder[]> {
  const { data, error } = await supabase
    .from('saved_recipe_folders')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: true })
  if (error) { console.error('[fetchRecipeFolders]', error.message); return [] }
  if (!data) return []
  const rows = data as FolderRow[]
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    createdAt: new Date(r.created_at).getTime(),
  }))
}

export async function upsertRecipeFolder(userId: string, folder: Folder): Promise<void> {
  const { error } = await supabase.from('saved_recipe_folders').upsert(
    {
      id: folder.id,
      user_id: userId,
      name: folder.name,
      created_at: new Date(folder.createdAt).toISOString(),
    },
    { onConflict: 'id' },
  )
  if (error) console.error('[upsertRecipeFolder]', error.message)
}

export async function deleteRecipeFolder(userId: string, folderId: string): Promise<void> {
  const { error } = await supabase.from('saved_recipe_folders').delete().eq('user_id', userId).eq('id', folderId)
  if (error) console.error('[deleteRecipeFolder]', error.message)
}

// --- Combined fetch ---

export async function fetchFavorites(userId: string) {
  const [builds, items, recipes, folders, recipeFolders] = await Promise.all([
    fetchBuilds(userId),
    fetchItems(userId),
    fetchRecipes(userId),
    fetchFolders(userId),
    fetchRecipeFolders(userId).catch(() => [] as Folder[]),
  ])
  return { builds, items, recipes, folders, recipeFolders }
}

// --- Published Builds ---

export interface PublishedBuild {
  id: string
  authorId: string
  authorName: string
  name: string
  hash: string
  classType: ClassType
  level: number
  tags: string[]
  description: string
  archetypes?: string[]
  weaponName?: string
  upvotes: number
  saves: number
  publishedAt: number
}

export async function fetchPublishedBuildById(id: string): Promise<PublishedBuild | null> {
  const { data, error } = await supabase
    .from('published_builds')
    .select('*')
    .eq('id', id)
    .single()
  if (error || !data) return null
  const r = data as PublishedBuildRow
  return {
    id: r.id, authorId: r.author_id ?? '', authorName: r.author_name ?? 'Unknown',
    name: r.name, hash: r.hash, classType: r.class_type as ClassType,
    level: r.level ?? 121, tags: r.tags ?? [], description: r.description ?? '',
    archetypes: r.archetypes ?? undefined, weaponName: r.weapon_name ?? undefined,
    upvotes: r.upvotes ?? 0, saves: r.saves ?? 0,
    publishedAt: new Date(r.published_at).getTime(),
  }
}

export async function fetchPublishedBuilds(filter?: { classType?: string }): Promise<PublishedBuild[]> {
  let query = supabase
    .from('published_builds')
    .select('*')
    .order('published_at', { ascending: false })
    .limit(200)

  if (filter?.classType) {
    query = query.eq('class_type', filter.classType)
  }

  const { data, error } = await query
  if (error) throw new Error(error.message)
  if (!data) return []

  const rows = data as PublishedBuildRow[]
  return rows.map((r) => ({
    id: r.id,
    authorId: r.author_id ?? '',
    authorName: r.author_name ?? 'Unknown',
    name: r.name,
    hash: r.hash,
    classType: r.class_type as ClassType,
    level: r.level ?? 121,
    tags: r.tags ?? [],
    description: r.description ?? '',
    archetypes: r.archetypes ?? undefined,
    weaponName: r.weapon_name ?? undefined,
    upvotes: r.upvotes ?? 0,
    saves: r.saves ?? 0,
    publishedAt: new Date(r.published_at).getTime(),
  }))
}

export async function publishBuild(
  userId: string,
  authorName: string,
  build: Omit<PublishedBuild, 'id' | 'authorId' | 'upvotes' | 'saves' | 'publishedAt'>,
): Promise<{ id: string }> {
  if (build.name.length > 200) throw new Error('Build name too long (200 max)')
  if (build.hash.length > 4000) throw new Error('Build hash too long')
  if (build.description && build.description.length > 5000) throw new Error('Description too long (5000 max)')
  const id = `${crypto.randomUUID()}`
  const { error } = await supabase.from('published_builds').insert({
    id,
    author_id: userId,
    author_name: authorName,
    name: build.name,
    hash: build.hash,
    class_type: build.classType,
    level: build.level,
    tags: build.tags,
    description: build.description,
    archetypes: build.archetypes ?? null,
    weapon_name: build.weaponName ?? null,
  })
  if (error) {
    console.error('[publishBuild] Supabase error:', error.message, error.details, error.hint)
    throw new Error(error.message)
  }
  return { id }
}

export async function unpublishBuild(userId: string, buildId: string): Promise<void> {
  const { error } = await supabase.from('published_builds').delete().eq('id', buildId).eq('author_id', userId)
  if (error) console.error('[unpublishBuild]', error.message)
}

export async function incrementBuildSaves(buildId: string): Promise<void> {
  const { error } = await supabase.rpc('increment_build_saves', { build_id: buildId })
  if (error) console.error('[incrementBuildSaves]', error.message)
}

export async function decrementBuildSaves(buildId: string): Promise<void> {
  const { error } = await supabase.rpc('decrement_build_saves', { build_id: buildId })
  if (error) console.error('[decrementBuildSaves]', error.message)
}

// --- TWP Leaderboard Cache ---

export interface TwpPlayerRow {
  name: string
  guild: string
  na_sr_players: number
  unknown_raids: number
  total_raids: number
}

export async function loadTwpPlayers(): Promise<TwpPlayerRow[]> {
  const { data, error } = await supabase
    .from('twp_players')
    .select('name, guild, na_sr_players, unknown_raids, total_raids')
    .order('na_sr_players', { ascending: true })
  if (error) {
    console.error('[loadTwpPlayers]', error.message)
    return []
  }
  return data ?? []
}

export async function saveTwpPlayers(players: TwpPlayerRow[]): Promise<void> {
  if (players.length === 0) return
  const rows = players.map(p => ({
    name: p.name,
    guild: p.guild,
    na_sr_players: p.na_sr_players,
    unknown_raids: p.unknown_raids,
    total_raids: p.total_raids,
    updated_at: new Date().toISOString(),
  }))
  const { error } = await supabase.from('twp_players').upsert(rows, { onConflict: 'name' })
  if (error) console.error('[saveTwpPlayers]', error.message)
}

export async function removeTwpPlayers(names: string[]): Promise<void> {
  if (names.length === 0) return
  const { error } = await supabase.from('twp_players').delete().in('name', names)
  if (error) console.error('[removeTwpPlayers]', error.message)
}

export interface TwpHistoryRow {
  name: string
  unknown_raids: number
  recorded_at: string
}

export async function recordTwpHistory(players: { name: string; unknown_raids: number }[]): Promise<void> {
  if (players.length === 0) return
  const now = new Date().toISOString()
  const rows = players.map(p => ({ name: p.name, unknown_raids: p.unknown_raids, recorded_at: now }))
  const { error } = await supabase.from('twp_player_history').insert(rows)
  if (error) console.error('[recordTwpHistory]', error.message)
}

/**
 * For every player with history since `cutoffIso`, return their MIN unknown_raids
 * observed in that window. Since raid counts are monotonically non-decreasing,
 * min = value at the earliest recorded point in the window ≈ baseline at window start.
 * Gains = current - baseline.
 */
export async function loadTwpBaselineSince(cutoffIso: string): Promise<Map<string, number>> {
  const map = new Map<string, number>()
  const PAGE = 1000
  let from = 0
  while (true) {
    const { data, error } = await supabase
      .from('twp_player_history')
      .select('name, unknown_raids')
      .gte('recorded_at', cutoffIso)
      .range(from, from + PAGE - 1)
    if (error) { console.error('[loadTwpBaselineSince]', error.message); break }
    if (!data || data.length === 0) break
    for (const r of data) {
      const prev = map.get(r.name)
      if (prev === undefined || r.unknown_raids < prev) map.set(r.name, r.unknown_raids)
    }
    if (data.length < PAGE) break
    from += PAGE
  }
  return map
}

export async function loadTwpHistory(names: string[]): Promise<TwpHistoryRow[]> {
  if (names.length === 0) return []
  const { data, error } = await supabase
    .from('twp_player_history')
    .select('name, unknown_raids, recorded_at')
    .in('name', names)
    .order('recorded_at', { ascending: true })
  if (error) {
    console.error('[loadTwpHistory]', error.message)
    return []
  }
  return data ?? []
}

// --- TWP Presence (online-status samples from the tiered cron) ---

// Max sample gap (minutes) that still counts as "online between the two samples".
// If a player is online at t1 and t2, and (t2 - t1) <= this value, we credit (t2 - t1)
// minutes. Larger gaps mean we lost coverage (cron failure, player offline then back on
// within the gap, etc.) and we refuse to extrapolate through them. Tier B fires every
// 2 h, so this threshold has to be >= 120 min to count consecutive samples from that tier.
export const TWP_PRESENCE_MAX_GAP_MIN = 135

export interface TwpPresenceSnapshot {
  name: string
  minutesOnline: number
  samples: number
  lastSeen: string | null
  currentlyOnline: boolean
  server: string | null
}

/**
 * Aggregate presence rows since `cutoffIso` into a per-player snapshot using
 * gap-between-samples semantics. Works correctly under mixed cadences (e.g. top 20
 * every 20 min, ranks 21-100 every 60 min) because each confirmed pair of
 * consecutive online samples contributes its actual elapsed gap.
 */
export async function loadTwpPresenceSince(cutoffIso: string): Promise<Map<string, TwpPresenceSnapshot>> {
  const byName = new Map<string, { recorded_at: string; online: boolean; server: string | null }[]>()
  const PAGE = 1000
  let from = 0
  while (true) {
    const { data, error } = await supabase
      .from('twp_player_presence')
      .select('name, recorded_at, online, server')
      .gte('recorded_at', cutoffIso)
      .order('recorded_at', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) { console.error('[loadTwpPresenceSince]', error.message); break }
    if (!data || data.length === 0) break
    for (const r of data) {
      const arr = byName.get(r.name) ?? []
      arr.push({ recorded_at: r.recorded_at, online: !!r.online, server: r.server ?? null })
      byName.set(r.name, arr)
    }
    if (data.length < PAGE) break
    from += PAGE
  }

  const acc = new Map<string, TwpPresenceSnapshot>()
  for (const [name, rows] of byName) {
    let minutesOnline = 0
    let lastSeen: string | null = null
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i]
      if (r.online) lastSeen = r.recorded_at
      if (i === 0) continue
      const prev = rows[i - 1]
      if (prev.online && r.online) {
        const gap = (Date.parse(r.recorded_at) - Date.parse(prev.recorded_at)) / 60_000
        if (gap > 0 && gap <= TWP_PRESENCE_MAX_GAP_MIN) minutesOnline += gap
      }
    }
    const latest = rows[rows.length - 1]
    acc.set(name, {
      name,
      minutesOnline: Math.round(minutesOnline),
      samples: rows.length,
      lastSeen,
      currentlyOnline: !!latest?.online,
      server: latest?.online ? latest.server : null,
    })
  }
  return acc
}

export interface TwpPresenceRow {
  name: string
  recorded_at: string
  online: boolean
  server: string | null
}

export async function loadTwpPresenceHistory(names: string[], cutoffIso: string): Promise<TwpPresenceRow[]> {
  if (names.length === 0) return []
  const out: TwpPresenceRow[] = []
  const PAGE = 1000
  let from = 0
  while (true) {
    const { data, error } = await supabase
      .from('twp_player_presence')
      .select('name, recorded_at, online, server')
      .in('name', names)
      .gte('recorded_at', cutoffIso)
      .order('recorded_at', { ascending: true })
      .range(from, from + PAGE - 1)
    if (error) { console.error('[loadTwpPresenceHistory]', error.message); break }
    if (!data || data.length === 0) break
    out.push(...data)
    if (data.length < PAGE) break
    from += PAGE
  }
  return out
}
