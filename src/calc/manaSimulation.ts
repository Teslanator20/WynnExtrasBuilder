// Mana/HP simulation — Blood Pact, buff states, recast penalties
// Ported from WynnBuilder Beta: js/solver/pure/simulate.js

import type { SolverStatMap, BoostEntry } from './boostRegistry'
import { applyComboRowBoosts } from './boostRegistry'
import type { ParsedComboRow } from './comboDamage'
import { getSpellCostFromMap } from './comboDamage'
import { skillPointsToPercentage } from './damage'
import {
  HIDDEN_BASE_HPR, HPR_TICK_SECONDS, BASE_MANA_REGEN, MANA_TICK_SECONDS,
  SPELL_CAST_TIME, SPELL_CAST_DELAY, RECAST_MANA_PENALTY,
  ATTACK_SPEEDS, BASE_DAMAGE_MULTIPLIER, rawToPct, computeWallDt,
  computeMeleeTimeHitsFromMap,
} from './gameRules'

// ─── Types ──────────────────────────────────────────────────────────────────

export interface HealthConfig {
  hpCasting: boolean
  healthCost: number          // % of max HP per cast
  damageBoost: {              // Blood Pact slider bounds
    min: number
    max: number
    sliderName: string
  } | null
  buffStates: BuffState[]
  exitTriggers: ExitTrigger[]
}

export interface BuffState {
  stateName: string
  activateOn?: { spell?: number }
  deactivate?: any
  sliderName: string
  tracking?: string           // 'hp_loss_pct' etc.
  suppressHealing?: boolean
  spellRateField?: string | null
  spellFlatField?: string | null
}

export interface ExitTrigger {
  on: string
  state: string
  effect: string
  value: number
  cooldown?: number
  sliderName?: string
}

export interface RowResult {
  bloodPactBonus: number
  stateValues: Record<string, number>
  hpWarning: boolean
  manaWarning: boolean
}

export interface ManaHpSimResult {
  endMana: number
  startMana: number
  maxMana: number
  endHp: number
  maxHp: number
  rowResults: RowResult[]
  spellCosts: { name: string; qty: number; cost: number; recastPenalty: number }[]
  totalManaCost: number
  meleeHits: number
  recastPenaltyTotal: number
}

export interface ManaFastResult {
  startMana: number
  endMana: number
  maxMana: number
  hasHpWarning: boolean
  hasManaWarning: boolean
}

export const DEFAULT_HEALTH_CONFIG: HealthConfig = Object.freeze({
  hpCasting: false,
  healthCost: 0,
  damageBoost: null,
  buffStates: [],
  exitTriggers: [],
})

// ─── Health Config Extraction ───────────────────────────────────────────────

/**
 * Extract health-related ability config from merged atree.
 * Reference: js/solver/pure/simulate.js:extract_health_config
 */
export function extractHealthConfig(atreeMerged: Map<number, any> | null): HealthConfig {
  const config: HealthConfig = {
    hpCasting: false,
    healthCost: 0,
    damageBoost: null,
    buffStates: [],
    exitTriggers: [],
  }
  if (!atreeMerged) return config

  for (const [, abil] of atreeMerged) {
    const props = abil.properties

    // HP casting (Blood Pact): inferred from health_cost property
    if (props?.health_cost != null) {
      config.hpCasting = true
      let healthCost = props.health_cost
      // Apply prop modifications (e.g. Haemorrhage's -0.115)
      for (const effect of abil.effects) {
        if (effect.type === 'raw_stat' && !effect.toggle) {
          for (const bonus of (effect.bonuses ?? [])) {
            if (bonus.type === 'prop' && bonus.name === 'health_cost')
              healthCost += bonus.value
          }
        }
      }
      config.healthCost = healthCost
      // Find Blood Pact slider for damage boost
      for (const effect of abil.effects) {
        if (effect.type === 'stat_scaling' && effect.slider && effect.slider_name) {
          config.damageBoost = {
            min: effect.slider_min ?? 0,
            max: effect.slider_max ?? 0,
            sliderName: effect.slider_name,
          }
          break
        }
      }
    }

    // Buff states
    for (const effect of abil.effects) {
      if (effect.type === 'buff_state') {
        config.buffStates.push({
          stateName: effect.state_name,
          activateOn: effect.activate_on,
          deactivate: effect.deactivate,
          sliderName: effect.state_name,
          tracking: effect.tracking,
          suppressHealing: effect.suppress_healing ?? false,
          spellRateField: effect.spell_rate_field ?? null,
          spellFlatField: effect.spell_flat_field ?? null,
        })
      }
    }

    // Triggers
    for (const effect of abil.effects) {
      if (effect.type === 'trigger') {
        config.exitTriggers.push(effect as ExitTrigger)
      }
    }
  }

  // Broaden hp_casting: also true if any add_spell_prop injects hp_cost
  if (!config.hpCasting) {
    for (const [, abil] of atreeMerged) {
      for (const effect of abil.effects) {
        if (effect.type === 'add_spell_prop' && (effect.hp_cost ?? 0) > 0) {
          config.hpCasting = true
          break
        }
      }
      if (config.hpCasting) break
    }
  }

  return config
}

