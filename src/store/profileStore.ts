// Persistent store for user profile / login state (client-side, localStorage)

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ProfileState {
  username: string | null
  isLoggedIn: boolean
  minecraftUsername: string | null
  libraryPublic: boolean
  shareAspects: boolean
  login: (username: string) => void
  logout: () => void
  setMinecraftUsername: (username: string | null) => void
  setLibraryPublic: (v: boolean) => void
  setShareAspects: (v: boolean) => void
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      username: null,
      isLoggedIn: false,
      minecraftUsername: null,
      libraryPublic: false,
      shareAspects: false,
      login: (username) => set({ username: username.trim() || null, isLoggedIn: true }),
      logout: () => set({ username: null, isLoggedIn: false, minecraftUsername: null }),
      setMinecraftUsername: (username) => set({ minecraftUsername: username }),
      setLibraryPublic: (v) => set({ libraryPublic: v }),
      setShareAspects: (v) => set({ shareAspects: v }),
    }),
    { name: 'wynnpalace-profile' },
  ),
)
