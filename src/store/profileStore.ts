import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Session } from '@supabase/supabase-js'
import { supabase, fetchProfile, upsertProfile } from '../lib/supabase'
import { useFavoritesStore } from './favoritesStore'

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string)?.trim()
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string)?.replace(/\s/g, '')

/** Call check-discord-roles and persist result to profiles table. */
async function checkSeqAccessOnLogin(jwt: string, userId: string): Promise<{ canView: boolean; canEdit: boolean } | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/check-discord-roles`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${jwt}`, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
    })
    const body = await res.json()
    const canView = body.canView ?? false
    const canEdit = body.canEdit ?? false
    // Persist to profiles so the 3am cron and other sessions can read it
    await upsertProfile(userId, { seq_can_view: canView, seq_can_edit: canEdit })
    return { canView, canEdit }
  } catch {
    return null
  }
}

interface ProfileState {
  userId: string | null
  username: string | null
  avatarUrl: string | null
  isLoggedIn: boolean
  provider: string | null
  providers: string[]
  minecraftUsername: string | null
  libraryPublic: boolean
  shareAspects: boolean
  seqCanView: boolean
  seqCanEdit: boolean

  setFromSession: (session: Session) => Promise<void>
  logout: () => void
  syncMinecraftUsername: (mc: string | null) => Promise<void>
  setLibraryPublic: (v: boolean) => void
  setShareAspects: (v: boolean) => void
}

type ProfilePersistedState = Pick<ProfileState,
  'userId' | 'username' | 'avatarUrl' | 'isLoggedIn' | 'provider' | 'providers' |
  'minecraftUsername' | 'libraryPublic' | 'shareAspects' | 'seqCanView' | 'seqCanEdit'
> & {
  provider?: string | null
  providers?: string[]
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set, get) => ({
      userId: null,
      username: null,
      avatarUrl: null,
      isLoggedIn: false,
      provider: null,
      providers: [],
      minecraftUsername: null,
      libraryPublic: false,
      shareAspects: true,
      seqCanView: false,
      seqCanEdit: false,

      setFromSession: async (session) => {
        const user = session.user
        const meta = user.user_metadata ?? {}
        const appProviders = user.app_metadata?.providers as string[] | undefined
        const primary = (user.app_metadata?.provider as string | undefined) ?? null
        set({
          userId: user.id,
          username: (meta.full_name as string | undefined) ?? (meta.name as string | undefined) ?? (meta.email as string | undefined) ?? null,
          avatarUrl: (meta.avatar_url as string | undefined) ?? null,
          isLoggedIn: true,
          provider: primary,
          providers: appProviders?.length ? [...new Set(appProviders)] : (primary ? [primary] : []),
        })

        let profile = await fetchProfile(user.id)
        if (!profile) {
          await upsertProfile(user.id, {
            display_name: (meta.full_name as string | undefined) ?? null,
            library_public: false,
            share_aspects: true,
          })
          profile = await fetchProfile(user.id)
        }
        if (profile) {
          set({
            minecraftUsername: profile.minecraft_username,
            libraryPublic: profile.library_public,
            shareAspects: profile.share_aspects,
            seqCanView: profile.seq_can_view ?? false,
            seqCanEdit: profile.seq_can_edit ?? false,
          })
        }

        // Check Discord roles for SEQ access (fire-and-forget, updates profile)
        const hasDiscord = (user.app_metadata?.providers as string[] | undefined)?.includes('discord')
        if (hasDiscord) {
          checkSeqAccessOnLogin(session.access_token, user.id).then(result => {
            if (result) set({ seqCanView: result.canView, seqCanEdit: result.canEdit })
          }).catch(() => {})
        }

        await useFavoritesStore.getState().syncFromSupabase(user.id)
      },

      logout: () => {
        supabase.auth.signOut()
        set({
          userId: null,
          username: null,
          avatarUrl: null,
          isLoggedIn: false,
          provider: null,
          providers: [],
          minecraftUsername: null,
          libraryPublic: false,
          shareAspects: true,
          seqCanView: false,
          seqCanEdit: false,
        })
      },

      syncMinecraftUsername: async (mc) => {
        set({ minecraftUsername: mc })
        const { userId } = get()
        if (userId) await upsertProfile(userId, { minecraft_username: mc })
      },

      setLibraryPublic: (v) => {
        set({ libraryPublic: v })
        const { userId } = get()
        if (userId) upsertProfile(userId, { library_public: v })
      },

      setShareAspects: (v) => {
        set({ shareAspects: v })
        const { userId } = get()
        if (userId) upsertProfile(userId, { share_aspects: v })
      },
    }),
    {
      name: 'wynnextras-profile',
      version: 2,
      migrate: (state: unknown) => {
        const s = (state ?? {}) as ProfilePersistedState
        return { ...s, providers: s.providers ?? (s.provider ? [s.provider] : []) }
      },
    },
  ),
)