/**
 * Extract slider names from health config.
 * Reference: js/solver/pure/simulate.js:extract_slider_names
 */
export function extractSliderNames(healthConfig: HealthConfig | null): {
  bpSliderName: string | null
  stateSliderNames: Record<string, string>
} {
  const bpSliderName = healthConfig?.damageBoost?.sliderName ?? null
  const stateSliderNames: Record<string, string> = {}
  for (const bs of (healthConfig?.buffStates ?? [])) {
    if (bs.sliderName) stateSliderNames[bs.stateName] = bs.sliderName
  }
  return { bpSliderName, stateSliderNames }
}

// ─── Recast Penalties ───────────────────────────────────────────────────────

/**
 * Compute per-row recast_penalty_per_cast for a parsed combo sequence.
 * Mutates each row's recastPenaltyPerCast field in-place.
 * Reference: js/solver/pure/simulate.js:compute_recast_penalties
 */
export function computeRecastPenalties(rows: ParsedComboRow[]): void {
  const penaltyPer = RECAST_MANA_PENALTY
  let lastBase: number | null = null
  let consec = 0
  let penalty = 0

  for (const row of rows) {
    if (row.pseudo) {
      if (row.pseudo === 'mana_reset' && !row.manaExcl) {
        lastBase = null; consec = 0; penalty = 0
      }
      continue
    }
    const { spell, manaExcl } = row
    const simQty = row.simQty ?? Math.round(row.qty)
    row.recastPenaltyPerCast = 0
    if (!spell || simQty <= 0 || manaExcl || spell.cost == null) continue
    const rcBase = spell.mana_derived_from ?? spell.base_spell
    if (rcBase === 0) continue

    let rowPenalty = 0
    let isSwitch = false
    if (rcBase !== lastBase) {
      isSwitch = true
      if (consec <= 1) penalty = 0; else penalty += 1
      consec = 0
      lastBase = rcBase
    }
    if (isSwitch && penalty > 0) {
      rowPenalty = penalty * penaltyPer
      penalty = 0; consec = 1
      const remaining = simQty - 1
      if (remaining > 0) {
        const freeRemaining = Math.min(remaining, 1)
        const penaltyRemaining = remaining - freeRemaining
        if (penaltyRemaining > 0) {
          rowPenalty += penaltyPer * penaltyRemaining * (penaltyRemaining + 1) / 2
          penalty = penaltyRemaining
        }
        consec += remaining
      }
    } else if (penalty > 0) {
      rowPenalty = penaltyPer * (simQty * penalty + simQty * (simQty + 1) / 2)
      penalty += simQty
      consec += simQty
    } else {
      const freeCasts = Math.max(0, Math.min(simQty, 2 - consec))
      const penaltyCasts = simQty - freeCasts
      if (penaltyCasts > 0) {
        rowPenalty = penaltyPer * penaltyCasts * (penaltyCasts + 1) / 2
        penalty = penaltyCasts
      }
      consec += simQty
    }
    row.recastPenaltyPerCast = simQty > 0 ? rowPenalty / simQty : 0
  }
}

// ─── Full Mana/HP Simulation ────────────────────────────────────────────────

