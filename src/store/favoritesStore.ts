// Persistent store for favorited builds, items, and crafting recipes
// Writes through to Supabase when user is logged in.

import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { ClassType, Item } from '../data/items'
import type { DataSource } from './dataStore'
import {
  fetchFavorites,
  upsertBuild,
  deleteBuild,
  upsertItem,
  deleteItem,
  upsertRecipe,
  deleteRecipe,
  upsertFolder as upsertRemoteFolder,
  deleteFolder as deleteRemoteFolder,
  upsertRecipeFolder as upsertRemoteRecipeFolder,
  deleteRecipeFolder as deleteRemoteRecipeFolder,
} from '../lib/supabase'

export interface RecentBuild {
  hash: string
  name: string
  classType: ClassType
  level: number
  viewedAt: number
  dataSource?: DataSource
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
  publishedId?: string
  folderId?: string    // kept for backwards-compat with persisted data
  folderIds?: string[] // multi-folder support (builds can belong to many folders)
  dataSource?: DataSource
}

export interface Folder {
  id: string
  name: string
  createdAt: number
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
  folderId?: string
}

interface FavoritesState {
  builds: FavoritedBuild[]
  items: FavoritedItem[]
  recipes: FavoritedRecipe[]
  recentBuilds: RecentBuild[]
  folders: Folder[]
  syncing: boolean
  saveError: string | null
  clearSaveError: () => void

  addRecentBuild: (build: Omit<RecentBuild, 'viewedAt'>) => void

  addBuild: (build: Omit<FavoritedBuild, 'id' | 'savedAt'>, userId?: string | null) => void
  removeBuild: (id: string, userId?: string | null) => void
  renameBuild: (id: string, newName: string, userId?: string | null) => void
  updateBuildMeta: (id: string, meta: Partial<Pick<FavoritedBuild, 'tags' | 'archetypes' | 'description' | 'weaponName' | 'publishedId' | 'folderId' | 'folderIds'>>, userId?: string | null) => void
  hasBuild: (hash: string) => boolean

  toggleItem: (item: Item, crHash?: string, userId?: string | null) => void
  removeItem: (name: string, userId?: string | null) => void
  renameItem: (name: string, newDisplayName: string, userId?: string | null) => void
  hasItem: (name: string) => boolean

  toggleRecipe: (recipe: Omit<FavoritedRecipe, 'savedAt'>, userId?: string | null) => void
  hasRecipe: (crHash: string) => boolean
  renameRecipe: (crHash: string, newName: string, userId?: string | null) => void

  createFolder: (name: string, userId?: string | null) => string
  renameFolder: (id: string, name: string, userId?: string | null) => void
  deleteFolder: (id: string, userId?: string | null) => void
  mergeFolders: (incoming: Folder[], userId?: string | null) => void

  recipeFolders: Folder[]
  createRecipeFolder: (name: string, userId?: string | null) => string
  renameRecipeFolder: (id: string, name: string, userId?: string | null) => void
  deleteRecipeFolder: (id: string, userId?: string | null) => void
  setRecipeFolder: (crHash: string, folderId: string | undefined, userId?: string | null) => void

  syncFromSupabase: (userId: string) => Promise<void>
}

type FavoritesPersistedState = Pick<FavoritesState,
  'builds' | 'items' | 'recipes' | 'recentBuilds' | 'folders' | 'recipeFolders' | 'syncing' | 'saveError'
>

