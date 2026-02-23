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

function App() {
  const setFromSession = useProfileStore((s) => s.setFromSession)

  useEffect(() => {
    // Pick up session on initial load (covers OAuth redirect back to app)
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setFromSession(session)
    })
  }, [])

  return (
    <PageLayout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/builder" element={<BuilderPage />} />
        <Route path="/builder/" element={<BuilderPage />} />
        <Route path="/crafter" element={<CraftingPage />} />
        <Route path="/atlas" element={<AtlasPage />} />
        <Route path="/custom" element={<CustomPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/lootpool" element={<LootPoolPage />} />
        <Route path="/gambits" element={<GambitsPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>
    </PageLayout>
  )
}

export default App
