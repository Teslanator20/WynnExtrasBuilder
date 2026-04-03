// Combo damage totals engine — computes aggregate damage across a combo rotation
// Ported from WynnBuilder Beta: js/solver/pure/engine.js + pure/spell.js
//
// This file provides the combo scoring pipeline used by the solver's inner loop.
// It handles per-row boost tokens, DPS spells, melee time rows, qty multipliers,
// Blood Pact boost injection, and score dispatch.

import type { SolverStatMap, BoostEntry } from './boostRegistry'
import { applyComboRowBoosts, applySpellPropOverrides } from './boostRegistry'
import type { BoostToken, SolverTarget } from './solverEngine'
import type { HealthConfig, ManaHpSimResult } from './manaSimulation'
import {
  simulateComboManaHp, simulateComboManaFast, extractSliderNames,
  DEFAULT_HEALTH_CONFIG,
} from './manaSimulation'
import { BASE_DAMAGE_MULTIPLIER, ATTACK_SPEEDS, computeMeleeTimeHitsFromMap } from './gameRules'
import { skillPointsToPercentage } from './damage'

// ─── Types ──────────────────────────────────────────────────────────────────

export interface ParsedComboRow {
  qty: number
  spell: any                    // spell definition (with parts, base_spell, cost, scaling, etc.)
  boostTokens: BoostToken[]
  dmgExcl: boolean
  manaExcl: boolean
  pseudo?: string | null        // 'cancel_state:X' | 'mana_reset' | 'add_flat_mana'
  isMeleeTime?: boolean
  castTime?: number
  delay?: number
  recastPenaltyPerCast?: number
  dpsPerHitName?: string | null
  dpsHits?: number
  dpsHitsOverride?: number
  simQty?: number               // discrete qty for mana sim (rounded from qty)
}

export interface BpConfig {
  hpCasting: boolean
  healthConfig: HealthConfig
  boostRegistry: BoostEntry[]
  atreeMerged: Map<number, any> | null
  bpSliderName?: string | null
  stateSliderNames?: Record<string, string>
}

// ─── Spell Evaluation (Map-based, matching WB) ─────────────────────────────

/**
 * Compute spell cost from a Map-based statMap.
 * Reference: js/game/shared_game_stats.js:getSpellCost
 *
 * skillpoint_final_mult[2] = 0.5 / skillPointsToPercentage(150)
 */
const INT_FINAL_MULT = 0.5 / skillPointsToPercentage(150)

export function getSpellCostFromMap(stats: SolverStatMap, spell: any): number {
  const bs = spell.mana_derived_from ?? spell.base_spell
  const intReduction = skillPointsToPercentage(stats.get('int') ?? 0) * INT_FINAL_MULT
  let cost = spell.cost * (1 - intReduction)
  cost += (stats.get('spRaw' + bs) ?? 0)
  cost *= (1 + (stats.get('spPct' + bs) ?? 0) / 100)
  const finalPct = stats.get('spPct' + bs + 'Final') ?? 0
  return Math.max(1, cost * (1 + finalPct / 100))
}

/**
 * Get defense stats from a Map-based statMap.
 * Returns [totalHp, [ehp, ehpNoAgi], totalHpr, [ehpr, ehprNoAgi]]
 * Reference: js/game/shared_game_stats.js:getDefenseStats
 */
const DEF_FINAL_MULT = 0.867
const AGI_FINAL_MULT = 0.951

