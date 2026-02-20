import { Routes, Route } from 'react-router-dom'
import { PageLayout } from './components/layout/PageLayout'
import { LandingPage } from './components/landing/LandingPage'
import { BuilderPage } from './components/builder/BuilderPage'
import { LoginPage } from './components/auth/LoginPage'
import { CraftingPage } from './components/crafter/CraftingPage'
import { AtlasPage } from './components/atlas/AtlasPage'
import { CustomPage } from './components/custom/CustomPage'

function App() {
  return (
    <PageLayout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/builder" element={<BuilderPage />} />
        <Route path="/builder/:buildHash" element={<BuilderPage />} />
        <Route path="/crafter" element={<CraftingPage />} />
        <Route path="/atlas" element={<AtlasPage />} />
        <Route path="/custom" element={<CustomPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>
    </PageLayout>
  )
}

export default App
