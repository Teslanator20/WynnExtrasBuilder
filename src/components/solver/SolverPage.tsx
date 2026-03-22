// Solver page — import a build, tune settings, find optimal equipment

import { useEffect } from 'react'
import { useSolverStore } from '../../store/solverStore'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import { useLoadData } from '../../data/useLoadData'
import { SolverConfig } from './SolverConfig'
import { ComboEditor } from './ComboEditor'
import { SolverBoosts } from './SolverBoosts'
import { SolverConstraints } from './SolverConstraints'
import { SolverResults } from './SolverResults'
import { PillButton } from '../ui/PillButton'

export function SolverPage() {
  const source = useDataSource()
  useLoadData(source)

  const imported = useSolverStore(s => s.imported)
  const status = useSolverStore(s => s.status)
  const weapon = useSolverStore(s => s.weapon)
  const combo = useSolverStore(s => s.combo)
  const target = useSolverStore(s => s.target)
  const startSolver = useSolverStore(s => s.startSolver)
  const cancelSolver = useSolverStore(s => s.cancelSolver)

  const items = useDataStore(s => s.items)
  const sets = useDataStore(s => s.sets)
  const dataLoaded = items.length > 0

  const isRunning = status === 'running' || status === 'preparing'
  const canStart = dataLoaded && imported && weapon !== null && (target === 'ehp' || combo.length > 0) && !isRunning

  function handleStart() {
    if (!canStart) return
    startSolver(items, sets, source)
  }

  // Cleanup workers on unmount
  useEffect(() => {
    return () => { cancelSolver() }
  }, [cancelSolver])

  return (
    <div className="max-w-6xl mx-auto px-4 py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-text-primary">Solver</h1>
        <p className="text-xs text-text-dim mt-1">
          Finds the best armor & accessories for your weapon and ability tree
        </p>
      </div>

      {!imported ? (
        /* Empty state — just the import CTA */
        <SolverConfig />
      ) : (
        /* Full layout after import */
        <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4">
          {/* Left column — config */}
          <div className="flex flex-col gap-3">
            <SolverConfig />
            <ComboEditor />
            <SolverBoosts />
            <SolverConstraints />

            {/* Start / Cancel */}
            <div className="flex gap-2">
              {isRunning ? (
                <PillButton
                  variant="secondary"
                  className="flex-1 !border-red-500/40 !text-red-400 hover:!bg-red-500/10"
                  onClick={cancelSolver}
                >
                  Stop Solver
                </PillButton>
              ) : (
                <PillButton
                  variant="primary"
                  className="flex-1"
                  onClick={handleStart}
                  disabled={!canStart}
                >
                  {!dataLoaded ? 'Loading data...' : 'Start Solver'}
                </PillButton>
              )}
            </div>
          </div>

          {/* Right column — results */}
          <div>
            <SolverResults />
          </div>
        </div>
      )}
    </div>
  )
}
