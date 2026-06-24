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

function toSolvableItem(slot: EquipmentSlot, item: Item): SolvableItem {
  return {
    slot,
    item,
    reqs: SKILLS.map(skill => num(item.skillReqs[skill])),
    // Crafted items' SP bonuses never help activate other items (WB behavior):
    // they are passive and their bonuses do not enter the cascade.
    bonuses: item.isCrafted ? zeroArray() : SKILLS.map(skill => num(item.skillBonuses[skill])),
  }
}

/**
 * Minimum-SP cascade solver, ported from WynnBuilder's
 * `calculate_skillpoints` (js/game/skillpoints.js, the `post_floor` + `_bt`
 * backtracking activation/sustain search).
 *
 * Under in-game cascade mechanics an item's SP bonus only activates once ALL of
 * its requirements are met by assigned SP + bonuses from already-activated
 * items. This finds the activation ordering that minimizes total assigned SP and
 * correctly bootstraps items whose axis is dragged down by free NEGATIVE bonuses.
 *
 * Divergence from the reference (deliberate, to keep our caller contract):
 *  - The reference returns null when any single attr > SP_PER_ATTR_CAP (100) or
 *    total > sp_budget. Our callers (SkillPointPanel) need the REAL minimum so
 *    they can report `overCapBySkill`/`overSupportedCapBySkill`/`overBudgetBy`.
 *    So we never reject on cap/budget here — we compute the true minimum and let
 *    the caller flag/clamp it. The numeric assignment is identical to the
 *    reference on all builds the reference accepts.
 *
 * Returns the per-attr minimum assignment in [str,dex,int,def,agi] order.
 */
