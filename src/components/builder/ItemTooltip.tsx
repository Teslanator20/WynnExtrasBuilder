import type { Item, Element, SkillPoints } from '../../data/items'
import { RARITY_COLORS } from '../../theme/colors'
import { ELEMENT_COLORS } from '../../theme/elements'
import { getAttackSpeedDisplay } from '../../data/items'
import { isPercentageStat, getStatDisplayName, STAT_ORDER_MAP, STAT_UNIT } from '../../calc/stats'
import { useDataStore } from '../../store/dataStore'

export interface ItemCompareData {
  ehpDelta: number
  manaRegenDelta: number
  manaStealDelta: number
  spells: { name: string; costCand: number; costDelta: number; avgDmgDelta: number; isHeal: boolean }[]
}

const ELEMENT_COLORS_EXT: Record<Element | 'neutral', string> = {
  neutral: '#DDDDDD',
  ...ELEMENT_COLORS,
}

const ELEMENT_SYMBOLS: Record<Element, string> = {
  earth: '✤',
  thunder: '✦',
  water: '❉',
  fire: '✹',
  air: '❋',
}

const SKILL_LABELS: Record<string, { label: string; color: string }> = {
  strength: { label: 'Str', color: ELEMENT_COLORS.earth },
  dexterity: { label: 'Dex', color: ELEMENT_COLORS.thunder },
  intelligence: { label: 'Int', color: ELEMENT_COLORS.water },
  defense: { label: 'Def', color: ELEMENT_COLORS.fire },
  agility: { label: 'Agi', color: ELEMENT_COLORS.air },
}

interface ItemTooltipProps {
  item: Item
  /** When provided, colors skill requirements red/green based on whether they're met */
  effectiveSP?: SkillPoints
  /** When provided, shows a "vs equipped" diff section at the bottom */
  compareWith?: Item
  /** When provided, shows build-level comparison (damage, EHP, mana) */
  buildCompare?: ItemCompareData
}

