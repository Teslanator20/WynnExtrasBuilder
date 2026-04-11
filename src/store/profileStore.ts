import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Session } from '@supabase/supabase-js'
import { supabase, fetchProfile, upsertProfile } from '../lib/supabase'
import { useFavoritesStore } from './favoritesStore'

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

  setFromSession: (session: Session) => Promise<void>
  logout: () => void
  syncMinecraftUsername: (mc: string | null) => Promise<void>
  setLibraryPublic: (v: boolean) => void
  setShareAspects: (v: boolean) => void
}

type ProfilePersistedState = Pick<ProfileState,
  'userId' | 'username' | 'avatarUrl' | 'isLoggedIn' | 'provider' | 'providers' |
  'minecraftUsername' | 'libraryPublic' | 'shareAspects'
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
          })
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
