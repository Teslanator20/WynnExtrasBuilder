// Skill point optimization

import type { Item, SkillPoints } from '../data/items'
import type { EquipmentSlot } from '../store/buildStore'

const SKILLS: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']
export const MANUAL_SP_CAP = 100
export const MAX_SUPPORTED_MANUAL_SP = 150

export interface EquipOrderStep {
  slot: EquipmentSlot
  item: Item
}

export interface SkillPointSolveResult {
  assigned: SkillPoints
  boundedAssigned: SkillPoints
  totalAssigned: number
  totalBoundedAssigned: number
  overCapBySkill: SkillPoints
  overSupportedCapBySkill: SkillPoints
  overBudgetBy: number
  withinManualCap: boolean
  withinSupportedCap: boolean
  withinBudget: boolean
  equipOrder: EquipOrderStep[]
}

interface SolvableItem {
  slot: EquipmentSlot
  item: Item
  reqs: number[]
  bonuses: number[]
}

interface Candidate {
  assigned: number[]
  totalAssigned: number
  withinManualCap: boolean
  withinSupportedCap: boolean
  overCapTotal: number
  overSupportedCapTotal: number
  maxAssigned: number
  order: SolvableItem[]
}

function zeroSP(): SkillPoints {
  return { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
}

function zeroArray(): number[] {
  return [0, 0, 0, 0, 0]
}

/** Safely coerce a value to a number, returning 0 for non-finite results */
function num(v: unknown): number {
  if (typeof v === 'number' && isFinite(v)) return v
  if (typeof v === 'string') {
    const n = Number(v)
    return isFinite(n) ? n : 0
  }
  return 0
}

function toSkillPoints(values: number[]): SkillPoints {
  return {
    strength: values[0] ?? 0,
    dexterity: values[1] ?? 0,
    intelligence: values[2] ?? 0,
    defense: values[3] ?? 0,
    agility: values[4] ?? 0,
  }
}

function clampSkillPoints(values: number[], maxValue: number): SkillPoints {
  return toSkillPoints(values.map(v => Math.max(0, Math.min(maxValue, v))))
}

function getOverage(values: number[], cap: number): SkillPoints {
  return toSkillPoints(values.map(v => Math.max(0, v - cap)))
}

function sumValues(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0)
}

function addArray(target: number[], delta: number[]): void {
  for (let i = 0; i < 5; i++) target[i] += delta[i]
}

function applyToFit(current: number[], assigned: number[], reqs: number[]): void {
  for (let i = 0; i < 5; i++) {
    if (reqs[i] <= 0) continue
    if (current[i] >= reqs[i]) continue
    const diff = Math.ceil(reqs[i] - current[i])
    assigned[i] += diff
    current[i] += diff
  }
}

function fixShouldPop(current: number[], assigned: number[], entry: SolvableItem): void {
  for (let i = 0; i < 5; i++) {
    if (entry.reqs[i] <= 0) continue
    const req = entry.item.isCrafted ? entry.reqs[i] : entry.reqs[i] + entry.bonuses[i]
    if (current[i] >= req) continue
    const diff = Math.ceil(req - current[i])
    assigned[i] += diff
    current[i] += diff
  }
}

function toSolvableItem(slot: EquipmentSlot, item: Item): SolvableItem {
  return {
    slot,
    item,
    reqs: SKILLS.map(skill => num(item.skillReqs[skill])),
    bonuses: item.isCrafted ? zeroArray() : SKILLS.map(skill => num(item.skillBonuses[skill])),
  }
}

function evaluateOrder(order: SolvableItem[], weapon: SolvableItem | null, guild: number[]): Candidate {
  const current = [...guild]
  const assigned = zeroArray()

  for (const entry of order) {
    applyToFit(current, assigned, entry.reqs)
    addArray(current, entry.bonuses)
  }

  if (weapon) {
    applyToFit(current, assigned, weapon.reqs)
  }

  // Match WynnBuilder's post-pass to keep already-equipped items from popping
  // after negative or self-contributed skill bonuses are applied.
  for (const entry of order) {
    fixShouldPop(current, assigned, entry)
  }

  const totalAssigned = sumValues(assigned)
  const overCapTotal = assigned.reduce((sum, value) => sum + Math.max(0, value - MANUAL_SP_CAP), 0)
  const overSupportedCapTotal = assigned.reduce((sum, value) => sum + Math.max(0, value - MAX_SUPPORTED_MANUAL_SP), 0)

  return {
    assigned,
    totalAssigned,
    withinManualCap: assigned.every(value => value <= MANUAL_SP_CAP),
    withinSupportedCap: assigned.every(value => value <= MAX_SUPPORTED_MANUAL_SP),
    overCapTotal,
    overSupportedCapTotal,
    maxAssigned: Math.max(...assigned),
    order: [...order],
  }
}

