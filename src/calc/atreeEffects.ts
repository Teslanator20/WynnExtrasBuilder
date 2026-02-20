// Ability tree effects on damage calculations
// Applies active ability nodes to modify spell definitions and identifications

import type { AbilityNode } from '../data/atree'
import type { SpellDefinition } from './damage'
import { CLASS_SPELLS } from './damage'

// Map atree raw_stat bonus names to our identification names
const RAW_STAT_TO_ID: Record<string, string> = {
  damRaw: 'rawDamage',
  damPct: 'damageBonus',
  mdRaw: 'rawMainAttackDamage',
  mdPct: 'mainAttackDamage',
  sdRaw: 'rawSpellDamage',
  sdPct: 'spellDamage',
}

// Element index (1-5) to identification name for melee elemental boosts
const ELEM_IDX_TO_ID: Record<number, string> = {
  1: 'earthDamage',
  2: 'thunderDamage',
  3: 'waterDamage',
  4: 'fireDamage',
  5: 'airDamage',
}

type PartMap = Map<string, [number, number, number, number, number, number]>

/**
 * Apply active ability tree node effects to produce modified spell definitions
 * and bonus identifications for use in damage calculations.
 */
export function applyAtreeEffects(
  classType: string,
  activeNodes: AbilityNode[],
): {
  spells: SpellDefinition[]
  extraIdentifications: Record<string, number>
} {
  const baseSpells = CLASS_SPELLS[classType] || []

  // Build mutable parts map: base_spell -> partName -> multipliers[6]
  const spellParts = new Map<number, PartMap>()
  const spellMeta = new Map<number, { name: string; display: string; manaCost: number }>()

  for (const spell of baseSpells) {
    const parts: PartMap = new Map()
    for (const part of spell.parts) {
      parts.set(part.name, [...part.multipliers] as [number, number, number, number, number, number])
    }
    spellParts.set(spell.base_spell, parts)
    spellMeta.set(spell.base_spell, {
      name: spell.name,
      display: spell.display,
      manaCost: spell.manaCost,
    })
  }

  const extraIdentifications: Record<string, number> = {}

  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type === 'replace_spell') {
        const bs = effect.base_spell as number
        if (bs < 1 || bs > 4) continue // only handle main 4 spells
        const newParts: PartMap = new Map()
        const effectParts = (effect.parts as Array<{
          name: string; type: string; multipliers?: number[]
        }>) || []
        for (const p of effectParts) {
          if (p.type === 'damage' && p.multipliers) {
            const mults = p.multipliers.slice(0, 6)
            while (mults.length < 6) mults.push(0)
            newParts.set(p.name, mults as [number, number, number, number, number, number])
          }
        }
        spellParts.set(bs, newParts)
        // Preserve metadata but use atree spell name/display if provided
        const existing = spellMeta.get(bs)
        spellMeta.set(bs, {
          name: (effect.name as string) || existing?.name || '',
          display: (effect.display as string) || existing?.display || 'Total Damage',
          manaCost: existing?.manaCost || 0,
        })
      } else if (effect.type === 'add_spell_prop') {
        const bs = effect.base_spell as number
        const targetPart = effect.target_part as string | undefined
        const multipliers = effect.multipliers as number[] | undefined
        const costDelta = effect.cost as number | undefined
        const isHidden = effect.hide as boolean | undefined

        // Cost adjustments (treat as spellCostPct mod)
        if (costDelta !== undefined && costDelta !== 0 && bs >= 1 && bs <= 4) {
          const key = `spellCostPct${bs}`
          extraIdentifications[key] = (extraIdentifications[key] || 0) + costDelta
        }

        // Multiplier additions
        if (!isHidden && targetPart && multipliers && multipliers.some(m => m !== 0)) {
          if (bs === 0) {
            // Melee: map neutral/element adjustments to identification bonuses
            const neutralAdj = multipliers[0] || 0
            if (neutralAdj !== 0) {
              extraIdentifications['mainAttackDamage'] =
                (extraIdentifications['mainAttackDamage'] || 0) + neutralAdj
            }
            for (let i = 1; i < 6; i++) {
              const elemAdj = multipliers[i] || 0
              if (elemAdj !== 0) {
                const idName = ELEM_IDX_TO_ID[i]
                extraIdentifications[idName] = (extraIdentifications[idName] || 0) + elemAdj
              }
            }
          } else if (bs >= 1 && bs <= 4) {
            const parts = spellParts.get(bs)
            if (parts) {
              const mults6 = multipliers.slice(0, 6)
              while (mults6.length < 6) mults6.push(0)
              if (parts.has(targetPart)) {
                const existing = parts.get(targetPart)!
                for (let i = 0; i < 6; i++) existing[i] += mults6[i]
              } else {
                parts.set(targetPart, mults6 as [number, number, number, number, number, number])
              }
            }
          }
        }
      } else if (effect.type === 'raw_stat') {
        const bonuses = (effect.bonuses as Array<{ type: string; name: string; value: number }>) || []
        for (const bonus of bonuses) {
          if (bonus.type === 'stat') {
            const mappedId = RAW_STAT_TO_ID[bonus.name]
            if (mappedId) {
              extraIdentifications[mappedId] = (extraIdentifications[mappedId] || 0) + bonus.value
            }
          }
        }
      }
    }
  }

  // Convert back to SpellDefinition[] with summed multipliers
  const spells: SpellDefinition[] = baseSpells.map(baseSpell => {
    const parts = spellParts.get(baseSpell.base_spell)
    const meta = spellMeta.get(baseSpell.base_spell)
    if (!parts || !meta) return baseSpell

    const totalMultipliers: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]
    for (const mults of parts.values()) {
      for (let i = 0; i < 6; i++) totalMultipliers[i] += mults[i]
    }

    return {
      name: meta.name || baseSpell.name,
      base_spell: baseSpell.base_spell,
      manaCost: meta.manaCost,
      display: meta.display || baseSpell.display,
      parts: [{ name: 'Total', multipliers: totalMultipliers }],
    }
  })

  return { spells, extraIdentifications }
}
