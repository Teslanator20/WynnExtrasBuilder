// Skill point optimization

import type { Item, SkillPoints } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'

const SKILLS: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

function zeroSP(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}

/** Safely coerce a value to a number, returning 0 for non-finite results */
function num(v: unknown): number {
  if (typeof v === 'number' && isFinite(v)) return v
  if (typeof v === 'string') { const n = Number(v); return isFinite(n) ? n : 0 }
  return 0
}

/**
 * Compute the minimum manual skill points needed to satisfy all item requirements.
 *
 * Matches WynnBuilder behavior:
 * - Crafted items' skill bonuses do NOT count during equip ordering
 *   (only non-crafted bonuses help meet requirements)
 * - All items (crafted + non-crafted) still have their requirements checked
 * - Self-boost: a non-crafted item's own bonus doesn't count toward its own req
 */
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  _maxPoints: number,
  guildTomeSP: SkillPoints = zeroSP(),
): SkillPoints {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const items = slots.map(s => equipment[s]).filter(Boolean) as Item[]

  if (items.length === 0) return zeroSP()

  // WB only counts non-crafted item bonuses during equip ordering.
  // Crafted bonuses are applied after everything is equipped.
  const nonCraftedBonuses = zeroSP()
  for (const item of items) {
    if (item.isCrafted) continue
    for (const skill of SKILLS) {
      nonCraftedBonuses[skill] += num(item.skillBonuses[skill])
    }
  }

  // Step 1: For each item, compute manual SP needed per skill
  // using only non-crafted bonuses (excluding self-boost for non-crafted items)
  const manualSP = zeroSP()

  for (const item of items) {
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue

      // Self-boost exclusion: only for non-crafted items (WB behavior)
      const ownBonus = item.isCrafted ? 0 : num(item.skillBonuses[skill])
      const otherBonuses = nonCraftedBonuses[skill] - ownBonus

      const gap = req - otherBonuses - num(guildTomeSP[skill])
      if (gap > manualSP[skill]) {
        manualSP[skill] = gap
      }
    }
  }

  // Step 2: Clamp each skill to [0, 100]
  for (const skill of SKILLS) {
    manualSP[skill] = Math.max(0, Math.min(100, Math.ceil(manualSP[skill])))
  }

  // Step 2.5: Safety — never assign points to skills with no requirement
  for (const skill of SKILLS) {
    if (manualSP[skill] > 0) {
      const hasReq = items.some(item => num(item.skillReqs[skill]) > 0)
      if (!hasReq) manualSP[skill] = 0
    }
  }

  // Step 3: Verify — ensure all requirements are actually met, fix any shortfalls
  for (const item of items) {
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue
      const ownBonus = item.isCrafted ? 0 : num(item.skillBonuses[skill])
      const effective = manualSP[skill] + nonCraftedBonuses[skill] - ownBonus + num(guildTomeSP[skill])
      if (effective < req) {
        manualSP[skill] += Math.ceil(req - effective)
        manualSP[skill] = Math.min(100, manualSP[skill])
      }
    }
  }

  // Step 3.5: Re-verify using ALL bonuses (including crafted) since that's what
  // the display shows as effective SP. Crafted items' negative bonuses can lower
  // effective SP below requirements even though the equip-order check passed.
  const allBonuses = zeroSP()
  for (const item of items) {
    for (const skill of SKILLS) {
      allBonuses[skill] += num(item.skillBonuses[skill])
    }
  }
  for (const item of items) {
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue
      const ownBonus = item.isCrafted ? 0 : num(item.skillBonuses[skill])
      const effective = manualSP[skill] + allBonuses[skill] - ownBonus + num(guildTomeSP[skill])
      if (effective < req) {
        manualSP[skill] += Math.ceil(req - effective)
        manualSP[skill] = Math.min(100, manualSP[skill])
      }
    }
  }

  // Step 4: Equip-order validation — simulate greedy equip order using only
  // non-crafted bonuses. If there's a circular dependency, bump SP to break it.
  for (let iter = 0; iter < 20; iter++) {
    const equippedBonuses = zeroSP()
    const remaining = [...items]
    let deadlocked = false

    while (remaining.length > 0) {
      const canEquip = remaining.filter(item => {
        for (const skill of SKILLS) {
          const req = num(item.skillReqs[skill])
          if (req <= 0) continue
          if (manualSP[skill] + equippedBonuses[skill] + num(guildTomeSP[skill]) < req) return false
        }
        return true
      })

      if (canEquip.length === 0) {
        deadlocked = true
        // Find the cheapest item to unblock
        let bestItem: Item | null = null
        let bestExtraCost = Infinity
        for (const item of remaining) {
          let extraCost = 0
          for (const skill of SKILLS) {
            const req = num(item.skillReqs[skill])
            if (req <= 0) continue
            const have = manualSP[skill] + equippedBonuses[skill] + num(guildTomeSP[skill])
            if (have < req) extraCost += Math.ceil(req - have)
          }
          if (extraCost < bestExtraCost) {
            bestExtraCost = extraCost
            bestItem = item
          }
        }
        if (bestItem) {
          for (const skill of SKILLS) {
            const req = num(bestItem.skillReqs[skill])
            if (req <= 0) continue
            const have = manualSP[skill] + equippedBonuses[skill] + num(guildTomeSP[skill])
            if (have < req) {
              manualSP[skill] += Math.ceil(req - have)
              manualSP[skill] = Math.min(100, manualSP[skill])
            }
          }
        }
        break
      }

      // Pick item with most non-crafted bonuses (crafted bonuses don't help equip chain)
      canEquip.sort((a, b) => {
        const at = a.isCrafted ? 0 : SKILLS.reduce((s, sk) => s + num(a.skillBonuses[sk]), 0)
        const bt = b.isCrafted ? 0 : SKILLS.reduce((s, sk) => s + num(b.skillBonuses[sk]), 0)
        return bt - at
      })
      const chosen = canEquip[0]
      // Only add non-crafted bonuses to the equip pool
      if (!chosen.isCrafted) {
        for (const skill of SKILLS) {
          equippedBonuses[skill] += num(chosen.skillBonuses[skill])
        }
      }
      remaining.splice(remaining.indexOf(chosen), 1)
    }

    if (!deadlocked) break
  }

  return manualSP
}

