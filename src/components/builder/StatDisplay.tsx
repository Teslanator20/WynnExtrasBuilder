import { useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { mergeEquipmentStats, isPercentageStat, getStatDisplayName } from '../../calc/stats'
import { GlassCard } from '../ui/GlassCard'
import type { Element } from '../../data/items'

interface DefenseStat {
  element: Element
  label: string
  color: string
  key: 'earthDefense' | 'thunderDefense' | 'waterDefense' | 'fireDefense' | 'airDefense'
}

const DEFENSE_STATS: DefenseStat[] = [
  { element: 'earth', label: 'Earth', color: '#00AA00', key: 'earthDefense' },
  { element: 'thunder', label: 'Thunder', color: '#FFAA00', key: 'thunderDefense' },
  { element: 'water', label: 'Water', color: '#55AAFF', key: 'waterDefense' },
  { element: 'fire', label: 'Fire', color: '#FF5555', key: 'fireDefense' },
  { element: 'air', label: 'Air', color: '#EEEEEE', key: 'airDefense' },
]

export function StatDisplay() {
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)

  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level),
    [equipment, powders, level]
  )

  // Build sorted identification list, filtering out zero values
  const identifications = useMemo(() => {
    const entries = Object.entries(stats.identifications)
      .filter(([, val]) => val !== 0)
      .sort((a, b) => {
        // Positive values first, then negative
        if (a[1] > 0 && b[1] <= 0) return -1
        if (a[1] <= 0 && b[1] > 0) return 1
        // Then sort by absolute value descending
        return Math.abs(b[1]) - Math.abs(a[1])
      })
    return entries
  }, [stats.identifications])

  return (
    <div>
      <h2 className="text-lg font-semibold text-white mb-4">Stats</h2>

      {/* Health */}
      <GlassCard padding="sm" className="mb-3">
        <div className="flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="#FF5555">
            <path d="M8 14s-5.5-3.5-5.5-7.5C2.5 4 4.5 2.5 6 2.5c1 0 1.7.5 2 1 .3-.5 1-1 2-1 1.5 0 3.5 1.5 3.5 4C13.5 10.5 8 14 8 14z" />
          </svg>
          <span className="text-2xl font-bold text-green-400">{stats.health}</span>
          <span className="text-sm text-text-muted ml-1">HP</span>
        </div>
      </GlassCard>

      {/* Defense + EHP */}
      <GlassCard padding="sm" className="mb-3">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">Defense / EHP</div>
        <div className="grid grid-cols-1 gap-1.5">
          {DEFENSE_STATS.map((def) => {
            const value = stats[def.key]
            const ehpKey = `ehp${def.element.charAt(0).toUpperCase()}${def.element.slice(1)}` as keyof typeof stats
            const ehp = stats[ehpKey] as number
            return (
              <div key={def.element} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: def.color }}
                  />
                  <span className="text-xs text-text-secondary">{def.label}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="text-xs font-mono"
                    style={{
                      color: value > 0 ? '#55FF55' : value < 0 ? '#FF5555' : 'var(--color-text-muted)',
                    }}
                  >
                    {value > 0 ? '+' : ''}{value}
                  </span>
                  <span className="text-[10px] font-mono text-text-dim">
                    ({ehp.toLocaleString()} EHP)
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </GlassCard>

      {/* Identifications */}
      <GlassCard padding="sm">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">
          Identifications
        </div>
        {identifications.length === 0 ? (
          <div className="text-xs text-text-dim py-2">No identifications active</div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto space-y-1">
            {identifications.map(([name, value]) => {
              const isPercent = isPercentageStat(name)
              const displayName = getStatDisplayName(name)
              const isPositive = value > 0

              return (
                <div key={name} className="flex items-center justify-between py-0.5">
                  <span className="text-xs text-text-secondary truncate mr-2">
                    {displayName}
                  </span>
                  <span
                    className="text-xs font-mono shrink-0"
                    style={{ color: isPositive ? '#55FF55' : '#FF5555' }}
                  >
                    {isPositive ? '+' : ''}{value}{isPercent ? '%' : ''}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </GlassCard>
    </div>
  )
}
