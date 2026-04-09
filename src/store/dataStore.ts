// Zustand store for loaded game data

import { create } from 'zustand'
import type { Item, ItemType } from '../data/items'
import type { ParsedTome, ParsedAspect } from '../data/parser'
import type { AbilityNode } from '../data/atree'
import type { ItemSet } from '../data/sets'
import type { CraftingRecipe, CraftingIngredient, CraftingSkill } from '../data/crafting'

export type DataSource = 'production' | 'legacy'

interface DataState {
  // Loading state
  isLoading: boolean
  error: string | null
  isLoaded: boolean
  dataSource: DataSource | null

  // Data
  items: Item[]
  itemsByName: Map<string, Item>
  itemsById: Map<number, Item>
  itemsByType: Map<ItemType, Item[]>
  tomes: ParsedTome[]
  tomesByType: Map<string, ParsedTome[]>
  aspects: ParsedAspect[]
  aspectsByClass: Map<string, ParsedAspect[]>
  atreeData: Record<string, AbilityNode[]>
  sets: ItemSet[]
  setsByName: Map<string, ItemSet>
  recipes: CraftingRecipe[]
  ingredients: CraftingIngredient[]
  majIds: Record<string, { displayName: string; description: string }>

  // Actions
  setLoading: (loading: boolean) => void
  setError: (error: string | null) => void
  setDataSource: (source: DataSource | null) => void
  setItems: (items: Item[]) => void
  setTomes: (tomes: ParsedTome[]) => void
  setAspects: (aspects: ParsedAspect[]) => void
  setAtreeData: (data: Record<string, AbilityNode[]>) => void
  setSets: (sets: ItemSet[]) => void
  setRecipes: (recipes: CraftingRecipe[]) => void
  setIngredients: (ingredients: CraftingIngredient[]) => void
  setMajIds: (data: Record<string, { displayName: string; description: string }>) => void

  // Queries
  searchItems: (query: string, type?: ItemType) => Item[]
  getItemByName: (name: string) => Item | undefined
  getItemById: (id: number) => Item | undefined
  getItemsByType: (type: ItemType) => Item[]
  searchTomes: (query: string, type?: string) => ParsedTome[]
  getAspectsForClass: (className: string) => ParsedAspect[]
  searchIngredients: (query: string, skill?: CraftingSkill) => CraftingIngredient[]
}

export const useDataStore = create<DataState>((set, get) => ({
  isLoading: false,
  error: null,
  isLoaded: false,
  dataSource: null,

  items: [],
  itemsByName: new Map(),
  itemsById: new Map(),
  itemsByType: new Map(),
  tomes: [],
  tomesByType: new Map(),
  aspects: [],
  aspectsByClass: new Map(),
  atreeData: {},
  sets: [],
  setsByName: new Map(),
  recipes: [],
  ingredients: [],
  majIds: {},

  // isLoaded is set to true only when setLoading(false) is called (after ALL data is loaded)
  setLoading: (isLoading) => set(isLoading ? { isLoading } : { isLoading, isLoaded: true }),
  setError: (error) => set({ error }),
  setDataSource: (dataSource) => set({ dataSource }),

  setItems: (items) => {
    const itemsByName = new Map<string, Item>()
    const itemsById = new Map<number, Item>()
    const itemsByType = new Map<ItemType, Item[]>()

    for (const item of items) {
      if (item.persistent) continue // Skip remap stubs from search/browse
      itemsByName.set(item.name.toLowerCase(), item)
      if (item.id !== undefined) {
        itemsById.set(item.id, item)
      }
      const typeList = itemsByType.get(item.type) || []
      typeList.push(item)
      itemsByType.set(item.type, typeList)
    }
    // Add remapID redirects so old IDs resolve to the replacement item
    for (const item of items) {
      if (item.remapID !== undefined && item.id !== undefined) {
        const target = itemsById.get(item.remapID)
        if (target) itemsById.set(item.id, target)
      }
    }

    set({ items: items.filter(i => !i.persistent), itemsByName, itemsById, itemsByType })
  },

  setTomes: (tomes) => {
    const tomesByType = new Map<string, ParsedTome[]>()
    for (const tome of tomes) {
      const list = tomesByType.get(tome.type) || []
      list.push(tome)
      tomesByType.set(tome.type, list)
    }
    set({ tomes, tomesByType })
  },

  setAspects: (aspects) => {
    const aspectsByClass = new Map<string, ParsedAspect[]>()
    for (const aspect of aspects) {
      const list = aspectsByClass.get(aspect.class) || []
      list.push(aspect)
      aspectsByClass.set(aspect.class, list)
    }
    set({ aspects, aspectsByClass })
  },

  setAtreeData: (data) => {
    set({ atreeData: data })
  },

  setSets: (sets) => {
    const setsByName = new Map<string, ItemSet>()
    for (const s of sets) {
      setsByName.set(s.name, s)
    }
    set({ sets, setsByName })
  },

  setRecipes: (recipes) => set({ recipes }),
  setIngredients: (ingredients) => set({ ingredients }),
  setMajIds: (majIds) => set({ majIds }),

  searchItems: (query, type) => {
    const { items } = get()
    const q = query.toLowerCase().trim()
    if (!q) return type ? get().getItemsByType(type) : []

    let pool = items
    if (type) {
      pool = get().itemsByType.get(type) || []
    }

    return pool
      .filter(item => item.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q)
        const bStarts = b.name.toLowerCase().startsWith(q)
        if (aStarts !== bStarts) return aStarts ? -1 : 1
        return b.level - a.level
      })
      .slice(0, 100)
  },

  getItemByName: (name) => {
    return get().itemsByName.get(name.toLowerCase())
  },

  getItemById: (id) => {
    return get().itemsById.get(id)
  },

  getItemsByType: (type) => {
    return get().itemsByType.get(type) || []
  },

  searchTomes: (query, type) => {
    const { tomes } = get()
    const q = query.toLowerCase().trim()
    let pool = tomes
    if (type) {
      pool = get().tomesByType.get(type) || []
    }
    if (!q) return pool.slice(0, 30)
    return pool
      .filter(t => t.name.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(q)
        const bStarts = b.name.toLowerCase().startsWith(q)
        if (aStarts !== bStarts) return aStarts ? -1 : 1
        return b.level - a.level
      })
      .slice(0, 30)
  },

  getAspectsForClass: (className) => {
    return get().aspectsByClass.get(className.toLowerCase()) || []
  },

  searchIngredients: (query, skill) => {
    let pool = get().ingredients
    if (skill) pool = pool.filter(i => i.skills.includes(skill))
    const q = query.toLowerCase().trim()
    if (!q) return pool.slice(0, 50)
    return pool
      .filter(i => i.displayName.toLowerCase().includes(q))
      .sort((a, b) => {
        const aStarts = a.displayName.toLowerCase().startsWith(q)
        const bStarts = b.displayName.toLowerCase().startsWith(q)
        if (aStarts !== bStarts) return aStarts ? -1 : 1
        return b.level - a.level
      })
      .slice(0, 50)
  },
}))