/**
 * Full mana+HP simulation for Blood Pact / Bak'al's Grasp / Corruption.
 * Reference: js/solver/pure/simulate.js:simulate_combo_mana_hp
 */
export function simulateComboManaHp(
  rows: ParsedComboRow[],
  baseStats: SolverStatMap,
  healthConfig: HealthConfig,
  hasTranscendence: boolean,
  boostRegistry: BoostEntry[],
): ManaHpSimResult {
  const mr = baseStats.get('mr') ?? 0
  const ms = baseStats.get('ms') ?? 0
  const itemMana = baseStats.get('maxMana') ?? 0
  const intMana = Math.floor(skillPointsToPercentage(baseStats.get('int') ?? 0) * 100)
  const startMana = 100 + itemMana + intMana
  const maxMana = startMana

  const baseHp = baseStats.get('hp') ?? 0
  const hpBonus = baseStats.get('hpBonus') ?? 0
  const maxHp = Math.max(5, baseHp + hpBonus)
  const hprRaw = baseStats.get('hprRaw') ?? 0
  const hprPct = baseStats.get('hprPct') ?? 0
  const totalHpr = rawToPct(hprRaw, hprPct / 100)
  const hprTick = totalHpr + HIDDEN_BASE_HPR
  const mrPerSec = (mr + BASE_MANA_REGEN) / MANA_TICK_SECONDS

  const healthCostPct = healthConfig.healthCost

  // Mana steal setup
  let adjAtkSpd = ATTACK_SPEEDS.indexOf(baseStats.get('atkSpd') as any)
    + (baseStats.get('atkTier') ?? 0)
  adjAtkSpd = Math.max(0, Math.min(6, adjAtkSpd))
  const msPerHit = ms > 0 ? ms / 3 / BASE_DAMAGE_MULTIPLIER[adjAtkSpd] : 0

  // Buff state tracking
  const activeStates: Record<string, { active: boolean; value: number }> = {}
  for (const bs of healthConfig.buffStates) {
    activeStates[bs.stateName] = { active: false, value: 0 }
  }
  const stateMeleeHits: Record<string, number> = {}
  for (const bs of healthConfig.buffStates) {
    stateMeleeHits[bs.stateName] = 0
  }

  // Melee cooldown tracking
  const meleePeriod = 1 / BASE_DAMAGE_MULTIPLIER[adjAtkSpd]
  let meleeCdRemaining = 0

  // State
  let mana = startMana
  let hp = maxHp
  let elapsedTime = 0

  const rowResults: RowResult[] = []
  const spellCosts: { name: string; qty: number; cost: number; recastPenalty: number }[] = []
  let totalManaCost = 0
  let meleeHits = 0
  let recastPenaltyTotal = 0

  for (const row of rows) {
    const { qty, spell, boostTokens, manaExcl, pseudo,
      recastPenaltyPerCast = 0, castTime: rowCastTime, delay: rowDelay } = row

    // Cancel state pseudo-spell
    if (pseudo?.startsWith('cancel_state:')) {
      const stateName = pseudo.slice('cancel_state:'.length)
      const st = activeStates[stateName]
      if (st?.active && !manaExcl) {
        for (const trigger of healthConfig.exitTriggers) {
          if (trigger.state === stateName && trigger.on === 'exit') {
            hp = applyExitTrigger(trigger, st.value, maxHp, hp,
              boostTokens, stateMeleeHits[stateName], elapsedTime)
          }
        }
        st.active = false; st.value = 0
        stateMeleeHits[stateName] = 0
      }
      rowResults.push({ bloodPactBonus: 0, stateValues: snapshotStates(activeStates), hpWarning: false, manaWarning: false })
      continue
    }

    // Mana Reset pseudo-spell
    if (pseudo === 'mana_reset') {
      rowResults.push({ bloodPactBonus: 0, stateValues: snapshotStates(activeStates), hpWarning: false, manaWarning: false })
      continue
    }

    // Add Flat Mana pseudo-spell
    if (pseudo === 'add_flat_mana') {
      if (!manaExcl && qty !== 0) {
        mana = Math.max(0, Math.min(maxMana, mana + qty))
      }
      rowResults.push({ bloodPactBonus: 0, stateValues: snapshotStates(activeStates), hpWarning: false, manaWarning: false })
      continue
    }

    if (qty <= 0 || !spell) {
      rowResults.push({ bloodPactBonus: 0, stateValues: snapshotStates(activeStates), hpWarning: false, manaWarning: false })
      continue
    }

    // Mana-excluded rows
    if (manaExcl) {
      if (spell.scaling === 'melee') {
        meleeHits += row.isMeleeTime
          ? Math.round(computeMeleeTimeHitsFromMap(qty, baseStats, rowDelay ?? SPELL_CAST_DELAY))
          : Math.round(qty)
      }
      rowResults.push({ bloodPactBonus: 0, stateValues: snapshotStates(activeStates), hpWarning: false, manaWarning: false })
      continue
    }

    // Get spell cost using boosted stats
    const { stats: rowStats } = applyComboRowBoosts(baseStats, boostTokens, boostRegistry)
    const costPer = spell.cost != null ? getSpellCostFromMap(rowStats, spell) : 0
    const isSpell = spell.cost != null
    const isMeleeScaling = spell.scaling === 'melee'
    const recastBase = spell.mana_derived_from ?? spell.base_spell
    const isMelee = recastBase === 0

    const effCastTime = isMelee ? 0 : (rowCastTime ?? SPELL_CAST_TIME)
    const effDelay = rowDelay ?? SPELL_CAST_DELAY

    const simQty = row.isMeleeTime
      ? Math.round(computeMeleeTimeHitsFromMap(qty, baseStats, effDelay))
      : Math.round(qty)
    if (isMeleeScaling) meleeHits += simQty
    recastPenaltyTotal += recastPenaltyPerCast * simQty

    let rowBloodTotal = 0
    let rowBloodCasts = 0
    let hpWarning = false
    let manaWarning = false
    let rowManaCost = 0

    for (let c = 0; c < simQty; c++) {
      // Wall-clock time advancement
      const dt = computeWallDt(isMelee, isSpell, meleeCdRemaining, meleePeriod, effCastTime, effDelay)
      const wallDt = dt.wallDt
      meleeCdRemaining = dt.meleeCd

      if (wallDt > 0) {
        const prevTime = elapsedTime
        elapsedTime += wallDt

        // Mana regen
        mana = Math.min(maxMana, mana + mrPerSec * wallDt)

        // HP regen tick check (suppressed by active buff states)
        const anySuppress = healthConfig.buffStates.some(
          bs => bs.suppressHealing && activeStates[bs.stateName]?.active,
        )
        if (!anySuppress) {
          const prevTicks = Math.floor(prevTime / HPR_TICK_SECONDS)
          const curTicks = Math.floor(elapsedTime / HPR_TICK_SECONDS)
          if (curTicks > prevTicks) {
            hp = Math.min(maxHp, hp + hprTick * (curTicks - prevTicks))
          }
        }
      }

      // Melee hit tracking for states
      if (isMeleeScaling) {
        for (const bs of healthConfig.buffStates) {
          if (activeStates[bs.stateName]?.active) {
            stateMeleeHits[bs.stateName] += 1
          }
        }
      }

      // Mana steal from melee hits
      if (isMeleeScaling && msPerHit > 0) {
        mana = Math.min(maxMana, mana + msPerHit)
      }

      // Spell-level HP cost & state tracking (Massacre / Mindless Slaughter)
      for (const bs of healthConfig.buffStates) {
        const st = activeStates[bs.stateName]
        if (!st?.active) continue
        if (bs.spellRateField) {
          const rate = spell[bs.spellRateField] ?? 0
          if (rate > 0) st.value = Math.min(100, st.value + rate / BASE_DAMAGE_MULTIPLIER[adjAtkSpd])
        }
        if (bs.spellFlatField) {
          const flat = spell[bs.spellFlatField] ?? 0
          if (flat > 0) st.value = Math.min(100, st.value + flat)
        }
        const spellHpCost = spell.hp_cost ?? 0
        if (spellHpCost > 0) {
          const hpDeduction = spellHpCost / 100 * maxHp
          if (hp < hpDeduction) hpWarning = true
          hp -= hpDeduction
          if (bs.tracking === 'hp_loss_pct') {
            st.value = Math.min(100, st.value + spellHpCost)
          }
          if (healthConfig.damageBoost) {
            rowBloodTotal += healthConfig.damageBoost.max
            rowBloodCasts++
          }
        }
      }

      // Spell cost payment
      if (isSpell) {
        const effectiveCost = costPer + recastPenaltyPerCast
        const adjCost = hasTranscendence ? effectiveCost * 0.75 : effectiveCost

        if (mana >= effectiveCost) {
          mana -= adjCost
        } else if (healthCostPct > 0) {
          // Blood Pact: pay remaining from health
          const remainingMana = Math.max(0, mana)
          const healthMana = adjCost - remainingMana
          mana = 0
          const bloodRatio = healthMana / adjCost

          const hpCost = healthMana * healthCostPct * maxHp / 100
          if (hp < hpCost) hpWarning = true
          hp -= hpCost

          // Track corruption from HP costs
          for (const bs of healthConfig.buffStates) {
            const st = activeStates[bs.stateName]
            if (st?.active && bs.tracking === 'hp_loss_pct') {
              st.value = Math.min(100, st.value + hpCost / maxHp * 100)
            }
          }

          const db = healthConfig.damageBoost
          if (db) {
            rowBloodTotal += db.min + (db.max - db.min) * bloodRatio
            rowBloodCasts++
          }
        } else {
          mana -= effectiveCost
          manaWarning = true
        }

        rowManaCost += adjCost

        // State activation
        for (const bs of healthConfig.buffStates) {
          if (bs.activateOn?.spell != null && spell.base_spell === bs.activateOn.spell) {
            const st = activeStates[bs.stateName]
            if (st && !st.active) { st.active = true; st.value = 0 }
          }
        }
      }
    }

    const avgBloodBonus = rowBloodCasts > 0 ? rowBloodTotal / rowBloodCasts : 0
    totalManaCost += rowManaCost
    if (isSpell) {
      spellCosts.push({ name: spell.name, qty: simQty, cost: costPer, recastPenalty: recastPenaltyPerCast * simQty })
    }
    rowResults.push({ bloodPactBonus: avgBloodBonus, stateValues: snapshotStates(activeStates), hpWarning, manaWarning })
  }

  return { endMana: mana, startMana, maxMana, endHp: hp, maxHp, rowResults, spellCosts, totalManaCost, meleeHits, recastPenaltyTotal }
}

