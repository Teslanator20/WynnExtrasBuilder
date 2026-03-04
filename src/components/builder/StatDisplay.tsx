import { useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { mergeEquipmentStats, getStatDisplayName, applyRadianceBoost, getTomeSkillBonuses, getTomeIdentifications } from '../../calc/stats'
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '../../calc/atreeEffects'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import { GlassCard } from '../ui/GlassCard'
import { ELEMENT_COLORS } from '../../theme/elements'
import type { Element } from '../../data/items'
import type { AbilityNode, AbilityNodeEffect } from '../../data/atree'
import { getAdjustedAttackSpeedMultiplier } from '../../calc/damage'

interface DefenseStat {
  element: Element
  label: string
  color: string
  key: 'earthDefense' | 'thunderDefense' | 'waterDefense' | 'fireDefense' | 'airDefense'
}

const DEFENSE_STATS: DefenseStat[] = [
  { element: 'earth', label: 'Earth', color: ELEMENT_COLORS.earth, key: 'earthDefense' },
  { element: 'thunder', label: 'Thunder', color: ELEMENT_COLORS.thunder, key: 'thunderDefense' },
  { element: 'water', label: 'Water', color: ELEMENT_COLORS.water, key: 'waterDefense' },
  { element: 'fire', label: 'Fire', color: ELEMENT_COLORS.fire, key: 'fireDefense' },
  { element: 'air', label: 'Air', color: ELEMENT_COLORS.air, key: 'airDefense' },
]

// Stats where negative values are beneficial (e.g. spell cost reduction)
const NEGATIVE_IS_GOOD_STATS = new Set([
  'spellCostPct1', 'spellCostPct2', 'spellCostPct3', 'spellCostPct4',
  'spellCostRaw1', 'spellCostRaw2', 'spellCostRaw3', 'spellCostRaw4',
])

// WynnBuilder canonical stat order (matches in-game tooltip ordering)
const WB_STAT_ORDER: string[] = [
  // Health
  'healthBonus',
  // Damage
  'spellDamage', 'rawSpellDamage',
  'mainAttackDamage', 'rawMainAttackDamage',
  'damageBonus', 'rawDamage',
  // Elemental damage
  'earthDamage', 'thunderDamage', 'waterDamage', 'fireDamage', 'airDamage',
  // Rainbow damage
  'rainbowSpellDamage', 'rainbowRawSpellDamage',
  'rainbowMainAttackDamage', 'rainbowRawMainAttackDamage',
  'rainbowDamage', 'rainbowRawDamage',
  // Elemental defence bonus (%)
  'earthDefence', 'thunderDefence', 'waterDefence', 'fireDefence', 'airDefence',
  // Sustain
  'manaRegen', 'manaSteal', 'lifeSteal',
  'healthRegen', 'rawHealthRegen', 'healingBonus',
  // Spell costs
  'spellCostPct1', 'spellCostRaw1',
  'spellCostPct2', 'spellCostRaw2',
  'spellCostPct3', 'spellCostRaw3',
  'spellCostPct4', 'spellCostRaw4',
  // Movement
  'walkSpeed', 'sprint', 'sprintRegen', 'jumpHeight',
  // Combat misc
  'exploding', 'poison', 'thorns', 'reflection',
  'criticalDamageBonus', 'knockback', 'weakenEnemy', 'slowEnemy',
  // Economy / utility
  'xpBonus', 'lootBonus', 'lootQuality', 'soulPointRegen', 'emeraldStealing',
]
const WB_STAT_ORDER_MAP = new Map(WB_STAT_ORDER.map((name, i) => [name, i]))


export function StatDisplay() {
  const source = useDataSource()
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const sets = useDataStore((s) => s.sets)
  const allTomes = useDataStore((s) => s.tomes)

  const classType = useBuildStore((s) => s.classType)
  const activeAbilityNodeIds = useBuildStore((s) => s.activeAbilityNodes)
  const atreeToggles = useBuildStore((s) => s.atreeToggles)
  const atreeSliders = useBuildStore((s) => s.atreeSliders)
  const radianceEnabled = useBuildStore((s) => s.radianceEnabled)
  const divineHonorEnabled = useBuildStore((s) => s.divineHonorEnabled)
  const warScreamEnabled = useBuildStore((s) => s.warScreamEnabled)
  const emboldCryEnabled = useBuildStore((s) => s.emboldCryEnabled)
  const atreeData = useDataStore((s) => s.atreeData)
  const aspectNames = useBuildStore((s) => s.aspects)
  const aspectTiers = useBuildStore((s) => s.aspectTiers)
  const allAspects = useDataStore((s) => s.aspectsByClass)

  const weapon = equipment.weapon
  const weaponType = weapon?.type // 'spear', 'bow', 'wand', 'dagger', 'relik'

  // First pass: get item-based stats including skillBonuses (no skillPoints needed for this)
  const baseStats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, weaponType, undefined, sets, undefined, undefined, undefined, source),
    [equipment, powders, level, weaponType, sets, source]
  )

  // Compute effective skill points (manual + item bonuses + all tome bonuses)
  const tomeBonusSP = useMemo(() => getTomeSkillBonuses(tomes, allTomes), [tomes, allTomes])
  const totalTomeSP = useMemo(() => ({
    strength: guildTomeSP.strength + tomeBonusSP.strength,
    dexterity: guildTomeSP.dexterity + tomeBonusSP.dexterity,
    intelligence: guildTomeSP.intelligence + tomeBonusSP.intelligence,
    defense: guildTomeSP.defense + tomeBonusSP.defense,
    agility: guildTomeSP.agility + tomeBonusSP.agility,
  }), [guildTomeSP, tomeBonusSP])
  const effectiveSP = useMemo(() => ({
    strength: skillPoints.strength + baseStats.skillBonuses.strength + totalTomeSP.strength,
    dexterity: skillPoints.dexterity + baseStats.skillBonuses.dexterity + totalTomeSP.dexterity,
    intelligence: skillPoints.intelligence + baseStats.skillBonuses.intelligence + totalTomeSP.intelligence,
    defense: skillPoints.defense + baseStats.skillBonuses.defense + totalTomeSP.defense,
    agility: skillPoints.agility + baseStats.skillBonuses.agility + totalTomeSP.agility,
  }), [skillPoints, baseStats.skillBonuses, totalTomeSP])

  // Tome identification stats for EHP/health (earthDefence, healthBonus, etc.)
  const tomeIds = useMemo(() => getTomeIdentifications(tomes, allTomes), [tomes, allTomes])

  // Defense multiplier from party buffs (reduces ehpDivisor = higher EHP)
  const buffDefMult = useMemo(() => {
    const m: Record<string, number> = {}
    // WB keys: Potion (MAX for WarScream), Strength (additive for EmboldCry)
    if (warScreamEnabled) m['Potion'] = 20
    if (emboldCryEnabled) m['Strength'] = 5
    return m
  }, [warScreamEnabled, emboldCryEnabled])

  // Resolve active ability nodes
  const activeNodes = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes = atreeData[classKey] || []
    const nodeById = new Map(nodes.map((n: AbilityNode) => [n.id, n]))
    return activeAbilityNodeIds.map(id => nodeById.get(id)).filter(Boolean) as AbilityNode[]
  }, [activeAbilityNodeIds, atreeData, classType])

  // Build aspect ability nodes (same pattern as SpellDisplay)
  const aspectNodes = useMemo(() => {
    const classAspects = allAspects.get(classType.toLowerCase()) || []
    const aspectByName = new Map(classAspects.map(a => [a.name, a]))
    const nodes: AbilityNode[] = []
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
          display_name: aspect.name, desc: tier.description,
          parents: [], dependencies: [], blockers: [],
          cost: 0, display: { row: 0, col: 0, icon: '' },
          properties: ab.properties as Record<string, unknown>,
          effects: ab.effects as AbilityNodeEffect[],
          base_abil: ab.base_abil,
        })
      })
    })
    return nodes
  }, [aspectNames, aspectTiers, allAspects, classType])

  const allNodes = useMemo(() => [...activeNodes, ...aspectNodes], [activeNodes, aspectNodes])

  // Non-toggle raw_stat id bonuses go BEFORE Radiance
  const rawStatIdBonuses = useMemo(
    () => computeNonToggleRawStatIdBonuses(allNodes),
    [allNodes]
  )

  // Resolve preScaleStats: item IDs + tome IDs + atree/aspect raw bonuses, then Radiance
  const preScaleStats = useMemo(() => {
    const stats: Record<string, number> = { ...baseStats.identifications }
    for (const [k, v] of Object.entries(tomeIds)) {
      stats[k] = (stats[k] ?? 0) + v
    }
    for (const [k, v] of Object.entries(rawStatIdBonuses)) {
      stats[k] = (stats[k] ?? 0) + v
    }
    applyRadianceBoost(stats, radianceEnabled, divineHonorEnabled)
    return stats
  }, [baseStats.identifications, tomeIds, rawStatIdBonuses, radianceEnabled, divineHonorEnabled])

  // Apply atree effects (now includes aspects via allNodes)
  const atreeResults = useMemo(
    () => applyAtreeEffects(classType, allNodes, preScaleStats, atreeToggles, atreeSliders),
    [classType, allNodes, preScaleStats, atreeToggles, atreeSliders]
  )

  // Combined defMult from atree + party buffs
  const combinedDefMult = useMemo(() => ({ ...atreeResults.defMult, ...buffDefMult }), [atreeResults.defMult, buffDefMult])

  // Merge tomeIds with toggle-based atree/aspect extraIdentifications
  const combinedExtraIds = useMemo(() => {
    const combined = { ...tomeIds }
    for (const [k, v] of Object.entries(atreeResults.extraIdentifications ?? {})) {
      combined[k] = (combined[k] || 0) + v
    }
    return combined
  }, [tomeIds, atreeResults.extraIdentifications])

  // Full stats with EHP computed using effective skill points and combined defMult
  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, effectiveSP, weaponType, combinedDefMult, sets, radianceEnabled, divineHonorEnabled, combinedExtraIds, source),
    [equipment, powders, level, effectiveSP, weaponType, combinedDefMult, sets, radianceEnabled, divineHonorEnabled, combinedExtraIds, source]
  )

  const minEhp = useMemo(() => {
    const ehps = [stats.ehpEarth, stats.ehpThunder, stats.ehpWater, stats.ehpFire, stats.ehpAir]
    return Math.min(...ehps)
  }, [stats])

  // Build sorted identification list with min/max from equipped items.
  // Also tracks `raw` flag directly from item data (not from isPercentageStat).
  const identifications = useMemo(() => {
    const idMins: Record<string, number> = {}
    const idMaxes: Record<string, number> = {}
    const idRaw: Record<string, boolean> = {}

    const slots = Object.keys(equipment) as (keyof typeof equipment)[]
    for (const slot of slots) {
      const item = equipment[slot]
      if (!item) continue
      for (const id of item.identifications) {
        idMins[id.name] = (idMins[id.name] || 0) + id.min
        idMaxes[id.name] = (idMaxes[id.name] || 0) + id.max
        idRaw[id.name] = id.raw === true  // consistent across items for the same stat
      }
    }

    return Object.keys(idMaxes)
      .filter(name => idMaxes[name] !== 0 || idMins[name] !== 0)
      .map(name => ({
        name,
        min: idMins[name] || 0,
        max: idMaxes[name] || 0,
        isRaw: idRaw[name] ?? false,
      }))
      .sort((a, b) => {
        const ai = WB_STAT_ORDER_MAP.get(a.name) ?? 9999
        const bi = WB_STAT_ORDER_MAP.get(b.name) ?? 9999
        if (ai !== bi) return ai - bi
        // Unknown stats: sort by abs value descending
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
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-text-muted">EHP</div>
              <div className="text-sm font-bold text-blue-400">{stats.ehp.toLocaleString()}</div>
            </div>
            <div className="text-right">
              <div className="text-xs text-text-muted">min EHP</div>
              <div className="text-sm font-bold text-blue-400">{minEhp.toLocaleString()}</div>
            </div>
          </div>
        </div>
        {(stats.hpr !== 0) && (
          <div className="flex items-center justify-between mt-1 pt-1 border-t border-white/[0.08]">
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">HPR</span>
              <span className="text-xs font-mono" style={{ color: stats.hpr > 0 ? '#55FF55' : '#FF5555' }}>
                {stats.hpr > 0 ? '+' : ''}{stats.hpr}/s
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-text-muted">EHPR</span>
              <span className="text-xs font-mono" style={{ color: stats.ehpr > 0 ? '#55FF55' : '#FF5555' }}>
                {stats.ehpr > 0 ? '+' : ''}{stats.ehpr}/s
              </span>
            </div>
          </div>
        )}
      </GlassCard>

      {/* Defense + EHP */}
      <GlassCard padding="sm">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">Defense / EHP</div>
        <div className="bg-white/[0.02] rounded-lg p-2">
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
        </div>
      </GlassCard>

      {/* Identifications */}
      <GlassCard padding="sm">
        <div className="text-xs text-text-muted uppercase tracking-wider mb-2">
          Identifications
        </div>
        {identifications.length === 0 ? (
          <div className="text-sm text-text-muted text-center py-6">Equip items to see identifications</div>
        ) : (
          <div className="max-h-[300px] overflow-y-auto pr-1">
            {identifications.map(({ name, min, max, isRaw }, index) => {
              const displayName = getStatDisplayName(name)
              const invertColor = NEGATIVE_IS_GOOD_STATS.has(name)
              const isGood = invertColor ? max < 0 : max > 0
              const suffix = isRaw ? '' : '%'
              const hasRange = min !== max

              // Compute derived stats for life steal and mana steal
              const derivedLines: { label: string; value: string }[] = []
              if (name === 'lifeSteal' && max !== 0 && weapon) {
                const atkTier = stats.identifications?.rawAttackSpeed ?? 0
                const speedMult = getAdjustedAttackSpeedMultiplier(weapon.attackSpeed || 'normal', atkTier)
                // Effective LS = EHP/HP * ls (WynnBuilder: defenseStats[1][0]/defenseStats[0] * ls)
                const effectiveLS = stats.health > 0 ? Math.round(stats.ehp / stats.health * max) : 0
                derivedLines.push({ label: '\u279C Effective LS', value: `${effectiveLS}/3s` })
                // Life per hit = ls / 3 / baseDamageMultiplier[adjAtkSpd]
                const lifePerHit = Math.round(max / 3.0 / speedMult)
                derivedLines.push({ label: '\u279C Life per hit', value: `${lifePerHit}` })
              }
              if (name === 'manaSteal' && max !== 0 && weapon) {
                const atkTier = stats.identifications?.rawAttackSpeed ?? 0
                const speedMult = getAdjustedAttackSpeedMultiplier(weapon.attackSpeed || 'normal', atkTier)
                // Mana per hit = ms / 3 / baseDamageMultiplier[adjAtkSpd]
                const manaPerHit = Math.round(max / 3.0 / speedMult * 10) / 10
                derivedLines.push({ label: '\u279C Mana per hit', value: `${manaPerHit}` })
              }

              return (
                <div key={name} className={index % 2 === 0 ? 'bg-white/[0.02] rounded-sm' : ''}>
                  <div className="flex items-center justify-between py-1 px-1.5">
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
                        style={{ color: isGood ? '#55FF55' : '#FF5555' }}
                      >
                        {max > 0 ? '+' : ''}{max}{suffix}
                      </span>
                    </div>
                  </div>
                  {derivedLines.map((d) => (
                    <div key={d.label} className="flex items-center justify-between py-1 px-1.5 pl-3">
                      <span className="text-[10px] text-text-dim truncate mr-2">{d.label}</span>
                      <span
                        className="text-[10px] font-mono font-semibold"
                        style={{ color: isGood ? '#55FF55' : '#FF5555' }}
                      >
                        {d.value}
                      </span>
                    </div>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </GlassCard>
    </div>
  )
}