export function getDefenseStatsFromMap(stats: SolverStatMap): [number, [number, number], number, [number, number]] {
  const defPct = skillPointsToPercentage(stats.get('def') ?? 0) * DEF_FINAL_MULT
  const agiPct = skillPointsToPercentage(stats.get('agi') ?? 0) * AGI_FINAL_MULT
  let totalHp = (stats.get('hp') ?? 0) + (stats.get('hpBonus') ?? 0)
  if (totalHp < 5) totalHp = 5

  let defMult = 2 - (stats.get('classDef') ?? 1)
  const defMultMap = stats.get('defMult') as Map<string, number> | undefined
  if (defMultMap) {
    for (const [, v] of defMultMap) {
      defMult *= (1 - v / 100)
    }
  }
  const agiReduction = (100 - (stats.get('agiDef') ?? 90)) / 100
  const ehp = totalHp / ((agiReduction * agiPct + (1 - agiPct) * (1 - defPct)) * defMult)
  const ehpNoAgi = totalHp / ((1 - defPct) * defMult)

  const hprRaw = stats.get('hprRaw') ?? 0
  const hprPct = stats.get('hprPct') ?? 0
  const totalHpr = hprRaw < 0 ? Math.min(0, hprRaw - hprRaw * hprPct / 100) :
    hprRaw > 0 ? hprRaw + hprRaw * hprPct / 100 : 0
  const ehpr = totalHpr / ((agiReduction * agiPct + (1 - agiPct) * (1 - defPct)) * defMult)
  const ehprNoAgi = totalHpr / ((1 - defPct) * defMult)

  return [totalHp, [ehp, ehpNoAgi], totalHpr, [ehpr, ehprNoAgi]]
}

/**
 * Evaluate all parts of a spell, returning damage/heal results per part.
 * Reference: js/solver/pure/spell.js:_eval_spell_parts
 */
function evalSpellParts(
  stats: SolverStatMap,
  weapon: SolverStatMap,
  spell: any,
): { allResults: any[]; useSpell: boolean } {
  const useSpeed = spell.use_atkspd !== false
  const useSpell = (spell.scaling ?? 'spell') === 'spell'
  const spellResultMap = new Map<string, any>()
  for (const part of spell.parts) {
    spellResultMap.set(part.name, { type: 'need_eval', storePart: part })
  }

  function evalPart(partName: string): any {
    const dat = spellResultMap.get(partName)
    if (!dat || dat.type !== 'need_eval') return dat
    const part = dat.storePart
    const partId = spell.base_spell + '.' + part.name
    let result: any

    if ('multipliers' in part) {
      const useStr = part.use_str !== false
      const ignoredMults = part.ignored_mults || []
      const raw = calculateSpellDamageFromMap(
        stats, weapon, part.multipliers, useSpell, !useSpeed,
        partId, !useStr, ignoredMults,
      )
      result = { type: 'damage', normalTotal: raw[0], critTotal: raw[1] }
    } else if ('max_hp_heal_pct' in part) {
      const healMultMap = stats.get('healMult') as Map<string, number> | undefined
      let healMult = 1
      if (healMultMap) {
        for (const [k, v] of healMultMap) {
          if (!k.includes(':') || k.split(':')[1] === partId) healMult *= (1 + v / 100)
        }
      }
      const [totalHp] = getDefenseStatsFromMap(stats)
      result = { type: 'heal', healAmount: part.max_hp_heal_pct * totalHp * healMult }
    } else {
      result = { type: null, normalTotal: [0, 0], critTotal: [0, 0], healAmount: 0 }
      for (const [subName, hits] of Object.entries(part.hits as Record<string, number>)) {
        const sub = evalPart(subName)
        if (!sub) continue
        if (!result.type) result.type = sub.type
        if (sub.type === 'damage') {
          result.normalTotal[0] += sub.normalTotal[0] * hits
          result.normalTotal[1] += sub.normalTotal[1] * hits
          result.critTotal[0] += sub.critTotal[0] * hits
          result.critTotal[1] += sub.critTotal[1] * hits
        } else if (sub.type === 'heal') {
          result.healAmount += sub.healAmount * hits
        }
      }
    }
    result.name = part.name
    result.display = part.display !== false
    spellResultMap.set(partName, result)
    return result
  }

  return { allResults: spell.parts.map((p: any) => evalPart(p.name)), useSpell }
}

/**
 * Find the primary display result from evaluated spell parts.
 */
function findDisplayResult(spell: any, allResults: any[]): any {
  let displayResult = spell.display
    ? allResults.find((r: any) => r?.name === spell.display)
    : null
  if (!displayResult) {
    displayResult = [...allResults].reverse().find((r: any) => r?.display && r?.type === 'damage')
  }
  return displayResult
}

