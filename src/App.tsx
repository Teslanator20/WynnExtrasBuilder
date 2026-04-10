import { useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { supabase } from './lib/supabase'
import { useProfileStore } from './store/profileStore'
import { useFavoritesStore } from './store/favoritesStore'
import { PageLayout } from './components/layout/PageLayout'
import { LandingPage } from './components/landing/LandingPage'
import { BuilderPage } from './components/builder/BuilderPage'
import { LoginPage } from './components/auth/LoginPage'
import { CraftingPage } from './components/crafter/CraftingPage'
import { AtlasPage } from './components/atlas/AtlasPage'
import { CustomPage } from './components/custom/CustomPage'
import { ProfilePage } from './components/profile/ProfilePage'
import { LootPoolPage } from './components/lootpool/LootPoolPage'
import { GambitsPage } from './components/gambits/GambitsPage'
import { LibraryPage } from './components/library/LibraryPage'
import { BrowsePage } from './components/library/BrowsePage'
import { ComparePage } from './components/compare/ComparePage'
import { LegacyBuilderPage } from './components/legacy/LegacyBuilderPage'
import { LegacySolverPage } from './components/legacy/LegacySolverPage'
import { GuildRaidLeaderboard } from './components/leaderboard/GuildRaidLeaderboard'
import { SolverPage } from './components/solver/SolverPage'
import { TwpPage } from './components/twp/TwpPage'

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string)?.trim()
const SUPABASE_ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string)?.replace(/\s/g, '')

function notifyLogin(session: import('@supabase/supabase-js').Session, isNewUser: boolean) {
  try {
    const user = session.user
    const meta = user.user_metadata ?? {}
    const provider = (user.app_metadata?.provider as string) ?? 'unknown'
    const username = meta.full_name || meta.name || meta.preferred_username || user.email || 'Anonymous'
    fetch(`${SUPABASE_URL}/functions/v1/notify-login`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${session.access_token}`, 'apikey': SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, provider, isNewUser, avatar: meta.avatar_url }),
    }).catch(() => {})
  } catch { /* fire-and-forget */ }
}

/** Redirect that preserves the hash fragment (React Router's Navigate drops it) */
function HashRedirect({ to }: { to: string }) {
  const location = useLocation()
  return <Navigate to={`${to}${location.hash}`} replace />
}

function App() {
  const setFromSession = useProfileStore((s) => s.setFromSession)

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED')) {
        setFromSession(session)
        if (event === 'SIGNED_IN') {
          const created = new Date(session.user.created_at).getTime()
          const isNewUser = Date.now() - created < 60_000
          notifyLogin(session, isNewUser)
        }
      }
      if (event === 'SIGNED_OUT') {
        useProfileStore.setState({
          userId: null, username: null, avatarUrl: null, isLoggedIn: false,
          provider: null, minecraftUsername: null, libraryPublic: false, shareAspects: true,
        })
      }
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setFromSession(session)
    })

    return () => subscription.unsubscribe()
  }, [setFromSession])

  const saveError = useFavoritesStore((s) => s.saveError)
  const clearSaveError = useFavoritesStore((s) => s.clearSaveError)

  // Auto-dismiss save errors after 5 seconds
  useEffect(() => {
    if (!saveError) return
    const t = setTimeout(clearSaveError, 5000)
    return () => clearTimeout(t)
  }, [saveError, clearSaveError])

  return (
    <PageLayout>
      {saveError && (
        <div
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 glass-strong rounded-xl px-5 py-3 text-sm text-red-400 shadow-glow-md cursor-pointer"
          onClick={clearSaveError}
        >
          {saveError}
        </div>
      )}
      <ErrorBoundary>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/library" element={<LibraryPage />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/builder" element={<BuilderPage />} />
          <Route path="/legacy" element={<LegacyBuilderPage />} />
          <Route path="/beta" element={<HashRedirect to="/builder" />} />
          <Route path="/crafter" element={<CraftingPage />} />
          <Route path="/atlas" element={<AtlasPage />} />
          <Route path="/custom" element={<CustomPage />} />
          <Route path="/profile/:username?" element={<ProfilePage />} />
          <Route path="/lootpool" element={<LootPoolPage />} />
          <Route path="/gambits" element={<GambitsPage />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/leaderboard" element={<GuildRaidLeaderboard />} />
          <Route path="/twp" element={<TwpPage />} />
          <Route path="/solver" element={<SolverPage />} />
          <Route path="/legacy/solver" element={<LegacySolverPage />} />
          <Route path="/beta/solver" element={<HashRedirect to="/solver" />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </ErrorBoundary>
    </PageLayout>
  )
}

export default App
