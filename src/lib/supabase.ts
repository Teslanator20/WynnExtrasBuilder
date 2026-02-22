import { createClient } from '@supabase/supabase-js'
import type { FavoritedBuild, FavoritedItem, FavoritedRecipe } from '../store/favoritesStore'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string

export const supabase = createClient(supabaseUrl, supabaseAnonKey)

// --- Profile ---

export interface ProfileRow {
  user_id: string
  display_name: string | null
  minecraft_username: string | null
  library_public: boolean
  share_aspects: boolean
}

export async function fetchProfile(userId: string): Promise<ProfileRow | null> {
  const { data } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', userId)
    .single()
  return data as ProfileRow | null
}

export async function upsertProfile(userId: string, patch: Partial<Omit<ProfileRow, 'user_id'>>) {
  await supabase
    .from('profiles')
    .upsert({ user_id: userId, ...patch }, { onConflict: 'user_id' })
}

// --- Builds ---

export async function fetchBuilds(userId: string): Promise<FavoritedBuild[]> {
  const { data } = await supabase
    .from('saved_builds')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
  if (!data) return []
  return data.map((r: Record<string, any>) => ({
    id: r.id,
    name: r.name,
    hash: r.hash,
    classType: r.class_type,
    level: r.level,
    savedAt: new Date(r.saved_at).getTime(),
  }))
}

export async function upsertBuild(userId: string, build: FavoritedBuild) {
  await supabase.from('saved_builds').upsert(
    {
      id: build.id,
      user_id: userId,
      name: build.name,
      hash: build.hash,
      class_type: build.classType,
      level: build.level,
      saved_at: new Date(build.savedAt).toISOString(),
    },
    { onConflict: 'id' },
  )
}

export async function deleteBuild(userId: string, buildId: string) {
  await supabase.from('saved_builds').delete().eq('user_id', userId).eq('id', buildId)
}

// --- Items ---

export async function fetchItems(userId: string): Promise<FavoritedItem[]> {
  const { data } = await supabase
    .from('saved_items')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
  if (!data) return []
  return data.map((r: Record<string, any>) => ({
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
  await supabase.from('saved_items').upsert(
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
}

export async function deleteItem(userId: string, name: string) {
  await supabase.from('saved_items').delete().eq('user_id', userId).eq('name', name)
}

// --- Recipes ---

export async function fetchRecipes(userId: string): Promise<FavoritedRecipe[]> {
  const { data } = await supabase
    .from('saved_recipes')
    .select('*')
    .eq('user_id', userId)
    .order('saved_at', { ascending: false })
  if (!data) return []
  return data.map((r: Record<string, any>) => ({
    recipeId: r.recipe_id,
    name: r.name,
    skill: r.skill,
    type: r.type,
    crHash: r.cr_hash,
    savedAt: new Date(r.saved_at).getTime(),
  }))
}

export async function upsertRecipe(userId: string, recipe: FavoritedRecipe) {
  await supabase.from('saved_recipes').upsert(
    {
      user_id: userId,
      recipe_id: String(recipe.recipeId),
      name: recipe.name,
      skill: recipe.skill,
      type: recipe.type,
      cr_hash: recipe.crHash,
      saved_at: new Date(recipe.savedAt).toISOString(),
    },
    { onConflict: 'user_id, cr_hash' },
  )
}

export async function deleteRecipe(userId: string, crHash: string) {
  await supabase.from('saved_recipes').delete().eq('user_id', userId).eq('cr_hash', crHash)
}

// --- Combined fetch ---

export async function fetchFavorites(userId: string) {
  const [builds, items, recipes] = await Promise.all([
    fetchBuilds(userId),
    fetchItems(userId),
    fetchRecipes(userId),
  ])
  return { builds, items, recipes }
}
