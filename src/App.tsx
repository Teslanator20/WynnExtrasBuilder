import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { supabase } from './lib/supabase'
import { useProfileStore } from './store/profileStore'
import { useFavoritesStore } from './store/favoritesStore'
import { PageLayout } from './components/layout/PageLayout'
import { LandingPage } from './components/landing/LandingPage'

// Route-level code splitting — every page except the landing page loads on demand.
const BuilderPage = lazy(() => import('./components/builder/BuilderPage').then(m => ({ default: m.BuilderPage })))
const LoginPage = lazy(() => import('./components/auth/LoginPage').then(m => ({ default: m.LoginPage })))
const CraftingPage = lazy(() => import('./components/crafter/CraftingPage').then(m => ({ default: m.CraftingPage })))
const AtlasPage = lazy(() => import('./components/atlas/AtlasPage').then(m => ({ default: m.AtlasPage })))
const CustomPage = lazy(() => import('./components/custom/CustomPage').then(m => ({ default: m.CustomPage })))
const ProfilePage = lazy(() => import('./components/profile/ProfilePage').then(m => ({ default: m.ProfilePage })))
const LootPoolPage = lazy(() => import('./components/lootpool/LootPoolPage').then(m => ({ default: m.LootPoolPage })))
const GambitsPage = lazy(() => import('./components/gambits/GambitsPage').then(m => ({ default: m.GambitsPage })))
const LibraryPage = lazy(() => import('./components/library/LibraryPage').then(m => ({ default: m.LibraryPage })))
const BrowsePage = lazy(() => import('./components/library/BrowsePage').then(m => ({ default: m.BrowsePage })))
const ComparePage = lazy(() => import('./components/compare/ComparePage').then(m => ({ default: m.ComparePage })))
const LegacyBuilderPage = lazy(() => import('./components/legacy/LegacyBuilderPage').then(m => ({ default: m.LegacyBuilderPage })))
const LegacySolverPage = lazy(() => import('./components/legacy/LegacySolverPage').then(m => ({ default: m.LegacySolverPage })))
const GuildRaidLeaderboard = lazy(() => import('./components/leaderboard/GuildRaidLeaderboard').then(m => ({ default: m.GuildRaidLeaderboard })))
const SolverPage = lazy(() => import('./components/solver/SolverPage').then(m => ({ default: m.SolverPage })))
const TwpPage = lazy(() => import('./components/twp/TwpPage').then(m => ({ default: m.TwpPage })))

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

/** Route-level loading fallback — quiet so it doesn't flash on fast chunks. */
function RouteFallback() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center">
      <div className="w-8 h-8 rounded-full border-2 border-accent/20 border-t-accent animate-spin" />
    </div>
  )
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
    <MotionConfig reducedMotion="user">
    <PageLayout>
      {saveError && (
        <div
          className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 panel-overlay rounded-xl px-5 py-3 text-sm text-red-400 shadow-raised cursor-pointer"
          onClick={clearSaveError}
        >
          {saveError}
        </div>
      )}
      <ErrorBoundary>
        <Suspense fallback={<RouteFallback />}>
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
        </Suspense>
      </ErrorBoundary>
    </PageLayout>
    </MotionConfig>
  )
}

export default App
