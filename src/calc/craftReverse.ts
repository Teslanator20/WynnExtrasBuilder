// Reverse search engine for crafted items
// Given target stats on a crafted item, brute-force which ingredients could produce them
// Uses backtracking with bitmask pruning for fast search even with large pools

import type { CraftingRecipe, CraftingIngredient, CraftingSkill } from '../data/crafting'
import type { AttackSpeedCraft } from './crafting'

export interface ReverseSearchInput {
  recipe: CraftingRecipe
  attackSpeed: AttackSpeedCraft
  targetStats: Record<string, number>  // raw ingredient stat key → observed value on the item
  targetSkillReqs?: { str: number; dex: number; int: number; def: number; agi: number }
  enabledMatTiers: [boolean, boolean, boolean]  // which tiers (T1, T2, T3) to try
  minDurability?: number
  minDuration?: number
  expanded: boolean
  // Pool filters
  ingMinLevel: number       // minimum ingredient level (0 = no filter)
  ingTiers: [boolean, boolean, boolean, boolean]  // which ingredient tiers to include (0-3)
  maxExtraStats: number     // max non-target stats allowed per ingredient (expanded mode)
  priorityIngredients: CraftingIngredient[]  // user-specified ingredients to try first
  priorityOnly: boolean     // if true, ONLY search priority ingredients (ignores pool filters)
}

export interface ReverseSearchResult {
  ingredients: (CraftingIngredient | null)[]  // 6 slots
  materialTiers: [number, number]
  effectiveness: number[]
  stats: Record<string, { min: number; max: number }>
  skillReqs: { str: number; dex: number; int: number; def: number; agi: number }
  durability: { min: number; max: number }
  duration: { min: number; max: number }
}

const CONSUMABLE_TYPES = new Set(['POTION', 'SCROLL', 'FOOD'])
const TIER_TO_MULT = [0, 1, 1.25, 1.4]

function calcEffectiveness(ingredients: (CraftingIngredient | null)[]): number[] {
  const eff: number[][] = [[100, 100], [100, 100], [100, 100]]
  for (let n = 0; n < 6; n++) {
    const ing = ingredients[n]
    if (!ing) continue
    const i = Math.floor(n / 2)
    const j = n % 2
    const { above, under, left, right, touching, notTouching } = ing.posMods
    if (above !== 0) for (let k = i - 1; k > -1; k--) eff[k][j] += above
    if (under !== 0) for (let k = i + 1; k < 3; k++) eff[k][j] += under
    if (left !== 0 && j === 1) eff[i][0] += left
    if (right !== 0 && j === 0) eff[i][1] += right
    if (touching !== 0) {
      for (let k = 0; k < 3; k++) for (let l = 0; l < 2; l++) {
        if ((Math.abs(k - i) === 1 && Math.abs(l - j) === 0) ||
            (Math.abs(k - i) === 0 && Math.abs(l - j) === 1)) eff[k][l] += touching
      }
    }
    if (notTouching !== 0) {
      for (let k = 0; k < 3; k++) for (let l = 0; l < 2; l++) {
        if ((Math.abs(k - i) > 1) || (Math.abs(k - i) === 1 && Math.abs(l - j) === 1))
          eff[k][l] += notTouching
      }
    }
  }
  return [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]]
}

function quickCalc(
  ingredients: (CraftingIngredient | null)[],
  isConsumable: boolean,
): { stats: Record<string, { min: number; max: number }>; skillReqs: { str: number; dex: number; int: number; def: number; agi: number }; ingDuraFlat: number; ingDuraConsFlat: number } {
  const effFlat = calcEffectiveness(ingredients)
  const skillReqs = { str: 0, dex: 0, int: 0, def: 0, agi: 0 }
  const minRolls: Record<string, number> = {}
  const maxRolls: Record<string, number> = {}
  let ingDuraFlat = 0
  let ingDuraConsFlat = 0

  for (let n = 0; n < 6; n++) {
    const ing = ingredients[n]
    if (!ing) continue
    const effMult = parseFloat((effFlat[n] / 100).toFixed(2))

    if (!isConsumable) {
      skillReqs.str = Math.round(skillReqs.str + ing.itemIDs.strReq * effMult)
      skillReqs.dex = Math.round(skillReqs.dex + ing.itemIDs.dexReq * effMult)
      skillReqs.int = Math.round(skillReqs.int + ing.itemIDs.intReq * effMult)
      skillReqs.def = Math.round(skillReqs.def + ing.itemIDs.defReq * effMult)
      skillReqs.agi = Math.round(skillReqs.agi + ing.itemIDs.agiReq * effMult)
    }

    ingDuraFlat += ing.itemIDs.dura
    ingDuraConsFlat += ing.consumableIDs.dura

    for (const [key, range] of Object.entries(ing.ids)) {
      if (range.maximum === 0 && range.minimum === 0) continue
      const rolls = [
        Math.floor(range.minimum * effMult),
        Math.floor(range.maximum * effMult),
      ].sort((a, b) => a - b)
      minRolls[key] = (minRolls[key] ?? 0) + rolls[0]
      maxRolls[key] = (maxRolls[key] ?? 0) + rolls[1]
    }
  }

  const stats: Record<string, { min: number; max: number }> = {}
  for (const key of Object.keys(maxRolls)) {
    const minVal = minRolls[key] ?? 0
    const maxVal = maxRolls[key] ?? 0
    if (minVal === 0 && maxVal === 0) continue
    stats[key] = { min: minVal, max: maxVal }
  }

  return { stats, skillReqs, ingDuraFlat, ingDuraConsFlat }
}

