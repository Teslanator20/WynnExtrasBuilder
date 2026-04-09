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
  seq_can_view: boolean
  seq_can_edit: boolean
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
    dataSource: r.data_source === 'beta' ? 'production' : r.data_source === 'legacy' ? 'legacy' : 'legacy',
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

// --- SEQ Threads ---

export interface SeqEditLogEntry {
  editedAt: string
  editorName: string
}

export interface SeqThreadRow {
  id: string
  author_id: string
  author_name: string
  title: string
  content: string
  build_links: string[]
  tags: string[] | null
  class_type: string | null
  created_at: string
  updated_at: string
  edit_log: SeqEditLogEntry[] | null
}

export interface SeqThread {
  id: string
  authorId: string
  authorName: string
  title: string
  content: string
  buildLinks: string[]
  tags: string[]
  classType: string | null
  createdAt: number
  updatedAt: number
  editLog: SeqEditLogEntry[]
}

function rowToThread(r: SeqThreadRow): SeqThread {
  return {
    id: r.id,
    authorId: r.author_id,
    authorName: r.author_name,
    title: r.title,
    content: r.content,
    buildLinks: r.build_links ?? [],
    tags: r.tags ?? [],
    classType: r.class_type ?? null,
    createdAt: new Date(r.created_at).getTime(),
    updatedAt: new Date(r.updated_at).getTime(),
    editLog: r.edit_log ?? [],
  }
}

export async function fetchSeqThreads(): Promise<SeqThread[]> {
  const { data, error } = await supabase
    .from('seq_threads')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) { console.error('[fetchSeqThreads]', error.message); return [] }
  return (data as SeqThreadRow[]).map(rowToThread)
}

export async function upsertSeqThread(
  userId: string,
  authorName: string,
  thread: { id?: string; title: string; content: string; buildLinks: string[]; tags?: string[]; classType?: string | null },
): Promise<SeqThread | null> {
  const now = new Date().toISOString()

  if (thread.id) {
    // Fetch existing edit_log to append
    const { data: existing } = await supabase
      .from('seq_threads')
      .select('edit_log')
      .eq('id', thread.id)
      .single()
    const prevLog: SeqEditLogEntry[] = (existing?.edit_log as SeqEditLogEntry[] | null) ?? []
    const newLog = [...prevLog, { editedAt: now, editorName: authorName }]

    // Update existing — don't overwrite original author
    const { data, error } = await supabase
      .from('seq_threads')
      .update({
        title: thread.title,
        content: thread.content,
        build_links: thread.buildLinks,
        tags: thread.tags ?? [],
        class_type: thread.classType ?? null,
        updated_at: now,
        edit_log: newLog,
      })
      .eq('id', thread.id)
      .select()
      .single()
    if (error) { console.error('[upsertSeqThread]', error.message); return null }
    return rowToThread(data as SeqThreadRow)
  }

  // Insert new
  const id = crypto.randomUUID()
  const { data, error } = await supabase
    .from('seq_threads')
    .insert({
      id,
      author_id: userId,
      author_name: authorName,
      title: thread.title,
      content: thread.content,
      build_links: thread.buildLinks,
      tags: thread.tags ?? [],
      class_type: thread.classType ?? null,
      created_at: now,
      updated_at: now,
    })
    .select()
    .single()
  if (error) { console.error('[upsertSeqThread]', error.message); return null }
  return rowToThread(data as SeqThreadRow)
}

export async function deleteSeqThread(userId: string, threadId: string): Promise<void> {
  const { error } = await supabase
    .from('seq_threads')
    .delete()
    .eq('id', threadId)
    .eq('author_id', userId)
  if (error) console.error('[deleteSeqThread]', error.message)
}

export async function fetchSeqFavorites(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from('seq_favorites')
    .select('thread_id')
    .eq('user_id', userId)
  if (error) { console.error('[fetchSeqFavorites]', error.message); return [] }
  return (data as { thread_id: string }[]).map((r) => r.thread_id)
}

export async function addSeqFavorite(userId: string, threadId: string): Promise<void> {
  const { error } = await supabase
    .from('seq_favorites')
    .insert({ user_id: userId, thread_id: threadId })
  if (error) console.error('[addSeqFavorite]', error.message)
}

export async function removeSeqFavorite(userId: string, threadId: string): Promise<void> {
  const { error } = await supabase
    .from('seq_favorites')
    .delete()
    .eq('user_id', userId)
    .eq('thread_id', threadId)
  if (error) console.error('[removeSeqFavorite]', error.message)
}
