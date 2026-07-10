// Solver results — progressive result cards with export-to-builder, progress bar

import { useNavigate } from 'react-router-dom'
import { useSolverStore } from '../../store/solverStore'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import type { SolverResult } from '../../calc/solverEngine'
import { Panel } from '../ui/Panel'
import { Button } from '../ui/Button'
import { RARITY_COLORS, RARITY_TEXT_COLORS } from '../../theme/colors'

function formatNumber(n: number): string {
  if (n >= 1_000_000) return (n / 1_000_000).toFixed(1) + 'M'
  if (n >= 1_000) return (n / 1_000).toFixed(1) + 'K'
  return Math.round(n).toLocaleString()
}

function formatTime(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  return `${(ms / 1000).toFixed(1)}s`
}

const SKILL_COLORS: Record<string, string> = {
  strength: '#00AA00',
  dexterity: '#FFAA00',
  intelligence: '#55AAFF',
  defense: '#FF5555',
  agility: '#EEEEEE',
}

const SKILL_LABELS: Record<string, string> = {
  strength: 'STR',
  dexterity: 'DEX',
  intelligence: 'INT',
  defense: 'DEF',
  agility: 'AGI',
}

// Armor slots (left column) and accessory slots (right column) - like the builder
const ARMOR_SLOTS = [
  { slot: 'helmet', label: 'Helmet' },
  { slot: 'chestplate', label: 'Chestplate' },
  { slot: 'leggings', label: 'Leggings' },
  { slot: 'boots', label: 'Boots' },
] as const

const ACCESSORY_SLOTS = [
  { slot: 'ring1', label: 'Ring 1' },
  { slot: 'ring2', label: 'Ring 2' },
  { slot: 'bracelet', label: 'Bracelet' },
  { slot: 'necklace', label: 'Necklace' },
] as const

function EquipSlotRow({ slot, label, result }: { slot: string; label: string; result: SolverResult }) {
  const item = result.equipment[slot as keyof typeof result.equipment]
  const rarityColor = item ? (RARITY_COLORS[item.rarity] || '#aaa') : undefined
  const rarityTextColor = item ? (RARITY_TEXT_COLORS[item.rarity] || 'var(--color-text-primary)') : undefined

  return (
    <div
      className="flex items-center gap-2 px-2 py-1 rounded-md border"
      style={{
        borderColor: rarityColor ? `${rarityColor}30` : 'rgba(255,255,255,0.06)',
        background: rarityColor ? `${rarityColor}08` : 'transparent',
      }}
    >
      <span className="text-[9px] text-text-dim w-[52px] shrink-0 uppercase tracking-wider">{label}</span>
      {item ? (
        <span
          className="text-[11px] font-medium truncate"
          style={{ color: rarityTextColor }}
          title={`${item.name} (Lv. ${item.level})`}
        >
          {item.name}
        </span>
      ) : (
        <span className="text-[10px] text-text-dim italic">Empty</span>
      )}
    </div>
  )
}

