// Solver page — import a build, tune settings, find optimal equipment

import { useEffect, useRef, useCallback } from 'react'
import { useSolverStore } from '../../store/solverStore'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import { useLoadData } from '../../data/useLoadData'
import { SolverConfig } from './SolverConfig'
import { ComboEditor } from './ComboEditor'
import { SolverBoosts } from './SolverBoosts'
import { SolverConstraints } from './SolverConstraints'
import { SolverEquipment } from './SolverEquipment'
import { SolverAbilityTree } from './SolverAbilityTree'
import { SolverResults } from './SolverResults'
import { PillButton } from '../ui/PillButton'
import { encodeSolverParams, getRestrictionStatIndex, SOLVER_HASH_SEP } from '../../calc/encoding'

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

  // ── Solver URL hash sync ──────────────────────────────────────────────
  // Encode solver state into URL hash for shareability (debounced)
  const solverState = useSolverStore()
  const hashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const syncHash = useCallback(() => {
    if (!solverState.imported) return

    // Build direction mask: bit0=str, bit1=dex, bit2=int, bit3=def, bit4=agi
    const dirs = solverState.buildDirections
    let dirEnabled = 0
    if (dirs.strength) dirEnabled |= 1
    if (dirs.dexterity) dirEnabled |= 2
    if (dirs.intelligence) dirEnabled |= 4
    if (dirs.defense) dirEnabled |= 8
    if (dirs.agility) dirEnabled |= 16

    // Guild tome mode to number
    const gtome = solverState.guildTomeMode === 'rainbow' ? 2 : solverState.guildTomeMode === 'standard' ? 1 : 0

    // Restrictions from thresholds
    const restrictions = solverState.thresholds.map(t => ({
      statIndex: getRestrictionStatIndex(t.stat),
      op: t.op === 'le' ? 1 : 0,
      value: t.value,
    })).filter(r => r.statIndex >= 0)

    // Combo rows — encode spellIndex directly as node ID
    const comboRows = solverState.combo.map(row => ({
      spellNodeId: row.spellIndex,
      qty: row.qty ?? 1,
      manaExcl: row.manaExcl,
      dmgExcl: row.dmgExcl,
      hasHits: row.dpsHitsOverride !== undefined,
      hits: row.dpsHitsOverride,
      boosts: [] as { nodeId: number; effectPos: number; hasValue: boolean; value: number }[],
      castTime: row.castTime,
      delay: row.delay,
    }))

    const solverB64 = encodeSolverParams({
      rollGroups: solverState.rollGroups,
      dirEnabled,
      lvlMin: solverState.levelMin,
      lvlMax: solverState.levelMax,
      nomaj: solverState.noMajorIds,
      gtome,
      dtime: solverState.allowDowntime,
      manaDisabled: !solverState.manaEnabled,
      restrictions,
      comboRows,
      blacklistIds: [], // We use names not IDs for blacklist — skip for URL
    })

    // Get current build hash (before separator)
    const currentHash = window.location.hash.replace(/^#/, '')
    const sepIdx = currentHash.indexOf(SOLVER_HASH_SEP)
    const buildHash = sepIdx >= 0 ? currentHash.substring(0, sepIdx) : currentHash

    if (buildHash) {
      const newHash = `#${buildHash}${SOLVER_HASH_SEP}${solverB64}`
      if (window.location.hash !== newHash) {
        window.history.replaceState(null, '', newHash)
      }
    }
  }, [solverState])

  useEffect(() => {
    if (hashTimerRef.current) clearTimeout(hashTimerRef.current)
    hashTimerRef.current = setTimeout(syncHash, 500)
    return () => { if (hashTimerRef.current) clearTimeout(hashTimerRef.current) }
  }, [syncHash])

  return (
    <div className="max-w-6xl mx-auto px-4 pt-6 pb-[60vh]">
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
            <SolverEquipment />
            <SolverAbilityTree />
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
