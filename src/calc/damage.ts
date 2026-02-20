// Damage calculation engine
// Ported 1:1 from WynnBuilder's damage_calc.js and build_utils.js

import type { Item, SkillPoints, AttackSpeed, Element, DamageRange } from '../data/items'
import type { PowderAssignment } from '../store/buildStore'
import { POWDER_DATA } from '../data/powders'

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
  // DPS
  dps: number
  critDps: number
  attackSpeed: AttackSpeed
  attackSpeedMultiplier: number
}

export interface SpellDamageResult {
  spellName: string
  spellMultiplier: number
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
}

// Calculate melee damage using exact WynnBuilder pipeline
export function calculateMeleeDamage(
  weapon: Item,
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  powders: PowderAssignment[],
): DamageResult | null {
  if (!weapon.damage || !weapon.attackSpeed) return null

  const atkSpeed = weapon.attackSpeed
  const speedMultiplier = ATTACK_SPEED_MULTIPLIER[atkSpeed]

  // 1. Get base weapon damages [neutral, earth, thunder, water, fire, air]
  const baseDamages: [number, number][] = [
    [weapon.damage.neutral?.min ?? 0, weapon.damage.neutral?.max ?? 0],
    [weapon.damage.earth?.min ?? 0, weapon.damage.earth?.max ?? 0],
    [weapon.damage.thunder?.min ?? 0, weapon.damage.thunder?.max ?? 0],
    [weapon.damage.water?.min ?? 0, weapon.damage.water?.max ?? 0],
    [weapon.damage.fire?.min ?? 0, weapon.damage.fire?.max ?? 0],
    [weapon.damage.air?.min ?? 0, weapon.damage.air?.max ?? 0],
  ]

  // Add powder damages to weapon elements
  for (const powder of powders) {
    const pData = POWDER_DATA[powder.element]?.[powder.tier - 1]
    if (!pData) continue
    const elemIdx = ELEMENT_ORDER.indexOf(powder.element) + 1 // +1 for neutral offset
    baseDamages[elemIdx][0] += pData.minDamage
    baseDamages[elemIdx][1] += pData.maxDamage
  }

  // Track which elements are present
  const present = baseDamages.map(d => d[0] !== 0 || d[1] !== 0)

  // 2. Neutral conversion = 100% (melee uses 100% neutral, no elemental conversion)
  const damages: [number, number][] = baseDamages.map(d => [...d] as [number, number])

  // 3. Apply attack speed multiplier
  for (let i = 0; i < 6; i++) {
    damages[i][0] *= speedMultiplier
    damages[i][1] *= speedMultiplier
  }

  // 4. Additive damage (nDamAddMin etc. - from ability tree, not typically in basic items)
  // Skip for basic melee - ability tree handles this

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

    // Element-specific damage bonus
    let elemDmgPct = 0
    if (i > 0) {
      const elem = ELEMENT_ORDER[i - 1]
      elemDmgPct = (identifications[`${elem}Damage`] || 0) / 100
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
    if (present[i]) {
      // Element-specific raw (rarely present from basic items)
    }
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

  // 6. Strength (multiplicative) + crit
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
    const nMin = damages[i][0] * strBoost
    const nMax = damages[i][1] * strBoost
    const cMin = damages[i][0] * (strBoost + critMult)
    const cMax = damages[i][1] * (strBoost + critMult)

    damagesResult[elemKeys[i]] = { min: Math.round(nMin), max: Math.round(nMax) }
    normMin += nMin
    normMax += nMax
    critMin += cMin
    critMax += cMax
  }

  const normAvg = (normMin + normMax) / 2
  const critAvg = (critMin + critMax) / 2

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
    dps: Math.round(normAvg),
    critDps: Math.round(critAvg),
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
): number {
  const baseCosts = BASE_SPELL_COSTS[classType]
  if (!baseCosts) return 0
  const baseCost = baseCosts[spellIndex - 1]
  if (baseCost === undefined) return 0

  // Intelligence-based cost reduction
  // WynnBuilder formula: intel scales spell cost with factor 0.5/skpToPct(150)
  const maxIntelPct = skillPointsToPercentage(150)
  const intelPct = skillPointsToPercentage(skillPoints.intelligence)
  const intelReduction = maxIntelPct > 0 ? (0.5 * intelPct) / maxIntelPct : 0

  // Spell cost modifiers from items
  const spPct = (identifications[`spellCostPct${spellIndex}`] || 0) / 100
  const spRaw = identifications[`spellCostRaw${spellIndex}`] || 0

  // Apply: base * (1 - intelReduction) * (1 + pctMod) + rawMod, min 1
  const cost = baseCost * Math.max(0.01, 1 - intelReduction) * (1 + spPct) + spRaw
  return Math.max(1, Math.round(cost))
}

