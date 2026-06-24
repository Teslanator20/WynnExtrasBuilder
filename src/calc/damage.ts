// Damage calculation engine
// Ported 1:1 from WynnBuilder's damage_calc.js and build_utils.js

import type { Item, SkillPoints, AttackSpeed, Element, DamageRange } from '../data/items'
import type { PowderAssignment } from '../store/buildStore'
import { getPowderDataForSource, getPowderSpecialForElement } from '../data/powders'
import type { DataSource } from '../store/dataStore'

// Attack speed multipliers - exact WynnBuilder values from build_utils.js
const ATTACK_SPEED_MULTIPLIER: Record<AttackSpeed, number> = {
  super_slow: 0.51,
  very_slow: 0.83,
  slow: 1.5,
  normal: 2.05,
  fast: 2.5,
  very_fast: 3.1,
  super_fast: 4.3,
}

// Ordered attack speed tiers (index 0-6) for atkTier adjustment
const ATTACK_SPEED_ORDER: AttackSpeed[] = [
  'super_slow', 'very_slow', 'slow', 'normal', 'fast', 'very_fast', 'super_fast',
]

/** Get the baseDamageMultiplier for a given attack speed + atkTier offset. */
export function getAdjustedAttackSpeedMultiplier(baseSpeed: AttackSpeed, atkTier: number): number {
  const baseIdx = ATTACK_SPEED_ORDER.indexOf(baseSpeed)
  const adjIdx = Math.max(0, Math.min(6, baseIdx + atkTier))
  return ATTACK_SPEED_MULTIPLIER[ATTACK_SPEED_ORDER[adjIdx]]
}

// Exact WynnBuilder skillPointsToPercentage from build_utils.js
// Uses geometric series: r/(1-r) * (1 - r^skp) / 100, where r = 0.9908
export function skillPointsToPercentage(skp: number): number {
  if (skp <= 0) return 0.0
  if (skp >= 150) skp = 150
  const r = 0.9908
  return (r / (1 - r) * (1 - Math.pow(r, skp))) / 100.0
}

// WynnBuilder skillpoint_damage_mult: [str, dex, int, def, agi]
// Intel water% = 1 for damage (0.5/skillPointsToPercentage(150) is for spell cost only)
const SKILLPOINT_DAMAGE_MULT = [1, 1, 1, 0.867, 0.951]

// Skill order matching WynnBuilder's skp_order
const SKP_ORDER: (keyof SkillPoints)[] = ['strength', 'dexterity', 'intelligence', 'defense', 'agility']

// Element to skill mapping (used by EHP and spell cost calculations)
export const ELEMENT_TO_SKILL: Record<Element, keyof SkillPoints> = {
  earth: 'strength',
  thunder: 'dexterity',
  water: 'intelligence',
  fire: 'defense',
  air: 'agility',
}

// Element order matching WynnBuilder's skp_elements
const ELEMENT_ORDER: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']

// Element char codes used in WynnBuilder IDs: n=neutral, e=earth, t=thunder, w=water, f=fire, a=air
const ELEM_CHARS = ['n', 'e', 't', 'w', 'f', 'a']

// Human-readable element damage pct names (matching parser.ts and RAW_STAT_TO_ID)
// Index matches ELEM_CHARS: [neutral(unused), earth, thunder, water, fire, air]
const ELEM_DAM_PCT_NAMES = ['', 'earthDamage', 'thunderDamage', 'waterDamage', 'fireDamage', 'airDamage']

// Class defense multipliers from WynnBuilder's classDefenseMultipliers
export const CLASS_DEFENSE_MULT: Record<string, number> = {
  relik: 0.60,
  bow: 0.70,
  wand: 0.80,
  dagger: 1.0,
  spear: 1.0,
}

// Weapon type to class mapping
export const CLASS_TO_WEAPON: Record<string, string> = {
  warrior: 'spear',
  archer: 'bow',
  mage: 'wand',
  assassin: 'dagger',
  shaman: 'relik',
}

// WynnBuilder round_near from utils.js
export function round_near(value: number): number {
  const eps = 0.00000001
  if (Math.abs(value - Math.round(value)) < eps) {
    return Math.round(value)
  }
  return value
}

export interface DamageResult {
  neutral: DamageRange
  earth: DamageRange
  thunder: DamageRange
  water: DamageRange
  fire: DamageRange
  air: DamageRange
  totalMin: number
  totalMax: number
  totalAvg: number
  // Crit
  critTotalMin: number
  critTotalMax: number
  critTotalAvg: number
  // Crit-weighted average: (1-critChance)*(normMin+normMax)/2 + critChance*(critMin+critMax)/2
  averageDamage: number
  // DPS
  dps: number
  critDps: number
  averageDps: number
  attackSpeed: AttackSpeed
  attackSpeedMultiplier: number
}

export interface SpellPart {
  name: string
  type?: 'damage' | 'heal' | 'total' // default 'damage'
  multipliers?: [number, number, number, number, number, number] // for damage
  power?: number // for heal (fraction of max HP, e.g. 0.10 = 10%)
  hits?: Record<string, number> // for total aggregation (subpart_name -> hit_count)
  use_str?: boolean // default true; false = no strength boost or crit
  display?: boolean // default true; false = hidden part
  ignored_mults?: string[] // damMult keys to skip for this part (from atree add_spell_prop)
}

export interface SpellDefinition {
  name: string
  base_spell: number // 0=melee, 1-4=spells
  parts: SpellPart[]
  display: string
  manaCost: number // base mana/focus cost (0 = free)
  use_atkspd?: boolean // default true; false = skip attack speed multiplier
  scaling?: 'melee' | 'spell' // default 'spell'; determines sdPct vs mdPct
}

export interface SpellDamageResult {
  spellName: string
  spellMultiplier: number
  type: 'damage' | 'heal'
  neutral: DamageRange
  earth: DamageRange
  thunder: DamageRange
  water: DamageRange
  fire: DamageRange
  air: DamageRange
  totalMin: number
  totalMax: number
  totalAvg: number
  critTotalMin: number
  critTotalMax: number
  critTotalAvg: number
  // Crit-weighted average: (1-critChance)*(normMin+normMax)/2 + critChance*(critMin+critMax)/2
  averageDamage: number
  healAmount: number
  // When the spell has both a "Total Damage" aggregate AND a different `display`
  // part (e.g. Blood Sorrow shows DPS collapsed), the primary result above uses
  // Total Damage and this field exposes the original display part (e.g. "Beam DPS":41k)
  // so the UI can still show it in the expanded accordion.
  subPartName?: string
  subPartAverage?: number
  // Per-element conversion percentages summed across the spell's damage parts.
  // Index order: [neutral, earth, thunder, water, fire, air]. Used by the UI to
  // show WynnBuilder-style "100% neutral + 20% water" conversion chips.
  conversions: [number, number, number, number, number, number]
}

function applyNeutralConversionStep(damage: [number, number], conversionRatio: number): void {
  damage[0] -= Math.min(damage[0], conversionRatio * damage[0])
  damage[1] -= Math.min(damage[1], conversionRatio * damage[1])
}

