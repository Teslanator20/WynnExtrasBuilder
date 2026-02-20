import { Routes, Route } from 'react-router-dom'
import { PageLayout } from './components/layout/PageLayout'
import { LandingPage } from './components/landing/LandingPage'
import { BuilderPage } from './components/builder/BuilderPage'
import { LoginPage } from './components/auth/LoginPage'
import { CraftingPage } from './components/crafter/CraftingPage'

function App() {
  return (
    <PageLayout>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/builder" element={<BuilderPage />} />
        <Route path="/crafter" element={<CraftingPage />} />
        <Route path="/login" element={<LoginPage />} />
      </Routes>
    </PageLayout>
  )
}

export default App
