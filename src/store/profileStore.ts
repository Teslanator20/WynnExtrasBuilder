// Persistent store for user profile / login state (client-side, localStorage)

import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface ProfileState {
  username: string | null
  isLoggedIn: boolean
  login: (username: string) => void
  logout: () => void
}

export const useProfileStore = create<ProfileState>()(
  persist(
    (set) => ({
      username: null,
      isLoggedIn: false,
      login: (username) => set({ username: username.trim() || null, isLoggedIn: true }),
      logout: () => set({ username: null, isLoggedIn: false }),
    }),
    { name: 'wynnpalace-profile' },
  ),
)