function calcDurability(
  recipe: CraftingRecipe,
  ingDuraFlat: number,
  ingDuraConsFlat: number,
  matTiers: [number, number],
  isConsumable: boolean,
): { durability: { min: number; max: number }; duration: { min: number; max: number } } {
  const amounts = recipe.materials.map(m => m.amount)
  const totalAmount = amounts[0] + amounts[1]
  const matmult = (TIER_TO_MULT[matTiers[0]] * amounts[0] +
                   TIER_TO_MULT[matTiers[1]] * amounts[1]) / totalAmount

  let durability: { min: number; max: number }
  let duration: { min: number; max: number }

  if (isConsumable) {
    durability = { min: recipe.durability.minimum, max: recipe.durability.maximum }
    duration = {
      min: Math.round(recipe.duration.minimum * matmult) + ingDuraConsFlat,
      max: Math.round(recipe.duration.maximum * matmult) + ingDuraConsFlat,
    }
    if (duration.min < 10) duration.min = 10
    if (duration.max < 10) duration.max = 10
  } else {
    durability = {
      min: Math.round(recipe.durability.minimum * matmult),
      max: Math.round(recipe.durability.maximum * matmult),
    }
    duration = { min: 0, max: 0 }
  }

  durability.min = Math.max(1, Math.floor(durability.min + ingDuraFlat))
  durability.max = Math.max(1, Math.floor(durability.max + ingDuraFlat))

  return { durability, duration }
}

/**
 * Build candidate pool.
 * Strict: only ingredients whose stats are all within the target set.
 * Expanded: any ingredient with at least one target stat OR non-zero posMods.
 */
export function buildCandidatePool(
  allIngredients: CraftingIngredient[],
  skill: CraftingSkill,
  targetStatKeys: Set<string>,
  expanded: boolean,
  ingMinLevel: number = 0,
  ingTiers: [boolean, boolean, boolean, boolean] = [true, true, true, true],
  maxExtraStats: number = 99,
): CraftingIngredient[] {
  return allIngredients.filter(ing => {
    if (!ing.skills.includes(skill)) return false
    if (ing.level < ingMinLevel) return false
    if (!ingTiers[ing.tier]) return false

    const ingStatKeys = Object.entries(ing.ids)
      .filter(([, r]) => r.minimum !== 0 || r.maximum !== 0)
      .map(([k]) => k)

    if (expanded) {
      const hasTargetStat = ingStatKeys.some(k => targetStatKeys.has(k))
      const hasPosMods = Object.values(ing.posMods).some(v => v !== 0)
      if (!hasTargetStat && !hasPosMods) return false
      // Count non-target stats — too many means this ingredient is unlikely to work
      const extraCount = ingStatKeys.filter(k => !targetStatKeys.has(k)).length
      if (extraCount > maxExtraStats) return false
      return true
    } else {
      return ingStatKeys.every(k => targetStatKeys.has(k))
    }
  })
}

/** Deduplicate ingredients by ID */
function deduplicateIngredients(ings: CraftingIngredient[]): CraftingIngredient[] {
  const seen = new Set<number>()
  return ings.filter(i => {
    if (seen.has(i.id)) return false
    seen.add(i.id)
    return true
  })
}

/**
 * Pre-compute: for each bitmask of "missing target stats",
 * what's the minimum number of pool ingredients needed to cover them?
 * Used for aggressive backtracking pruning.
 */