/**
 * Compute a suggested equip order for the given equipment and manual skill points.
 * Uses a greedy algorithm: at each step, equip an item whose requirements are met
 * by the current manual SP + bonuses from already-equipped non-crafted items + guild tome.
 * Crafted items' bonuses don't help during equip ordering (WB behavior).
 */
export function computeEquipOrder(
  equipment: Record<EquipmentSlot, Item | null>,
  manualPoints: SkillPoints,
  guildTomeSP: SkillPoints = zeroSP(),
): { slot: EquipmentSlot; item: Item }[] {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const remaining = slots
    .filter(s => equipment[s] !== null)
    .map(s => ({ slot: s, item: equipment[s]! }))

  if (remaining.length === 0) return []

  const order: { slot: EquipmentSlot; item: Item }[] = []
  const equippedBonuses = zeroSP()

  while (remaining.length > 0) {
    const canEquip = remaining.filter(({ item }) => {
      for (const skill of SKILLS) {
        const req = num(item.skillReqs[skill])
        if (req <= 0) continue
        if (num(manualPoints[skill]) + equippedBonuses[skill] + num(guildTomeSP[skill]) < req) return false
      }
      return true
    })

    if (canEquip.length === 0) {
      order.push(...remaining)
      break
    }

    // Prefer non-crafted items with most bonuses (they help equip future items)
    canEquip.sort((a, b) => {
      const at = a.item.isCrafted ? 0 : SKILLS.reduce((s, sk) => s + num(a.item.skillBonuses[sk]), 0)
      const bt = b.item.isCrafted ? 0 : SKILLS.reduce((s, sk) => s + num(b.item.skillBonuses[sk]), 0)
      return bt - at
    })

    const chosen = canEquip[0]
    order.push(chosen)
    // Only non-crafted bonuses count during equip chain
    if (!chosen.item.isCrafted) {
      for (const skill of SKILLS) {
        equippedBonuses[skill] += num(chosen.item.skillBonuses[skill])
      }
    }
    remaining.splice(remaining.indexOf(chosen), 1)
  }

  return order
}

// Validate that all skill requirements are met
export function validateSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  manualPoints: SkillPoints,
  guildTomeSP: SkillPoints = zeroSP(),
): { valid: boolean; unmet: { item: string; skill: string; required: number; current: number }[] } {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const unmet: { item: string; skill: string; required: number; current: number }[] = []

  // Only non-crafted bonuses count for equip requirement validation
  const nonCraftedBonuses = zeroSP()
  for (const slot of slots) {
    const item = equipment[slot]
    if (!item || item.isCrafted) continue
    for (const skill of SKILLS) {
      nonCraftedBonuses[skill] += num(item.skillBonuses[skill])
    }
  }

  const effective: SkillPoints = {
    strength: num(manualPoints.strength) + nonCraftedBonuses.strength + num(guildTomeSP.strength),
    dexterity: num(manualPoints.dexterity) + nonCraftedBonuses.dexterity + num(guildTomeSP.dexterity),
    intelligence: num(manualPoints.intelligence) + nonCraftedBonuses.intelligence + num(guildTomeSP.intelligence),
    defense: num(manualPoints.defense) + nonCraftedBonuses.defense + num(guildTomeSP.defense),
    agility: num(manualPoints.agility) + nonCraftedBonuses.agility + num(guildTomeSP.agility),
  }

  for (const slot of slots) {
    const item = equipment[slot]
    if (!item) continue
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue
      // Self-boost exclusion only for non-crafted items
      const ownBonus = item.isCrafted ? 0 : num(item.skillBonuses[skill])
      const effectiveWithoutSelf = effective[skill] - ownBonus
      if (effectiveWithoutSelf < req) {
        unmet.push({
          item: item.name,
          skill,
          required: req,
          current: effectiveWithoutSelf,
        })
      }
    }
  }

  return { valid: unmet.length === 0, unmet }
}