/**
 * Compute average damage per cast for a spell's display part, weighted by crit chance.
 * Reference: js/solver/pure/spell.js:computeSpellDisplayAvg
 */
export function computeSpellDisplayAvg(
  stats: SolverStatMap,
  weapon: SolverStatMap,
  spell: any,
  critChance: number,
): number {
  const { allResults } = evalSpellParts(stats, weapon, spell)
  const displayResult = findDisplayResult(spell, allResults)
  if (!displayResult || displayResult.type !== 'damage') return 0
  const nonCritAvg = (displayResult.normalTotal[0] + displayResult.normalTotal[1]) / 2
  const critAvg = (displayResult.critTotal[0] + displayResult.critTotal[1]) / 2
  return (1 - critChance) * nonCritAvg + critChance * critAvg
}

/**
 * Compute total healing output of a spell.
 * Reference: js/solver/pure/spell.js:computeSpellHealingTotal
 */
export function computeSpellHealingTotal(stats: SolverStatMap, spell: any): number {
  const spellResultMap = new Map<string, any>()
  for (const part of spell.parts) {
    spellResultMap.set(part.name, { type: 'need_eval', storePart: part })
  }
  function evalPart(partName: string): any {
    const dat = spellResultMap.get(partName)
    if (!dat || dat.type !== 'need_eval') return dat
    const part = dat.storePart
    const partId = spell.base_spell + '.' + part.name
    let result: any
    if ('max_hp_heal_pct' in part) {
      const healMultMap = stats.get('healMult') as Map<string, number> | undefined
      let healMult = 1
      if (healMultMap) {
        for (const [k, v] of healMultMap) {
          if (!k.includes(':') || k.split(':')[1] === partId) healMult *= (1 + v / 100)
        }
      }
      const [totalHp] = getDefenseStatsFromMap(stats)
      result = { type: 'heal', healAmount: part.max_hp_heal_pct * totalHp * healMult }
    } else if ('multipliers' in part) {
      result = { type: 'damage', healAmount: 0 }
    } else {
      result = { type: null, healAmount: 0 }
      for (const [subName, hits] of Object.entries(part.hits ?? {} as Record<string, number>)) {
        const sub = evalPart(subName)
        if (!sub) continue
        if (!result.type) result.type = sub.type
        result.healAmount += (sub.healAmount ?? 0) * (hits as number)
      }
    }
    result.name = part.name
    spellResultMap.set(partName, result)
    return result
  }
  const all = spell.parts.map((p: any) => evalPart(p.name))
  return all.reduce((sum: number, r: any) => sum + (r?.healAmount ?? 0), 0)
}

/**
 * For a DPS spell, find per-hit damage part and max hits.
 * Reference: js/solver/pure/spell.js:compute_dps_spell_hits_info
 */
export function computeDpsSpellHitsInfo(spell: any): { perHitName: string; maxHits: number } | null {
  if (!spell?.display) return null
  if (spell.display !== 'DPS' && !spell.display.endsWith(' DPS')) return null

  const byName = new Map<string, any>(spell.parts.map((p: any) => [p.name, p]))
  const leaf = spell.parts.find((p: any) => 'multipliers' in (p as Record<string, unknown>))
  if (!leaf) return null

  const dpsPart: any = byName.get(spell.display)
  if (!dpsPart || !dpsPart.hits) return null

  let totalPart: any = spell.parts.find((p: any) =>
    p !== dpsPart && p.hits && /\b(Total|Max)\b/i.test(p.name),
  )
  if (!totalPart) {
    totalPart = spell.parts.find((p: any) =>
      p !== dpsPart && p.hits && (dpsPart.name in (p.hits || {})),
    )
  }
  if (!totalPart) return null

  function countHitsToLeaf(partName: string): number {
    if (partName === leaf.name) return 1
    const p: any = byName.get(partName)
    if (!p || !p.hits) return 0
    let total = 0
    for (const [sub, count] of Object.entries(p.hits as Record<string, number>)) {
      total += count * countHitsToLeaf(sub)
    }
    return total
  }

  const maxHits = countHitsToLeaf(totalPart.name)
  if (maxHits <= 0) return null
  return { perHitName: leaf.name, maxHits }
}

