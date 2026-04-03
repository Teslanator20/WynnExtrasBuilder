// Solver ability tree — opens the builder's AbilityTree in a wide overlay
// Changes to the tree automatically update the solver's atree data via re-import.

import { useState, useEffect, useRef } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { useSolverStore } from '../../store/solverStore'
import { AbilityTree } from '../builder/AbilityTree'
import { GlassCard } from '../ui/GlassCard'
import { handleImportFromBuilder } from './SolverConfig'

export function SolverAbilityTree() {
  const classType = useSolverStore(s => s.classType)
  const [expanded, setExpanded] = useState(false)
  const activeNodes = useBuildStore(s => s.activeAbilityNodes)
  const prevNodesRef = useRef(activeNodes)

  // When ability tree nodes change, re-import into solver
  useEffect(() => {
    if (prevNodesRef.current !== activeNodes && prevNodesRef.current.length > 0) {
      const timer = setTimeout(() => {
        handleImportFromBuilder()
      }, 300)
      return () => clearTimeout(timer)
    }
    prevNodesRef.current = activeNodes
  }, [activeNodes])

  // Close on Escape
  useEffect(() => {
    if (!expanded) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setExpanded(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [expanded])

  return (
    <>
      <GlassCard padding="sm">
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="w-full flex items-center justify-between cursor-pointer"
        >
          <h3 className="text-xs text-text-muted uppercase tracking-wider">
            Ability Tree
            <span className="text-[9px] text-text-dim ml-1 normal-case">
              ({activeNodes.length} nodes)
            </span>
          </h3>
          <span className="text-[10px] text-glow-purple/70">{expanded ? 'Close' : 'Edit Tree'}</span>
        </button>
      </GlassCard>

      {/* Full-width overlay for the ability tree */}
      {expanded && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-8 pb-8 overflow-y-auto"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(4px)' }}
          onClick={e => { if (e.target === e.currentTarget) setExpanded(false) }}
        >
          <div
            className="relative w-full max-w-5xl mx-4 rounded-2xl border border-white/10"
            style={{ background: 'var(--bg-primary, #0A0A0F)' }}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
              <h2 className="text-sm font-bold text-text-primary">
                Ability Tree — {classType.charAt(0).toUpperCase() + classType.slice(1)}
                <span className="text-[10px] text-text-dim ml-2 font-normal">
                  {activeNodes.length} nodes active
                </span>
              </h2>
              <button
                type="button"
                onClick={() => setExpanded(false)}
                className="text-text-dim hover:text-text-primary text-lg px-2 cursor-pointer"
              >
                ×
              </button>
            </div>

            {/* Tree content — full width */}
            <div className="p-4">
              <AbilityTree classType={classType} />
            </div>
          </div>
        </div>
      )}
    </>
  )
}