function solveAssignment(items: SolvableItem[], weapon: SolvableItem | null): number[] {
  const free_bonus = zeroArray()
  const max_passive_req = zeroArray()

  // Ordering items: non-crafted, has req AND has skp bonus on some axis.
  const ordReqs: number[][] = []
  const ordSkp: number[][] = []

  for (const it of items) {
    if (it.item.isCrafted) {
      // Crafted: passive. Requirements count; bonuses do not cascade.
      for (let i = 0; i < 5; i++) {
        if (it.reqs[i] > max_passive_req[i]) max_passive_req[i] = it.reqs[i]
      }
      continue
    }
    let hasReq = false
    let hasSkp = false
    for (let i = 0; i < 5; i++) {
      if (it.reqs[i] > 0) hasReq = true
      if (it.bonuses[i] !== 0) hasSkp = true
    }
    if (hasReq && hasSkp) {
      ordReqs.push(it.reqs)
      ordSkp.push(it.bonuses)
    } else if (!hasReq) {
      // Free item: no requirements, contribute SP immediately (may be negative).
      for (let i = 0; i < 5; i++) free_bonus[i] += it.bonuses[i]
    } else {
      // Passive item: has reqs but no SP bonus.
      for (let i = 0; i < 5; i++) {
        if (it.reqs[i] > max_passive_req[i]) max_passive_req[i] = it.reqs[i]
      }
    }
  }

  // Weapon: always passive (requirements checked; bonuses don't cascade).
  if (weapon) {
    for (let i = 0; i < 5; i++) {
      if (weapon.reqs[i] > max_passive_req[i]) max_passive_req[i] = weapon.reqs[i]
    }
  }

  const k = ordReqs.length

  // ── Trivial fast path (no ordering items) ──────────────────────────────────
  if (k === 0) {
    const assign = zeroArray()
    for (let i = 0; i < 5; i++) {
      if (max_passive_req[i] === 0) continue
      const need = max_passive_req[i] - free_bonus[i]
      if (need > 0) assign[i] = need
    }
    return assign
  }

  // ── Precompute post_floor ───────────────────────────────────────────────────
  const total_ord_bonus = zeroArray()
  for (let n = 0; n < k; n++) {
    for (let i = 0; i < 5; i++) total_ord_bonus[i] += ordSkp[n][i]
  }

  // post_floor[j] = minimum final assign[j] after ALL items have activated.
  // Enforces passive requirements and the bootstrap (self-exclusion) constraint:
  //   assign[j] + free + total_ord - skp_n[j] >= req_n[j]
  const post_floor = zeroArray()
  for (let j = 0; j < 5; j++) {
    let floor_j = 0
    if (max_passive_req[j] > 0) {
      floor_j = max_passive_req[j] - free_bonus[j] - total_ord_bonus[j]
    }
    for (let n = 0; n < k; n++) {
      if (ordReqs[n][j] > 0) {
        const bs = ordReqs[n][j] + ordSkp[n][j] - free_bonus[j] - total_ord_bonus[j]
        if (bs > floor_j) floor_j = bs
      }
    }
    if (floor_j < 0) floor_j = 0
    post_floor[j] = floor_j
  }

  // ── Backtracking search over activation orderings ──────────────────────────
  const assign = zeroArray()
  const running_bonus = zeroArray()
  const best_assign = zeroArray()
  let best_total = Infinity
  const save_stack = new Array<number>(k * 5)

  function bt(depth: number, used: number, running_total: number): void {
    if (depth === k) {
      let ft = running_total
      for (let j = 0; j < 5; j++) {
        if (post_floor[j] > assign[j]) ft += post_floor[j] - assign[j]
      }
      if (ft < best_total) {
        best_total = ft
        for (let j = 0; j < 5; j++) {
          best_assign[j] = post_floor[j] > assign[j] ? post_floor[j] : assign[j]
        }
      }
      return
    }

    for (let n = 0; n < k; n++) {
      if (used & (1 << n)) continue

      const req_n = ordReqs[n]
      const skp_n = ordSkp[n]
      const save_off = depth * 5

      for (let j = 0; j < 5; j++) save_stack[save_off + j] = assign[j]

      // Bump assign to bootstrap this item's activation requirements. The demand
      // accounts for negative free bonuses on the axis (the bug this fixes).
      let new_total = running_total
      for (let j = 0; j < 5; j++) {
        if (req_n[j] > 0) {
          const demand = req_n[j] - free_bonus[j] - running_bonus[j]
          if (demand > assign[j]) {
            new_total += demand - assign[j]
            assign[j] = demand
          }
        }
      }

      for (let j = 0; j < 5; j++) running_bonus[j] += skp_n[j]

      // Intermediate sustainability: after applying item n's bonus, every
      // already-activated item must remain self-sustaining (its req met even
      // without its own bonus contribution).
      for (let m = 0; m < k; m++) {
        if (!(used & (1 << m))) continue
        for (let j = 0; j < 5; j++) {
          if (ordReqs[m][j] > 0) {
            const demand = ordReqs[m][j] + ordSkp[m][j] - free_bonus[j] - running_bonus[j]
            if (demand > assign[j]) {
              new_total += demand - assign[j]
              assign[j] = demand
            }
          }
        }
      }

      // Lower-bound pruning: current total + remaining post_floor gaps.
      let lb = new_total
      for (let j = 0; j < 5; j++) {
        if (post_floor[j] > assign[j]) lb += post_floor[j] - assign[j]
      }
      if (lb < best_total) {
        bt(depth + 1, used | (1 << n), new_total)
      }

      for (let j = 0; j < 5; j++) running_bonus[j] -= skp_n[j]
      for (let j = 0; j < 5; j++) assign[j] = save_stack[save_off + j]
    }
  }

  bt(0, 0, 0)

  // best_total is always finite here: with no cap/budget rejection, at least one
  // ordering always completes (the cascade can always be bootstrapped by
  // assigning enough SP). Fall back to post_floor defensively.
  if (best_total === Infinity) return [...post_floor]
  return best_assign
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

  // The guild tome SP acts as an always-available free bonus, exactly like an
  // item that contributes SP without requirements. Fold it in as a free item so
  // it lowers the SP the player must assign manually.
  const guildFree: SolvableItem | null =
    guild.some(v => v !== 0)
      ? { slot: 'weapon', item: { isCrafted: false } as Item, reqs: zeroArray(), bonuses: guild }
      : null

  const items = guildFree ? [...nonWeaponItems, guildFree] : nonWeaponItems
  const assigned = solveAssignment(items, weapon)

  const boundedAssigned = clampSkillPoints(assigned, MAX_SUPPORTED_MANUAL_SP)
  const totalAssigned = sumValues(assigned)
  const totalBoundedAssigned = Object.values(boundedAssigned).reduce((sum, value) => sum + value, 0)

  // Equip order is reported separately via the greedy walk used by the UI; the
  // DP does not produce a single canonical ordering (it explores all of them).
  const equipOrder = computeEquipOrder(equipment, toSkillPoints(assigned), guildTomeSP)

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
    equipOrder,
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
