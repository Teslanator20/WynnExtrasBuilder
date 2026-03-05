import { create } from 'zustand'
import {
  fetchSeqThreads,
  upsertSeqThread,
  deleteSeqThread,
  fetchSeqFavorites,
  addSeqFavorite,
  removeSeqFavorite,
} from '../lib/supabase'
import type { SeqThread } from '../lib/supabase'

export type { SeqThread }

interface SeqState {
  threads: SeqThread[]
  threadsLoading: boolean

  favoritedThreadIds: Set<string>

  fetchThreads: () => Promise<void>
  createThread: (title: string, content: string, buildLinks: string[], tags: string[], classType: string | null, userId: string, authorName: string) => Promise<SeqThread | null>
  updateThread: (id: string, patch: { title: string; content: string; buildLinks: string[]; tags: string[]; classType: string | null }, userId: string, authorName: string) => Promise<SeqThread | null>
  removeThread: (id: string, userId: string) => Promise<void>
  toggleFavorite: (threadId: string, userId: string) => Promise<void>
  fetchFavorites: (userId: string) => Promise<void>
  reset: () => void
}

export const useSeqStore = create<SeqState>()((set, get) => ({
  threads: [],
  threadsLoading: false,

  favoritedThreadIds: new Set<string>(),

  fetchThreads: async () => {
    set({ threadsLoading: true })
    try {
      const threads = await fetchSeqThreads()
      set({ threads, threadsLoading: false })
    } catch {
      set({ threadsLoading: false })
    }
  },

  createThread: async (title, content, buildLinks, tags, classType, userId, authorName) => {
    const thread = await upsertSeqThread(userId, authorName, { title, content, buildLinks, tags, classType })
    if (thread) {
      set((s) => ({ threads: [thread, ...s.threads] }))
    }
    return thread
  },

  updateThread: async (id, { title, content, buildLinks, tags, classType }, userId, authorName) => {
    const thread = await upsertSeqThread(userId, authorName, { id, title, content, buildLinks, tags, classType })
    if (thread) {
      set((s) => ({ threads: s.threads.map((t) => t.id === id ? thread : t) }))
    }
    return thread
  },

  removeThread: async (id, userId) => {
    await deleteSeqThread(userId, id)
    set((s) => ({
      threads: s.threads.filter((t) => t.id !== id),
      favoritedThreadIds: (() => {
        const next = new Set(s.favoritedThreadIds)
        next.delete(id)
        return next
      })(),
    }))
  },

  toggleFavorite: async (threadId, userId) => {
    const { favoritedThreadIds } = get()
    if (favoritedThreadIds.has(threadId)) {
      await removeSeqFavorite(userId, threadId)
      set((s) => {
        const next = new Set(s.favoritedThreadIds)
        next.delete(threadId)
        return { favoritedThreadIds: next }
      })
    } else {
      await addSeqFavorite(userId, threadId)
      set((s) => {
        const next = new Set(s.favoritedThreadIds)
        next.add(threadId)
        return { favoritedThreadIds: next }
      })
    }
  },

  fetchFavorites: async (userId) => {
    const ids = await fetchSeqFavorites(userId)
    set({ favoritedThreadIds: new Set(ids) })
  },

  reset: () => {
    set({
      threads: [],
      threadsLoading: false,
      favoritedThreadIds: new Set(),
    })
  },
}))