function shouldUseHiddenNeutralDamage(
  identifications: Record<string, number>,
  useSpellDamage: boolean,
): boolean {
  const neutralSpecificPct = useSpellDamage ? 'nSdPct' : 'nMdPct'
  const neutralSpecificRaw = useSpellDamage ? 'nSdRaw' : 'nMdRaw'
  const specificRaw = useSpellDamage ? 'rawSpellDamage' : 'rawMainAttackDamage'
  const rainbowSpecificRaw = useSpellDamage ? 'rainbowRawSpellDamage' : 'rainbowRawMainAttackDamage'

  return [
    'nDamAddMin',
    'nDamAddMax',
    'nDamPct',
    neutralSpecificPct,
    'nDamRaw',
    neutralSpecificRaw,
    specificRaw,
    'rawDamage',
    rainbowSpecificRaw,
    'rainbowRawDamage',
  ].some(key => (identifications[key] || 0) !== 0)
}

function injectHiddenNeutralDamage(
  damages: [number, number][],
  present: boolean[],
  hiddenNeutral: [number, number],
  identifications: Record<string, number>,
  useSpellDamage: boolean,
): void {
  if (present[0]) return
  if (hiddenNeutral[0] === 0 && hiddenNeutral[1] === 0) return
  if (!shouldUseHiddenNeutralDamage(identifications, useSpellDamage)) return

  damages[0] = [...hiddenNeutral] as [number, number]
  present[0] = true
}

// Element index mapping: 0=earth, 1=thunder, 2=water, 3=fire, 4=air
// In ELEMENT_ORDER array. In damages array: 0=neutral, 1=earth, 2=thunder, 3=water, 4=fire, 5=air
const ELEMENT_TO_IDX: Record<Element, number> = {
  earth: 0,
  thunder: 1,
  water: 2,
  fire: 3,
  air: 4,
}

/**
 * Apply weapon powders using WynnBuilder's grouped conversion logic.
 *
 * Returns visible powder damages/presence plus a hidden neutral remainder.
 * The hidden remainder follows sequential powder conversion so neutral-
 * specific and raw IDs can revive it without changing baseline parity.
 */
export function applyWeaponPowders(
  damages: [number, number][],
  powders: PowderAssignment[],
  ingredPowders?: number[], // WynnBuilder pid values (0-29) from crafted ingredient slots
  source?: DataSource,
): { damages: [number, number][]; present: boolean[]; hiddenNeutral: [number, number] } {
  const applyOrder: number[] = []
  const applyMap = new Map<number, { conv: number; min: number; max: number }>()
  const POWDER_TABLE = getPowderDataForSource(source)
  const hiddenNeutral: [number, number] = [damages[0][0], damages[0][1]]

  for (const powder of powders) {
    const pData = POWDER_TABLE[powder.element]?.[powder.tier - 1]
    if (!pData) continue
    const elemIdx = ELEMENT_TO_IDX[powder.element]
    const conversionRatio = pData.convert / 100
    applyNeutralConversionStep(hiddenNeutral, conversionRatio)

    if (applyMap.has(elemIdx)) {
      const info = applyMap.get(elemIdx)!
      info.conv += conversionRatio
      info.min += pData.minDamage
      info.max += pData.maxDamage
    } else {
      applyMap.set(elemIdx, { conv: conversionRatio, min: pData.minDamage, max: pData.maxDamage })
      applyOrder.push(elemIdx)
    }
  }

  if (ingredPowders && ingredPowders.length > 0) {
    const ELEM_KEYS: Element[] = ['earth', 'thunder', 'water', 'fire', 'air']
    for (const p of ingredPowders) {
      const elemIdx = (p / 6) | 0    // integer division: 0=earth,1=thunder,...,4=air
      const tier = (p % 6) + 1       // 1-6
      const pData = POWDER_TABLE[ELEM_KEYS[elemIdx]]?.[tier - 1]
      if (!pData) continue

      const halfMin = Math.floor(pData.minDamage / 2)
      const halfMax = Math.floor(pData.maxDamage / 2)
      const halfConv = pData.convert / 100 / 2
      applyNeutralConversionStep(hiddenNeutral, halfConv)

      if (applyMap.has(elemIdx)) {
        const info = applyMap.get(elemIdx)!
        info.conv += halfConv
        info.min += halfMin
        info.max += halfMax
      } else {
        applyMap.set(elemIdx, { conv: halfConv, min: halfMin, max: halfMax })
        applyOrder.push(elemIdx)
      }
    }
  }

  // Track remaining neutral for conversion
  const neutralRemaining: [number, number] = [damages[0][0], damages[0][1]]

  for (const elemIdx of applyOrder) {
    const info = applyMap.get(elemIdx)!
    const damIdx = elemIdx + 1 // offset by 1 because damages[0] = neutral

    const minDiff = Math.min(neutralRemaining[0], info.conv * neutralRemaining[0])
    const maxDiff = Math.min(neutralRemaining[1], info.conv * neutralRemaining[1])

    neutralRemaining[0] -= minDiff
    neutralRemaining[1] -= maxDiff

    damages[damIdx][0] += minDiff + info.min
    damages[damIdx][1] += maxDiff + info.max
  }

  // Update neutral to remaining
  damages[0] = neutralRemaining

  // Track which elements are present (have nonzero damage)
  const present = damages.map(d => d[0] !== 0 || d[1] !== 0)

  return { damages, present, hiddenNeutral }
}

/**
 * Extract crafted ingredient powder PIDs (0-29) from a crafted weapon source.
 * WynnBuilder synthetic powder ingredient IDs are 4001 + pid.
 */
export function getCraftedIngredientPowderPids(weapon: Item | null | undefined): number[] | undefined {
  if (!weapon?.isCrafted) return undefined
  const ingredientIds = weapon.craftSourceData?.ingredientIds
  if (!ingredientIds || ingredientIds.length === 0) return undefined

  const pids: number[] = []
  for (const id of ingredientIds) {
    if (!Number.isInteger(id)) continue
    if (id >= 4001 && id <= 4030) {
      pids.push(id - 4001)
    }
  }
  return pids.length > 0 ? pids : undefined
}

