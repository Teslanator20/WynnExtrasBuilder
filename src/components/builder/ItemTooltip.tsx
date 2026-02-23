import type { Item, Element, SkillPoints } from '../../data/items'
import { RARITY_COLORS } from '../../theme/colors'
import { getAttackSpeedDisplay } from '../../data/items'
import { isPercentageStat, getStatDisplayName } from '../../calc/stats'
import { getRerollCost } from '../../utils/format'

const ELEMENT_COLORS: Record<Element | 'neutral', string> = {
  neutral: '#DDDDDD',
  earth: '#00AA00',
  thunder: '#FFAA00',
  water: '#55AAFF',
  fire: '#FF5555',
  air: '#EEEEEE',
}

const ELEMENT_SYMBOLS: Record<Element, string> = {
  earth: '✤',
  thunder: '✦',
  water: '❉',
  fire: '✹',
  air: '❋',
}

const SKILL_LABELS: Record<string, { label: string; color: string }> = {
  strength: { label: 'Str', color: '#00AA00' },
  dexterity: { label: 'Dex', color: '#FFAA00' },
  intelligence: { label: 'Int', color: '#55AAFF' },
  defense: { label: 'Def', color: '#FF5555' },
  agility: { label: 'Agi', color: '#EEEEEE' },
}

interface ItemTooltipProps {
  item: Item
  /** When provided, colors skill requirements red/green based on whether they're met */
  effectiveSP?: SkillPoints
}

export function ItemTooltip({ item, effectiveSP }: ItemTooltipProps) {
  const rarityColor = RARITY_COLORS[item.rarity]
  const rarityLabel = item.rarity.charAt(0).toUpperCase() + item.rarity.slice(1)

  const hasSkillReqs = Object.values(item.skillReqs).some(v => v && v > 0)
  const hasSkillBonuses = Object.entries(item.skillBonuses).some(([, v]) => v && v !== 0)

  return (
    <div
      className="w-64 rounded-lg p-3 text-xs font-mono leading-relaxed"
      style={{
        background: 'rgba(16, 0, 32, 0.95)',
        border: `1px solid ${rarityColor}44`,
        boxShadow: `0 0 20px ${rarityColor}22`,
      }}
    >
      {/* Name */}
      <div className="font-bold text-sm mb-1" style={{ color: rarityColor }}>
        {item.displayName || item.name}
      </div>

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
            <DamageRow label="Neutral" color={ELEMENT_COLORS.neutral} min={item.damage.neutral.min} max={item.damage.neutral.max} />
          )}
          {(['earth', 'thunder', 'water', 'fire', 'air'] as Element[]).map(elem => {
            const dmg = item.damage?.[elem]
            if (!dmg) return null
            return (
              <DamageRow
                key={elem}
                label={`${ELEMENT_SYMBOLS[elem]} ${elem.charAt(0).toUpperCase() + elem.slice(1)}`}
                color={ELEMENT_COLORS[elem]}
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
                <span style={{ color: ELEMENT_COLORS[elem] }}>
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

      <div className="border-t border-border my-2" />

      {/* Requirements */}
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
            {item.identifications.map((id) => {
              const isPercent = isPercentageStat(id.name)
              const displayName = getStatDisplayName(id.name)
              const isPositive = id.max > 0
              const suffix = isPercent ? '%' : ''
              const hasRange = id.min !== id.max
              // Stars: 3 for variable IDs (always showing max roll = 100%), 0 for fixed IDs
              const stars = (!item.fixedID && id.min !== id.max) ? 3 : 0

              return (
                <div key={id.name} className="flex justify-between gap-2">
                  <span className="text-text-secondary truncate">{displayName}</span>
                  <span className="shrink-0 flex items-center gap-0.5" style={{ color: isPositive ? '#55FF55' : '#FF5555' }}>
                    {hasRange && (
                      <span className="text-text-dim">{id.min > 0 ? '+' : ''}{id.min}{suffix} ~ </span>
                    )}
                    {id.max > 0 ? '+' : ''}{id.max}{suffix}
                    {stars > 0 && (
                      <span className="text-[9px] ml-0.5" style={{ color: '#FFD700' }}>
                        {'⭐'.repeat(stars)}
                      </span>
                    )}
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
          {item.majorIds.map(mid => (
            <div key={mid} style={{ color: '#FF5555' }} className="font-semibold">{mid}</div>
          ))}
        </>
      )}

      {/* Powder slots */}
      {item.powderSlots > 0 && (
        <div className="text-text-muted mt-2">
          [{item.powderSlots}] Powder Slot{item.powderSlots !== 1 ? 's' : ''}
        </div>
      )}

      {/* Set */}
      {item.set && (
        <div className="mt-1" style={{ color: '#55FF55' }}>Part of {item.set} set</div>
      )}

      {/* Lore */}
      {item.lore && (
        <div className="text-text-dim italic mt-2">{item.lore}</div>
      )}

      {/* Footer: rarity + type + restriction */}
      <div className="border-t border-border mt-2 pt-2 flex justify-between">
        <span style={{ color: rarityColor }}>{rarityLabel} {item.type}</span>
        {item.restriction && (
          <span className="text-red-400">{item.restriction}</span>
        )}
      </div>

      {/* Reroll cost */}
      {!item.fixedID && (() => {
        const cost = getRerollCost(item.rarity, item.level)
        return cost !== null ? (
          <div className="text-text-dim mt-1">
            Reroll: <span className="text-emerald-400">{cost}</span> <span className="text-text-dim">emeralds</span>
          </div>
        ) : null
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
