import { useMemo } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import type { EquipmentSlot, PowderAssignment } from '../../store/buildStore'
import { mergeEquipmentStats, getStatDisplayName, applyRadianceBoost, getTomeSkillBonuses } from '../../calc/stats'
import { applyAtreeEffects } from '../../calc/atreeEffects'
import { useDataStore } from '../../store/dataStore'
import { GlassCard } from '../ui/GlassCard'
import type { Element } from '../../data/items'
import type { AbilityNode } from '../../data/atree'
import { getPowderSpecialPowerIndex, getPowderSpecialForElement } from '../../data/powders'
import { getAdjustedAttackSpeedMultiplier, calculatePowderSpecialDamage } from '../../calc/damage'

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
  powerIndex: number // 0-4: index into powder special effects arrays
  isWeapon: boolean
}

/**
 * Find active powder specials.
 * WynnBuilder: requires 2+ powders of same element, both tier 4+.
 * Power index = (tier1-1) + (tier2-1) - 6 (uses two highest tiers).
 */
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
      // Sort descending by tier, take top 2
      const sorted = ps.map(p => p.tier).sort((a, b) => b - a)
      const powerIdx = getPowderSpecialPowerIndex(sorted[0], sorted[1])
      if (powerIdx < 0) continue // Both must be T4+
      actives.push({
        element,
        slot,
        powerIndex: powerIdx,
        isWeapon: slot === 'weapon',
      })
    }
  }
  return actives
}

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
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const sets = useDataStore((s) => s.sets) || []
  const allTomes = useDataStore((s) => s.tomes)

  const classType = useBuildStore((s) => s.classType)
  const activeAbilityNodeIds = useBuildStore((s) => s.activeAbilityNodes)
  const atreeToggles = useBuildStore((s) => s.atreeToggles)
  const atreeSliders = useBuildStore((s) => s.atreeSliders)
  const radianceEnabled = useBuildStore((s) => s.radianceEnabled)
  const divineHonorEnabled = useBuildStore((s) => s.divineHonorEnabled)
  const atreeData = useDataStore((s) => s.atreeData)

  const weapon = equipment.weapon
  const weaponType = weapon?.type // 'spear', 'bow', 'wand', 'dagger', 'relik'

  // First pass: get item-based stats including skillBonuses (no skillPoints needed for this)
  const baseStats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, weaponType, undefined, sets),
    [equipment, powders, level, weaponType, sets]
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

  // Resolve active ability nodes and compute defMult/damMult/extraIDs from atree
  const atreeResults = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes = atreeData[classKey] || []
    const nodeById = new Map(nodes.map((n: AbilityNode) => [n.id, n]))
    const activeNodes = activeAbilityNodeIds.map(id => nodeById.get(id)).filter(Boolean) as AbilityNode[]
    const preScaleStats: Record<string, number> = { ...baseStats.identifications }
    applyRadianceBoost(preScaleStats, radianceEnabled, divineHonorEnabled)
    return applyAtreeEffects(classType, activeNodes, preScaleStats, atreeToggles, atreeSliders)
  }, [classType, activeAbilityNodeIds, atreeData, baseStats.identifications, atreeToggles, atreeSliders, radianceEnabled, divineHonorEnabled])

  // Full stats with EHP computed using effective skill points and atree defMult
  // Radiance/Divine Honor applied inside mergeEquipmentStats (affects HPR, defense calcs too)
  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, effectiveSP, weaponType, atreeResults.defMult, sets, radianceEnabled, divineHonorEnabled),
    [equipment, powders, level, effectiveSP, weaponType, atreeResults.defMult, sets, radianceEnabled, divineHonorEnabled]
  )

  // Merge atree extra identifications into equipment stats (needed for powder special damage)
  // Radiance already applied inside mergeEquipmentStats, so stats.identifications is boosted
  const mergedIdentifications = useMemo(() => {
    const merged = { ...stats.identifications }
    for (const [key, val] of Object.entries(atreeResults.extraIdentifications || {})) {
      merged[key] = (merged[key] || 0) + val
    }
    return merged
  }, [stats.identifications, atreeResults.extraIdentifications])

  const activeSpecials = useMemo(() => getActiveSpecials(powders), [powders])

  // Compute powder special instant damage for weapon specials (Quake, Chain Lightning, Courage)
  const weaponSpecialDamages = useMemo(() => {
    if (!weapon) return new Map<number, ReturnType<typeof calculatePowderSpecialDamage>>()
    const results = new Map<number, ReturnType<typeof calculatePowderSpecialDamage>>()
    for (let i = 0; i < activeSpecials.length; i++) {
      const s = activeSpecials[i]
      if (!s.isWeapon) continue
      const dmg = calculatePowderSpecialDamage(
        weapon, effectiveSP, mergedIdentifications, powders.weapon,
        s.element, s.powerIndex, atreeResults.damMult,
      )
      if (dmg) results.set(i, dmg)
    }
    return results
  }, [weapon, effectiveSP, mergedIdentifications, powders.weapon, activeSpecials, atreeResults.damMult])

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

  const setRadiance = useBuildStore((s) => s.setRadiance)
  const setDivineHonor = useBuildStore((s) => s.setDivineHonor)

  return (
    <div className="flex flex-col gap-3">
      {/* Radiance / Divine Honor toggles */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setRadiance(!radianceEnabled)}
          className="flex-1 text-[10px] px-2 py-1 rounded cursor-pointer transition-all text-center"
          style={{
            background: radianceEnabled ? 'rgba(255,200,80,0.15)' : 'rgba(255,255,255,0.03)',
            border: radianceEnabled ? '1px solid rgba(255,200,80,0.4)' : '1px solid rgba(255,255,255,0.08)',
            color: radianceEnabled ? '#FFCC55' : '#666',
          }}
        >
          Radiance +20%
        </button>
        <button
          type="button"
          onClick={() => setDivineHonor(!divineHonorEnabled)}
          className="flex-1 text-[10px] px-2 py-1 rounded cursor-pointer transition-all text-center"
          style={{
            background: divineHonorEnabled ? 'rgba(180,140,255,0.15)' : 'rgba(255,255,255,0.03)',
            border: divineHonorEnabled ? '1px solid rgba(180,140,255,0.4)' : '1px solid rgba(255,255,255,0.08)',
            color: divineHonorEnabled ? '#B88CFF' : '#666',
          }}
        >
          Divine Honor +10%
        </button>
      </div>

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
          <div className="flex items-center justify-between mt-1 pt-1 border-t border-white/5">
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
          <div className="flex flex-col gap-2">
            {activeSpecials.map((s, i) => {
              const specialData = getPowderSpecialForElement(s.element)
              if (!specialData) return null
              const color = ELEMENT_COLORS[s.element]
              const name = s.isWeapon ? specialData.weaponName : specialData.armorName
              const effects = s.isWeapon ? specialData.weaponEffects : specialData.armorEffects
              const pi = s.powerIndex
              return (
                <div key={i} className="flex items-start gap-2">
                  <span className="w-[3px] self-stretch rounded-full shrink-0 mt-0.5" style={{ backgroundColor: color }} />
                  <div className="min-w-0 flex-1">
                    <span className="text-xs font-medium" style={{ color }}>{name}</span>
                    {effects.map((eff) => (
                      <div key={eff.label} className="flex items-center justify-between">
                        <span className="text-[10px] text-text-dim">{eff.label}</span>
                        <span className="text-[10px] font-mono text-text-secondary">
                          {eff.values[pi]}{eff.suffix || ''}
                        </span>
                      </div>
                    ))}
                    {/* Instant damage for weapon specials (Quake, Chain Lightning, Courage) */}
                    {(() => {
                      const dmg = weaponSpecialDamages.get(i)
                      if (!dmg) return null
                      return (
                        <div className="mt-1 pt-1 border-t border-white/5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-text-dim">Average</span>
                            <span className="text-[10px] font-mono text-yellow-300">{dmg.average.toFixed(0)}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-text-dim">Non-Crit Avg</span>
                            <span className="text-[10px] font-mono text-text-secondary">{dmg.nonCritAverage.toFixed(0)}</span>
                          </div>
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-text-dim">Crit Average</span>
                            <span className="text-[10px] font-mono text-yellow-400">{dmg.critAverage.toFixed(0)}</span>
                          </div>
                        </div>
                      )
                    })()}
                    {!s.isWeapon && specialData.armorDescription && (
                      <span className="text-[10px] text-text-dim block">{specialData.armorDescription}</span>
                    )}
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
            {identifications.map(({ name, min, max, isRaw }) => {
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
                <div key={name}>
                  <div className="flex items-center justify-between py-0.5">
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
                    <div key={d.label} className="flex items-center justify-between py-0.5 pl-2">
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

