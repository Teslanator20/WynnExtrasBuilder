import { useMemo } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import type { EquipmentSlot, PowderAssignment } from '../../store/buildStore'
import { mergeEquipmentStats, getTomeSkillBonuses, getTomeIdentifications, applyRadianceBoost } from '../../calc/stats'
import { applyAtreeEffects } from '../../calc/atreeEffects'
import { useDataStore } from '../../store/dataStore'
import type { DataSource } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import type { Element } from '../../data/items'
import type { AbilityNode } from '../../data/atree'
import { getPowderSpecialPowerIndex, getPowderSpecialForElement } from '../../data/powders'
import { calculatePowderSpecialDamage, getCraftedIngredientPowderPids } from '../../calc/damage'
import { ELEMENT_COLORS } from '../../theme/elements'

interface ActiveSpecial {
  element: Element
  slot: EquipmentSlot
  powerIndex: number
  isWeapon: boolean
}

function getActiveSpecials(powders: Record<EquipmentSlot, PowderAssignment[]>, source?: DataSource): ActiveSpecial[] {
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
      const sorted = ps.map(p => p.tier).sort((a, b) => b - a)
      const powerIdx = getPowderSpecialPowerIndex(sorted[0], sorted[1], source)
      if (powerIdx < 0) continue
      actives.push({ element, slot, powerIndex: powerIdx, isWeapon: slot === 'weapon' })
    }
  }
  return actives
}

export function PowderSpecialsDisplay() {
  const source = useDataSource()
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const classType = useBuildStore((s) => s.classType)
  const activeAbilityNodeIds = useBuildStore((s) => s.activeAbilityNodes)
  const atreeToggles = useBuildStore((s) => s.atreeToggles)
  const atreeSliders = useBuildStore((s) => s.atreeSliders)
  const radianceEnabled = useBuildStore((s) => s.radianceEnabled)
  const divineHonorEnabled = useBuildStore((s) => s.divineHonorEnabled)
  const sets = useDataStore((s) => s.sets)
  const allTomes = useDataStore((s) => s.tomes)
  const atreeData = useDataStore((s) => s.atreeData)

  const weapon = equipment.weapon
  const weaponType = weapon?.type

  const baseStats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, weaponType, undefined, sets, undefined, undefined, undefined, source),
    [equipment, powders, level, weaponType, sets, source]
  )

  const tomeBonusSP = useMemo(() => getTomeSkillBonuses(tomes, allTomes), [tomes, allTomes])
  const tomeIds = useMemo(() => getTomeIdentifications(tomes, allTomes), [tomes, allTomes])
  const effectiveSP = useMemo(() => ({
    strength: skillPoints.strength + baseStats.skillBonuses.strength + guildTomeSP.strength + tomeBonusSP.strength,
    dexterity: skillPoints.dexterity + baseStats.skillBonuses.dexterity + guildTomeSP.dexterity + tomeBonusSP.dexterity,
    intelligence: skillPoints.intelligence + baseStats.skillBonuses.intelligence + guildTomeSP.intelligence + tomeBonusSP.intelligence,
    defense: skillPoints.defense + baseStats.skillBonuses.defense + guildTomeSP.defense + tomeBonusSP.defense,
    agility: skillPoints.agility + baseStats.skillBonuses.agility + guildTomeSP.agility + tomeBonusSP.agility,
  }), [skillPoints, baseStats.skillBonuses, guildTomeSP, tomeBonusSP])

  const atreeResults = useMemo(() => {
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes = atreeData[classKey] || []
    const nodeById = new Map(nodes.map((n: AbilityNode) => [n.id, n]))
    const activeNodes = activeAbilityNodeIds.map(id => nodeById.get(id)).filter(Boolean) as AbilityNode[]
    const preScaleStats: Record<string, number> = { ...baseStats.identifications }
    // Tome IDs go before Radiance (matching SpellDisplay pipeline order)
    for (const [k, v] of Object.entries(tomeIds)) {
      preScaleStats[k] = (preScaleStats[k] ?? 0) + v
    }
    applyRadianceBoost(preScaleStats, radianceEnabled, divineHonorEnabled)
    return applyAtreeEffects(classType, activeNodes, preScaleStats, atreeToggles, atreeSliders)
  }, [classType, activeAbilityNodeIds, atreeData, baseStats.identifications, tomeIds, atreeToggles, atreeSliders, radianceEnabled, divineHonorEnabled])

  const mergedIdentifications = useMemo(() => {
    const stats = mergeEquipmentStats(equipment, powders, level, effectiveSP, weaponType, atreeResults.defMult, sets, radianceEnabled, divineHonorEnabled, tomeIds, source)
    const merged = { ...stats.identifications }
    for (const [key, val] of Object.entries(atreeResults.extraIdentifications || {})) {
      merged[key] = (merged[key] || 0) + val
    }
    return merged
  }, [equipment, powders, level, effectiveSP, weaponType, atreeResults, sets, radianceEnabled, divineHonorEnabled, tomeIds, source])

  const activeSpecials = useMemo(() => getActiveSpecials(powders, source), [powders, source])

  const weaponSpecialDamages = useMemo(() => {
    if (!weapon) return new Map<number, ReturnType<typeof calculatePowderSpecialDamage>>()
    const ingredPowders = getCraftedIngredientPowderPids(weapon)
    const results = new Map<number, ReturnType<typeof calculatePowderSpecialDamage>>()
    for (let i = 0; i < activeSpecials.length; i++) {
      const s = activeSpecials[i]
      if (!s.isWeapon) continue
      const dmg = calculatePowderSpecialDamage(
        weapon, effectiveSP, mergedIdentifications, powders.weapon,
        s.element, s.powerIndex, atreeResults.damMult, ingredPowders, source,
      )
      if (dmg) results.set(i, dmg)
    }
    return results
  }, [weapon, effectiveSP, mergedIdentifications, powders.weapon, activeSpecials, atreeResults.damMult, source])

  if (activeSpecials.length === 0) {
    return (
      <p className="text-sm text-text-muted text-center py-4">
        No active powder specials (need 2+ same-element T4+ powders in a slot)
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-white/[0.08]">
      <div className="text-xs text-text-muted uppercase tracking-wider">Powder Specials</div>
      {activeSpecials.map((s, i) => {
        const specialData = getPowderSpecialForElement(s.element, source)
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
              {(() => {
                const dmg = weaponSpecialDamages.get(i)
                if (!dmg) return null
                return (
                  <div className="mt-1 pt-1 border-t border-white/[0.08]">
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
  )
}
