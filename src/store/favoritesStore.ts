// Persistent store for favorited builds, items, and crafting recipes

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ClassType, Item } from '../data/items'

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
  savedAt: number
}

export interface FavoritedRecipe {
  recipeId: number
  name: string    // e.g. "Helmet"
  skill: string   // e.g. "ARMOURING"
  type: string    // e.g. "HELMET"
  savedAt: number
}

interface FavoritesState {
  builds: FavoritedBuild[]
  items: FavoritedItem[]
  recipes: FavoritedRecipe[]

  // Builds
  addBuild: (build: Omit<FavoritedBuild, 'id' | 'savedAt'>) => void
  removeBuild: (id: string) => void
  hasBuild: (hash: string) => boolean

  // Items
  toggleItem: (item: Item) => void
  removeItem: (name: string) => void
  hasItem: (name: string) => boolean

  // Recipes
  toggleRecipe: (recipe: Omit<FavoritedRecipe, 'savedAt'>) => void
  hasRecipe: (recipeId: number) => boolean
}

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      builds: [],
      items: [],
      recipes: [],

      addBuild: (build) =>
        set((s) => ({
          builds: [{ ...build, id: `${Date.now()}`, savedAt: Date.now() }, ...s.builds],
        })),

      removeBuild: (id) =>
        set((s) => ({ builds: s.builds.filter((b) => b.id !== id) })),

      hasBuild: (hash) => get().builds.some((b) => b.hash === hash),

      toggleItem: (item) =>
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
            savedAt: Date.now(),
          }
          return { items: [fav, ...s.items] }
        }),

      removeItem: (name) =>
        set((s) => ({ items: s.items.filter((i) => i.name !== name) })),

      hasItem: (name) => get().items.some((i) => i.name === name),

      toggleRecipe: (recipe) =>
        set((s) => {
          if (s.recipes.some((r) => r.recipeId === recipe.recipeId)) {
            return { recipes: s.recipes.filter((r) => r.recipeId !== recipe.recipeId) }
          }
          return { recipes: [{ ...recipe, savedAt: Date.now() }, ...s.recipes] }
        }),

      hasRecipe: (recipeId) => get().recipes.some((r) => r.recipeId === recipeId),
    }),
    { name: 'wynnpalace-favorites' },
  ),
)