// ─── Fast Mana Simulation (worker-optimized) ────────────────────────────────

/**
 * Lightweight mana-only simulation for non-BP worker checks.
 * Reference: js/solver/pure/simulate.js:simulate_combo_mana_fast
 */
export function simulateComboManaFast(
  rows: ParsedComboRow[],
  baseStats: SolverStatMap,
  healthConfig: HealthConfig,
  hasTranscendence: boolean,
  boostRegistry: BoostEntry[],
): ManaFastResult {
  const mr = baseStats.get('mr') ?? 0
  const ms = baseStats.get('ms') ?? 0
  const itemMana = baseStats.get('maxMana') ?? 0
  const intMana = Math.floor(skillPointsToPercentage(baseStats.get('int') ?? 0) * 100)
  const startMana = 100 + itemMana + intMana
  const maxMana = startMana

  const healthCostPct = healthConfig.healthCost
  const baseHp = baseStats.get('hp') ?? 0
  const hpBonus = baseStats.get('hpBonus') ?? 0
  const maxHp = Math.max(5, baseHp + hpBonus)

  const mrPerSec = (mr + BASE_MANA_REGEN) / MANA_TICK_SECONDS

  let adjAtkSpd = ATTACK_SPEEDS.indexOf(baseStats.get('atkSpd') as any)
    + (baseStats.get('atkTier') ?? 0)
  adjAtkSpd = Math.max(0, Math.min(6, adjAtkSpd))
  const msPerHit = ms > 0 ? ms / 3 / BASE_DAMAGE_MULTIPLIER[adjAtkSpd] : 0
  const meleePeriod = 1 / BASE_DAMAGE_MULTIPLIER[adjAtkSpd]
  let meleeCdRemaining = 0

  let mana = startMana
  let hp = maxHp
  let elapsedTime = 0
  let hasHpWarning = false
  let hasManaWarning = false

  for (const row of rows) {
    const { qty, spell, boostTokens, manaExcl, pseudo,
      recastPenaltyPerCast = 0, castTime: rowCastTime, delay: rowDelay } = row

    if (pseudo === 'add_flat_mana') {
      if (!manaExcl && qty !== 0) mana = Math.max(0, Math.min(maxMana, mana + qty))
      continue
    }
    if (pseudo || qty <= 0 || !spell) continue
    if (manaExcl) continue

    const { stats: rowStats } = applyComboRowBoosts(baseStats, boostTokens, boostRegistry)
    const costPer = spell.cost != null ? getSpellCostFromMap(rowStats, spell) : 0
    const isSpell = spell.cost != null
    const isMeleeScaling = spell.scaling === 'melee'
    const recastBase = spell.mana_derived_from ?? spell.base_spell
    const isMelee = recastBase === 0

    const effCastTime = isMelee ? 0 : (rowCastTime ?? SPELL_CAST_TIME)
    const effDelay = rowDelay ?? SPELL_CAST_DELAY
    const simQty = row.isMeleeTime
      ? Math.round(computeMeleeTimeHitsFromMap(qty, baseStats, effDelay))
      : Math.round(qty)

    for (let c = 0; c < simQty; c++) {
      const dt = computeWallDt(isMelee, isSpell, meleeCdRemaining, meleePeriod, effCastTime, effDelay)
      meleeCdRemaining = dt.meleeCd
      if (dt.wallDt > 0) {
        elapsedTime += dt.wallDt
        mana = Math.min(maxMana, mana + mrPerSec * dt.wallDt)
      }
      if (isMeleeScaling && msPerHit > 0) {
        mana = Math.min(maxMana, mana + msPerHit)
      }
      const spellHpCost = spell.hp_cost ?? 0
      if (spellHpCost > 0) {
        const hpDeduction = spellHpCost / 100 * maxHp
        if (hp < hpDeduction) hasHpWarning = true
        hp -= hpDeduction
      }
      if (isSpell) {
        const effectiveCost = costPer + recastPenaltyPerCast
        const adjCost = hasTranscendence ? effectiveCost * 0.75 : effectiveCost
        if (mana >= effectiveCost) {
          mana -= adjCost
        } else if (healthCostPct > 0) {
          const remainingMana = Math.max(0, mana)
          const healthMana = adjCost - remainingMana
          mana = 0
          const hpCost = healthMana * healthCostPct * maxHp / 100
          if (hp < hpCost) hasHpWarning = true
          hp -= hpCost
        } else {
          mana -= effectiveCost
          hasManaWarning = true
        }
      }
    }
  }

  return { startMana, endMana: mana, maxMana, hasHpWarning, hasManaWarning }
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function snapshotStates(activeStates: Record<string, { active: boolean; value: number }>): Record<string, number> {
  const out: Record<string, number> = {}
  for (const [k, v] of Object.entries(activeStates)) out[k] = v.value
  return out
}

function applyExitTrigger(
  trigger: ExitTrigger,
  stateValue: number,
  maxHp: number,
  hp: number,
  boostTokens: any[],
  meleeHits: number,
  elapsedTime: number,
): number {
  switch (trigger.effect) {
    case 'heal_pct_of_state':
      return Math.min(maxHp, hp + stateValue * trigger.value / 100 * maxHp)
    case 'heal_per_hit': {
      const enemies = getBoostTokenValue(boostTokens, trigger.sliderName)
      const maxProcs = trigger.cooldown && trigger.cooldown > 0 ? Math.floor(elapsedTime / trigger.cooldown) : meleeHits
      const procs = Math.min(meleeHits, maxProcs)
      const missingRatio = Math.max(0, (maxHp - hp) / maxHp)
      return Math.min(maxHp, hp + procs * enemies * trigger.value * missingRatio * maxHp)
    }
  }
  return hp
}

function getBoostTokenValue(boostTokens: any[], name?: string): number {
  if (!boostTokens || !name) return 0
  for (const t of boostTokens) {
    if (t.name === name) return t.value
  }
  return 0
}

