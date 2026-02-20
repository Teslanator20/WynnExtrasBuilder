import { useMemo } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import type { EquipmentSlot, PowderAssignment } from '../../store/buildStore'
import { mergeEquipmentStats, isPercentageStat, getStatDisplayName } from '../../calc/stats'
import { GlassCard } from '../ui/GlassCard'
import type { Element } from '../../data/items'
import { POWDER_DATA, POWDER_SPECIALS } from '../../data/powders'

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

interface ActiveSpecial {
  element: Element
  slot: EquipmentSlot
  specialMin: number
  specialMax: number
}

function getActiveSpecials(powders: Record<EquipmentSlot, PowderAssignment[]>): ActiveSpecial[] {
  const actives: ActiveSpecial[] = []
  for (const slot of EQUIPMENT_SLOTS) {
    const slotPowders = powders[slot]
    if (!slotPowders || slotPowders.length < 2) continue
    const byElement: Record<string, PowderAssignment[]> = {}
    for (const p of slotPowders) {
      ;(byElement[p.element] ??= []).push(p)
    }
    for (const [element, ps] of Object.entries(byElement) as [Element, PowderAssignment[]][]) {
      if (ps.length < 2) continue
      // Use the lowest tier among the triggering pair for damage values
      const minTier = Math.min(...ps.map(p => p.tier))
      const powderData = POWDER_DATA[element]?.find(d => d.tier === minTier)
      actives.push({
        element,
        slot,
        specialMin: powderData?.specialMin ?? 0,
        specialMax: powderData?.specialMax ?? 0,
      })
    }
  }
  return actives
}

const ELEMENT_COLORS: Record<Element, string> = {
  earth: '#00AA00',
  thunder: '#FFAA00',
  water: '#55AAFF',
  fire: '#FF5555',
  air: '#EEEEEE',
}