// Calculate melee damage using exact WynnBuilder pipeline
export function calculateMeleeDamage(
  weapon: Item,
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  powders: PowderAssignment[],
  damMult?: Record<string, number>,
  ingredPowders?: number[],
  meleeSpell?: SpellDefinition,
  source?: DataSource,
): DamageResult | null {
  if (!weapon.damage || !weapon.attackSpeed) return null

  // Adjust attack speed by atkTier from identifications (WynnBuilder: adjAtkSpd = baseIdx + atkTier)
  const atkTier = identifications['rawAttackSpeed'] || 0
  const baseAtkSpeed = weapon.attackSpeed
  const baseIdx = ATTACK_SPEED_ORDER.indexOf(baseAtkSpeed)
  const adjIdx = Math.max(0, Math.min(6, baseIdx + atkTier))
  const atkSpeed = ATTACK_SPEED_ORDER[adjIdx]
  const speedMultiplier = ATTACK_SPEED_MULTIPLIER[atkSpeed]

  // WynnBuilder computes melee as spell base 0 with attack speed applied only at display time.
  // This path supports ability-tree edits to base_spell 0 (proficiencies, multi-shots, relik total parts, etc.).
  const meleeSpellDef = meleeSpell ?? DEFAULT_MELEE_SPELLS[weapon.type || '']
  if (meleeSpellDef) {
    const meleeResult = calculateSpellDamage(
      meleeSpellDef,
      weapon,
      skillPoints,
      identifications,
      powders,
      damMult,
      undefined,
      undefined,
      ingredPowders,
      source,
    )
    if (meleeResult && meleeResult.type === 'damage') {
      const normAvg = (meleeResult.totalMin + meleeResult.totalMax) / 2
      const critAvg = (meleeResult.critTotalMin + meleeResult.critTotalMax) / 2
      return {
        neutral: meleeResult.neutral,
        earth: meleeResult.earth,
        thunder: meleeResult.thunder,
        water: meleeResult.water,
        fire: meleeResult.fire,
        air: meleeResult.air,
        totalMin: meleeResult.totalMin,
        totalMax: meleeResult.totalMax,
        totalAvg: normAvg,
        critTotalMin: meleeResult.critTotalMin,
        critTotalMax: meleeResult.critTotalMax,
        critTotalAvg: critAvg,
        averageDamage: meleeResult.averageDamage,
        dps: normAvg * speedMultiplier,
        critDps: critAvg * speedMultiplier,
        averageDps: meleeResult.averageDamage * speedMultiplier,
        attackSpeed: atkSpeed,
        attackSpeedMultiplier: speedMultiplier,
      }
    }
  }

  // 1. Get base weapon damages [neutral, earth, thunder, water, fire, air]
  const baseDamages: [number, number][] = [
    [weapon.damage.neutral?.min ?? 0, weapon.damage.neutral?.max ?? 0],
    [weapon.damage.earth?.min ?? 0, weapon.damage.earth?.max ?? 0],
    [weapon.damage.thunder?.min ?? 0, weapon.damage.thunder?.max ?? 0],
    [weapon.damage.water?.min ?? 0, weapon.damage.water?.max ?? 0],
    [weapon.damage.fire?.min ?? 0, weapon.damage.fire?.max ?? 0],
    [weapon.damage.air?.min ?? 0, weapon.damage.air?.max ?? 0],
  ]

  // Apply weapon powders with neutral conversion (+ ingredient half-bonuses for crafted)
  const powderResult = applyWeaponPowders(baseDamages, powders, ingredPowders, source)
  const damages = powderResult.damages.map(d => [...d] as [number, number])
  const present = [...powderResult.present]
  injectHiddenNeutralDamage(damages, present, powderResult.hiddenNeutral, identifications, false)

  // 3. (Attack speed NOT applied to per-hit damages — WynnBuilder melee uses use_atkspd: false)
  // DPS is computed at the end as perHitAvg * speedMultiplier.

  // 4. Additive damage bonuses (DamAddMin/DamAddMax per element only — no global)
  for (let i = 0; i < 6; i++) {
    if (present[i]) {
      const ec = ELEM_CHARS[i]
      damages[i][0] += identifications[`${ec}DamAddMin`] || 0
      damages[i][1] += identifications[`${ec}DamAddMax`] || 0
    }
  }

  // 5. ID % boost
  // skill_boost: [0, str%, dex%, int%, def%, agi%]
  const skill_boost = [0, ...SKP_ORDER.map((sk, i) =>
    skillPointsToPercentage(skillPoints[sk]) * SKILLPOINT_DAMAGE_MULT[i]
  )]

  // Main attack damage boost
  const mdPct = (identifications['mainAttackDamage'] || 0) / 100
  const damPct = (identifications['damageBonus'] || 0) / 100
  const staticBoost = mdPct + damPct

  // Save pre-boost proportions for raw distribution
  let totalMin = 0, totalMax = 0
  const saveProp: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    saveProp.push([...damages[i]] as [number, number])
    totalMin += damages[i][0]
    totalMax += damages[i][1]

    // Element-specific damage bonus: {elem}MdPct + {elem}DamPct
    let elemDmgPct = 0
    if (i > 0) {
      const ec = ELEM_CHARS[i]
      elemDmgPct = (identifications[`${ec}MdPct`] || 0) / 100
        + (identifications[ELEM_DAM_PCT_NAMES[i]] || 0) / 100
    } else {
      // Neutral-specific melee and damage %
      elemDmgPct = (identifications['nMdPct'] || 0) / 100
        + (identifications['nDamPct'] || 0) / 100
    }

    // Rainbow damage (applies only to elemental, not neutral)
    let rainbowPct = 0
    if (i > 0) {
      rainbowPct = (identifications['rainbowMainAttackDamage'] || 0) / 100
        + (identifications['rainbowDamage'] || 0) / 100
    }

    const damageBoost = 1 + skill_boost[i] + staticBoost + elemDmgPct + rainbowPct
    damages[i][0] *= damageBoost
    damages[i][1] *= damageBoost
  }

  // 5.2 Raw damage distribution (proportional)
  const totalElemMin = totalMin - saveProp[0][0]
  const totalElemMax = totalMax - saveProp[0][1]

  const propRaw = (identifications['rawMainAttackDamage'] || 0)
    + (identifications['rawDamage'] || 0)
  const rainbowRaw = (identifications['rainbowRawMainAttackDamage'] || 0)
    + (identifications['rainbowRawDamage'] || 0)

  for (let i = 0; i < 6; i++) {
    let minBoost = 0, maxBoost = 0

    // Element-specific raw: {elem}MdRaw + {elem}DamRaw
    if (present[i]) {
      const ec = ELEM_CHARS[i]
      const specificRaw = (identifications[`${ec}MdRaw`] || 0)
        + (identifications[`${ec}DamRaw`] || 0)
      minBoost += specificRaw
      maxBoost += specificRaw
    }

    // Proportional raw distribution
    if (totalMax > 0) {
      if (totalMin === 0) {
        minBoost += (saveProp[i][1] / totalMax) * propRaw
      } else {
        minBoost += (saveProp[i][0] / totalMin) * propRaw
      }
      maxBoost += (saveProp[i][1] / totalMax) * propRaw
    }
    if (i !== 0 && totalElemMax > 0) {
      if (totalElemMin === 0) {
        minBoost += (saveProp[i][1] / totalElemMax) * rainbowRaw
      } else {
        minBoost += (saveProp[i][0] / totalElemMin) * rainbowRaw
      }
      maxBoost += (saveProp[i][1] / totalElemMax) * rainbowRaw
    }
    damages[i][0] += minBoost
    damages[i][1] += maxBoost
  }

  // 6. Multiplicative damage (damMult) with part-specific filtering
  // Use the resolved melee spell (ability-tree modified base_spell 0 when available).
  const meleePartFilter = meleeSpellDef?.parts[0]?.name ? `0.${meleeSpellDef.parts[0].name}` : undefined
  let damage_mult = 1
  const ele_damage_mult = [1, 1, 1, 1, 1, 1]
  if (damMult) {
    for (const [k, v] of Object.entries(damMult)) {
      let key = k
      if (key.includes(':')) {
        const partRef = key.slice(key.indexOf(':') + 1)
        if (partRef !== meleePartFilter) continue
        key = key.slice(0, key.indexOf(':'))
      }
      if (key.includes(';')) {
        const elemChar = key.split(';')[1]
        // ';m' is a melee-only global multiplier (WB: ele_bonus === "m" && !use_spell_damage).
        // This path is always melee-scaled, so apply it to the overall damage_mult.
        if (elemChar === 'm') {
          damage_mult *= (1 + v / 100)
          continue
        }
        const elemIdxMult = ELEM_CHARS.indexOf(elemChar)
        if (elemIdxMult !== -1) {
          ele_damage_mult[elemIdxMult] *= (1 + v / 100)
        }
      } else {
        damage_mult *= (1 + v / 100)
      }
    }
  }

  // Apply element-specific multiplicative damage
  for (let i = 0; i < 6; i++) {
    damages[i][0] *= ele_damage_mult[i]
    damages[i][1] *= ele_damage_mult[i]
  }

  // 7. Strength (multiplicative) + crit
  const strBoost = 1 + skill_boost[1] // skill_boost[1] is STR
  const critDamPct = identifications['criticalDamageBonus'] || 0
  const critMult = 1 + critDamPct / 100

  // Floor negative damages to 0
  for (const d of damages) {
    if (d[0] < 0) d[0] = 0
    if (d[1] < 0) d[1] = 0
  }

  let normMin = 0, normMax = 0
  let critMin = 0, critMax = 0
  const damagesResult: Record<string, DamageRange> = {}
  const elemKeys = ['neutral', ...ELEMENT_ORDER]

  for (let i = 0; i < 6; i++) {
    const nMin = damages[i][0] * strBoost * damage_mult
    const nMax = damages[i][1] * strBoost * damage_mult
    const cMin = damages[i][0] * (strBoost + critMult) * damage_mult
    const cMax = damages[i][1] * (strBoost + critMult) * damage_mult

    damagesResult[elemKeys[i]] = { min: Math.round(nMin), max: Math.round(nMax) }
    normMin += nMin
    normMax += nMax
    critMin += cMin
    critMax += cMax
  }

  const normAvg = (normMin + normMax) / 2
  const critAvg = (critMin + critMax) / 2

  // Crit-weighted average
  const critChance = skillPointsToPercentage(skillPoints.dexterity)
  const avgDmg = (1 - critChance) * normAvg + critChance * critAvg
  const avgDps = avgDmg * speedMultiplier

  return {
    neutral: damagesResult.neutral,
    earth: damagesResult.earth,
    thunder: damagesResult.thunder,
    water: damagesResult.water,
    fire: damagesResult.fire,
    air: damagesResult.air,
    totalMin: Math.round(normMin),
    totalMax: Math.round(normMax),
    totalAvg: Math.round(normAvg),
    critTotalMin: Math.round(critMin),
    critTotalMax: Math.round(critMax),
    critTotalAvg: Math.round(critAvg),
    averageDamage: avgDmg,
    dps: Math.round(normAvg * speedMultiplier),
    critDps: Math.round(critAvg * speedMultiplier),
    averageDps: avgDps,
    attackSpeed: atkSpeed,
    attackSpeedMultiplier: speedMultiplier,
  }
}

