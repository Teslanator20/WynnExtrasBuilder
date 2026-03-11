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
 * Uses a permutation search over equip orders (matching WynnBuilder's algorithm):
 * items equipped earlier contribute their bonuses toward meeting later items'
 * requirements, so the order matters. We find the order that minimizes total
 * manual SP assigned.
 *
 * - Crafted items' skill bonuses do NOT count during equip ordering
 * - All items (crafted + non-crafted) still have their requirements checked
 */
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  _maxPoints: number,
  guildTomeSP: SkillPoints = zeroSP(),
): SkillPoints {
  const slots = Object.keys(equipment) as EquipmentSlot[]
  const items = slots.map(s => equipment[s]).filter(Boolean) as Item[]

  if (items.length === 0) return zeroSP()

  const n = items.length
  const guild = SKILLS.map(s => num(guildTomeSP[s]))

  // Precompute requirements and bonuses as flat arrays for speed
  const reqs: number[][] = items.map(item => SKILLS.map(s => num(item.skillReqs[s])))
  const bonuses: number[][] = items.map(item =>
    item.isCrafted ? [0, 0, 0, 0, 0] : SKILLS.map(s => num(item.skillBonuses[s])),
  )

  // Recursive permutation search with backtracking
  const bestAssigned = [100, 100, 100, 100, 100]
  let bestTotal = 501

  const assigned = [0, 0, 0, 0, 0]
  const accumulated = [0, 0, 0, 0, 0]
  const used = new Array<boolean>(n).fill(false)

  function recurse(totalAssigned: number, depth: number) {
    if (depth === n) {
      if (totalAssigned < bestTotal) {
        for (let s = 0; s < 5; s++) bestAssigned[s] = assigned[s]
        bestTotal = totalAssigned
      }
      return
    }
    if (totalAssigned >= bestTotal) return

    for (let i = 0; i < n; i++) {
      if (used[i]) continue

      // Compute additional SP needed to equip item i
      const deltas = [0, 0, 0, 0, 0]
      let newTotal = totalAssigned
      let valid = true

      for (let s = 0; s < 5; s++) {
        if (reqs[i][s] <= 0) continue
        const have = assigned[s] + accumulated[s] + guild[s]
        if (have < reqs[i][s]) {
          const diff = Math.ceil(reqs[i][s] - have)
          deltas[s] = diff
          newTotal += diff
          if (assigned[s] + diff > 100) { valid = false; break }
        }
      }

      if (!valid || newTotal >= bestTotal) continue

      // Apply changes
      for (let s = 0; s < 5; s++) {
        assigned[s] += deltas[s]
        accumulated[s] += bonuses[i][s]
      }
      used[i] = true

      recurse(newTotal, depth + 1)

      // Undo changes
      for (let s = 0; s < 5; s++) {
        assigned[s] -= deltas[s]
        accumulated[s] -= bonuses[i][s]
      }
      used[i] = false
    }
  }

  recurse(0, 0)

  // Convert to SkillPoints
  const result = zeroSP()
  SKILLS.forEach((s, i) => {
    result[s] = Math.max(0, Math.min(100, bestAssigned[i]))
  })

  return result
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

// Validate that all skill requirements are met using equip-order simulation.
// Items are equipped greedily; once an item is on, later items' negative bonuses
// don't retroactively un-equip it (matching WynnBuilder / in-game behavior).
export function validateSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  manualPoints: SkillPoints,
  guildTomeSP: SkillPoints = zeroSP(),
): { valid: boolean; unmet: { item: string; skill: string; required: number; current: number }[] } {
  const order = computeEquipOrder(equipment, manualPoints, guildTomeSP)
  const unmet: { item: string; skill: string; required: number; current: number }[] = []

  // Re-simulate the equip order and check each item at equip time
  const accumulated = zeroSP()
  const equipped = new Set<Item>()

  for (const { item } of order) {
    for (const skill of SKILLS) {
      const req = num(item.skillReqs[skill])
      if (req <= 0) continue
      const have = num(manualPoints[skill]) + accumulated[skill] + num(guildTomeSP[skill])
      if (have < req) {
        unmet.push({ item: item.name, skill, required: req, current: have })
      }
    }
    if (!item.isCrafted && !equipped.has(item)) {
      for (const skill of SKILLS) {
        accumulated[skill] += num(item.skillBonuses[skill])
      }
    }
    equipped.add(item)
  }

  return { valid: unmet.length === 0, unmet }
}
