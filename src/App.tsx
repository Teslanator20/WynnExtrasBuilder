import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { supabase } from './lib/supabase'
import { useProfileStore } from './store/profileStore'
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
import { BetaBuilderPage } from './components/beta/BetaBuilderPage'
import { SeqPage } from './components/seq/SeqPage'

function App() {
  const setFromSession = useProfileStore((s) => s.setFromSession)

  useEffect(() => {
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION' || event === 'USER_UPDATED')) {
        setFromSession(session)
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

  return (
    <PageLayout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/builder" element={<BuilderPage />} />
        <Route path="/builder/" element={<BuilderPage />} />
        <Route path="/beta" element={<BetaBuilderPage />} />
        <Route path="/beta/" element={<BetaBuilderPage />} />
        <Route path="/crafter" element={<CraftingPage />} />
        <Route path="/atlas" element={<AtlasPage />} />
        <Route path="/custom" element={<CustomPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/profile/:username" element={<ProfilePage />} />
        <Route path="/lootpool" element={<LootPoolPage />} />
        <Route path="/gambits" element={<GambitsPage />} />
        <Route path="/compare" element={<ComparePage />} />
        <Route path="/seq" element={<SeqPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>
    </PageLayout>
  )
}

export default App
