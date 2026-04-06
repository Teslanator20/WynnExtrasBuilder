import { useCallback } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { DataSourceContext } from '../../store/DataSourceContext'
import { BuilderPage } from '../builder/BuilderPage'

export function LegacyBuilderPage() {
  const navigate = useNavigate()
  const location = useLocation()

  const handleUpdateBuild = useCallback(() => {
    // Navigate to /builder with the same hash — BuildShareBar will handle atree migration
    const hash = location.hash.slice(1)
    navigate(`/builder${hash ? `#${hash}` : ''}`, { state: { migrateFromLegacy: true } })
  }, [navigate, location.hash])

  return (
    <DataSourceContext.Provider value="legacy">
      <div className="relative">
        <div className="mx-auto max-w-[1400px] px-3 sm:px-4 pt-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-300 flex items-center justify-center gap-3 flex-wrap">
            <div>
              <span className="font-semibold">PRE-FRUMA BUILD</span>
              <span className="mx-2 text-amber-500/50">|</span>
              Using legacy item data (pre-Fruma update)
            </div>
            <button
              onClick={handleUpdateBuild}
              className="px-3 py-1 rounded-md bg-purple-600/80 hover:bg-purple-500/80 text-white text-xs font-medium transition-colors cursor-pointer"
            >
              Update Build &rarr;
            </button>
          </div>
        </div>
        <BuilderPage />
      </div>
    </DataSourceContext.Provider>
  )
}
