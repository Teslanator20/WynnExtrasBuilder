import { useLocation } from 'react-router-dom'
import { DataSourceContext } from '../../store/DataSourceContext'
import { BuilderPage } from '../builder/BuilderPage'

export function LegacyBuilderPage() {
  const location = useLocation()

  return (
    <DataSourceContext.Provider value="legacy">
      <div className="relative">
        {/* Legacy banner */}
        <div className="mx-auto max-w-[1400px] px-3 sm:px-4 pt-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-300 flex items-center justify-center gap-3 flex-wrap">
            <div>
              <span className="font-semibold">PRE-FRUMA BUILD</span>
              <span className="mx-2 text-amber-500/50">|</span>
              This build uses pre-Fruma data (level 106 cap). Some items or abilities may have changed.
            </div>
            <button
              onClick={() => { window.location.href = `/builder${location.hash}` }}
              className="px-3 py-1 rounded-full text-xs font-medium bg-glow-purple/20 text-glow-purple border border-glow-purple/30 hover:bg-glow-purple/30 transition-all cursor-pointer whitespace-nowrap"
            >
              Open with current data
            </button>
          </div>
        </div>
        <BuilderPage />
      </div>
    </DataSourceContext.Provider>
  )
}
