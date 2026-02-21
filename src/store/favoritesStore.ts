// Persistent store for favorited builds, items, and crafting recipes

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ClassType, Item } from '../data/items'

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
  name: string    // e.g. "Helmet 100-105"
  skill: string   // e.g. "ARMOURING"
  type: string    // e.g. "HELMET"
  crHash: string  // full craft hash (recipe + all 6 ingredients + tiers + speed)
  savedAt: number
}

interface FavoritesState {
  builds: FavoritedBuild[]
  items: FavoritedItem[]
  recipes: FavoritedRecipe[]
  recentBuilds: RecentBuild[]
  addRecentBuild: (build: Omit<RecentBuild, 'viewedAt'>) => void

  // Builds
  addBuild: (build: Omit<FavoritedBuild, 'id' | 'savedAt'>) => void
  removeBuild: (id: string) => void
  hasBuild: (hash: string) => boolean

  // Items
  toggleItem: (item: Item, crHash?: string) => void
  removeItem: (name: string) => void
  hasItem: (name: string) => boolean
  renameItem: (name: string, newDisplayName: string) => void

  // Recipes
  toggleRecipe: (recipe: Omit<FavoritedRecipe, 'savedAt'>) => void
  hasRecipe: (crHash: string) => boolean
  renameRecipe: (crHash: string, newName: string) => void

  // Builds (extra)
  renameBuild: (id: string, newName: string) => void
}

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      builds: [],
      items: [],
      recipes: [],
      recentBuilds: [],

      addRecentBuild: (build) =>
        set((s) => {
          const filtered = s.recentBuilds.filter((b) => b.hash !== build.hash)
          return { recentBuilds: [{ ...build, viewedAt: Date.now() }, ...filtered].slice(0, 15) }
        }),

      addBuild: (build) =>
        set((s) => {
          const base = build.name
          let name = base
          let n = 2
          while (s.builds.some((b) => b.name === name)) name = `${base} #${n++}`
          return { builds: [{ ...build, name, id: `${Date.now()}`, savedAt: Date.now() }, ...s.builds] }
        }),

      removeBuild: (id) =>
        set((s) => ({ builds: s.builds.filter((b) => b.id !== id) })),

      hasBuild: (hash) => get().builds.some((b) => b.hash === hash),

      toggleItem: (item, crHash) =>
        set((s) => {
          if (s.items.some((i) => i.name === item.name)) {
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
          return { items: [fav, ...s.items] }
        }),

      removeItem: (name) =>
        set((s) => ({ items: s.items.filter((i) => i.name !== name) })),

      hasItem: (name) => get().items.some((i) => i.name === name),

      renameItem: (name, newDisplayName) =>
        set((s) => ({
          items: s.items.map((i) => i.name === name ? { ...i, displayName: newDisplayName } : i),
        })),

      toggleRecipe: (recipe) =>
        set((s) => {
          if (s.recipes.some((r) => r.crHash === recipe.crHash)) {
            return { recipes: s.recipes.filter((r) => r.crHash !== recipe.crHash) }
          }
          return { recipes: [{ ...recipe, savedAt: Date.now() }, ...s.recipes] }
        }),

      hasRecipe: (crHash) => get().recipes.some((r) => r.crHash === crHash),

      renameRecipe: (crHash, newName) =>
        set((s) => ({
          recipes: s.recipes.map((r) => r.crHash === crHash ? { ...r, name: newName } : r),
        })),

      renameBuild: (id, newName) =>
        set((s) => ({
          builds: s.builds.map((b) => b.id === id ? { ...b, name: newName } : b),
        })),
    }),
    { name: 'wynnpalace-favorites' },
  ),
)