// ─── Combo Damage Totals ────────────────────────────────────────────────────

/**
 * Compute combo damage totals across all rows.
 * Reference: js/solver/pure/engine.js:compute_combo_damage_totals
 */
export function computeComboDamageTotals(
  baseStats: SolverStatMap,
  weaponSm: SolverStatMap,
  parsedRows: ParsedComboRow[],
  critChance: number,
  registry: BoostEntry[],
  atreeMerged: Map<number, any> | null,
): { totalDamage: number; totalHealing: number } {
  let totalDamage = 0
  let totalHealing = 0

  for (const row of parsedRows) {
    const { qty, spell, boostTokens, dmgExcl, pseudo } = row
    if (!spell || qty <= 0 || pseudo) continue

    const { stats, propOverrides } = applyComboRowBoosts(baseStats, boostTokens, registry)
    const modSpell = applySpellPropOverrides(spell, propOverrides, atreeMerged)

    // DPS spell detection
    let effDpsName = row.dpsPerHitName ?? null
    let effDpsHits = row.dpsHits ?? 0
    if (!effDpsName) {
      const dpsInfo = computeDpsSpellHitsInfo(modSpell)
      if (dpsInfo) {
        effDpsName = dpsInfo.perHitName
        effDpsHits = row.dpsHitsOverride ?? dpsInfo.maxHits
      }
    }

    let perCast: number
    if (effDpsName) {
      const perHitSpell = { ...modSpell, display: effDpsName }
      perCast = computeSpellDisplayAvg(stats, weaponSm, perHitSpell, critChance) * effDpsHits
    } else {
      perCast = computeSpellDisplayAvg(stats, weaponSm, modSpell, critChance)
    }

    const effQty = row.isMeleeTime
      ? computeMeleeTimeHitsFromMap(qty, baseStats)
      : qty
    const rowDamage = dmgExcl ? 0 : perCast * effQty
    const healPerCast = computeSpellHealingTotal(stats, modSpell)
    const rowHealing = healPerCast * effQty

    totalDamage += rowDamage
    totalHealing += rowHealing
  }

  return { totalDamage, totalHealing }
}

// ─── Blood Pact Integration ────────────────────────────────────────────────

/**
 * Inject simulation-derived boost tokens (blood pact bonus, state values) into rows.
 * Reference: js/solver/pure/engine.js:inject_blood_pact_boosts
 */
export function injectBloodPactBoosts(
  parsedCombo: ParsedComboRow[],
  sim: ManaHpSimResult,
  bpSliderName: string | null,
  stateSliderNames: Record<string, string>,
): ParsedComboRow[] {
  const result: ParsedComboRow[] = []
  for (let i = 0; i < parsedCombo.length; i++) {
    const row = parsedCombo[i]
    const res = sim.rowResults[i]
    if (!res) { result.push(row); continue }
    const extra: BoostToken[] = []
    const hasManual = (n: string) => row.boostTokens.some(t => t.manual && t.name === n)
    if (res.bloodPactBonus > 0 && bpSliderName && !hasManual(bpSliderName)) {
      extra.push({ name: bpSliderName, value: Math.round(res.bloodPactBonus * 10) / 10, is_pct: true })
    }
    for (const [stateName, sliderName] of Object.entries(stateSliderNames)) {
      const val = res.stateValues?.[stateName] ?? 0
      if (val > 0 && !hasManual(sliderName)) {
        extra.push({ name: sliderName, value: Math.round(val), is_pct: false })
      }
    }
    if (extra.length === 0) { result.push(row); continue }
    result.push({ ...row, boostTokens: [...row.boostTokens, ...extra] })
  }
  return result
}

/**
 * Full combo damage evaluation with Blood Pact flow.
 * Reference: js/solver/pure/engine.js:eval_combo_damage_with_bp
 */