export function StatDisplay() {
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)

  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level),
    [equipment, powders, level]
  )

  const activeSpecials = useMemo(() => getActiveSpecials(powders), [powders])

  const avgEhp = useMemo(() => {
    const ehps = [stats.ehpEarth, stats.ehpThunder, stats.ehpWater, stats.ehpFire, stats.ehpAir]
    return Math.round(ehps.reduce((a, b) => a + b, 0) / 5)
  }, [stats])

  // Build sorted identification list with min/max from equipped items
  const identifications = useMemo(() => {
    // Aggregate min/max across all equipped items
    const idMins: Record<string, number> = {}
    const idMaxes: Record<string, number> = {}

    const slots = Object.keys(equipment) as (keyof typeof equipment)[]
    for (const slot of slots) {
      const item = equipment[slot]
      if (!item) continue
      for (const id of item.identifications) {
        idMins[id.name] = (idMins[id.name] || 0) + id.min
        idMaxes[id.name] = (idMaxes[id.name] || 0) + id.max
      }
    }

    return Object.keys(idMaxes)
      .filter(name => idMaxes[name] !== 0 || idMins[name] !== 0)
      .map(name => ({
        name,
        min: idMins[name] || 0,
        max: idMaxes[name] || 0,
      }))
      .sort((a, b) => {
        if (a.max > 0 && b.max <= 0) return -1
        if (a.max <= 0 && b.max > 0) return 1
        return Math.abs(b.max) - Math.abs(a.max)
      })
  }, [equipment])

  return (
    <div className="flex flex-col gap-3">
      {/* Health + EHP */}
      <GlassCard padding="sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="#FF5555">
              <path d="M8 14s-5.5-3.5-5.5-7.5C2.5 4 4.5 2.5 6 2.5c1 0 1.7.5 2 1 .3-.5 1-1 2-1 1.5 0 3.5 1.5 3.5 4C13.5 10.5 8 14 8 14z" />
            </svg>
            <span className="text-2xl font-bold text-green-400">{stats.health.toLocaleString()}</span>
            <span className="text-sm text-text-muted">HP</span>
          </div>
          <div className="text-right">
            <div className="text-xs text-text-muted">EHP</div>
            <div className="text-sm font-bold text-blue-400">{avgEhp.toLocaleString()}</div>
          </div>
        </div>
      </GlassCard>

      {/* Defense + EHP */}
      <GlassCard padding="sm">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">Defense / EHP</div>
        <div className="grid grid-cols-1 gap-1.5">
          {DEFENSE_STATS.map((def) => {
            const value = stats[def.key]
            const elem = def.element as string
            const ehpKey = `ehp${elem.charAt(0).toUpperCase()}${elem.slice(1)}` as keyof typeof stats
            const elemEhp = stats[ehpKey] as number
            return (
              <div key={def.element} className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: def.color }}
                  />
                  <span className="text-xs text-text-secondary">{def.label}</span>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className="text-xs font-mono"
                    style={{
                      color: value > 0 ? '#55FF55' : value < 0 ? '#FF5555' : 'var(--color-text-muted)',
                    }}
                  >
                    {value > 0 ? '+' : ''}{value}
                  </span>
                  <span className="text-[10px] font-mono text-text-dim w-14 text-right">
                    {elemEhp.toLocaleString()}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      </GlassCard>

      {/* Powder Specials */}
      {activeSpecials.length > 0 && (
        <GlassCard padding="sm">
          <div className="text-xs text-text-muted uppercase tracking-wider mb-2">Powder Specials</div>
          <div className="flex flex-col gap-1.5">
            {activeSpecials.map((s, i) => {
              const special = POWDER_SPECIALS.find(p => p.element === s.element)
              const color = ELEMENT_COLORS[s.element]
              const hasRange = s.specialMin > 0 || s.specialMax > 0
              return (
                <div key={i} className="flex items-start gap-2">
                  <span className="w-[3px] self-stretch rounded-full shrink-0 mt-0.5" style={{ backgroundColor: color }} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium" style={{ color }}>{special?.name ?? s.element}</span>
                      {hasRange && (
                        <span className="text-[10px] font-mono text-text-muted shrink-0">
                          {s.specialMin}-{s.specialMax}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-text-dim block truncate">{special?.description}</span>
                  </div>
                </div>
              )
            })}
          </div>
        </GlassCard>
      )}

      {/* Identifications */}
      <GlassCard padding="sm">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">
          Identifications
        </div>
        {identifications.length === 0 ? (
          <div className="text-xs text-text-dim py-2">No identifications active</div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto space-y-0.5">
            {identifications.map(({ name, min, max }) => {
              const isPercent = isPercentageStat(name)
              const displayName = getStatDisplayName(name)
              const isPositive = max > 0
              const suffix = isPercent ? '%' : ''
              const hasRange = min !== max

              return (
                <div key={name} className="flex items-center justify-between py-0.5">
                  <span className="text-xs text-text-secondary truncate mr-2">
                    {displayName}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    {hasRange && (
                      <span
                        className="text-[10px] font-mono"
                        style={{ color: 'var(--color-text-dim)' }}
                      >
                        {min > 0 ? '+' : ''}{min}{suffix}
                      </span>
                    )}
                    {hasRange && (
                      <span className="text-[10px] text-text-dim">~</span>
                    )}
                    <span
                      className="text-xs font-mono font-semibold"
                      style={{ color: isPositive ? '#55FF55' : '#FF5555' }}
                    >
                      {max > 0 ? '+' : ''}{max}{suffix}
                    </span>
                    {hasRange && (
                      <Stars min={min} max={max} />
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </GlassCard>
    </div>
  )
}

// Star rating for ID rolls - shows 0-3 stars based on how close current roll is to max
function Stars({ min, max }: { min: number; max: number }) {
  // For items with fixed IDs (min===max), no stars
  if (min === max) return null
  // Stars represent the roll quality tiers: 30-60%, 60-80%, 80-100% of max
  // Since we show the summed min/max, we show 3 stars to indicate the range exists
  return (
    <span className="text-[9px] text-yellow-500 ml-0.5" title={`Roll range: ${min} to ${max}`}>
      ★
    </span>
  )
}