// Spell definitions per class - base spells from WynnBuilder's atree default_spells
// These are the base spells before ability tree modifications
export interface SpellDefinition {
  name: string
  base_spell: number // spell index (0=melee, 1-4=spells)
  parts: { name: string; multipliers: [number, number, number, number, number, number] }[]
  display: string
  manaCost: number // base mana/focus cost (0 = free)
}

export const CLASS_SPELLS: Record<string, SpellDefinition[]> = {
  warrior: [
    { name: 'Bash', base_spell: 1, manaCost: 0, display: 'Total Damage',
      parts: [{ name: 'Bash', multipliers: [130, 0, 0, 0, 0, 0] }] },
    { name: 'Charge', base_spell: 2, manaCost: 2, display: 'Total Damage',
      parts: [{ name: 'Charge', multipliers: [150, 0, 0, 0, 0, 0] }] },
    { name: 'Uppercut', base_spell: 3, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Uppercut', multipliers: [300, 0, 0, 0, 0, 0] }] },
    { name: 'War Scream', base_spell: 4, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'War Scream', multipliers: [50, 0, 0, 0, 0, 0] }] },
  ],
  archer: [
    { name: 'Arrow Storm', base_spell: 1, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Arrow Storm', multipliers: [400, 0, 0, 0, 0, 0] }] },
    { name: 'Escape', base_spell: 2, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Escape', multipliers: [100, 0, 0, 0, 0, 0] }] },
    { name: 'Arrow Bomb', base_spell: 3, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Arrow Bomb', multipliers: [160, 0, 0, 0, 20, 0] }] },
    { name: 'Arrow Shield', base_spell: 4, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Arrow Shield', multipliers: [100, 0, 0, 0, 0, 0] }] },
  ],
  mage: [
    { name: 'Heal', base_spell: 1, manaCost: 4, display: 'Total Heal',
      parts: [{ name: 'Heal', multipliers: [0, 0, 0, 0, 0, 0] }] },
    { name: 'Teleport', base_spell: 2, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Teleport', multipliers: [150, 0, 0, 0, 0, 0] }] },
    { name: 'Meteor', base_spell: 3, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Meteor', multipliers: [500, 0, 0, 0, 0, 0] }] },
    { name: 'Ice Snake', base_spell: 4, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Ice Snake', multipliers: [70, 0, 0, 30, 0, 0] }] },
  ],
  assassin: [
    { name: 'Spin Attack', base_spell: 1, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Spin Attack', multipliers: [150, 0, 0, 0, 0, 0] }] },
    { name: 'Vanish', base_spell: 2, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Vanish', multipliers: [0, 0, 0, 0, 0, 0] }] },
    { name: 'Multihit', base_spell: 3, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Multihit', multipliers: [300, 0, 0, 0, 0, 0] }] },
    { name: 'Smoke Bomb', base_spell: 4, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Smoke Bomb', multipliers: [100, 0, 0, 0, 0, 0] }] },
  ],
  shaman: [
    { name: 'Totem', base_spell: 1, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Totem', multipliers: [100, 0, 0, 0, 0, 0] }] },
    { name: 'Haul', base_spell: 2, manaCost: 3, display: 'Total Damage',
      parts: [{ name: 'Haul', multipliers: [150, 0, 0, 0, 0, 0] }] },
    { name: 'Aura', base_spell: 3, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Aura', multipliers: [200, 0, 0, 0, 0, 0] }] },
    { name: 'Uproot', base_spell: 4, manaCost: 4, display: 'Total Damage',
      parts: [{ name: 'Uproot', multipliers: [50, 0, 0, 100, 0, 0] }] },
  ],
}

// Calculate spell damage using WynnBuilder's exact pipeline
export function calculateSpellDamage(
  spell: SpellDefinition,
  weapon: Item,
  skillPoints: SkillPoints,
  identifications: Record<string, number>,
  powders: PowderAssignment[],
): SpellDamageResult | null {
  if (!weapon.damage) return null

  // Calculate total multiplier from all parts
  const totalMultipliers = [0, 0, 0, 0, 0, 0]
  for (const part of spell.parts) {
    for (let i = 0; i < 6; i++) {
      totalMultipliers[i] += part.multipliers[i]
    }
  }

  // If all zeros, it's a utility spell
  if (totalMultipliers.every(m => m === 0)) {
    return {
      spellName: spell.name,
      spellMultiplier: 0,
      neutral: { min: 0, max: 0 },
      earth: { min: 0, max: 0 },
      thunder: { min: 0, max: 0 },
      water: { min: 0, max: 0 },
      fire: { min: 0, max: 0 },
      air: { min: 0, max: 0 },
      totalMin: 0, totalMax: 0, totalAvg: 0,
      critTotalMin: 0, critTotalMax: 0, critTotalAvg: 0,
    }
  }

  // 1. Base weapon damages
  const baseDamages: [number, number][] = [
    [weapon.damage.neutral?.min ?? 0, weapon.damage.neutral?.max ?? 0],
    [weapon.damage.earth?.min ?? 0, weapon.damage.earth?.max ?? 0],
    [weapon.damage.thunder?.min ?? 0, weapon.damage.thunder?.max ?? 0],
    [weapon.damage.water?.min ?? 0, weapon.damage.water?.max ?? 0],
    [weapon.damage.fire?.min ?? 0, weapon.damage.fire?.max ?? 0],
    [weapon.damage.air?.min ?? 0, weapon.damage.air?.max ?? 0],
  ]

  // Add powder damages
  for (const powder of powders) {
    const pData = POWDER_DATA[powder.element]?.[powder.tier - 1]
    if (!pData) continue
    const elemIdx = ELEMENT_ORDER.indexOf(powder.element) + 1
    baseDamages[elemIdx][0] += pData.minDamage
    baseDamages[elemIdx][1] += pData.maxDamage
  }

  // 2. Apply conversions (spell multipliers act as conversions)
  // Neutral conversion = totalMultipliers[0] / 100
  let weaponMin = 0, weaponMax = 0
  for (const d of baseDamages) {
    weaponMin += d[0]
    weaponMax += d[1]
  }

  const neutralConvert = totalMultipliers[0] / 100
  const damages: [number, number][] = baseDamages.map(d => [d[0] * neutralConvert, d[1] * neutralConvert])
  const present = baseDamages.map(d => d[0] !== 0 || d[1] !== 0)

  // Apply elemental conversions using total weapon damage
  for (let i = 1; i <= 5; i++) {
    if (totalMultipliers[i] > 0) {
      const convFrac = totalMultipliers[i] / 100
      damages[i][0] += convFrac * weaponMin
      damages[i][1] += convFrac * weaponMax
      present[i] = true
    }
  }

  let totalConvert = neutralConvert
  for (let i = 1; i <= 5; i++) {
    if (totalMultipliers[i] > 0) {
      totalConvert += totalMultipliers[i] / 100
    }
  }

  // 3. Attack speed for spells (spells USE attack speed in WynnBuilder)
  const speedMultiplier = ATTACK_SPEED_MULTIPLIER[weapon.attackSpeed || 'normal']
  for (let i = 0; i < 6; i++) {
    damages[i][0] *= speedMultiplier
    damages[i][1] *= speedMultiplier
  }

  // 5. ID % boost
  const skill_boost = [0, ...SKP_ORDER.map((sk, idx) =>
    skillPointsToPercentage(skillPoints[sk]) * SKILLPOINT_DAMAGE_MULT[idx]
  )]

  const sdPct = (identifications['spellDamage'] || 0) / 100
  const damPctId = (identifications['damageBonus'] || 0) / 100
  const staticBoost = sdPct + damPctId

  let totalMin = 0, totalMax = 0
  const saveProp: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    saveProp.push([...damages[i]] as [number, number])
    totalMin += damages[i][0]
    totalMax += damages[i][1]

    let elemDmgPct = 0
    if (i > 0) {
      const elem = ELEMENT_ORDER[i - 1]
      elemDmgPct = (identifications[`${elem}Damage`] || 0) / 100
    }

    let rainbowPct = 0
    if (i > 0) {
      rainbowPct = (identifications['rainbowSpellDamage'] || 0) / 100
        + (identifications['rainbowDamage'] || 0) / 100
    }

    const damageBoost = 1 + skill_boost[i] + staticBoost + elemDmgPct + rainbowPct
    damages[i][0] *= damageBoost
    damages[i][1] *= damageBoost
  }

  // 5.2 Raw distribution
  const totalElemMin = totalMin - saveProp[0][0]
  const totalElemMax = totalMax - saveProp[0][1]

  const propRaw = (identifications['rawSpellDamage'] || 0) + (identifications['rawDamage'] || 0)
  const rainbowRaw = (identifications['rainbowRawSpellDamage'] || 0) + (identifications['rainbowRawDamage'] || 0)

  for (let i = 0; i < 6; i++) {
    let minBoost = 0, maxBoost = 0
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
    damages[i][0] += minBoost * totalConvert
    damages[i][1] += maxBoost * totalConvert
  }

  // 6. Strength + crit
  const strBoost = 1 + skill_boost[1]
  const critDamPct = identifications['criticalDamageBonus'] || 0
  const critMult = 1 + critDamPct / 100

  for (const d of damages) {
    if (d[0] < 0) d[0] = 0
    if (d[1] < 0) d[1] = 0
  }

  let normMin = 0, normMax = 0
  let critMinTotal = 0, critMaxTotal = 0
  const damagesResult: Record<string, DamageRange> = {}
  const elemKeys = ['neutral', ...ELEMENT_ORDER]

  for (let i = 0; i < 6; i++) {
    const nMin = damages[i][0] * strBoost
    const nMax = damages[i][1] * strBoost
    const cMin = damages[i][0] * (strBoost + critMult)
    const cMax = damages[i][1] * (strBoost + critMult)

    damagesResult[elemKeys[i]] = { min: Math.round(nMin), max: Math.round(nMax) }
    normMin += nMin
    normMax += nMax
    critMinTotal += cMin
    critMaxTotal += cMax
  }

  return {
    spellName: spell.name,
    spellMultiplier: totalConvert,
    neutral: damagesResult.neutral,
    earth: damagesResult.earth,
    thunder: damagesResult.thunder,
    water: damagesResult.water,
    fire: damagesResult.fire,
    air: damagesResult.air,
    totalMin: Math.round(normMin),
    totalMax: Math.round(normMax),
    totalAvg: Math.round((normMin + normMax) / 2),
    critTotalMin: Math.round(critMinTotal),
    critTotalMax: Math.round(critMaxTotal),
    critTotalAvg: Math.round((critMinTotal + critMaxTotal) / 2),
  }
}