function isBetterCandidate(next: Candidate, best: Candidate | null): boolean {
  if (!best) return true
  if (next.withinManualCap !== best.withinManualCap) return next.withinManualCap
  if (next.withinSupportedCap !== best.withinSupportedCap) return next.withinSupportedCap
  if (next.totalAssigned !== best.totalAssigned) return next.totalAssigned < best.totalAssigned
  if (next.overCapTotal !== best.overCapTotal) return next.overCapTotal < best.overCapTotal
  if (next.overSupportedCapTotal !== best.overSupportedCapTotal) return next.overSupportedCapTotal < best.overSupportedCapTotal
  if (next.maxAssigned !== best.maxAssigned) return next.maxAssigned < best.maxAssigned
  for (let i = 0; i < 5; i++) {
    if (next.assigned[i] !== best.assigned[i]) return next.assigned[i] < best.assigned[i]
  }
  return false
}

export function solveSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  maxPoints: number,
  guildTomeSP: SkillPoints = zeroSP(),
): SkillPointSolveResult {
  const guild = SKILLS.map(skill => num(guildTomeSP[skill]))
  const nonWeaponItems = (Object.keys(equipment) as EquipmentSlot[])
    .filter(slot => slot !== 'weapon' && equipment[slot] !== null)
    .map(slot => toSolvableItem(slot, equipment[slot]!))
  const weapon = equipment.weapon ? toSolvableItem('weapon', equipment.weapon) : null

  let best: Candidate | null = null

  if (nonWeaponItems.length === 0) {
    best = evaluateOrder([], weapon, guild)
  } else {
    const order: SolvableItem[] = []
    const used = new Array<boolean>(nonWeaponItems.length).fill(false)

    function recurse(depth: number) {
      if (depth === nonWeaponItems.length) {
        const candidate = evaluateOrder(order, weapon, guild)
        if (isBetterCandidate(candidate, best)) best = candidate
        return
      }

      for (let i = 0; i < nonWeaponItems.length; i++) {
        if (used[i]) continue
        used[i] = true
        order.push(nonWeaponItems[i])
        recurse(depth + 1)
        order.pop()
        used[i] = false
      }
    }

    recurse(0)
  }

  const assigned = best?.assigned ?? zeroArray()
  const boundedAssigned = clampSkillPoints(assigned, MAX_SUPPORTED_MANUAL_SP)
  const totalAssigned = sumValues(assigned)
  const totalBoundedAssigned = Object.values(boundedAssigned).reduce((sum, value) => sum + value, 0)

  return {
    assigned: toSkillPoints(assigned),
    boundedAssigned,
    totalAssigned,
    totalBoundedAssigned,
    overCapBySkill: getOverage(assigned, MANUAL_SP_CAP),
    overSupportedCapBySkill: getOverage(assigned, MAX_SUPPORTED_MANUAL_SP),
    overBudgetBy: Math.max(0, totalAssigned - maxPoints),
    withinManualCap: assigned.every(value => value <= MANUAL_SP_CAP),
    withinSupportedCap: assigned.every(value => value <= MAX_SUPPORTED_MANUAL_SP),
    withinBudget: totalAssigned <= maxPoints,
    equipOrder: [
      ...(best?.order ?? []),
      ...(weapon ? [weapon] : []),
    ].map(entry => ({ slot: entry.slot, item: entry.item })),
  }
}

/**
 * Compute the minimum manual skill points needed to satisfy all item requirements.
 *
 * This compatibility wrapper returns the solver result clipped to the builder's
 * supported manual-entry range so existing callers can continue storing a plain
 * SkillPoints object.
 */
export function optimizeSkillPoints(
  equipment: Record<EquipmentSlot, Item | null>,
  maxPoints: number,
  guildTomeSP: SkillPoints = zeroSP(),
): SkillPoints {
  return solveSkillPoints(equipment, maxPoints, guildTomeSP).boundedAssigned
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
  const weapon = equipment.weapon ? { slot: 'weapon' as const, item: equipment.weapon } : null
  const remaining = slots
    .filter(s => s !== 'weapon')
    .filter(s => equipment[s] !== null)
    .map(s => ({ slot: s, item: equipment[s]! }))

  if (remaining.length === 0) return weapon ? [weapon] : []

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

  if (weapon) order.push(weapon)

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