export const useFavoritesStore = create<FavoritesState>()(
  persist(
    (set, get) => ({
      builds: [],
      items: [],
      recipes: [],
      recentBuilds: [],
      folders: [] as Folder[],
      recipeFolders: [] as Folder[],
      syncing: false,
      saveError: null,
      clearSaveError: () => set({ saveError: null }),

      addRecentBuild: (build) =>
        set((s) => {
          const filtered = s.recentBuilds.filter((b) => b.hash !== build.hash)
          return { recentBuilds: [{ ...build, viewedAt: Date.now() }, ...filtered].slice(0, 15) }
        }),

      addBuild: (build, userId) =>
        set((s) => {
          if (s.builds.length >= 200) return { saveError: 'Build limit reached (200 max). Remove a build to save new ones.' }
          if (s.builds.some((b) => b.hash === build.hash)) return s
          const base = build.name
          let name = base
          let n = 2
          while (s.builds.some((b) => b.name === name)) name = `${base} #${n++}`
          const entry: FavoritedBuild = { ...build, name, id: crypto.randomUUID(), savedAt: Date.now() }
          if (userId) upsertBuild(userId, entry).then((err) => { if (err) set({ saveError: `Failed to save build: ${err}` }) })
          return { builds: [entry, ...s.builds], saveError: null }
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

      createFolder: (name, userId) => {
        const id = crypto.randomUUID()
        const folder = { id, name, createdAt: Date.now() }
        set((s) => ({ folders: [...s.folders, folder] }))
        if (userId) upsertRemoteFolder(userId, folder)
        return id
      },

      renameFolder: (id, name, userId) =>
        set((s) => {
          const updated = s.folders.map((f) => f.id === id ? { ...f, name } : f)
          const folder = updated.find((f) => f.id === id)
          if (userId && folder) upsertRemoteFolder(userId, folder)
          return { folders: updated }
        }),

      deleteFolder: (id, userId) => {
        if (userId) deleteRemoteFolder(userId, id)
        set((s) => ({
          folders: s.folders.filter((f) => f.id !== id),
          builds: s.builds.map((b) => ({
            ...b,
            folderId: b.folderId === id ? undefined : b.folderId,
            folderIds: b.folderIds?.filter((fid) => fid !== id),
          })),
        }))
      },

      mergeFolders: (incoming, userId) =>
        set((s) => {
          const existing = new Set(s.folders.map((f) => f.id))
          const toAdd = incoming.filter((f) => f.id && f.name && !existing.has(f.id))
          if (userId) toAdd.forEach((f) => upsertRemoteFolder(userId, f))
          return toAdd.length > 0 ? { folders: [...s.folders, ...toAdd] } : s
        }),

      createRecipeFolder: (name, userId) => {
        const id = crypto.randomUUID()
        const folder = { id, name, createdAt: Date.now() }
        set((s) => ({ recipeFolders: [...s.recipeFolders, folder] }))
        if (userId) upsertRemoteRecipeFolder(userId, folder)
        return id
      },

      renameRecipeFolder: (id, name, userId) =>
        set((s) => {
          const updated = s.recipeFolders.map((f) => f.id === id ? { ...f, name } : f)
          const folder = updated.find((f) => f.id === id)
          if (userId && folder) upsertRemoteRecipeFolder(userId, folder)
          return { recipeFolders: updated }
        }),

      deleteRecipeFolder: (id, userId) => {
        if (userId) deleteRemoteRecipeFolder(userId, id)
        set((s) => ({
          recipeFolders: s.recipeFolders.filter((f) => f.id !== id),
          recipes: s.recipes.map((r) => r.folderId === id ? { ...r, folderId: undefined } : r),
        }))
      },

      setRecipeFolder: (crHash, folderId, userId) =>
        set((s) => {
          const updated = s.recipes.map((r) => r.crHash === crHash ? { ...r, folderId } : r)
          const entry = updated.find((r) => r.crHash === crHash)
          if (userId && entry) upsertRecipe(userId, entry)
          return { recipes: updated }
        }),

      syncFromSupabase: async (userId) => {
        set({ syncing: true })
        try {
          const remote = await fetchFavorites(userId)
          const { builds: localBuilds, items: localItems, recipes: localRecipes, folders: localFolders, recipeFolders: localRecipeFolders } = get()

          // Push local-only data to Supabase (handles first login, offline adds, etc.)
          // Migrate old Date.now()-style IDs to UUIDs while pushing
          const pushes: Promise<unknown>[] = []
          const isUuid = (id: string) =>
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
          const remoteIds = new Set(remote.builds.map((b) => b.id))
          const reIdMap = new Map<string, string>()
          for (const build of localBuilds) {
            if (!remoteIds.has(build.id)) {
              const id = isUuid(build.id) ? build.id : crypto.randomUUID()
              if (id !== build.id) reIdMap.set(build.id, id)
              pushes.push(upsertBuild(userId, { ...build, id }))
            }
          }

          const remoteItemNames = new Set(remote.items.map((i) => i.name))
          for (const item of localItems) {
            if (!remoteItemNames.has(item.name)) pushes.push(upsertItem(userId, item))
          }

          const remoteRecipeHashes = new Set(remote.recipes.map((r) => r.crHash))
          for (const recipe of localRecipes) {
            if (!remoteRecipeHashes.has(recipe.crHash)) pushes.push(upsertRecipe(userId, recipe))
          }

          const remoteFolderIds = new Set(remote.folders.map((f) => f.id))
          for (const folder of localFolders) {
            if (!remoteFolderIds.has(folder.id)) pushes.push(upsertRemoteFolder(userId, folder))
          }

          const remoteRecipeFolderIds = new Set(remote.recipeFolders.map((f) => f.id))
          for (const folder of localRecipeFolders) {
            if (!remoteRecipeFolderIds.has(folder.id)) pushes.push(upsertRemoteRecipeFolder(userId, folder))
          }

          // Wait for all pushes to complete before merging state
          await Promise.allSettled(pushes)

          // Merge: apply ID migrations, then add remote-only items
          set((s) => {
            const localWithNewIds = reIdMap.size > 0
              ? s.builds.map((b) => reIdMap.has(b.id) ? { ...b, id: reIdMap.get(b.id)! } : b)
              : s.builds
            const localBuildIds = new Set(localWithNewIds.map((b) => b.id))
            const mergedBuilds = [...localWithNewIds, ...remote.builds.filter((b) => !localBuildIds.has(b.id))].slice(0, 200)
            const localItemNames = new Set(s.items.map((i) => i.name))
            const mergedItems = [...s.items, ...remote.items.filter((i) => !localItemNames.has(i.name))]
            const localRecipeHashes = new Set(s.recipes.map((r) => r.crHash))
            const mergedRecipes = [...s.recipes, ...remote.recipes.filter((r) => !localRecipeHashes.has(r.crHash))]
            const localFolderIds = new Set(s.folders.map((f) => f.id))
            const mergedFolders = [...s.folders, ...remote.folders.filter((f) => !localFolderIds.has(f.id))]
            const localRFolderIds = new Set(s.recipeFolders.map((f) => f.id))
            const mergedRecipeFolders = [...s.recipeFolders, ...remote.recipeFolders.filter((f) => !localRFolderIds.has(f.id))]
            return { builds: mergedBuilds, items: mergedItems, recipes: mergedRecipes, folders: mergedFolders, recipeFolders: mergedRecipeFolders }
          })
        } finally {
          set({ syncing: false })
        }
      },
    }),
    {
      name: 'wynnextras-favorites',
      version: 2,
      migrate: (state: unknown, version: number) => {
        const s = state as FavoritesPersistedState
        if (version < 2 && s.builds) {
          // Fruma migration: old production (undefined) → legacy, old beta → production
          s.builds = s.builds.map(b => ({
            ...b,
            dataSource: (b.dataSource as string) === 'beta' ? 'production' : (b.dataSource || 'legacy'),
          }))
          if (s.recentBuilds) {
            s.recentBuilds = s.recentBuilds.map(b => ({
              ...b,
              dataSource: (b.dataSource as string) === 'beta' ? 'production' : (b.dataSource || 'legacy'),
            }))
          }
        }
        return s
      },
    },
  ),
)
