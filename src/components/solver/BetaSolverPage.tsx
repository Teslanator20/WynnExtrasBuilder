import { DataSourceContext } from '../../store/DataSourceContext'
import { SolverPage } from './SolverPage'

export function BetaSolverPage() {
  return (
    <DataSourceContext.Provider value="production">
      <div className="relative">
        <div className="mx-auto max-w-[1400px] px-3 sm:px-4 pt-4">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm text-amber-300">
            <span className="font-semibold">BETA DATA</span>
            <span className="mx-2 text-amber-500/50">|</span>
            Solver using beta items and ability trees
          </div>
        </div>
        <SolverPage />
      </div>
    </DataSourceContext.Provider>
  )
}
