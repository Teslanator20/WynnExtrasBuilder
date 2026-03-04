import { create } from 'zustand'
import {
  supabase,
  fetchSeqThreads,
  upsertSeqThread,
  deleteSeqThread,
  fetchSeqFavorites,
  addSeqFavorite,
  removeSeqFavorite,
} from '../lib/supabase'
import type { SeqThread } from '../lib/supabase'

export type { SeqThread }

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string)?.trim()
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string)?.replace(/\s/g, '')

interface SeqState {
  canView: boolean
  canEdit: boolean
  accessChecked: boolean
  accessLoading: boolean
  accessError: string | null

  threads: SeqThread[]
  threadsLoading: boolean

  favoritedThreadIds: Set<string>

  checkAccess: () => Promise<void>
  fetchThreads: () => Promise<void>
  createThread: (title: string, content: string, buildLinks: string[], tags: string[], classType: string | null, userId: string, authorName: string) => Promise<SeqThread | null>
  updateThread: (id: string, patch: { title: string; content: string; buildLinks: string[]; tags: string[]; classType: string | null }, userId: string, authorName: string) => Promise<SeqThread | null>
  removeThread: (id: string, userId: string) => Promise<void>
  toggleFavorite: (threadId: string, userId: string) => Promise<void>
  fetchFavorites: (userId: string) => Promise<void>
  reset: () => void
}

const SEQ_CACHE_KEY = 'seq_access'
const SEQ_CACHE_TTL = 10 * 60 * 1000 // 10 minutes

function getCachedAccess(): { canView: boolean; canEdit: boolean } | null {
  try {
    const raw = sessionStorage.getItem(SEQ_CACHE_KEY)
    if (!raw) return null
    const cached = JSON.parse(raw) as { canView: boolean; canEdit: boolean; ts: number }
    if (Date.now() - cached.ts > SEQ_CACHE_TTL) return null
    return { canView: cached.canView, canEdit: cached.canEdit }
  } catch {
    return null
  }
}

function setCachedAccess(canView: boolean, canEdit: boolean) {
  try {
    sessionStorage.setItem(SEQ_CACHE_KEY, JSON.stringify({ canView, canEdit, ts: Date.now() }))
  } catch { /* quota exceeded — ignore */ }
}

export const useSeqStore = create<SeqState>()((set, get) => ({
  canView: false,
  canEdit: false,
  accessChecked: false,
  accessLoading: false,
  accessError: null,

  threads: [],
  threadsLoading: false,

  favoritedThreadIds: new Set<string>(),

  checkAccess: async () => {
    // Use cached result if available (prevents 429 on page reload)
    const cached = getCachedAccess()
    if (cached) {
      set({ canView: cached.canView, canEdit: cached.canEdit, accessChecked: true, accessLoading: false, accessError: null })
      return
    }

    set({ accessLoading: true, accessError: null })
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const jwt = session?.access_token
      if (!jwt) {
        set({ canView: false, canEdit: false, accessChecked: true, accessLoading: false, accessError: 'No session' })
        return
      }

      const res = await fetch(`${SUPABASE_URL}/functions/v1/check-discord-roles`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${jwt}`,
          'apikey': SUPABASE_ANON_KEY,
          'Content-Type': 'application/json',
        },
      })

      const text = await res.text()
      let body: { canView?: boolean; canEdit?: boolean; error?: string }
      try {
        body = JSON.parse(text)
      } catch {
        set({ canView: false, canEdit: false, accessChecked: true, accessLoading: false, accessError: `Bad response: ${text.slice(0, 200)}` })
        return
      }

      const canView = body.canView ?? false
      const canEdit = body.canEdit ?? false
      setCachedAccess(canView, canEdit)
      set({
        canView,
        canEdit,
        accessChecked: true,
        accessLoading: false,
        accessError: body.error && !canView ? body.error : null,
      })
    } catch (e) {
      // On network/429 error, fall back to any cached result (even expired)
      try {
        const raw = sessionStorage.getItem(SEQ_CACHE_KEY)
        if (raw) {
          const fallback = JSON.parse(raw) as { canView: boolean; canEdit: boolean }
          set({ canView: fallback.canView, canEdit: fallback.canEdit, accessChecked: true, accessLoading: false, accessError: null })
          return
        }
      } catch { /* ignore */ }
      set({ canView: false, canEdit: false, accessChecked: true, accessLoading: false, accessError: `Network: ${(e as Error).message}` })
    }
  },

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
    try { sessionStorage.removeItem(SEQ_CACHE_KEY) } catch { /* ignore */ }
    set({
      canView: false,
      canEdit: false,
      accessChecked: false,
      accessLoading: false,
      accessError: null,
      threads: [],
      threadsLoading: false,
      favoritedThreadIds: new Set(),
    })
  },
}))