export function ItemTooltip({ item, effectiveSP, compareWith, buildCompare }: ItemTooltipProps) {
  const rarityColor = RARITY_COLORS[item.rarity]
  const rarityLabel = item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1)
  const majIds = useDataStore(s => s.majIds)
  const setsByName = useDataStore(s => s.setsByName)

  const hasSkillReqs = Object.values(item.skillReqs).some(v => v && v > 0)
  const hasSkillBonuses = Object.entries(item.skillBonuses).some(([, v]) => v && v !== 0)

  return (
    <div
      className="w-64 max-h-[80vh] overflow-y-auto rounded-lg p-3 text-xs font-mono leading-relaxed"
      style={{
        background: 'var(--color-tooltip-bg)',
        border: `1px solid ${rarityColor}44`,
        boxShadow: `0 0 20px ${rarityColor}22`,
      }}
    >
      {/* Name */}
      <div className="font-bold text-sm mb-1" style={{ color: rarityColor }}>
        {item.displayName || item.name}
      </div>

      {/* Level & Requirements */}
      <div className="mb-2 space-y-0.5">
        <div className="text-text-muted">
          Level: <span className="text-text-primary">{item.level}</span>
        </div>
        {hasSkillReqs && Object.entries(item.skillReqs).map(([skill, val]) => {
          if (!val) return null
          const info = SKILL_LABELS[skill]
          if (!info) return null
          const isMet = !effectiveSP || effectiveSP[skill as keyof SkillPoints] >= val
          const current = effectiveSP?.[skill as keyof SkillPoints]
          return (
            <div key={skill} className="flex justify-between">
              <span className="text-text-muted">{info.label} Min</span>
              <span style={{ color: isMet ? info.color : '#FF5555' }}>
                {val}
                {!isMet && current !== undefined && (
                  <span className="text-text-dim ml-1">({current})</span>
                )}
              </span>
            </div>
          )
        })}
        {item.quest && (
          <div className="text-text-muted">
            Quest: <span className="text-yellow-400">{item.quest}</span>
          </div>
        )}
        {item.classReq && (
          <div className="text-text-muted">
            Class: <span className="text-text-primary capitalize">{item.classReq}</span>
          </div>
        )}
      </div>

      <div className="border-t border-border my-2" />

      {/* Attack Speed (weapons) */}
      {item.attackSpeed && (
        <div className="text-text-muted mb-1">
          {getAttackSpeedDisplay(item.attackSpeed)} Attack Speed
        </div>
      )}

      {/* Damage ranges (weapons) */}
      {item.damage && (
        <div className="mb-2 space-y-0.5">
          {item.damage.neutral && (
            <DamageRow label="Neutral" color={ELEMENT_COLORS_EXT.neutral} min={item.damage.neutral.min} max={item.damage.neutral.max} />
          )}
          {(['earth', 'thunder', 'water', 'fire', 'air'] as Element[]).map(elem => {
            const dmg = item.damage?.[elem]
            if (!dmg) return null
            return (
              <DamageRow
                key={elem}
                label={`${ELEMENT_SYMBOLS[elem]} ${elem.charAt(0).toUpperCase() + elem.slice(1)}`}
                color={ELEMENT_COLORS_EXT[elem]}
                min={dmg.min}
                max={dmg.max}
              />
            )
          })}
        </div>
      )}

      {/* Health (armor) */}
      {item.health && (
        <div className="mb-2">
          <span className="text-red-400">❤ </span>
          <span style={{ color: item.health > 0 ? '#55FF55' : '#FF5555' }}>
            {item.health > 0 ? '+' : ''}{item.health}
          </span>
          <span className="text-text-muted"> Health</span>
        </div>
      )}

      {/* Defense values */}
      {(item.earthDefense || item.thunderDefense || item.waterDefense || item.fireDefense || item.airDefense) && (
        <div className="mb-2 space-y-0.5">
          {(['earth', 'thunder', 'water', 'fire', 'air'] as Element[]).map(elem => {
            const val = item[`${elem}Defense` as keyof Item] as number | undefined
            if (!val) return null
            return (
              <div key={elem} className="flex justify-between">
                <span style={{ color: ELEMENT_COLORS_EXT[elem] }}>
                  {ELEMENT_SYMBOLS[elem]} {elem.charAt(0).toUpperCase() + elem.slice(1)} Def
                </span>
                <span style={{ color: val > 0 ? '#55FF55' : '#FF5555' }}>
                  {val > 0 ? '+' : ''}{val}
                </span>
              </div>
            )
          })}
        </div>
      )}

      {/* Skill bonuses */}
      {hasSkillBonuses && (
        <>
          <div className="border-t border-border my-2" />
          <div className="space-y-0.5">
            {Object.entries(item.skillBonuses)
              .filter(([, v]) => v && v !== 0)
              .map(([skill, val]) => {
                const info = SKILL_LABELS[skill]
                if (!info) return null
                return (
                  <div key={skill} className="flex justify-between">
                    <span style={{ color: info.color }}>{info.label} Bonus</span>
                    <span style={{ color: (val as number) > 0 ? '#55FF55' : '#FF5555' }}>
                      {(val as number) > 0 ? '+' : ''}{val}
                    </span>
                  </div>
                )
              })}
          </div>
        </>
      )}

      {/* Identifications */}
      {item.identifications.length > 0 && (
        <>
          <div className="border-t border-border my-2" />
          <div className="space-y-0.5">
            {[...item.identifications].sort((a, b) => (STAT_ORDER_MAP.get(a.name) ?? 9999) - (STAT_ORDER_MAP.get(b.name) ?? 9999)).map((id) => {
              const isPercent = isPercentageStat(id.name)
              const displayName = getStatDisplayName(id.name)
              const isPositive = id.max > 0
              const suffix = STAT_UNIT[id.name] ?? (isPercent ? '%' : '')
              const hasRange = id.min !== id.max

              return (
                <div key={id.name} className="flex justify-between gap-2">
                  <span className="text-text-secondary truncate">{displayName}</span>
                  <span className="shrink-0 flex items-center gap-0.5" style={{ color: isPositive ? '#55FF55' : '#FF5555' }}>
                    {hasRange && (
                      <span className="text-text-dim">{id.min > 0 ? '+' : ''}{id.min}{suffix} ~ </span>
                    )}
                    {id.max > 0 ? '+' : ''}{id.max}{suffix}
                  </span>
                </div>
              )
            })}
          </div>
        </>
      )}

      {/* Major IDs */}
      {item.majorIds && item.majorIds.length > 0 && (
        <>
          <div className="border-t border-border my-2" />
          {item.majorIds.map(mid => {
            const info = majIds[mid]
            return (
              <div key={mid} className="mb-1">
                <div style={{ color: '#FF5555' }} className="font-semibold">
                  {info?.displayName ?? mid}
                </div>
                {info?.description && (
                  <div className="text-[10px] text-text-dim italic leading-snug mt-0.5">
                    {info.description}
                  </div>
                )}
              </div>
            )
          })}
        </>
      )}

      {/* Powder slots */}
      {item.powderSlots > 0 && (
        <div className="text-text-muted mt-2">
          [{item.powderSlots}] Powder Slot{item.powderSlots !== 1 ? 's' : ''}
        </div>
      )}

      {/* Set — with tier details */}
      {item.set && (() => {
        const setDef = setsByName.get(item.set!)
        return (
          <div className="mt-1">
            <div style={{ color: '#55FF55' }} className="font-semibold">Part of {item.set} set</div>
            {setDef?.bonuses.map((bonus) => (
              <div key={bonus.requiredItems} className="text-[10px] text-text-dim ml-1">
                {bonus.requiredItems}pc:{' '}
                {Object.entries(bonus.bonuses)
                  .filter(([, v]) => v !== 0)
                  .map(([k, v]) => `${v > 0 ? '+' : ''}${v} ${getStatDisplayName(k)}`)
                  .join(', ')}
              </div>
            ))}
          </div>
        )
      })()}

      {/* Lore */}
      {item.lore && (
        <div className="text-text-dim italic mt-2">{item.lore}</div>
      )}

      {/* Footer: rarity + type + restriction */}
      <div className="border-t border-border mt-2 pt-2 flex justify-between">
        <span style={{ color: rarityColor }}>{rarityLabel} {item.type}</span>
        {item.restriction === 'untradable' && (
          <span className="text-red-400">Untradable</span>
        )}
        {item.restriction === 'quest' && (
          <span className="text-red-400">Quest Item</span>
        )}
      </div>


      {/* vs equipped diff */}
      {(compareWith || buildCompare) && (() => {
        // Raw item ID deltas (excluding stats covered in build section)
        const candidateMap = new Map(item.identifications.map(id => [id.name, id.max]))
        const equippedMap = compareWith
          ? new Map(compareWith.identifications.map(id => [id.name, id.max]))
          : new Map<string, number>()
        const allIdNames = new Set([...candidateMap.keys(), ...equippedMap.keys()])
        const idsToSkip = buildCompare ? new Set(['healthBonus', 'manaRegen', 'manaSteal']) : new Set<string>()

        const rawDiffs: { label: string; delta: number; isPercent: boolean }[] = []
        if (compareWith) {
          const healthDelta = (item.health ?? 0) - (compareWith.health ?? 0)
          if (healthDelta !== 0) rawDiffs.push({ label: 'Health', delta: healthDelta, isPercent: false })
        }
        for (const name of allIdNames) {
          if (idsToSkip.has(name)) continue
          const delta = (candidateMap.get(name) ?? 0) - (equippedMap.get(name) ?? 0)
          if (delta !== 0) rawDiffs.push({ label: getStatDisplayName(name), delta, isPercent: isPercentageStat(name) })
        }

        // Build-level comparison
        const bc = buildCompare
        const hasBuild = bc && (
          bc.ehpDelta !== 0 ||
          bc.spells.some(s => s.avgDmgDelta !== 0 || s.costDelta !== 0) ||
          bc.manaRegenDelta !== 0 ||
          bc.manaStealDelta !== 0
        )

        if (!hasBuild && rawDiffs.length === 0) return null

        const shown = rawDiffs.slice(0, 8)

        return (
          <div className="border-t border-border mt-2 pt-2">
            <div className="text-[10px] text-text-muted uppercase tracking-wider mb-1">vs equipped</div>

            {/* Build-level stats */}
            {hasBuild && bc && (
              <div className="space-y-0.5 mb-1">
                {bc.ehpDelta !== 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-text-dim">EHP</span>
                    <span className="shrink-0 font-medium" style={{ color: bc.ehpDelta > 0 ? '#55FF55' : '#FF5555' }}>
                      {bc.ehpDelta > 0 ? '+' : ''}{bc.ehpDelta.toLocaleString()}
                    </span>
                  </div>
                )}
                {bc.spells.filter(s => s.avgDmgDelta !== 0 || s.costDelta !== 0).map(sp => (
                  <div key={sp.name} className="flex justify-between gap-2">
                    <span className="text-text-dim truncate">{sp.name}</span>
                    <div className="shrink-0 flex gap-1.5 font-medium items-center">
                      {sp.costCand > 0 && (
                        <span style={{ color: sp.costDelta < 0 ? '#55FF55' : sp.costDelta > 0 ? '#FF5555' : 'var(--color-text-muted)' }}>
                          {sp.costCand.toFixed(1)}{sp.costDelta !== 0 ? `(${sp.costDelta > 0 ? '+' : ''}${sp.costDelta.toFixed(1)})` : ''}✦
                        </span>
                      )}
                      {sp.avgDmgDelta !== 0 && (
                        <span style={{ color: sp.avgDmgDelta > 0 ? '#55FF55' : '#FF5555' }}>
                          {sp.avgDmgDelta > 0 ? '+' : ''}{sp.avgDmgDelta.toLocaleString()}{sp.isHeal ? 'hp' : ''}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
                {bc.manaRegenDelta !== 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-text-dim">Mana Regen</span>
                    <span className="shrink-0 font-medium" style={{ color: bc.manaRegenDelta > 0 ? '#55FF55' : '#FF5555' }}>
                      {bc.manaRegenDelta > 0 ? '+' : ''}{bc.manaRegenDelta}
                    </span>
                  </div>
                )}
                {bc.manaStealDelta !== 0 && (
                  <div className="flex justify-between gap-2">
                    <span className="text-text-dim">Mana Steal</span>
                    <span className="shrink-0 font-medium" style={{ color: bc.manaStealDelta > 0 ? '#55FF55' : '#FF5555' }}>
                      {bc.manaStealDelta > 0 ? '+' : ''}{bc.manaStealDelta}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Raw ID deltas */}
            {shown.length > 0 && (
              <>
                {hasBuild && <div className="border-t border-border/30 my-1" />}
                <div className="space-y-0.5">
                  {shown.map(({ label, delta, isPercent }) => (
                    <div key={label} className="flex justify-between gap-2">
                      <span className="text-text-dim truncate">{label}</span>
                      <span className="shrink-0 font-medium" style={{ color: delta > 0 ? '#55FF55' : '#FF5555' }}>
                        {delta > 0 ? '+' : ''}{delta}{isPercent ? '%' : ''}
                      </span>
                    </div>
                  ))}
                  {rawDiffs.length > 8 && (
                    <div className="text-[10px] text-text-dim">+{rawDiffs.length - 8} more…</div>
                  )}
                </div>
              </>
            )}
          </div>
        )
      })()}
    </div>
  )
}

function DamageRow({ label, color, min, max }: { label: string; color: string; min: number; max: number }) {
  return (
    <div className="flex justify-between">
      <span style={{ color }}>{label}</span>
      <span style={{ color }}>{min}-{max}</span>
    </div>
  )
}