// Base spell costs per class (mana)
const BASE_SPELL_COSTS: Record<string, number[]> = {
  warrior:  [6, 4, 9, 6],
  archer:   [6, 3, 8, 8],
  mage:     [8, 4, 8, 4],
  assassin: [6, 2, 8, 8],
  shaman:   [8, 4, 6, 6],
}

// Calculate spell cost with intelligence reduction and item modifiers
// intel_pct scaling: 0.5 / skillPointsToPercentage(150) (WynnBuilder's spell cost reduction)
export function calculateSpellCost(
  spellIndex: number, // 1-4
  classType: string,
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  baseCostOverride?: number,
): number {
  // Use atree-provided base cost if available, otherwise fall back to hardcoded table
  let baseCost: number
  if (baseCostOverride !== undefined && baseCostOverride > 0) {
    baseCost = baseCostOverride
  } else {
    const baseCosts = BASE_SPELL_COSTS[classType]
    if (!baseCosts) return 0
    baseCost = baseCosts[spellIndex - 1]
    if (baseCost === undefined) return 0
  }

  // Intelligence-based cost reduction
  // WynnBuilder formula: intel scales spell cost with factor 0.5/skpToPct(150)
  const maxIntelPct = skillPointsToPercentage(150)
  const intelPct = skillPointsToPercentage(skillPoints.intelligence)
  const intelReduction = maxIntelPct > 0 ? (0.5 * intelPct) / maxIntelPct : 0

  // Spell cost modifiers from items
  const spPct = (identifications[`spellCostPct${spellIndex}`] || 0) / 100
  const spRaw = identifications[`spellCostRaw${spellIndex}`] || 0

  // WynnBuilder order: base*(1-intel) + spRaw, then *spPct, then *spPctFinal
  let cost = baseCost * (1 - intelReduction)
  cost += spRaw
  cost *= (1 + spPct)

  // Apply spPctNFinal from ability tree (final multiplicative modifier)
  // Key format matches WynnBuilder: spPct{N}Final (e.g. spPct1Final)
  const spPctFinal = (identifications[`spPct${spellIndex}Final`] || 0) / 100
  const finalCost = cost * (1 + spPctFinal)

  // WynnBuilder returns unrounded float, displayed with .toFixed(2)
  return Math.max(1, finalCost)
}