export function evalComboDamageWithBP(
  comboBase: SolverStatMap,
  weaponSm: SolverStatMap,
  parsedCombo: ParsedComboRow[],
  bpConfig: BpConfig,
  opts?: { cachedHpSim?: ManaHpSimResult | null },
): { totalDamage: number; totalHealing: number; hpSim: ManaHpSimResult | null } {
  const { hpCasting, healthConfig, boostRegistry, atreeMerged } = bpConfig
  const crit = skillPointsToPercentage(comboBase.get('dex') || 0)
  let damageRows = parsedCombo
  let hpSim: ManaHpSimResult | null = null

  if (hpCasting && healthConfig) {
    const hasTranscendence = comboBase.get('activeMajorIDs')?.has('ARCANES') ?? false
    hpSim = opts?.cachedHpSim ?? simulateComboManaHp(
      parsedCombo, comboBase, healthConfig, hasTranscendence, boostRegistry,
    )

    const bpName = bpConfig.bpSliderName ?? (healthConfig.damageBoost?.sliderName ?? null)
    const ssn = bpConfig.stateSliderNames ?? extractSliderNames(healthConfig).stateSliderNames
    damageRows = injectBloodPactBoosts(parsedCombo, hpSim, bpName, ssn)
  }

  const result = computeComboDamageTotals(
    comboBase, weaponSm, damageRows, crit, boostRegistry, atreeMerged,
  )

  return { totalDamage: result.totalDamage, totalHealing: result.totalHealing, hpSim }
}

/**
 * Evaluate combo healing across all rows.
 * Reference: js/solver/pure/engine.js:eval_combo_healing
 */
export function evalComboHealing(
  parsedCombo: ParsedComboRow[],
  comboBase: SolverStatMap,
  registry: BoostEntry[],
): number {
  let total = 0
  for (const row of parsedCombo) {
    if (row.pseudo) continue
    const { qty, spell, boostTokens } = row
    if (!spell || qty <= 0) continue
    const { stats } = applyComboRowBoosts(comboBase, boostTokens, registry)
    const effQty = row.isMeleeTime
      ? computeMeleeTimeHitsFromMap(qty, comboBase)
      : qty
    total += computeSpellHealingTotal(stats, spell) * effQty
  }
  return total
}

/**
 * Evaluate mana/HP feasibility for a combo.
 * Reference: js/solver/pure/engine.js:eval_combo_mana_check
 */
export function evalComboManaCheck(opts: {
  parsedCombo: ParsedComboRow[]
  comboBase: SolverStatMap
  hpCasting: boolean
  comboTime: number
  allowDowntime: boolean
  healthConfig: HealthConfig
  boostRegistry: BoostEntry[]
  useFastSim?: boolean
}): { passed: boolean; sim: ManaHpSimResult | null } {
  const comboTime = opts.comboTime ?? 0
  if (!comboTime && !opts.hpCasting) return { passed: true, sim: null }

  const hc = opts.healthConfig ?? DEFAULT_HEALTH_CONFIG
  const hasTranscendence = opts.comboBase.get('activeMajorIDs')?.has('ARCANES') ?? false

  // BP builds: full simulation
  if (opts.hpCasting && hc.healthCost > 0) {
    const sim = simulateComboManaHp(
      opts.parsedCombo, opts.comboBase, hc, hasTranscendence, opts.boostRegistry,
    )
    if (sim.rowResults.some(r => r.hpWarning)) return { passed: false, sim }
    return { passed: true, sim }
  }

  // Non-BP builds: fast or full sim
  if (opts.useFastSim) {
    const sim = simulateComboManaFast(
      opts.parsedCombo, opts.comboBase, hc, hasTranscendence, opts.boostRegistry,
    )
    if (sim.hasHpWarning) return { passed: false, sim: sim as any }
    if (opts.allowDowntime) return { passed: sim.endMana > 0, sim: sim as any }
    return { passed: (sim.startMana - sim.endMana) <= 5, sim: sim as any }
  }

  const sim = simulateComboManaHp(
    opts.parsedCombo, opts.comboBase, hc, hasTranscendence, opts.boostRegistry,
  )
  if (sim.rowResults.some(r => r.hpWarning)) return { passed: false, sim }
  if (opts.allowDowntime) return { passed: sim.endMana > 0, sim }
  return { passed: (sim.startMana - sim.endMana) <= 5, sim }
}