function ResultCard({ result, rank, target, baselineScore }: { result: SolverResult; rank: number; target: string; baselineScore?: number }) {
  const navigate = useNavigate()
  const weapon = useSolverStore(s => s.weapon)

  function handleExport() {
    const bs = useBuildStore.getState()

    // Only set armor + accessories — never touch weapon, class, level, or tree
    for (const slot of EQUIPMENT_SLOTS) {
      if (slot === 'weapon') continue
      bs.setEquipment(slot, result.equipment[slot])
    }
    bs.setSkillPoints(result.skillPoints)
    navigate('/builder')
  }

  const totalSP = Object.values(result.skillPoints).reduce((a, b) => a + b, 0)

  return (
    <Panel padding="sm" hoverable>
      {/* Header — rank, score, export */}
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="text-lg font-bold text-accent">#{rank}</span>
          <div>
            <div className="text-sm font-semibold text-text-primary">
              {formatNumber(result.score)} {target === 'ehp' ? 'EHP' : 'dmg'}
            </div>
            <div className="text-[10px] text-text-dim">
              EHP: {formatNumber(result.ehp)} | Walk Speed: {result.walkSpeed}%
              {baselineScore != null && baselineScore > 0 && (
                <span className={result.score >= baselineScore ? 'text-green-400 ml-1.5' : 'text-red-400 ml-1.5'}>
                  {result.score >= baselineScore ? '+' : ''}{((result.score - baselineScore) / baselineScore * 100).toFixed(1)}%
                </span>
              )}
            </div>
          </div>
        </div>
        <Button variant="primary" size="sm" onClick={handleExport}>
          Export to Builder
        </Button>
      </div>

      {/* Equipment grid — 2 columns like builder */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 mb-3">
        {/* Left: Armor */}
        <div className="flex flex-col gap-1">
          {ARMOR_SLOTS.map(({ slot, label }) => (
            <EquipSlotRow key={slot} slot={slot} label={label} result={result} />
          ))}
        </div>
        {/* Right: Accessories */}
        <div className="flex flex-col gap-1">
          {ACCESSORY_SLOTS.map(({ slot, label }) => (
            <EquipSlotRow key={slot} slot={slot} label={label} result={result} />
          ))}
        </div>
      </div>

      {/* Weapon (full width, always the same) */}
      {weapon && (
        <div
          className="flex items-center gap-2 px-2 py-1 rounded-md border mb-3"
          style={{
            borderColor: `${RARITY_COLORS[weapon.rarity] || '#aaa'}30`,
            background: `${RARITY_COLORS[weapon.rarity] || '#aaa'}08`,
          }}
        >
          <span className="text-[9px] text-text-dim w-[52px] shrink-0 uppercase tracking-wider">Weapon</span>
          <span
            className="text-[11px] font-medium truncate"
            style={{ color: RARITY_TEXT_COLORS[weapon.rarity] || 'var(--color-text-primary)' }}
          >
            {weapon.name}
          </span>
          <span className="text-[9px] text-text-dim ml-auto">(locked)</span>
        </div>
      )}

      {/* Skill Points */}
      <div className="border-t border-white/[0.06] pt-2 mb-2">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[9px] text-text-dim uppercase tracking-wider">Skill Points</span>
          <span className="text-[10px] text-text-muted font-mono">{totalSP}/200</span>
        </div>
        <div className="flex gap-1.5">
          {(['strength', 'dexterity', 'intelligence', 'defense', 'agility'] as const).map(skill => {
            const val = result.skillPoints[skill]
            if (val === 0) return null
            return (
              <div key={skill} className="flex items-center gap-0.5">
                <span
                  className="text-[9px] font-bold px-1 py-0.5 rounded"
                  style={{
                    backgroundColor: `${SKILL_COLORS[skill]}20`,
                    color: SKILL_COLORS[skill],
                  }}
                >
                  {SKILL_LABELS[skill]}
                </span>
                <span className="text-[10px] text-text-secondary font-mono">{val}</span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Combo breakdown */}
      {result.comboDetails.length > 0 && (
        <div className="border-t border-white/[0.06] pt-1.5">
          <div className="flex flex-wrap gap-x-3 gap-y-0.5">
            {result.comboDetails.map((d, i) => (
              <span key={i} className="text-[10px] text-text-muted">
                {d.name}: <span className="text-text-secondary font-mono">{formatNumber(d.damage)}</span>
              </span>
            ))}
          </div>
        </div>
      )}
    </Panel>
  )
}

export function SolverResults() {
  const status = useSolverStore(s => s.status)
  const results = useSolverStore(s => s.results)
  const totalChecked = useSolverStore(s => s.totalChecked)
  const totalFeasible = useSolverStore(s => s.totalFeasible)
  const totalPossibilities = useSolverStore(s => s.totalPossibilities)
  const elapsedMs = useSolverStore(s => s.elapsedMs)
  const target = useSolverStore(s => s.target)
  const currentBuildScore = useSolverStore(s => s.currentBuildScore)

  const isRunning = status === 'running' || status === 'preparing'
  const bestScore = results[0]?.score ?? 0
  const progressPct = totalPossibilities > 0 ? Math.min(100, (totalChecked / totalPossibilities) * 100) : 0

  return (
    <div className="flex flex-col gap-3">
      {/* Progress section */}
      {(isRunning || status === 'done' || status === 'cancelled') && (
        <Panel padding="sm">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-text-muted uppercase tracking-wider">
              {status === 'preparing' ? 'Preparing...' :
               status === 'running' ? 'Solving...' :
               status === 'done' ? 'Complete' :
               'Cancelled'}
            </span>
            <span className="text-[10px] text-text-dim font-mono">
              {formatTime(elapsedMs)}
            </span>
          </div>

          {/* Main progress line */}
          <div className="text-sm text-text-secondary mb-1.5 font-mono">
            Checked: {formatNumber(totalChecked)}
            {totalPossibilities > 0 && (
              <span className="text-text-dim"> out of {formatNumber(totalPossibilities)} Possibilities</span>
            )}
          </div>

          <div className="flex gap-4 text-[10px] text-text-muted mb-2">
            <span>Feasible: <span className="text-text-secondary font-mono">{formatNumber(totalFeasible)}</span></span>
            {bestScore > 0 && (
              <span>Best: <span className="text-accent font-mono">{formatNumber(bestScore)}</span></span>
            )}
            {totalChecked > 0 && elapsedMs > 0 && (
              <span>Speed: <span className="text-text-secondary font-mono">{formatNumber(Math.round(totalChecked / (elapsedMs / 1000)))}/s</span></span>
            )}
          </div>

          {/* Progress bar */}
          {(isRunning || status === 'done') && totalPossibilities > 0 && (
            <div className="w-full h-1.5 bg-surface rounded-full overflow-hidden">
              <div
                className="h-full bg-accent/60 rounded-full transition-all duration-300"
                style={{ width: `${Math.max(isRunning ? 1 : 0, progressPct)}%` }}
              />
            </div>
          )}
        </Panel>
      )}

      {/* Current build baseline */}
      {currentBuildScore && (
        <Panel padding="sm">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-text-dim uppercase tracking-wider">Your Build</span>
              <span className="text-sm font-semibold text-text-secondary">
                {formatNumber(currentBuildScore.score)} {target === 'combo_damage' ? 'dmg' : target.toUpperCase()}
              </span>
              <span className="text-[10px] text-text-dim">
                EHP: {formatNumber(currentBuildScore.ehp)}
              </span>
            </div>
          </div>
          {currentBuildScore.comboDetails.length > 0 && (
            <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1">
              {currentBuildScore.comboDetails.map((d, i) => (
                <span key={i} className="text-[10px] text-text-muted">
                  {d.name}: <span className="text-text-secondary font-mono">{formatNumber(d.damage)}</span>
                </span>
              ))}
            </div>
          )}
        </Panel>
      )}

      {/* Results */}
      {results.map((result, i) => (
        <ResultCard key={i} result={result} rank={i + 1} target={target} baselineScore={currentBuildScore?.score} />
      ))}

      {/* Empty state */}
      {status === 'idle' && results.length === 0 && (
        <Panel padding="sm">
          <div className="text-center py-8">
            <div className="text-text-muted text-sm mb-2">No results yet</div>
            <div className="text-text-dim text-xs">
              Configure your build and click Start Solver
            </div>
          </div>
        </Panel>
      )}

      {status === 'done' && results.length === 0 && (
        <Panel padding="sm">
          <div className="text-center py-6 text-text-muted text-sm">
            No feasible builds found. Try relaxing constraints.
          </div>
        </Panel>
      )}
    </div>
  )
}
