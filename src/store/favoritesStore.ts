// Persistent store for favorited builds, items, and crafting recipes
// Writes through to Supabase when user is logged in.

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ClassType, Item } from '../data/items'
import {
  fetchFavorites,
  upsertBuild,
  deleteBuild,
  upsertItem,
  deleteItem,
  upsertRecipe,
  deleteRecipe,
} from '../lib/supabase'

export interface RecentBuild {
  hash: string
  name: string
  classType: ClassType
  level: number
  viewedAt: number
}

export interface FavoritedBuild {
  id: string
  name: string
  hash: string
  classType: ClassType
  level: number
  savedAt: number
  tags?: string[]
  archetypes?: string[]
  description?: string
  weaponName?: string
}

export interface FavoritedItem {
  name: string
  displayName?: string
  rarity: string
  type: string
  level: number
  isCrafted?: boolean
  crHash?: string
  savedAt: number
}

export interface FavoritedRecipe {
  recipeId: number
  name: string
  skill: string
  type: string
  crHash: string
  savedAt: number
}

interface FavoritesState {
  builds: FavoritedBuild[]
  items: FavoritedItem[]
  recipes: FavoritedRecipe[]
  recentBuilds: RecentBuild[]
  syncing: boolean

  addRecentBuild: (build: Omit<RecentBuild, 'viewedAt'>) => void

  addBuild: (build: Omit<FavoritedBuild, 'id' | 'savedAt'>, userId?: string | null) => void
  removeBuild: (id: string, userId?: string | null) => void
  renameBuild: (id: string, newName: string, userId?: string | null) => void
  updateBuildMeta: (id: string, meta: Partial<Pick<FavoritedBuild, 'tags' | 'archetypes' | 'description' | 'weaponName'>>, userId?: string | null) => void
  hasBuild: (hash: string) => boolean

  toggleItem: (item: Item, crHash?: string, userId?: string | null) => void
  removeItem: (name: string, userId?: string | null) => void
  renameItem: (name: string, newDisplayName: string, userId?: string | null) => void
  hasItem: (name: string) => boolean

  toggleRecipe: (recipe: Omit<FavoritedRecipe, 'savedAt'>, userId?: string | null) => void
  hasRecipe: (crHash: string) => boolean
  renameRecipe: (crHash: string, newName: string, userId?: string | null) => void

  syncFromSupabase: (userId: string) => Promise<void>
}

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      builds: [],
      items: [],
      recipes: [],
      recentBuilds: [],
      syncing: false,

      addRecentBuild: (build) =>
        set((s) => {
          const filtered = s.recentBuilds.filter((b) => b.hash !== build.hash)
          return { recentBuilds: [{ ...build, viewedAt: Date.now() }, ...filtered].slice(0, 15) }
        }),

      addBuild: (build, userId) =>
        set((s) => {
          const base = build.name
          let name = base
          let n = 2
          while (s.builds.some((b) => b.name === name)) name = `${base} #${n++}`
          const entry: FavoritedBuild = { ...build, name, id: `${Date.now()}`, savedAt: Date.now() }
          if (userId) upsertBuild(userId, entry)
          return { builds: [entry, ...s.builds] }
        }),

      removeBuild: (id, userId) => {
        if (userId) deleteBuild(userId, id)
        set((s) => ({ builds: s.builds.filter((b) => b.id !== id) }))
      },

      renameBuild: (id, newName, userId) =>
        set((s) => {
          const updated = s.builds.map((b) => b.id === id ? { ...b, name: newName } : b)
          const entry = updated.find((b) => b.id === id)
          if (userId && entry) upsertBuild(userId, entry)
          return { builds: updated }
        }),

      updateBuildMeta: (id, meta, userId) =>
        set((s) => {
          const updated = s.builds.map((b) => b.id === id ? { ...b, ...meta } : b)
          const entry = updated.find((b) => b.id === id)
          if (userId && entry) upsertBuild(userId, entry)
          return { builds: updated }
        }),

      hasBuild: (hash) => get().builds.some((b) => b.hash === hash),

      toggleItem: (item, crHash, userId) =>
        set((s) => {
          if (s.items.some((i) => i.name === item.name)) {
            if (userId) deleteItem(userId, item.name)
            return { items: s.items.filter((i) => i.name !== item.name) }
          }
          const fav: FavoritedItem = {
            name: item.name,
            displayName: item.displayName,
            rarity: item.rarity,
            type: item.type,
            level: item.level,
            isCrafted: item.isCrafted ?? false,
            crHash,
            savedAt: Date.now(),
          }
          if (userId) upsertItem(userId, fav)
          return { items: [fav, ...s.items] }
        }),

      removeItem: (name, userId) => {
        if (userId) deleteItem(userId, name)
        set((s) => ({ items: s.items.filter((i) => i.name !== name) }))
      },

      renameItem: (name, newDisplayName, userId) =>
        set((s) => {
          const updated = s.items.map((i) => i.name === name ? { ...i, displayName: newDisplayName } : i)
          const entry = updated.find((i) => i.name === name)
          if (userId && entry) upsertItem(userId, entry)
          return { items: updated }
        }),

      hasItem: (name) => get().items.some((i) => i.name === name),

      toggleRecipe: (recipe, userId) =>
        set((s) => {
          if (s.recipes.some((r) => r.crHash === recipe.crHash)) {
            if (userId) deleteRecipe(userId, recipe.crHash)
            return { recipes: s.recipes.filter((r) => r.crHash !== recipe.crHash) }
          }
          const entry: FavoritedRecipe = { ...recipe, savedAt: Date.now() }
          if (userId) upsertRecipe(userId, entry)
          return { recipes: [entry, ...s.recipes] }
        }),

      hasRecipe: (crHash) => get().recipes.some((r) => r.crHash === crHash),

      renameRecipe: (crHash, newName, userId) =>
        set((s) => {
          const updated = s.recipes.map((r) => r.crHash === crHash ? { ...r, name: newName } : r)
          const entry = updated.find((r) => r.crHash === crHash)
          if (userId && entry) upsertRecipe(userId, entry)
          return { recipes: updated }
        }),

      syncFromSupabase: async (userId) => {
        set({ syncing: true })
        try {
          const remote = await fetchFavorites(userId)
          set((s) => {
            const localBuildIds = new Set(s.builds.map((b) => b.id))
            const mergedBuilds = [...s.builds, ...remote.builds.filter((b) => !localBuildIds.has(b.id))]
            const localItemNames = new Set(s.items.map((i) => i.name))
            const mergedItems = [...s.items, ...remote.items.filter((i) => !localItemNames.has(i.name))]
            const localRecipeHashes = new Set(s.recipes.map((r) => r.crHash))
            const mergedRecipes = [...s.recipes, ...remote.recipes.filter((r) => !localRecipeHashes.has(r.crHash))]
            return { builds: mergedBuilds, items: mergedItems, recipes: mergedRecipes }
          })
        } finally {
          set({ syncing: false })
        }
      },
    }),
    { name: 'wynnextras-favorites' },
  ),
)
