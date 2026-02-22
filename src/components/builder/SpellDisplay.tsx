import { useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { mergeEquipmentStats, applyRadianceBoost } from '../../calc/stats'
import {
  calculateMeleeDamage,
  calculateSpellDamage,
  calculateSpellCost,
  CLASS_SPELLS,
} from '../../calc/damage'
import { applyAtreeEffects } from '../../calc/atreeEffects'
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
  return `${min.toLocaleString()} - ${max.toLocaleString()}`
}

interface ElementDamages {
  neutral: { min: number; max: number }
  earth: { min: number; max: number }
  thunder: { min: number; max: number }
  water: { min: number; max: number }
  fire: { min: number; max: number }
  air: { min: number; max: number }
}

function pickElementDamages(d: DamageResult | SpellDamageResult): ElementDamages {
  return { neutral: d.neutral, earth: d.earth, thunder: d.thunder, water: d.water, fire: d.fire, air: d.air }
}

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
        const dmg = damages[elem.key as keyof ElementDamages]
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
  const activeAbilityNodeIds = useBuildStore((s) => s.activeAbilityNodes)
  const atreeToggles = useBuildStore((s) => s.atreeToggles)
  const atreeSliders = useBuildStore((s) => s.atreeSliders)
  const radianceEnabled = useBuildStore((s) => s.radianceEnabled)
  const divineHonorEnabled = useBuildStore((s) => s.divineHonorEnabled)
  const atreeData = useDataStore((s) => s.atreeData)
  const sets = useDataStore((s) => s.sets) || []

  const weapon = equipment.weapon
  const weaponType = weapon?.type // 'spear', 'bow', 'wand', 'dagger', 'relik'

  const baseStats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, weaponType, undefined, sets),
    [equipment, powders, level, weaponType, sets]
  )

  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)

  const effectiveSP: SkillPoints = useMemo(() => ({
    strength: skillPoints.strength + baseStats.skillBonuses.strength + guildTomeSP.strength,
    dexterity: skillPoints.dexterity + baseStats.skillBonuses.dexterity + guildTomeSP.dexterity,
    intelligence: skillPoints.intelligence + baseStats.skillBonuses.intelligence + guildTomeSP.intelligence,
    defense: skillPoints.defense + baseStats.skillBonuses.defense + guildTomeSP.defense,
    agility: skillPoints.agility + baseStats.skillBonuses.agility + guildTomeSP.agility,
  }), [skillPoints, baseStats.skillBonuses, guildTomeSP])

  // Resolve active ability nodes from IDs
  const activeNodes = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes = atreeData[classKey] || []
    const nodeById = new Map(nodes.map(n => [n.id, n]))
    return activeAbilityNodeIds.map(id => nodeById.get(id)).filter(Boolean) as import('../../data/atree').AbilityNode[]
  }, [activeAbilityNodeIds, atreeData, classType])

  // Apply atree effects to get modified spells, extra identifications, and multiplier maps
  // Build preScaleStats from base identifications for stat_scaling effects
  const preScaleStats: Record<string, number> = useMemo(
    () => {
      const stats = { ...baseStats.identifications }
      applyRadianceBoost(stats, radianceEnabled, divineHonorEnabled)
      return stats
    },
    [baseStats.identifications, radianceEnabled, divineHonorEnabled]
  )

  const { spells: atreeSpells, extraIdentifications, damMult = {}, defMult = {}, healMult = {} } = useMemo(
    () => applyAtreeEffects(classType, activeNodes, preScaleStats, atreeToggles, atreeSliders),
    [classType, activeNodes, preScaleStats, atreeToggles, atreeSliders]
  )

  // Full stats with EHP using effective skill points, weapon class defense, and atree defMult
  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, effectiveSP, weaponType, defMult, sets),
    [equipment, powders, level, effectiveSP, weaponType, defMult, sets]
  )

  // Merge atree extra identifications into equipment stats
  const mergedIdentifications = useMemo(() => {
    const merged = { ...stats.identifications }
    for (const [key, val] of Object.entries(extraIdentifications)) {
      merged[key] = (merged[key] || 0) + val
    }
    return merged
  }, [stats.identifications, extraIdentifications])

  const meleeDamage: DamageResult | null = useMemo(() => {
    if (!weapon) return null
    return calculateMeleeDamage(weapon, effectiveSP, mergedIdentifications, powders.weapon, damMult)
  }, [weapon, effectiveSP, mergedIdentifications, powders.weapon, damMult])

  const spells = atreeSpells.length > 0 ? atreeSpells : (CLASS_SPELLS[classType] || [])
  const spellDamages: (SpellDamageResult | null)[] = useMemo(() => {
    if (!weapon) return spells.map(() => null)
    return spells.map((spell) =>
      calculateSpellDamage(spell, weapon, effectiveSP, mergedIdentifications, powders.weapon, damMult, stats.health, healMult)
    )
  }, [weapon, effectiveSP, mergedIdentifications, powders.weapon, spells, damMult, stats.health, healMult])

  const spellCosts = useMemo(() => {
    return spells.map((spell) =>
      calculateSpellCost(spell.base_spell, classType, effectiveSP, mergedIdentifications, spell.manaCost || undefined)
    )
  }, [spells, classType, effectiveSP, mergedIdentifications])

  const maxDamageValue = useMemo(() => {
    let max = 0
    if (meleeDamage) max = Math.max(max, meleeDamage.totalMax)
    for (const sd of spellDamages) {
      if (sd) max = Math.max(max, sd.totalMax)
    }
    return max
  }, [meleeDamage, spellDamages])

  return (
    <div className="flex flex-col gap-3">
      {!weapon ? (
        <GlassCard padding="sm">
          <div className="text-sm text-text-dim py-4 text-center">
            Equip a weapon to see damage calculations
          </div>
        </GlassCard>
      ) : (
        <>
          {/* Melee */}
          <GlassCard padding="sm">
            <div className="flex items-center justify-between mb-1">
              <span className="text-sm font-semibold text-text-primary">Melee</span>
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
                  <span className="text-sm font-mono text-text-primary">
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
                  damages={pickElementDamages(meleeDamage)}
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
            const cost = spellCosts[i]

            return (
              <GlassCard key={spell.name} padding="sm">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">{spell.name}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-glow-purple/15 text-glow-purple border border-glow-purple/20">
                      {cost} mana
                    </span>
                  </div>
                  <span className="text-xs text-text-muted">{spell.display}</span>
                </div>
                {sd && (sd as SpellDamageResult & { type?: string; healAmount?: number }).type === 'heal' && (sd as SpellDamageResult & { healAmount?: number }).healAmount ? (
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-text-muted">Heal</span>
                    <span className="text-sm font-mono text-green-400">
                      {Math.round((sd as SpellDamageResult & { healAmount: number }).healAmount).toLocaleString()} HP
                    </span>
                  </div>
                ) : sd && sd.totalMax > 0 ? (
                  <>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-text-muted">Normal</span>
                      <span className="text-sm font-mono text-text-primary">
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
                      damages={pickElementDamages(sd)}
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
        </>
      )}
    </div>
  )
}