// Spell definitions per class - base spells from WynnBuilder's atree default_spells
// These are the base spells before ability tree modifications
// Spell definitions per class — base spells from WynnBuilder's atree default_spells.
// Each spell has a damage part and a 'Total Damage' total part (matching WynnBuilder structure).
// These are the fallback before ability tree modifications replace them.
export const CLASS_SPELLS: Record<string, SpellDefinition[]> = {
  warrior: [
    { name: 'Bash', base_spell: 1, manaCost: 6, display: 'Total Damage',
      parts: [
        { name: 'Bash', type: 'damage', multipliers: [130, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Bash': 1 } },
      ] },
    { name: 'Charge', base_spell: 2, manaCost: 4, display: 'Total Damage',
      parts: [
        { name: 'Charge', type: 'damage', multipliers: [150, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Charge': 1 } },
      ] },
    { name: 'Uppercut', base_spell: 3, manaCost: 9, display: 'Total Damage',
      parts: [
        { name: 'Uppercut', type: 'damage', multipliers: [300, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Uppercut': 1 } },
      ] },
    { name: 'War Scream', base_spell: 4, manaCost: 6, display: 'Total Damage',
      parts: [
        { name: 'War Scream', type: 'damage', multipliers: [50, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'War Scream': 1 } },
      ] },
  ],
  archer: [
    { name: 'Arrow Storm', base_spell: 1, manaCost: 6, display: 'Total Damage',
      parts: [
        { name: 'Arrow Storm', type: 'damage', multipliers: [400, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Arrow Storm': 1 } },
      ] },
    { name: 'Escape', base_spell: 2, manaCost: 3, display: 'Total Damage',
      parts: [
        { name: 'Escape', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Escape': 1 } },
      ] },
    { name: 'Arrow Bomb', base_spell: 3, manaCost: 8, display: 'Total Damage',
      parts: [
        { name: 'Arrow Bomb', type: 'damage', multipliers: [160, 0, 0, 0, 20, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Arrow Bomb': 1 } },
      ] },
    { name: 'Arrow Shield', base_spell: 4, manaCost: 8, display: 'Total Damage',
      parts: [
        { name: 'Arrow Shield', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Arrow Shield': 1 } },
      ] },
  ],
  mage: [
    { name: 'Heal', base_spell: 1, manaCost: 8, display: 'Total Heal',
      parts: [
        { name: 'Heal', type: 'heal', power: 0.12 },
        { name: 'Total Heal', type: 'total', hits: { 'Heal': 1 } },
      ] },
    { name: 'Teleport', base_spell: 2, manaCost: 4, display: 'Total Damage',
      parts: [
        { name: 'Teleport', type: 'damage', multipliers: [150, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Teleport': 1 } },
      ] },
    { name: 'Meteor', base_spell: 3, manaCost: 8, display: 'Total Damage',
      parts: [
        { name: 'Meteor', type: 'damage', multipliers: [500, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Meteor': 1 } },
      ] },
    { name: 'Ice Snake', base_spell: 4, manaCost: 4, display: 'Total Damage',
      parts: [
        { name: 'Ice Snake', type: 'damage', multipliers: [70, 0, 0, 30, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Ice Snake': 1 } },
      ] },
  ],
  assassin: [
    { name: 'Spin Attack', base_spell: 1, manaCost: 6, display: 'Total Damage',
      parts: [
        { name: 'Spin Attack', type: 'damage', multipliers: [150, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Spin Attack': 1 } },
      ] },
    { name: 'Vanish', base_spell: 2, manaCost: 2, display: '',
      parts: [] },
    { name: 'Multihit', base_spell: 3, manaCost: 8, display: 'Total Damage',
      parts: [
        { name: 'Multihit', type: 'damage', multipliers: [300, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Multihit': 1 } },
      ] },
    { name: 'Smoke Bomb', base_spell: 4, manaCost: 8, display: 'Total Damage',
      parts: [
        { name: 'Smoke Bomb', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Smoke Bomb': 1 } },
      ] },
  ],
  shaman: [
    { name: 'Totem', base_spell: 1, manaCost: 4, display: 'Total Damage',
      parts: [
        { name: 'Totem', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Totem': 1 } },
      ] },
    { name: 'Haul', base_spell: 2, manaCost: 3, display: 'Total Damage',
      parts: [
        { name: 'Haul', type: 'damage', multipliers: [150, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Haul': 1 } },
      ] },
    { name: 'Aura', base_spell: 3, manaCost: 4, display: 'Total Damage',
      parts: [
        { name: 'Aura', type: 'damage', multipliers: [200, 0, 0, 0, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Aura': 1 } },
      ] },
    { name: 'Uproot', base_spell: 4, manaCost: 4, display: 'Total Damage',
      parts: [
        { name: 'Uproot', type: 'damage', multipliers: [50, 0, 0, 100, 0, 0] },
        { name: 'Total Damage', type: 'total', hits: { 'Uproot': 1 } },
      ] },
  ],
}

// Default melee spells per weapon type from WynnBuilder's default_spells
export const DEFAULT_MELEE_SPELLS: Record<string, SpellDefinition> = {
  spear: {
    name: 'Melee', base_spell: 0, manaCost: 0, display: 'Melee',
    use_atkspd: false, scaling: 'melee',
    parts: [{ name: 'Melee', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] }],
  },
  bow: {
    name: 'Bow Shot', base_spell: 0, manaCost: 0, display: 'Single Shot',
    use_atkspd: false, scaling: 'melee',
    parts: [{ name: 'Single Shot', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] }],
  },
  wand: {
    name: 'Wand Melee', base_spell: 0, manaCost: 0, display: 'Melee',
    use_atkspd: false, scaling: 'melee',
    parts: [{ name: 'Melee', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] }],
  },
  dagger: {
    name: 'Melee', base_spell: 0, manaCost: 0, display: 'Melee',
    use_atkspd: false, scaling: 'melee',
    parts: [{ name: 'Melee', type: 'damage', multipliers: [100, 0, 0, 0, 0, 0] }],
  },
  relik: {
    name: 'Relik Melee', base_spell: 0, manaCost: 0, display: 'Total',
    use_atkspd: false, scaling: 'melee',
    parts: [
      { name: 'Single Beam', type: 'damage', multipliers: [33, 0, 0, 0, 0, 0] },
      { name: 'Total', type: 'total', hits: { 'Single Beam': 3 } },
    ],
  },
}

// ---------------------------------------------------------------------------
// Internal types for per-part evaluation
// ---------------------------------------------------------------------------

interface PartDamageResult {
  type: 'damage'
  neutral: DamageRange
  earth: DamageRange
  thunder: DamageRange
  water: DamageRange
  fire: DamageRange
  air: DamageRange
  totalMin: number
  totalMax: number
  critTotalMin: number
  critTotalMax: number
  healAmount: 0
}

interface PartHealResult {
  type: 'heal'
  neutral: DamageRange
  earth: DamageRange
  thunder: DamageRange
  water: DamageRange
  fire: DamageRange
  air: DamageRange
  totalMin: number
  totalMax: number
  critTotalMin: number
  critTotalMax: number
  healAmount: number
}

type PartResult = PartDamageResult | PartHealResult

function zeroDamageRange(): DamageRange {
  return { min: 0, max: 0 }
}

function zeroPartResult(resultType: 'damage' | 'heal'): PartResult {
  if (resultType === 'heal') {
    return {
      type: 'heal',
      neutral: zeroDamageRange(), earth: zeroDamageRange(), thunder: zeroDamageRange(),
      water: zeroDamageRange(), fire: zeroDamageRange(), air: zeroDamageRange(),
      totalMin: 0, totalMax: 0, critTotalMin: 0, critTotalMax: 0,
      healAmount: 0,
    }
  }
  return {
    type: 'damage',
    neutral: zeroDamageRange(), earth: zeroDamageRange(), thunder: zeroDamageRange(),
    water: zeroDamageRange(), fire: zeroDamageRange(), air: zeroDamageRange(),
    totalMin: 0, totalMax: 0, critTotalMin: 0, critTotalMax: 0,
    healAmount: 0 as const,
  }
}

// ---------------------------------------------------------------------------
// Per-part damage pipeline
// ---------------------------------------------------------------------------

/**
 * Evaluate a single damage part through the full WynnBuilder damage pipeline.
 */
function evaluateDamagePart(
  partMultipliers: [number, number, number, number, number, number],
  weapon: Item,
  powderedDamages: [number, number][],
  powderPresent: boolean[],
  powderHiddenNeutral: [number, number],
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  spell: SpellDefinition,
  damMult: Record<string, number> | undefined,
  useStr: boolean,
  partFilter?: string,
  ignoredMults?: string[],
): PartDamageResult {
  const useSpellDamage = spell.scaling !== 'melee'
  const effectivePowderedDamages = powderedDamages.map(d => [...d] as [number, number])
  const effectivePowderPresent = [...powderPresent]
  injectHiddenNeutralDamage(
    effectivePowderedDamages,
    effectivePowderPresent,
    powderHiddenNeutral,
    identifications,
    useSpellDamage,
  )

  // Compute total weapon damage for elemental conversions
  let weaponMin = 0, weaponMax = 0
  for (const d of effectivePowderedDamages) {
    weaponMin += d[0]
    weaponMax += d[1]
  }

  // Apply ConvBase modifications to conversions (WynnBuilder step 2.0)
  const conversions: [number, number, number, number, number, number] = [...partMultipliers]
  for (let i = 0; i < 6; i++) {
    const ec = ELEM_CHARS[i]
    conversions[i] += identifications[`${ec}ConvBase`] || 0
    if (partFilter) {
      conversions[i] += identifications[`${ec}ConvBase:${partFilter}`] || 0
    }
  }

  // Apply spell multipliers/conversions
  const neutralConvert = conversions[0] / 100
  const damages: [number, number][] = effectivePowderedDamages.map(d => [d[0] * neutralConvert, d[1] * neutralConvert])
  const present = [...effectivePowderPresent]

  // WynnBuilder: when neutral conversion is 0, reset all present flags
  // (prevents additive damage being applied to weapon-only elements)
  if (neutralConvert === 0) {
    for (let i = 0; i < 6; i++) present[i] = false
  }

  for (let i = 1; i <= 5; i++) {
    if (conversions[i] > 0) {
      const convFrac = conversions[i] / 100
      damages[i][0] += convFrac * weaponMin
      damages[i][1] += convFrac * weaponMax
      present[i] = true
    }
  }

  let totalConvert = neutralConvert
  for (let i = 1; i <= 5; i++) {
    if (conversions[i] > 0) {
      totalConvert += conversions[i] / 100
    }
  }

  // Recompute present after conversions
  for (let i = 0; i < 6; i++) {
    if (damages[i][0] !== 0 || damages[i][1] !== 0) {
      present[i] = true
    }
  }

  // Attack speed (only if spell.use_atkspd !== false)
  // WynnBuilder: spells use the weapon's BASE attack speed — no atkTier adjustment
  if (spell.use_atkspd !== false) {
    const speedMultiplier = ATTACK_SPEED_MULTIPLIER[weapon.attackSpeed || 'normal']
    for (let i = 0; i < 6; i++) {
      damages[i][0] *= speedMultiplier
      damages[i][1] *= speedMultiplier
    }
  }

  // Additive damage bonuses (per-element only — no global damAddMin/damAddMax)
  for (let i = 0; i < 6; i++) {
    if (present[i]) {
      const ec = ELEM_CHARS[i]
      damages[i][0] += identifications[`${ec}DamAddMin`] || 0
      damages[i][1] += identifications[`${ec}DamAddMax`] || 0
    }
  }

  // ID % boost
  const skill_boost = [0, ...SKP_ORDER.map((sk, idx) =>
    skillPointsToPercentage(skillPoints[sk]) * SKILLPOINT_DAMAGE_MULT[idx]
  )]

  // Determine which damage type IDs to use based on spell.scaling
  const specificPct = useSpellDamage ? 'spellDamage' : 'mainAttackDamage'
  const specificRaw = useSpellDamage ? 'rawSpellDamage' : 'rawMainAttackDamage'
  const specificPrefix = useSpellDamage ? 'Sd' : 'Md'

  const typePct = (identifications[specificPct] || 0) / 100
  const damPctId = (identifications['damageBonus'] || 0) / 100
  const staticBoost = typePct + damPctId

  const rainbowSpecificPctKey = useSpellDamage ? 'rainbowSpellDamage' : 'rainbowMainAttackDamage'
  let preTotalMin = 0, preTotalMax = 0
  const saveProp: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    saveProp.push([...damages[i]] as [number, number])
    preTotalMin += damages[i][0]
    preTotalMax += damages[i][1]

    // Element-specific damage bonus
    let elemDmgPct = 0
    if (i > 0) {
      const ec = ELEM_CHARS[i]
      elemDmgPct = (identifications[`${ec}${specificPrefix}Pct`] || 0) / 100
        + (identifications[ELEM_DAM_PCT_NAMES[i]] || 0) / 100
    } else {
      elemDmgPct = (identifications[`n${specificPrefix}Pct`] || 0) / 100
        + (identifications['nDamPct'] || 0) / 100
    }

    // Rainbow damage (applies only to elemental, not neutral)
    let rainbowPct = 0
    if (i > 0) {
      rainbowPct = (identifications[rainbowSpecificPctKey] || 0) / 100
        + (identifications['rainbowDamage'] || 0) / 100
    }

    const damageBoost = 1 + skill_boost[i] + staticBoost + elemDmgPct + rainbowPct
    damages[i][0] *= damageBoost
    damages[i][1] *= damageBoost
  }

  // Raw damage distribution
  const totalElemMin = preTotalMin - saveProp[0][0]
  const totalElemMax = preTotalMax - saveProp[0][1]

  const propRaw = (identifications[specificRaw] || 0) + (identifications['rawDamage'] || 0)
  const rainbowRawKey = useSpellDamage ? 'rainbowRawSpellDamage' : 'rainbowRawMainAttackDamage'
  const rainbowRaw = (identifications[rainbowRawKey] || 0) + (identifications['rainbowRawDamage'] || 0)

  for (let i = 0; i < 6; i++) {
    let minBoost = 0, maxBoost = 0

    // Element-specific raw
    if (present[i]) {
      const ec = ELEM_CHARS[i]
      const elemSpecificRaw = (identifications[`${ec}${specificPrefix}Raw`] || 0)
        + (identifications[`${ec}DamRaw`] || 0)
      minBoost += elemSpecificRaw
      maxBoost += elemSpecificRaw
    }

    // Proportional raw distribution
    if (preTotalMax > 0) {
      if (preTotalMin === 0) {
        minBoost += (saveProp[i][1] / preTotalMax) * propRaw
      } else {
        minBoost += (saveProp[i][0] / preTotalMin) * propRaw
      }
      maxBoost += (saveProp[i][1] / preTotalMax) * propRaw
    }
    if (i !== 0 && totalElemMax > 0) {
      if (totalElemMin === 0) {
        minBoost += (saveProp[i][1] / totalElemMax) * rainbowRaw
      } else {
        minBoost += (saveProp[i][0] / totalElemMin) * rainbowRaw
      }
      maxBoost += (saveProp[i][1] / totalElemMax) * rainbowRaw
    }
    damages[i][0] += minBoost * totalConvert
    damages[i][1] += maxBoost * totalConvert
  }

  // Multiplicative damage (damMult) with part-specific filtering and ignored_mults
  let damage_mult = 1
  const ele_damage_mult = [1, 1, 1, 1, 1, 1]
  if (damMult) {
    for (const [k, v] of Object.entries(damMult)) {
      // WynnBuilder: skip keys listed in ignored_mults (from atree add_spell_prop)
      if (ignoredMults && ignoredMults.includes(k)) continue

      // Part-specific damMult: keys with ':' only apply to matching part
      // WynnBuilder: when partFilter is undefined, ALL ':' keys are skipped
      // (undefined !== anything → always true)
      let key = k
      if (key.includes(':')) {
        const partRef = key.slice(key.indexOf(':') + 1)
        if (partRef !== partFilter) continue
        key = key.slice(0, key.indexOf(':'))
      }
      if (key.includes(';')) {
        const elemChar = key.split(';')[1]
        // ';m' is a melee-only global multiplier (WB: ele_bonus === "m" && !use_spell_damage).
        // Apply to overall damage_mult ONLY on melee-scaled parts; skip on spell parts.
        if (elemChar === 'm') {
          if (!useSpellDamage) {
            damage_mult *= (1 + v / 100)
          }
          continue
        }
        const elemIdxMult = ELEM_CHARS.indexOf(elemChar)
        if (elemIdxMult !== -1) {
          ele_damage_mult[elemIdxMult] *= (1 + v / 100)
        }
      } else {
        damage_mult *= (1 + v / 100)
      }
    }
  }

  for (let i = 0; i < 6; i++) {
    damages[i][0] *= ele_damage_mult[i]
    damages[i][1] *= ele_damage_mult[i]
  }

  // Strength + crit (respect use_str: if false, strBoost=1, critMult=0)
  const strBoost = useStr ? (1 + skill_boost[1]) : 1
  const critDamPctVal = identifications['criticalDamageBonus'] || 0
  const critMult = useStr ? (1 + critDamPctVal / 100) : 0

  // Floor negative damages to 0
  for (const d of damages) {
    if (d[0] < 0) d[0] = 0
    if (d[1] < 0) d[1] = 0
  }

  let normMin = 0, normMax = 0
  let critMinTotal = 0, critMaxTotal = 0
  const damagesResult: Record<string, DamageRange> = {}
  const elemKeys = ['neutral', ...ELEMENT_ORDER]

  for (let i = 0; i < 6; i++) {
    const nMin = damages[i][0] * strBoost * damage_mult
    const nMax = damages[i][1] * strBoost * damage_mult
    const cMin = damages[i][0] * (strBoost + critMult) * damage_mult
    const cMax = damages[i][1] * (strBoost + critMult) * damage_mult

    damagesResult[elemKeys[i]] = { min: nMin, max: nMax }
    normMin += nMin
    normMax += nMax
    critMinTotal += cMin
    critMaxTotal += cMax
  }

  return {
    type: 'damage',
    neutral: damagesResult.neutral,
    earth: damagesResult.earth,
    thunder: damagesResult.thunder,
    water: damagesResult.water,
    fire: damagesResult.fire,
    air: damagesResult.air,
    totalMin: normMin,
    totalMax: normMax,
    critTotalMin: critMinTotal,
    critTotalMax: critMaxTotal,
    healAmount: 0 as const,
  }
}

// ---------------------------------------------------------------------------
// calculateSpellDamage - per-part evaluation
// ---------------------------------------------------------------------------

// Calculate spell damage using WynnBuilder's exact pipeline, evaluating each part independently
export function calculateSpellDamage(
  spell: SpellDefinition,
  weapon: Item,
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  powders: PowderAssignment[],
  damMult?: Record<string, number>,
  totalHP?: number,
  healMult?: Record<string, number>,
  ingredPowders?: number[],
  source?: DataSource,
): SpellDamageResult | null {
  if (!weapon.damage) return null

  // Get base weapon damages and apply powders (shared across all parts)
  const baseDamages: [number, number][] = [
    [weapon.damage.neutral?.min ?? 0, weapon.damage.neutral?.max ?? 0],
    [weapon.damage.earth?.min ?? 0, weapon.damage.earth?.max ?? 0],
    [weapon.damage.thunder?.min ?? 0, weapon.damage.thunder?.max ?? 0],
    [weapon.damage.water?.min ?? 0, weapon.damage.water?.max ?? 0],
    [weapon.damage.fire?.min ?? 0, weapon.damage.fire?.max ?? 0],
    [weapon.damage.air?.min ?? 0, weapon.damage.air?.max ?? 0],
  ]

  const powderResult = applyWeaponPowders(baseDamages, powders, ingredPowders, source)
  const powderedDamages = powderResult.damages
  const powderPresent = powderResult.present

  // Build part lookup by name (matching WynnBuilder's spell_result_map)
  const partByName = new Map<string, SpellPart>()
  for (const part of spell.parts) {
    partByName.set(part.name, part)
  }

  // Recursive part evaluator matching WynnBuilder's eval_part function.
  // This is critical because add_spell_prop pushes new damage parts AFTER
  // Total Damage in the parts array. WynnBuilder handles this by evaluating
  // subparts on-demand via recursive calls.
  const partResults = new Map<string, PartResult>()

  function evalPart(partName: string): PartResult | null {
    // Already evaluated? Return cached result
    const cached = partResults.get(partName)
    if (cached) return cached

    const part = partByName.get(partName)
    if (!part) return null

    const partType = part.type || 'damage'

    if (partType === 'damage' && part.multipliers) {
      // Damage part: run through full damage pipeline
      const useStr = part.use_str !== false // default true
      const partFilterId = `${spell.base_spell}.${part.name}`
      const result = evaluateDamagePart(
        part.multipliers,
        weapon,
        // Clone powderedDamages so each part gets a fresh copy
        powderedDamages.map(d => [d[0], d[1]] as [number, number]),
        [...powderPresent],
        [...powderResult.hiddenNeutral] as [number, number],
        skillPoints,
        identifications,
        spell,
        damMult,
        useStr,
        partFilterId,
        part.ignored_mults,
      )
      partResults.set(partName, result)
      return result
    } else if (partType === 'heal') {
      // Heal part: healAmount = power * totalHP * healMult
      let healMultiplier = 1
      if (healMult) {
        for (const [k, v] of Object.entries(healMult)) {
          if (k.includes(':')) {
            const partFilter = k.split(':')[1]
            if (partFilter !== `${spell.base_spell}.${part.name}`) continue
          }
          healMultiplier *= (1 + v / 100)
        }
      }
      const healAmount = (part.power || 0) * (totalHP || 0) * healMultiplier

      const result: PartHealResult = {
        type: 'heal',
        neutral: zeroDamageRange(), earth: zeroDamageRange(), thunder: zeroDamageRange(),
        water: zeroDamageRange(), fire: zeroDamageRange(), air: zeroDamageRange(),
        totalMin: 0, totalMax: 0, critTotalMin: 0, critTotalMax: 0,
        healAmount,
      }
      partResults.set(partName, result)
      return result
    } else if (partType === 'total' && part.hits) {
      // Total part: recursively evaluate subparts * hit counts
      let aggTotalMin = 0, aggTotalMax = 0
      let aggCritMin = 0, aggCritMax = 0
      let aggHeal = 0
      const aggDamages: Record<string, { min: number; max: number }> = {
        neutral: { min: 0, max: 0 }, earth: { min: 0, max: 0 }, thunder: { min: 0, max: 0 },
        water: { min: 0, max: 0 }, fire: { min: 0, max: 0 }, air: { min: 0, max: 0 },
      }

      let hasAnyDamage = false
      let hasAnyHeal = false

      for (const [subpartName, hitCount] of Object.entries(part.hits)) {
        const subResult = evalPart(subpartName) // RECURSIVE: evaluate on-demand
        if (!subResult) continue

        if (subResult.type === 'damage') {
          hasAnyDamage = true
          aggTotalMin += subResult.totalMin * hitCount
          aggTotalMax += subResult.totalMax * hitCount
          aggCritMin += subResult.critTotalMin * hitCount
          aggCritMax += subResult.critTotalMax * hitCount

          const elemKeys = ['neutral', 'earth', 'thunder', 'water', 'fire', 'air'] as const
          for (const ek of elemKeys) {
            aggDamages[ek].min += subResult[ek].min * hitCount
            aggDamages[ek].max += subResult[ek].max * hitCount
          }
        } else if (subResult.type === 'heal') {
          hasAnyHeal = true
          aggHeal += subResult.healAmount * hitCount
        }
      }

      let result: PartResult
      if (hasAnyHeal && !hasAnyDamage) {
        result = {
          type: 'heal',
          neutral: aggDamages.neutral, earth: aggDamages.earth, thunder: aggDamages.thunder,
          water: aggDamages.water, fire: aggDamages.fire, air: aggDamages.air,
          totalMin: aggTotalMin, totalMax: aggTotalMax,
          critTotalMin: aggCritMin, critTotalMax: aggCritMax,
          healAmount: aggHeal,
        }
      } else {
        result = {
          type: 'damage',
          neutral: aggDamages.neutral, earth: aggDamages.earth, thunder: aggDamages.thunder,
          water: aggDamages.water, fire: aggDamages.fire, air: aggDamages.air,
          totalMin: aggTotalMin, totalMax: aggTotalMax,
          critTotalMin: aggCritMin, critTotalMax: aggCritMax,
          healAmount: 0 as const,
        }
      }
      partResults.set(partName, result)
      return result
    }

    return null
  }

  // Evaluate all parts (recursive calls handle dependency order)
  for (const part of spell.parts) {
    evalPart(part.name)
  }

  // Prefer a "Total Damage" aggregate as the primary result when one exists, so
  // multi-tick spells (e.g. Blood Sorrow's Beam DPS → Total Damage over 5s)
  // surface the full cast sum collapsed and let the sub-part (per-tick/DPS)
  // still be shown in the expanded accordion.
  const originalDisplayName = spell.display
  const totalPart = spell.parts.find(p => p.name === 'Total Damage' && (p.type || 'damage') === 'total')
  const primaryDisplayName = totalPart && totalPart.name !== originalDisplayName
    ? totalPart.name
    : originalDisplayName
  const displayResult = partResults.get(primaryDisplayName)

  if (!displayResult) {
    // Fallback: if no display part found, return zero result
    const zero = zeroPartResult('damage')
    return {
      spellName: spell.name,
      spellMultiplier: 0,
      type: 'damage',
      neutral: zero.neutral,
      earth: zero.earth,
      thunder: zero.thunder,
      water: zero.water,
      fire: zero.fire,
      air: zero.air,
      totalMin: 0, totalMax: 0, totalAvg: 0,
      critTotalMin: 0, critTotalMax: 0, critTotalAvg: 0,
      averageDamage: 0,
      healAmount: 0,
      conversions: [0, 0, 0, 0, 0, 0],
    }
  }

  // Compute per-element conversion percentages (sum of all damage parts'
  // multipliers, index order [neutral, earth, thunder, water, fire, air]).
  // totalConvert is the scalar sum for the legacy spellMultiplier field.
  const conversions: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]
  for (const part of spell.parts) {
    if ((part.type || 'damage') === 'damage' && part.multipliers) {
      for (let i = 0; i < 6; i++) {
        conversions[i] += part.multipliers[i]
      }
    }
  }
  const totalConvert = conversions.reduce((a, b) => a + b, 0) / 100

  const normAvg = (displayResult.totalMin + displayResult.totalMax) / 2
  const critAvg = (displayResult.critTotalMin + displayResult.critTotalMax) / 2
  const critChance = skillPointsToPercentage(skillPoints.dexterity)
  const avgDmg = (1 - critChance) * normAvg + critChance * critAvg

  // When we promoted Total Damage as primary, expose the original display part
  // (e.g. "Beam DPS") so the UI can still show it in the expanded accordion.
  let subPartName: string | undefined
  let subPartAverage: number | undefined
  if (primaryDisplayName !== originalDisplayName) {
    const subResult = partResults.get(originalDisplayName)
    if (subResult && subResult.type === 'damage') {
      const subNorm = (subResult.totalMin + subResult.totalMax) / 2
      const subCrit = (subResult.critTotalMin + subResult.critTotalMax) / 2
      subPartName = originalDisplayName
      subPartAverage = (1 - critChance) * subNorm + critChance * subCrit
    }
  }

  // Surface any top-level heal totals (e.g. Aura's "First Wave Heal") alongside
  // the primary damage output so the UI can show "Total Damage + Heal Amount".
  let sideHeal = 0
  for (const part of spell.parts) {
    if (part.name === primaryDisplayName) continue
    if ((part.type || 'damage') !== 'total') continue
    const r = partResults.get(part.name)
    if (r && r.type === 'heal') sideHeal += r.healAmount
  }
  const primaryHeal = displayResult.type === 'heal' ? displayResult.healAmount : 0
  const totalHealAmount = primaryHeal + sideHeal

  return {
    spellName: spell.name,
    spellMultiplier: totalConvert,
    type: displayResult.type,
    neutral: displayResult.neutral,
    earth: displayResult.earth,
    thunder: displayResult.thunder,
    water: displayResult.water,
    fire: displayResult.fire,
    air: displayResult.air,
    totalMin: displayResult.totalMin,
    totalMax: displayResult.totalMax,
    totalAvg: normAvg,
    critTotalMin: displayResult.critTotalMin,
    critTotalMax: displayResult.critTotalMax,
    critTotalAvg: critAvg,
    averageDamage: avgDmg,
    healAmount: totalHealAmount,
    subPartName,
    subPartAverage,
    conversions,
  }
}

// ---------------------------------------------------------------------------
// Powder Special Instant Damage
// ---------------------------------------------------------------------------

export interface PowderSpecialDamageResult {
  average: number
  critAverage: number
  nonCritAverage: number
}

/**
 * Calculate powder special instant damage (Quake, Chain Lightning, Courage).
 * WynnBuilder formula from display.js:1363-1448:
 *   1. Creates conversion array with special's Damage% at element position
 *   2. Runs through calculateSpellDamage(stats, weapon, conversions, false, true, "0.Powder Special")
 *   3. For Courage (fire), divides out self-applied damage boost
 *   4. Computes crit-weighted average from dexterity
 */
export function calculatePowderSpecialDamage(
  weapon: Item,
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  powders: PowderAssignment[],
  element: Element,
  powerIndex: number,
  damMult?: Record<string, number>,
  ingredPowders?: number[],
  source?: DataSource,
): PowderSpecialDamageResult | null {
  if (!weapon.damage) return null

  const specialData = getPowderSpecialForElement(element, source)
  if (!specialData) return null

  // Only instant-damage specials have a "Damage" effect (Quake, Chain Lightning, Courage)
  const damageEffect = specialData.weaponEffects.find(e => e.label === 'Damage')
  if (!damageEffect) return null

  const damagePercent = damageEffect.values[powerIndex]

  // Build conversion array: [neutral, earth, thunder, water, fire, air]
  const conversions: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]
  const elemIdx = ELEMENT_TO_IDX[element] + 1 // +1 because index 0 is neutral
  conversions[elemIdx] = damagePercent

  // Get powdered weapon damages
  const baseDamages: [number, number][] = [
    [weapon.damage.neutral?.min ?? 0, weapon.damage.neutral?.max ?? 0],
    [weapon.damage.earth?.min ?? 0, weapon.damage.earth?.max ?? 0],
    [weapon.damage.thunder?.min ?? 0, weapon.damage.thunder?.max ?? 0],
    [weapon.damage.water?.min ?? 0, weapon.damage.water?.max ?? 0],
    [weapon.damage.fire?.min ?? 0, weapon.damage.fire?.max ?? 0],
    [weapon.damage.air?.min ?? 0, weapon.damage.air?.max ?? 0],
  ]
  const powderResult = applyWeaponPowders(baseDamages, powders, ingredPowders, source)

  // Pseudo-spell: no attack speed, spell scaling, base_spell=0
  const pseudoSpell: SpellDefinition = {
    name: 'Powder Special',
    base_spell: 0,
    manaCost: 0,
    display: 'Powder Special',
    use_atkspd: false,
    scaling: 'spell',
    parts: [],
  }

  const result = evaluateDamagePart(
    conversions,
    weapon,
    powderResult.damages.map(d => [d[0], d[1]] as [number, number]),
    [...powderResult.present],
    [...powderResult.hiddenNeutral] as [number, number],
    skillPoints,
    identifications,
    pseudoSpell,
    damMult,
    true,
    '0.Powder Special',
  )

  let normMin = result.totalMin
  let normMax = result.totalMax
  let critMin = result.critTotalMin
  let critMax = result.critTotalMax

  // WynnBuilder: if special has "Damage Boost" (Courage), divide out self-application
  // because the boost was already included in damMult but shouldn't apply to itself
  const damageBoostEffect = specialData.weaponEffects.find(e => e.label === 'Damage Boost')
  if (damageBoostEffect) {
    const boostDivisor = 1 + damageBoostEffect.values[powerIndex] / 100
    normMin /= boostDivisor
    normMax /= boostDivisor
    critMin /= boostDivisor
    critMax /= boostDivisor
  }

  const nonCritAverage = (normMin + normMax) / 2
  const critAverage = (critMin + critMax) / 2

  // Crit chance from dexterity
  const critChance = skillPointsToPercentage(skillPoints.dexterity)
  const average = (1 - critChance) * nonCritAverage + critChance * critAverage

  return { average, critAverage, nonCritAverage }
}