// ─── Score Dispatch ─────────────────────────────────────────────────────────

/**
 * Route to the correct scoring evaluator based on target.
 * Reference: js/solver/pure/engine.js:eval_score_dispatch
 */
export function evalScoreDispatch(
  scoringTarget: SolverTarget | string,
  comboBase: SolverStatMap,
  evalDamageFn: () => number,
  evalHealingFn: () => number,
): number {
  const target = scoringTarget ?? 'combo_damage'
  if (target === 'combo_damage') return evalDamageFn()
  if (target === 'total_healing') return evalHealingFn()
  return evalIndirectStat(comboBase, target)
}

/**
 * Evaluate an indirect/derived stat from a statMap.
 * Reference: js/solver/pure/engine.js:eval_indirect_stat
 */
export function evalIndirectStat(stats: SolverStatMap, stat: string): number {
  if (stat === 'ehp') return getDefenseStatsFromMap(stats)[1][0]
  if (stat === 'ehp_no_agi') return getDefenseStatsFromMap(stats)[1][1]
  if (stat === 'total_hp') return getDefenseStatsFromMap(stats)[0]
  if (stat === 'hpr') return getDefenseStatsFromMap(stats)[2]
  if (stat === 'ehpr') return getDefenseStatsFromMap(stats)[3][0]
  return stats.get(stat) ?? 0
}

// ─── Map-based Spell Damage Calculation ─────────────────────────────────────
// This is a faithful port of WB's calculateSpellDamage from damage_calc.js
// operating on SolverStatMaps for exact parity.

const DAMAGE_KEYS = ['nDam_', 'eDam_', 'tDam_', 'wDam_', 'fDam_', 'aDam_']
const DAMAGE_ELEMENTS = ['n', 'e', 't', 'w', 'f', 'a']
const SKP_ELEMENTS = ['e', 't', 'w', 'f', 'a']
const SKILLPOINT_DAMAGE_MULT = [1, 1, 1, 0.867, 0.951]