function computeMinCover(poolMasks: Uint32Array, N: number, numBits: number): Uint8Array {
  const total = 1 << numBits
  const mc = new Uint8Array(total).fill(7) // 7 = impossible (max is 6 slots)
  mc[0] = 0

  for (let missing = 1; missing < total; missing++) {
    for (let p = 0; p < N; p++) {
      if ((poolMasks[p] & missing) === 0) continue // ingredient doesn't help
      const remaining = missing & ~poolMasks[p]
      if (mc[remaining] + 1 < mc[missing]) {
        mc[missing] = mc[remaining] + 1
      }
    }
  }

  return mc
}

/**
 * Start the reverse search using backtracking with bitmask pruning.
 * Much faster than flat iteration for large pools.
 */
export function startReverseSearch(
  input: ReverseSearchInput,
  allIngredients: CraftingIngredient[],
  onProgress: (checked: number, total: number, resultCount: number) => void,
  onResult: (result: ReverseSearchResult) => void,
  onDone: () => void,
): { cancel: () => void; poolSize: number; total: number } {
  const targetStatKeys = new Set(Object.keys(input.targetStats))

  let pool: (CraftingIngredient | null)[]

  const recipeSkill = input.recipe.skill as CraftingSkill

  if (input.priorityOnly && input.priorityIngredients.length > 0) {
    // Priority only: use ONLY the user's specified ingredients + null (filtered by skill)
    const deduped = deduplicateIngredients(
      input.priorityIngredients.filter(ing => ing.skills.includes(recipeSkill)))
    pool = [...deduped, null]
  } else {
    // Build candidate pool from filters
    const candidates = buildCandidatePool(
      allIngredients, input.recipe.skill as CraftingSkill, targetStatKeys,
      input.expanded, input.ingMinLevel, input.ingTiers, input.maxExtraStats)

    // Sort: priority ingredients first, then direct stat (strongest), then eff-only, then null
    const priorityIds = new Set(input.priorityIngredients.map(i => i.id))

    const priority: CraftingIngredient[] = []
    const directStat: CraftingIngredient[] = []
    const effOnly: CraftingIngredient[] = []

    for (const ing of candidates) {
      if (priorityIds.has(ing.id)) {
        priority.push(ing)
        priorityIds.delete(ing.id) // avoid duplicates
        continue
      }
      const hasTargetStat = Object.entries(ing.ids).some(([k, r]) =>
        targetStatKeys.has(k) && (r.minimum !== 0 || r.maximum !== 0))
      if (hasTargetStat) directStat.push(ing)
      else effOnly.push(ing)
    }

    // Also add priority ingredients that weren't in the candidate pool
    // (they might have been filtered out by level/tier but user wants them)
    // Still must match the recipe's crafting skill though
    for (const pi of input.priorityIngredients) {
      if (priorityIds.has(pi.id) && pi.skills.includes(recipeSkill)) {
        priority.push(pi)
        priorityIds.delete(pi.id)
      }
    }

    directStat.sort((a, b) => {
      let aSum = 0, bSum = 0
      for (const k of targetStatKeys) {
        aSum += Math.abs(a.ids[k]?.maximum ?? 0)
        bSum += Math.abs(b.ids[k]?.maximum ?? 0)
      }
      return bSum - aSum
    })

    pool = [...priority, ...directStat, ...effOnly, null]
  }

  const N = pool.length

  const isConsumable = CONSUMABLE_TYPES.has(input.recipe.type)

  // Material tier combos
  const matTierCombos: [number, number][] = []
  const enabledTiers: number[] = []
  if (input.enabledMatTiers[0]) enabledTiers.push(1)
  if (input.enabledMatTiers[1]) enabledTiers.push(2)
  if (input.enabledMatTiers[2]) enabledTiers.push(3)
  for (const t1 of enabledTiers) for (const t2 of enabledTiers) matTierCombos.push([t1, t2])

  const targetKeyArr = Array.from(targetStatKeys)
  const numBits = targetKeyArr.length
  const allBits = (1 << numBits) - 1

  // Bitmask: which target stats each pool item covers
  const poolMasks = new Uint32Array(N)
  for (let p = 0; p < N; p++) {
    const ing = pool[p]
    if (!ing) { poolMasks[p] = 0; continue }
    let mask = 0
    for (let t = 0; t < numBits; t++) {
      const r = ing.ids[targetKeyArr[t]]
      if (r && (r.minimum !== 0 || r.maximum !== 0)) mask |= (1 << t)
    }
    poolMasks[p] = mask
  }

  // Pre-compute minimum cover table for pruning
  const minCover = computeMinCover(poolMasks, N, numBits)

  // Check if solution is even possible
  if (minCover[allBits] > 6) {
    setTimeout(() => onDone(), 0)
    return { cancel: () => {}, poolSize: N - 1, total: 0 }
  }

  const total = Math.pow(N, 6) * matTierCombos.length // theoretical max (actual is much less with pruning)

  let cancelled = false
  let resultCount = 0
  const MAX_RESULTS = 200

  // Iterative backtracking state
  const stack = new Int32Array(6).fill(0) // pool index at each depth
  const masks = new Uint32Array(7).fill(0) // cumulative target bitmask: masks[d] = coverage after d slots
  let depth = 0
  let checked = 0 // full combos evaluated

  const CHUNK_OPS = 300000 // operations per setTimeout chunk

  function processChunk() {
    if (cancelled) return

    let ops = 0

    while (ops < CHUNK_OPS) {
      ops++

      // Done: all possibilities exhausted at depth 0
      if (depth < 0) {
        onProgress(checked, checked, resultCount)
        onDone()
        return
      }

      // Backtrack if current depth exhausted all pool items
      if (stack[depth] >= N) {
        stack[depth] = 0
        depth--
        if (depth < 0) continue
        stack[depth]++
        continue
      }

      const p = stack[depth]
      const newMask = masks[depth] | poolMasks[p]
      const missing = allBits & ~newMask
      const slotsLeft = 5 - depth // slots remaining after this one

      // PRUNE: can remaining slots cover the missing target stats?
      if (missing > 0 && minCover[missing] > slotsLeft) {
        stack[depth]++
        continue
      }

      if (depth === 5) {
        // All 6 slots filled — full evaluation
        checked++

        if (missing === 0) {
          // Bitmask says all target stats are covered, do full calc
          const slots: (CraftingIngredient | null)[] = [
            pool[stack[0]], pool[stack[1]], pool[stack[2]],
            pool[stack[3]], pool[stack[4]], pool[stack[5]],
          ]

          const computed = quickCalc(slots, isConsumable)

          // Check exact stat key match + values in range
          const computedKeys = Object.keys(computed.stats)
          let matches = computedKeys.length === targetKeyArr.length

          if (matches) {
            for (let t = 0; t < targetKeyArr.length; t++) {
              const key = targetKeyArr[t]
              const range = computed.stats[key]
              if (!range) { matches = false; break }
              const targetVal = input.targetStats[key]
              if (targetVal < range.min || targetVal > range.max) { matches = false; break }
            }
          }

          // No extra stat keys
          if (matches) {
            for (let c = 0; c < computedKeys.length; c++) {
              if (!targetStatKeys.has(computedKeys[c])) { matches = false; break }
            }
          }

          // Skill reqs
          if (matches && input.targetSkillReqs) {
            const r = input.targetSkillReqs
            const c = computed.skillReqs
            if ((r.str !== 0 && c.str !== r.str) ||
                (r.dex !== 0 && c.dex !== r.dex) ||
                (r.int !== 0 && c.int !== r.int) ||
                (r.def !== 0 && c.def !== r.def) ||
                (r.agi !== 0 && c.agi !== r.agi)) matches = false
          }

          if (matches) {
            const effectiveness = calcEffectiveness(slots)
            for (let m = 0; m < matTierCombos.length; m++) {
              const matTiers = matTierCombos[m]
              const { durability, duration } = calcDurability(
                input.recipe, computed.ingDuraFlat, computed.ingDuraConsFlat, matTiers, isConsumable)

              if (input.minDurability !== undefined && durability.max < input.minDurability) continue
              if (input.minDuration !== undefined && duration.max < input.minDuration) continue

              onResult({
                ingredients: [...slots],
                materialTiers: matTiers,
                effectiveness,
                stats: computed.stats,
                skillReqs: computed.skillReqs,
                durability,
                duration,
              })

              resultCount++
              if (resultCount >= MAX_RESULTS) {
                onProgress(checked, checked, resultCount)
                onDone()
                return
              }
            }
          }
        }

        stack[depth]++
        continue
      }

      // Go deeper
      masks[depth + 1] = newMask
      depth++
    }

    // Progress: use top-level index as approximation
    const topProgress = stack[0] >= N ? N : stack[0]
    const approxPct = topProgress / N
    onProgress(checked, Math.max(checked, Math.round(checked / Math.max(approxPct, 0.001))), resultCount)

    setTimeout(processChunk, 0)
  }

  setTimeout(processChunk, 0)

  return {
    cancel: () => { cancelled = true },
    poolSize: N - 1, // pool minus null
    total,
  }
}
