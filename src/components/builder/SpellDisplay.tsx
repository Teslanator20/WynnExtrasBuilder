import { useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { mergeEquipmentStats } from '../../calc/stats'
import {
  calculateMeleeDamage,
  calculateSpellDamage,
  calculateSpellCost,
  CLASS_SPELLS,
} from '../../calc/damage'
import type { DamageResult, SpellDamageResult } from '../../calc/damage'
import { GlassCard } from '../ui/GlassCard'
import { ProgressBar } from '../ui/ProgressBar'
import { getAttackSpeedDisplay } from '../../data/items'
import type { Element, SkillPoints } from '../../data/items'

interface ElementConfig {
  key: Element | 'neutral'
  label: string
  color: string
}

const ELEMENTS: ElementConfig[] = [
  { key: 'neutral', label: 'Neutral', color: '#DDDDDD' },
  { key: 'earth', label: 'Earth', color: '#00AA00' },
  { key: 'thunder', label: 'Thunder', color: '#FFAA00' },
  { key: 'water', label: 'Water', color: '#55AAFF' },
  { key: 'fire', label: 'Fire', color: '#FF5555' },
  { key: 'air', label: 'Air', color: '#EEEEEE' },
]

function formatDamageRange(min: number, max: number): string {
  if (min === 0 && max === 0) return '0'
  return `${min} - ${max}`
}

type ElementDamages = { neutral: { min: number; max: number }; earth: { min: number; max: number }; thunder: { min: number; max: number }; water: { min: number; max: number }; fire: { min: number; max: number }; air: { min: number; max: number } }

function DamageBreakdown({
  damages,
  maxDamage,
}: {
  damages: ElementDamages
  maxDamage: number
}) {
  return (
    <div className="space-y-1 mt-2">
      {ELEMENTS.map((elem) => {
        const dmg = damages[elem.key]
        if (!dmg || (dmg.min === 0 && dmg.max === 0)) return null
        return (
          <div key={elem.key} className="flex items-center gap-2">
            <span
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: elem.color }}
            />
            <div className="flex-1">
              <ProgressBar
                value={dmg.max}
                max={maxDamage || 1}
                color={elem.color}
                size="sm"
              />
            </div>
            <span className="text-xs font-mono text-text-secondary shrink-0 w-24 text-right">
              {formatDamageRange(dmg.min, dmg.max)}
            </span>
          </div>
        )
      })}
    </div>
  )
}

export function SpellDisplay() {
  const classType = useBuildStore((s) => s.classType)
  const equipment = useBuildStore((s) => s.equipment)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)

  const weapon = equipment.weapon

  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level),
    [equipment, powders, level]
  )

  const effectiveSP: SkillPoints = useMemo(() => ({
    strength: skillPoints.strength + stats.skillBonuses.strength,
    dexterity: skillPoints.dexterity + stats.skillBonuses.dexterity,
    intelligence: skillPoints.intelligence + stats.skillBonuses.intelligence,
    defense: skillPoints.defense + stats.skillBonuses.defense,
    agility: skillPoints.agility + stats.skillBonuses.agility,
  }), [skillPoints, stats.skillBonuses])

  const meleeDamage: DamageResult | null = useMemo(() => {
    if (!weapon) return null
    return calculateMeleeDamage(weapon, effectiveSP, stats.identifications, powders.weapon)
  }, [weapon, effectiveSP, stats.identifications, powders.weapon])

  const spells = CLASS_SPELLS[classType] || []
  const spellDamages: (SpellDamageResult | null)[] = useMemo(() => {
    if (!weapon) return spells.map(() => null)
    return spells.map((spell) =>
      calculateSpellDamage(spell, weapon, effectiveSP, stats.identifications, powders.weapon)
    )
  }, [weapon, effectiveSP, stats.identifications, powders.weapon, spells])

  const maxDamageValue = useMemo(() => {
    let max = 0
    if (meleeDamage) max = Math.max(max, meleeDamage.totalMax)
    for (const sd of spellDamages) {
      if (sd) max = Math.max(max, sd.totalMax)
    }
    return max
  }, [meleeDamage, spellDamages])

  return (
    <div>
      <h2 className="text-lg font-semibold text-white mb-4">Spells</h2>

      {!weapon ? (
        <GlassCard padding="sm">
          <div className="text-sm text-text-dim py-4 text-center">
            Equip a weapon to see damage calculations
          </div>
        </GlassCard>
      ) : (
        <div className="flex flex-col gap-3">
          {/* Melee */}
          <GlassCard padding="sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-semibold text-white">Melee</span>
              {meleeDamage && (
                <span className="text-xs text-text-muted">
                  {getAttackSpeedDisplay(meleeDamage.attackSpeed)}
                </span>
              )}
            </div>
            {meleeDamage ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-text-muted">Normal</span>
                  <span className="text-sm font-mono text-white">
                    {formatDamageRange(meleeDamage.totalMin, meleeDamage.totalMax)}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="text-xs text-text-muted">Crit</span>
                  <span className="text-sm font-mono text-yellow-400">
                    {formatDamageRange(meleeDamage.critTotalMin, meleeDamage.critTotalMax)}
                  </span>
                </div>
                <div className="flex items-center justify-between mt-0.5">
                  <span className="text-xs text-text-muted">DPS</span>
                  <span className="text-sm font-mono text-glow-purple">
                    {Math.round(meleeDamage.dps).toLocaleString()}
                  </span>
                </div>
                <DamageBreakdown
                  damages={meleeDamage as ElementDamages}
                  maxDamage={maxDamageValue}
                />
              </>
            ) : (
              <div className="text-xs text-text-dim">No damage data available</div>
            )}
          </GlassCard>

          {/* Spells */}
          {spells.map((spell, i) => {
            const sd = spellDamages[i]
            const manaCost = calculateSpellCost(spell.manaCost, spell.base_spell, stats.identifications)

            return (
              <GlassCard key={spell.name} padding="sm">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm font-semibold text-white">{spell.name}</span>
                  <div className="flex items-center gap-2">
                    {manaCost > 0 && (
                      <span className="text-[10px] font-mono text-blue-300">
                        {manaCost} mana
                      </span>
                    )}
                    <span className="text-xs text-text-muted">{spell.display}</span>
                  </div>
                </div>
                {sd && sd.totalMax > 0 ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-text-muted">Normal</span>
                      <span className="text-sm font-mono text-white">
                        {formatDamageRange(sd.totalMin, sd.totalMax)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-xs text-text-muted">Crit</span>
                      <span className="text-sm font-mono text-yellow-400">
                        {formatDamageRange(sd.critTotalMin, sd.critTotalMax)}
                      </span>
                    </div>
                    <DamageBreakdown
                      damages={sd as ElementDamages}
                      maxDamage={maxDamageValue}
                    />
                  </>
                ) : (
                  <div className="text-xs text-text-dim">
                    {sd && sd.spellMultiplier === 0 ? 'Utility spell' : 'No damage'}
                  </div>
                )}
              </GlassCard>
            )
          })}
        </div>
      )}
    </div>
  )
}