function calculateSpellDamageFromMap(
  stats: SolverStatMap,
  weapon: SolverStatMap,
  conversions: number[],
  useSpellDamage: boolean,
  ignoreSpeed: boolean,
  partFilter: string | undefined,
  ignoreStr: boolean,
  ignoredMults: string[],
): [minMax: [number, number], critMinMax: [number, number], perElem: number[][], conversionsOut: number[]] {
  // 1. Get weapon damage (nDam_, eDam_, etc.)
  const weaponDamages: [number, number][] = DAMAGE_KEYS.map(k => {
    const v = weapon.get(k)
    if (!v) return [0, 0]
    // Crafted: v = [[min_low, min_high], [max_low, max_high]], use max
    if (Array.isArray(v[0])) return v[1] as [number, number]
    return v as [number, number]
  })
  const present = [...(weapon.get('damPresent') ?? [false, false, false, false, false, false])]

  // 2. Apply conversions
  const convs = [...conversions]
  if (partFilter !== undefined) {
    const convPostfix = ':' + partFilter
    for (let i = 0; i < DAMAGE_ELEMENTS.length; i++) {
      const statName = DAMAGE_ELEMENTS[i] + 'ConvBase' + convPostfix
      if (stats.has(statName)) convs[i] += stats.get(statName)
    }
  }
  for (let i = 0; i < DAMAGE_ELEMENTS.length; i++) {
    const statName = DAMAGE_ELEMENTS[i] + 'ConvBase'
    if (stats.has(statName)) convs[i] += stats.get(statName)
  }

  // 2.1. Neutral conversion
  const neutralConvert = convs[0] / 100
  let damages: [number, number][] = []
  if (neutralConvert === 0) {
    for (let i = 0; i < 6; i++) present[i] = false
  }
  let weaponMin = 0, weaponMax = 0
  for (const damage of weaponDamages) {
    damages.push([damage[0] * neutralConvert, damage[1] * neutralConvert])
    weaponMin += damage[0]
    weaponMax += damage[1]
  }

  // 2.2. Elemental conversions (add from neutral)
  for (let i = 1; i < 6; i++) {
    if (convs[i] > 0) {
      damages[i][0] += weaponMin * convs[i] / 100
      damages[i][1] += weaponMax * convs[i] / 100
      present[i] = true
    }
  }

  // 2.3. Neutral remainder injection
  const totalConvPct = convs.reduce((a, b) => a + Math.max(0, b), 0)
  if (totalConvPct > 0 && totalConvPct < 100) {
    const remainder = (100 - totalConvPct) / 100
    damages[0][0] += weaponMin * remainder
    damages[0][1] += weaponMax * remainder
    present[0] = true
  }

  // 3. Attack speed multiplier
  if (!ignoreSpeed) {
    const atkSpd = weapon.get('atkSpd') || 'NORMAL'
    let atkSpdIdx = ATTACK_SPEEDS.indexOf(atkSpd as any)
    atkSpdIdx += (stats.get('atkTier') ?? 0)
    atkSpdIdx = Math.max(0, Math.min(6, atkSpdIdx))
    const mult = BASE_DAMAGE_MULTIPLIER[atkSpdIdx]
    for (let i = 0; i < 6; i++) {
      damages[i][0] *= mult
      damages[i][1] *= mult
    }
  }

  // 4. Additive damage bonuses
  for (let i = 0; i < 6; i++) {
    if (!present[i]) continue
    const addMin = stats.get(DAMAGE_ELEMENTS[i] + 'DamAddMin') ?? 0
    const addMax = stats.get(DAMAGE_ELEMENTS[i] + 'DamAddMax') ?? 0
    if (addMin !== 0 || addMax !== 0) {
      damages[i][0] += addMin
      damages[i][1] += addMax
    }
  }

  // 5. ID % boost (skill point + static + element-specific)
  const damagesBoost: [number, number][] = []
  for (let i = 0; i < 6; i++) {
    if (!present[i]) {
      damagesBoost.push([0, 0])
      continue
    }
    const idx = i === 0 ? -1 : i - 1 // element index for SP (0=e,1=t,2=w,3=f,4=a)
    let skillBoost = 0
    if (idx >= 0) {
      const sp = stats.get(SKP_ELEMENTS[idx]) ?? 0
      skillBoost = skillPointsToPercentage(sp) * SKILLPOINT_DAMAGE_MULT[idx]
    }
    // Static boost
    const sdOrMd = useSpellDamage ? 'sdPct' : 'mdPct'
    const damPct = stats.get('damPct') ?? 0
    const staticBoost = ((stats.get(sdOrMd) ?? 0) + damPct) / 100

    // Element-specific
    let elemBoost = 0
    if (i > 0) {
      const ePct = DAMAGE_ELEMENTS[i] + 'DamPct'
      const eSpecific = DAMAGE_ELEMENTS[i] + (useSpellDamage ? 'SdPct' : 'MdPct')
      const rPct = useSpellDamage ? 'rSdPct' : 'rMdPct'
      const rDamPct = 'rDamPct'
      elemBoost = ((stats.get(ePct) ?? 0) + (stats.get(eSpecific) ?? 0)
        + (stats.get(rPct) ?? 0) + (stats.get(rDamPct) ?? 0)) / 100
    } else {
      // Neutral
      const nPct = 'nDamPct'
      const nSpecific = useSpellDamage ? 'nSdPct' : 'nMdPct'
      elemBoost = ((stats.get(nPct) ?? 0) + (stats.get(nSpecific) ?? 0)) / 100
    }

    const totalBoost = 1 + skillBoost + staticBoost + elemBoost
    damagesBoost.push([damages[i][0] * totalBoost, damages[i][1] * totalBoost])
  }

  // 6. Strength multiplier
  let strBoost = 1
  if (!ignoreStr) {
    strBoost = 1 + skillPointsToPercentage(stats.get('str') ?? 0)
  }
  for (let i = 0; i < 6; i++) {
    damagesBoost[i][0] *= strBoost
    damagesBoost[i][1] *= strBoost
  }

  // 7. Multiplicative damage (damMult)
  const damMultMap = stats.get('damMult') as Map<string, number> | undefined
  if (damMultMap) {
    for (const [key, value] of damMultMap) {
      if (ignoredMults.includes(key)) continue
      // Check part filter
      if (key.includes(':')) {
        const partId = key.split(':')[1]
        if (partFilter && partId !== partFilter) continue
      }
      // Check element qualifier
      let elemFilter = -1
      if (key.includes(';')) {
        const qualifier = key.split(';')[1]
        if (qualifier === 'm' && useSpellDamage) continue
        if (qualifier === 's' && !useSpellDamage) continue
        const elemIdx = DAMAGE_ELEMENTS.indexOf(qualifier)
        if (elemIdx >= 0) elemFilter = elemIdx
      }
      const mult = 1 + value / 100
      if (elemFilter >= 0) {
        damagesBoost[elemFilter][0] *= mult
        damagesBoost[elemFilter][1] *= mult
      } else {
        for (let i = 0; i < 6; i++) {
          damagesBoost[i][0] *= mult
          damagesBoost[i][1] *= mult
        }
      }
    }
  }

  // 8. Critical damage multiplier
  const critDamPct = stats.get('critDamPct') ?? 0
  const critMult = ignoreStr ? 1 : (1 + critDamPct / 100)

  // 9. Raw damage bonus (proportional distribution)
  const sdOrMdRaw = useSpellDamage ? 'sdRaw' : 'mdRaw'
  const damRaw = stats.get('damRaw') ?? 0
  const genericRaw = (stats.get(sdOrMdRaw) ?? 0) + damRaw

  // Total for proportion calculation
  let totalMin = 0, totalMax = 0
  for (let i = 0; i < 6; i++) {
    totalMin += Math.max(0, damagesBoost[i][0])
    totalMax += Math.max(0, damagesBoost[i][1])
  }

  for (let i = 0; i < 6; i++) {
    if (!present[i]) continue
    // Element-specific raw
    let elemRaw = 0
    if (i > 0) {
      const eRaw = DAMAGE_ELEMENTS[i] + (useSpellDamage ? 'SdRaw' : 'MdRaw')
      const eDamRaw = DAMAGE_ELEMENTS[i] + 'DamRaw'
      const rRaw = useSpellDamage ? 'rSdRaw' : 'rMdRaw'
      const rDamRaw = 'rDamRaw'
      elemRaw = (stats.get(eRaw) ?? 0) + (stats.get(eDamRaw) ?? 0)
        + (stats.get(rRaw) ?? 0) + (stats.get(rDamRaw) ?? 0)
    } else {
      elemRaw = (stats.get(useSpellDamage ? 'nSdRaw' : 'nMdRaw') ?? 0)
        + (stats.get('nDamRaw') ?? 0)
    }

    // Proportional generic raw
    const ratioMin = totalMin > 0 ? Math.max(0, damagesBoost[i][0]) / totalMin : 0
    const ratioMax = totalMax > 0 ? Math.max(0, damagesBoost[i][1]) / totalMax : (ratioMin > 0 ? ratioMin : 0)
    damagesBoost[i][0] += elemRaw + genericRaw * ratioMin
    damagesBoost[i][1] += elemRaw + genericRaw * ratioMax
  }

  // 10. Compute totals
  let normalMin = 0, normalMax = 0
  let critMin = 0, critMax = 0
  const perElem: number[][] = []
  const conversionsOut: number[] = []

  for (let i = 0; i < 6; i++) {
    const nMin = Math.max(0, damagesBoost[i][0])
    const nMax = Math.max(0, damagesBoost[i][1])
    normalMin += nMin
    normalMax += nMax
    const cMin = nMin * critMult
    const cMax = nMax * critMult
    critMin += cMin
    critMax += cMax
    perElem.push([nMin, nMax, cMin, cMax])
    conversionsOut.push(present[i] ? convs[i] : 0)
  }

  return [[normalMin, normalMax], [critMin, critMax], perElem, conversionsOut]
}
