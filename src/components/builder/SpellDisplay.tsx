import { useState, useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import { mergeEquipmentStats, applyRadianceBoost, getTomeSkillBonuses, getTomeIdentifications } from '../../calc/stats'
import {
  calculateMeleeDamage,
  calculateSpellDamage,
  calculateSpellCost,
  CLASS_SPELLS,
  getCraftedIngredientPowderPids,
} from '../../calc/damage'
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '../../calc/atreeEffects'
import type { DamageResult, SpellDamageResult } from '../../calc/damage'
import { getPowderSpecialDataForSource, getPowderSpecialPowerIndex } from '../../data/powders'
import { GlassCard } from '../ui/GlassCard'
import { ELEMENT_COLORS } from '../../theme/elements'
import { getAttackSpeedDisplay } from '../../data/items'
import type { Element, SkillPoints } from '../../data/items'

interface ElementConfig {
  key: Element | 'neutral'
  label: string
  color: string
}

const ELEMENTS: ElementConfig[] = [
  { key: 'neutral', label: 'Neutral', color: '#DDDDDD' },
  { key: 'earth', label: 'Earth', color: ELEMENT_COLORS.earth },
  { key: 'thunder', label: 'Thunder', color: ELEMENT_COLORS.thunder },
  { key: 'water', label: 'Water', color: ELEMENT_COLORS.water },
  { key: 'fire', label: 'Fire', color: ELEMENT_COLORS.fire },
  { key: 'air', label: 'Air', color: ELEMENT_COLORS.air },
]

function formatDamageRange(min: number, max: number): string {
  if (min === 0 && max === 0) return '0'
  const fmt = (v: number) => Number.isInteger(v)
    ? v.toLocaleString()
    : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${fmt(min)} - ${fmt(max)}`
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

/** Compact per-element spell conversion percentages, e.g. "100%  20%" with each
 *  number tinted by element color. Zeros are skipped. */
function ConversionChips({ conversions }: { conversions: [number, number, number, number, number, number] }) {
  const chips = ELEMENTS.map((elem, i) => {
    const pct = conversions[i]
    if (!pct) return null
    return (
      <span key={elem.key} className="font-mono" style={{ color: elem.color }}>
        {pct}%
      </span>
    )
  }).filter(Boolean)
  if (chips.length === 0) return null
  return (
    <span className="text-[10px] flex items-center gap-1.5">
      {chips}
    </span>
  )
}

/** Chevron icon that rotates when expanded */
function Chevron({ expanded }: { expanded: boolean }) {
  return (
    <svg
      width="12" height="12" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
      className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  )
}

/** Expanded detail view: per-element non-crit and crit ranges */
function ExpandedDamageDetail({
  damages,
  totalMin,
  totalMax,
  critTotalMin,
  critTotalMax,
  averageDamage,
  averageClass = 'text-glow-purple',
  subPartName,
  subPartAverage,
}: {
  damages: ElementDamages
  totalMin: number
  totalMax: number
  critTotalMin: number
  critTotalMax: number
  averageDamage: number
  averageClass?: string
  subPartName?: string
  subPartAverage?: number
}) {
  return (
    <div className="mt-2 pt-2 border-t border-white/[0.08] space-y-2">
      {/* Average */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">Average</span>
        <span className={`text-xs font-mono ${averageClass}`}>{averageDamage.toFixed(2)}</span>
      </div>

      {/* Sub-part (e.g. per-tick or DPS for multi-tick spells like Blood Sorrow) */}
      {subPartName && subPartAverage !== undefined && (
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-muted">{subPartName}</span>
          <span className="text-xs font-mono text-text-primary">{subPartAverage.toFixed(2)}</span>
        </div>
      )}

      {/* Non-Crit */}
      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-muted">Non-Crit Average</span>
          <span className="text-xs font-mono text-text-primary">
            {((totalMin + totalMax) / 2).toFixed(2)}
          </span>
        </div>
        <div className="ml-2 mt-1 space-y-0.5">
          {ELEMENTS.map((elem) => {
            const dmg = damages[elem.key as keyof ElementDamages]
            if (!dmg || (dmg.min === 0 && dmg.max === 0)) return null
            return (
              <div key={elem.key} className="flex items-center gap-2">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: elem.color }}
                />
                <span className="text-[11px] shrink-0" style={{ color: elem.color }}>
                  {elem.label}
                </span>
                <span className="text-[11px] font-mono text-text-secondary ml-auto">
                  {formatDamageRange(dmg.min, dmg.max)}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* Crit */}
      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">Crit Average</span>
        <span className="text-xs font-mono text-yellow-400">
          {((critTotalMin + critTotalMax) / 2).toFixed(2)}
        </span>
      </div>
      <div className="flex items-center justify-between">
        <span className="text-xs text-text-muted">Crit Range</span>
        <span className="text-xs font-mono text-yellow-400">
          {formatDamageRange(critTotalMin, critTotalMax)}
        </span>
      </div>
    </div>
  )
}

export function SpellDisplay() {
  const source = useDataSource()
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
  const emboldCryEnabled = useBuildStore((s) => s.emboldCryEnabled)
  const vengefulSpiritEnabled = useBuildStore((s) => s.vengefulSpiritEnabled)
  const fortitudeEnabled = useBuildStore((s) => s.fortitudeEnabled)
  const eldritchCallEnabled = useBuildStore((s) => s.eldritchCallEnabled)
  const warScreamEnabled = useBuildStore((s) => s.warScreamEnabled)
  const powderSpecialToggles = useBuildStore((s) => s.powderSpecialToggles)
  const armorPowderBoosts = useBuildStore((s) => s.armorPowderBoosts)
  const atreeData = useDataStore((s) => s.atreeData)
  const sets = useDataStore((s) => s.sets)

  const [expandedSpells, setExpandedSpells] = useState<Set<string>>(new Set())

  const toggleExpand = (name: string) => {
    setExpandedSpells(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const weapon = equipment.weapon
  const weaponType = weapon?.type

  const baseStats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, weaponType, undefined, sets, undefined, undefined, undefined, source),
    [equipment, powders, level, weaponType, sets, source]
  )

  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const allTomes = useDataStore((s) => s.tomes)
  const tomeBonusSP = useMemo(() => getTomeSkillBonuses(tomes, allTomes), [tomes, allTomes])
  const totalTomeSP = useMemo(() => ({
    strength: guildTomeSP.strength + tomeBonusSP.strength,
    dexterity: guildTomeSP.dexterity + tomeBonusSP.dexterity,
    intelligence: guildTomeSP.intelligence + tomeBonusSP.intelligence,
    defense: guildTomeSP.defense + tomeBonusSP.defense,
    agility: guildTomeSP.agility + tomeBonusSP.agility,
  }), [guildTomeSP, tomeBonusSP])

  const effectiveSP: SkillPoints = useMemo(() => ({
    strength: skillPoints.strength + baseStats.skillBonuses.strength + totalTomeSP.strength,
    dexterity: skillPoints.dexterity + baseStats.skillBonuses.dexterity + totalTomeSP.dexterity,
    intelligence: skillPoints.intelligence + baseStats.skillBonuses.intelligence + totalTomeSP.intelligence,
    defense: skillPoints.defense + baseStats.skillBonuses.defense + totalTomeSP.defense,
    agility: skillPoints.agility + baseStats.skillBonuses.agility + totalTomeSP.agility,
  }), [skillPoints, baseStats.skillBonuses, totalTomeSP])

  const activeNodes = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes = atreeData[classKey] || []
    const nodeById = new Map(nodes.map(n => [n.id, n]))
    return activeAbilityNodeIds.map(id => nodeById.get(id)).filter(Boolean) as import('../../data/atree').AbilityNode[]
  }, [activeAbilityNodeIds, atreeData, classType])

  // Aspects: resolve selected aspects to their ability nodes (same merge pattern as WynnBuilder atree_merge)
  const aspectNames = useBuildStore((s) => s.aspects)
  const aspectTiers = useBuildStore((s) => s.aspectTiers)
  const allAspects = useDataStore((s) => s.aspectsByClass)
  const aspectNodes = useMemo(() => {
    const classAspects = allAspects.get(classType.toLowerCase()) || []
    const aspectByName = new Map(classAspects.map(a => [a.name, a]))
    const nodes: import('../../data/atree').AbilityNode[] = []
    aspectNames.forEach((name, slotIdx) => {
      if (!name) return
      const aspect = aspectByName.get(name)
      if (!aspect) return
      const tierIdx = aspectTiers[slotIdx] > 0 ? Math.min(aspect.tiers.length - 1, aspectTiers[slotIdx] - 1) : 0
      const tier = aspect.tiers[tierIdx]
      if (!tier) return
      tier.abilities.forEach((ab, abilIdx) => {
        nodes.push({
          id: -(1000 + slotIdx * 100 + abilIdx),
          display_name: aspect.name,
          desc: tier.description,
          parents: [], dependencies: [], blockers: [],
          cost: 0,
          display: { row: 0, col: 0, icon: '' },
          properties: ab.properties as Record<string, unknown>,
          effects: ab.effects as import('../../data/atree').AbilityNodeEffect[],
          base_abil: ab.base_abil,
        })
      })
    })
    return nodes
  }, [aspectNames, aspectTiers, allAspects, classType])

  // allNodes = active atree nodes + aspect ability nodes (processed together like WynnBuilder)
  const allNodes = useMemo(() => [...activeNodes, ...aspectNodes], [activeNodes, aspectNodes])

  // Tome identification stats: merged into pre_scale_agg BEFORE Radiance (same as WynnBuilder)
  const tomeIds = useMemo(() => getTomeIdentifications(tomes, allTomes), [tomes, allTomes])

  // Non-toggle raw_stat id bonuses go BEFORE Radiance (WynnBuilder: atree_raw_stats → pre_scale_agg → radiance_node)
  const rawStatIdBonuses = useMemo(
    () => computeNonToggleRawStatIdBonuses(allNodes),
    [allNodes]
  )

  const preScaleStats: Record<string, number> = useMemo(
    () => {
      const stats = { ...baseStats.identifications }
      // Tome IDs go before Radiance (WynnBuilder pre_scale_agg includes tome stats)
      for (const [k, v] of Object.entries(tomeIds)) {
        stats[k] = (stats[k] ?? 0) + v
      }
      // Atree + aspect raw_stat bonuses also go before Radiance
      for (const [k, v] of Object.entries(rawStatIdBonuses)) {
        stats[k] = (stats[k] ?? 0) + v
      }
      applyRadianceBoost(stats, radianceEnabled, divineHonorEnabled)
      return stats
    },
    [baseStats.identifications, tomeIds, rawStatIdBonuses, radianceEnabled, divineHonorEnabled]
  )

  const { spells: atreeSpells, meleeSpell, extraIdentifications, damMult: atreeDamMult = {}, defMult: atreeDefMult = {}, healMult: atreeHealMult = {} } = useMemo(
    () => applyAtreeEffects(classType, allNodes, preScaleStats, atreeToggles, atreeSliders),
    [classType, allNodes, preScaleStats, atreeToggles, atreeSliders]
  )

  // Party buff + powder special damage multipliers added on top of atree damMult
  // WB key names: Potion (MAX for Fortitude/VengefulSpirit), Strength (additive for EmboldCry), Vulnerability (MAX for EldritchCall)
  const damMult = useMemo(() => {
    const m = { ...atreeDamMult }
    if (emboldCryEnabled)  m['Strength'] = (m['Strength'] ?? 0) + 8
    // Fortitude + Vengeful Spirit → damMult.Potion (MAX semantics, same as WB)
    if (vengefulSpiritEnabled || fortitudeEnabled) {
      const potionVal = Math.max(m['Potion'] ?? 0, vengefulSpiritEnabled ? 20 : 0, fortitudeEnabled ? 40 : 0)
      m['Potion'] = potionVal
    }
    if (eldritchCallEnabled) m['Vulnerability'] = Math.max(m['Vulnerability'] ?? 0, 15)
    // Weapon powder specials with "Damage Boost" (Courage, Curse, Wind Prison)
    // WB: damMult.Courage, damMult.Curse, damMult.Wind Prison
    const WEAPON_NAME_TO_ELEM_IDX: Record<string, number> = { Courage: 3, Curse: 2, 'Wind Prison': 4 }
    const ELEM_ORDER_PS: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']
    for (const [name, enabled] of Object.entries(powderSpecialToggles)) {
      if (!enabled) continue
      const elemIdx = WEAPON_NAME_TO_ELEM_IDX[name]
      if (elemIdx === undefined) continue
      const special = getPowderSpecialDataForSource(source)[elemIdx]
      if (!special) continue
      const boostEffect = special.weaponEffects.find(e => e.label === 'Damage Boost')
      if (!boostEffect) continue
      const weaponPowders = powders.weapon || []
      const elem = ELEM_ORDER_PS[elemIdx]
      const elemPowders = weaponPowders.filter(p => p.element === elem).map(p => p.tier).sort((a, b) => b - a)
      if (elemPowders.length < 2) continue
      const powerIdx = getPowderSpecialPowerIndex(elemPowders[0], elemPowders[1], source)
      if (powerIdx < 0) continue
      m[name] = (m[name] ?? 0) + boostEffect.values[powerIdx]
    }
    return m
  }, [atreeDamMult, emboldCryEnabled, vengefulSpiritEnabled, fortitudeEnabled, eldritchCallEnabled, powderSpecialToggles, powders.weapon, source])

  // Party defense buffs — WB keys: Potion (MAX for WarScream), Strength (additive for EmboldCry)
  const defMult = useMemo(() => {
    const m = { ...atreeDefMult }
    if (warScreamEnabled)  m['Potion']   = Math.max(m['Potion'] ?? 0, 20)
    if (emboldCryEnabled)  m['Strength'] = (m['Strength'] ?? 0) + 5
    return m
  }, [atreeDefMult, warScreamEnabled, emboldCryEnabled])

  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, effectiveSP, weaponType, defMult, sets, radianceEnabled, divineHonorEnabled, tomeIds, source),
    [equipment, powders, level, effectiveSP, weaponType, defMult, sets, radianceEnabled, divineHonorEnabled, tomeIds, source]
  )

  const mergedIdentifications = useMemo(() => {
    // Base: items + rawStatIdBonuses + Radiance (matches WynnBuilder's stat_agg pre-scaling input)
    const merged = { ...preScaleStats }
    for (const [key, val] of Object.entries(extraIdentifications)) {
      merged[key] = (merged[key] || 0) + val
    }
    // Armor powder special boosts: adds element-specific damage % (WB: {e}DamPct → our human-readable names)
    const ELEM_DAM_NAMES: Record<string, string> = {
      earth: 'earthDamage', thunder: 'thunderDamage', water: 'waterDamage', fire: 'fireDamage', air: 'airDamage',
    }
    for (const [elem, val] of Object.entries(armorPowderBoosts)) {
      if (!val) continue
      const idName = ELEM_DAM_NAMES[elem]
      if (idName) merged[idName] = (merged[idName] || 0) + val
    }
    return merged
  }, [preScaleStats, extraIdentifications, armorPowderBoosts])

  const healMult = useMemo(() => {
    const combined = { ...atreeHealMult }
    const healPct = mergedIdentifications['healingBonus'] || 0
    if (healPct) combined['item'] = (combined['item'] ?? 0) + healPct
    return combined
  }, [atreeHealMult, mergedIdentifications])

  const ingredientPowders = useMemo(
    () => getCraftedIngredientPowderPids(weapon),
    [weapon]
  )

  const meleeDamage: DamageResult | null = useMemo(() => {
    if (!weapon) return null
    return calculateMeleeDamage(weapon, effectiveSP, mergedIdentifications, powders.weapon, damMult, ingredientPowders, meleeSpell ?? undefined, source)
  }, [weapon, effectiveSP, mergedIdentifications, powders.weapon, damMult, ingredientPowders, meleeSpell, source])

  const spells = useMemo(
    () => (atreeSpells.length > 0 ? atreeSpells : (CLASS_SPELLS[classType] || [])),
    [atreeSpells, classType]
  )
  const spellDamages: (SpellDamageResult | null)[] = useMemo(() => {
    if (!weapon) return spells.map(() => null)
    return spells.map((spell) =>
      calculateSpellDamage(spell, weapon, effectiveSP, mergedIdentifications, powders.weapon, damMult, stats.health, healMult, ingredientPowders, source)
    )
  }, [weapon, effectiveSP, mergedIdentifications, powders.weapon, spells, damMult, stats.health, healMult, ingredientPowders, source])

  const spellCosts = useMemo(() => {
    return spells.map((spell) =>
      calculateSpellCost(spell.base_spell, classType, effectiveSP, mergedIdentifications, spell.manaCost || undefined)
    )
  }, [spells, classType, effectiveSP, mergedIdentifications])

  const meleeExpanded = expandedSpells.has('__melee__')

  return (
    <div className="flex flex-col gap-3">
      {!weapon ? (
        <GlassCard padding="sm">
          <div className="text-sm text-text-muted text-center py-6">
            Equip a weapon to see damage calculations
          </div>
        </GlassCard>
      ) : (
        <>
          {/* Melee — collapsed: Average DPS, Attack Speed, Per Hit */}
          <GlassCard padding="sm" hoverable>
            <div
              className="flex items-center justify-between cursor-pointer select-none"
              onClick={() => toggleExpand('__melee__')}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-text-primary">Melee</span>
                {meleeDamage && (
                  <span className="text-xs text-text-muted">
                    {getAttackSpeedDisplay(meleeDamage.attackSpeed)}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {meleeDamage && (
                  <span className="text-sm font-mono text-glow-purple">
                    {meleeDamage.averageDps.toFixed(2)} DPS
                  </span>
                )}
                <span className="text-text-muted">
                  <Chevron expanded={meleeExpanded} />
                </span>
              </div>
            </div>
            {meleeDamage && !meleeExpanded && (
              <div className="mt-1 flex items-center justify-between">
                <span className="text-xs text-text-muted">Per Hit</span>
                <span className="text-xs font-mono text-text-secondary">
                  {meleeDamage.averageDamage.toFixed(2)}
                </span>
              </div>
            )}
            {meleeDamage && meleeExpanded && (
              <ExpandedDamageDetail
                damages={pickElementDamages(meleeDamage)}
                totalMin={meleeDamage.totalMin}
                totalMax={meleeDamage.totalMax}
                critTotalMin={meleeDamage.critTotalMin}
                critTotalMax={meleeDamage.critTotalMax}
                averageDamage={meleeDamage.averageDamage}
              />
            )}
            {!meleeDamage && (
              <div className="text-sm text-text-muted text-center py-4">No damage data available</div>
            )}
          </GlassCard>

          {/* Spells — collapsed: single average number */}
          {spells.map((spell, i) => {
            const sd = spellDamages[i]
            const cost = spellCosts[i]
            const isExpanded = expandedSpells.has(spell.name)
            const isHeal = sd && sd.type === 'heal' && sd.healAmount > 0
            // Heal that comes alongside a damage spell (e.g. Aura's heal wave)
            const sideHeal = sd && !isHeal && sd.healAmount > 0 ? sd.healAmount : 0

            return (
              <GlassCard key={spell.name} padding="sm" hoverable>
                <div
                  className="flex items-center justify-between cursor-pointer select-none"
                  onClick={() => toggleExpand(spell.name)}
                >
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">{spell.name}</span>
                    {spell.base_spell > 0 && (
                      <span title="Mana cost" className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-water/10 text-water border border-water/25">
                        ✦ {cost.toFixed(2)}
                      </span>
                    )}
                    {sd && !isHeal && <ConversionChips conversions={sd.conversions} />}
                  </div>
                  <div className="flex items-center gap-3">
                    {isHeal ? (
                      <span className="text-sm font-mono text-green-400">
                        {Math.round(sd.healAmount).toLocaleString()} HP
                      </span>
                    ) : sd && sd.totalMax > 0 ? (
                      <>
                        <span className="text-sm font-mono text-red-400">
                          {sd.averageDamage.toFixed(2)}
                        </span>
                        {sideHeal > 0 && (
                          <span className="text-sm font-mono text-green-400">
                            +{Math.round(sideHeal).toLocaleString()} HP
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-xs text-text-dim">
                        {sd && sd.spellMultiplier === 0 ? 'Utility' : 'No damage'}
                      </span>
                    )}
                    <span className="text-text-muted">
                      <Chevron expanded={isExpanded} />
                    </span>
                  </div>
                </div>

                {isExpanded && sd && sd.totalMax > 0 && !isHeal && (
                  <>
                    <ExpandedDamageDetail
                      damages={pickElementDamages(sd)}
                      totalMin={sd.totalMin}
                      totalMax={sd.totalMax}
                      critTotalMin={sd.critTotalMin}
                      critTotalMax={sd.critTotalMax}
                      averageDamage={sd.averageDamage}
                      averageClass="text-red-400"
                      subPartName={sd.subPartName}
                      subPartAverage={sd.subPartAverage}
                    />
                    {sideHeal > 0 && (
                      <div className="mt-2 pt-2 border-t border-white/[0.08] flex items-center justify-between">
                        <span className="text-xs text-text-muted">Heal Amount</span>
                        <span className="text-xs font-mono text-green-400">
                          {Math.round(sideHeal).toLocaleString()} HP
                        </span>
                      </div>
                    )}
                  </>
                )}
                {isExpanded && isHeal && (
                  <div className="mt-2 pt-2 border-t border-white/[0.08]">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-text-muted">Heal Amount</span>
                      <span className="text-xs font-mono text-green-400">
                        {Math.round(sd.healAmount).toLocaleString()} HP
                      </span>
                    </div>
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
