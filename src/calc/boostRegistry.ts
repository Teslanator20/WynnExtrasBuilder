// Boost registry — per-row boost token application for combo damage
// Ported from WynnBuilder Beta: js/solver/pure/boost.js
//
// Uses Map<string, any> ("SolverStatMap") to match WB's statMap format exactly.
// Conversion from our Record-based stats happens at the solver boundary.

import { roundNear } from './gameRules'
import type { BoostToken } from './solverEngine'
import type { AbilityNode } from '../data/atree'

// ─── Types ──────────────────────────────────────────────────────────────────

export type SolverStatMap = Map<string, any>

export interface StatBonus {
  key: string       // stat key (e.g. 'sdPct', 'damMult.War Scream', 'nConvBase:4.Winded Damage')
  value: number     // value per unit
  round?: boolean   // round contribution (default true)
  max?: number      // cap on contribution
  mode?: 'add' | 'max' // merge mode (default 'add')
}

export interface PropBonus {
  ref: string           // ability_id.property reference
  value_per_unit?: number // per-slider-unit value (default 1)
  round?: boolean
  max?: number
  mode?: 'add' | 'replace'
  base?: number         // base value for 'replace' mode
}

export interface BoostEntry {
  name: string
  type: 'toggle' | 'slider'
  aliases?: string[]
  stat_bonuses: StatBonus[]
  prop_bonuses: PropBonus[]
  prop_target_spells?: Set<number> // spell base_spell IDs affected by prop_bonuses
  // Pre-computed for hot-path matching (set by buildBoostRegistryFromAtree)
  _nameLower?: string
  _aliasesLower?: string[]
}

export interface PropOverride {
  replace: number | null
  add: number
  base: number
}

// ─── Registry Matching ──────────────────────────────────────────────────────

/**
 * Find all registry entries matching a boost token name.
 * Rules:
 *  - Exact name match (case-insensitive, stripping leading "Activate ").
 *  - Alias match.
 *  - If is_pct=true, ALSO find sliders that CONTAIN the name.
 *
 * Reference: js/solver/pure/boost.js:find_all_matching_boosts
 */
export function findAllMatchingBoosts(
  tokenName: string,
  tokenValue: number,
  isPct: boolean,
  registry: BoostEntry[],
): { entry: BoostEntry; effectiveValue: number }[] {
  const nameLower = tokenName.toLowerCase().trim()
  const results: { entry: BoostEntry; effectiveValue: number }[] = []

  for (const entry of registry) {
    const ename = entry._nameLower ?? entry.name.toLowerCase()
    const aliasesL = entry._aliasesLower ?? (entry.aliases ?? []).map(a => a.toLowerCase())

    const exactMatch = ename === nameLower
      || ename === 'activate ' + nameLower
      || aliasesL.includes(nameLower)

    if (entry.type === 'toggle') {
      if (exactMatch) results.push({ entry, effectiveValue: 1 })
    } else {
      // slider
      if (exactMatch) {
        results.push({ entry, effectiveValue: tokenValue })
      } else if (isPct && (ename.includes(nameLower) || ename.startsWith(nameLower))) {
        results.push({ entry, effectiveValue: tokenValue })
      }
    }
  }
  return results
}

// ─── Per-Row Boost Application ──────────────────────────────────────────────

/**
 * Apply per-row boost tokens to a clone of base_stats.
 * Returns { stats: modified_stats, propOverrides: Map of prop references }.
 *
 * Reference: js/solver/pure/boost.js:apply_combo_row_boosts
 */
export function applyComboRowBoosts(
  baseStats: SolverStatMap,
  boostTokens: BoostToken[],
  registry: BoostEntry[],
  scratch?: {
    stats: SolverStatMap
    damMult: Map<string, number>
    defMult: Map<string, number>
    propOverrides: Map<string, PropOverride>
  } | null,
): { stats: SolverStatMap; propOverrides: Map<string, PropOverride> } {
  let stats: SolverStatMap
  let damMult: Map<string, number>
  let defMult: Map<string, number>

  if (scratch) {
    stats = scratch.stats; stats.clear()
    for (const [k, v] of baseStats) stats.set(k, v)
    damMult = scratch.damMult; damMult.clear()
    const dm = baseStats.get('damMult') as Map<string, number> | undefined
    if (dm) for (const [k, v] of dm) damMult.set(k, v)
    defMult = scratch.defMult; defMult.clear()
    const dfm = baseStats.get('defMult') as Map<string, number> | undefined
    if (dfm) for (const [k, v] of dfm) defMult.set(k, v)
  } else {
    stats = new Map(baseStats)
    damMult = new Map((baseStats.get('damMult') as Map<string, number>) ?? [])
    defMult = new Map((baseStats.get('defMult') as Map<string, number>) ?? [])
  }
  stats.set('damMult', damMult)
  stats.set('defMult', defMult)

  const propOverrides = scratch?.propOverrides ?? new Map<string, PropOverride>()
  if (scratch?.propOverrides) propOverrides.clear()

  if (!boostTokens || boostTokens.length === 0) {
    return { stats, propOverrides }
  }

  for (const { name, value, is_pct } of boostTokens) {
    const matches = findAllMatchingBoosts(name, value, !!is_pct, registry)
    for (const { entry, effectiveValue } of matches) {
      for (const b of entry.stat_bonuses) {
        let contrib = b.value * effectiveValue
        if (b.round !== false) contrib = Math.floor(roundNear(contrib))
        if (b.max != null) {
          if (b.max > 0 && contrib > b.max) contrib = b.max
          else if (b.max < 0 && contrib < b.max) contrib = b.max
        }
        if (b.key.startsWith('damMult.')) {
          const key = b.key.substring(8)
          if (b.mode === 'max' || key === 'Potion' || key === 'Vulnerability') {
            damMult.set(key, Math.max(damMult.get(key) ?? 0, contrib))
          } else {
            damMult.set(key, (damMult.get(key) ?? 0) + contrib)
          }
        } else if (b.key.startsWith('defMult.')) {
          const key = b.key.substring(8)
          if (b.mode === 'max' || key === 'Potion' || key === 'Vulnerability') {
            defMult.set(key, Math.max(defMult.get(key) ?? 0, contrib))
          } else {
            defMult.set(key, (defMult.get(key) ?? 0) + contrib)
          }
        } else {
          if (b.mode === 'max') {
            stats.set(b.key, Math.max(stats.get(b.key) ?? 0, contrib))
          } else {
            stats.set(b.key, (stats.get(b.key) ?? 0) + contrib)
          }
        }
      }
      for (const p of entry.prop_bonuses) {
        let contrib = (p.value_per_unit ?? 1) * effectiveValue
        if (p.round) contrib = Math.floor(roundNear(contrib))
        if (p.max != null) {
          if (p.max > 0 && contrib > p.max) contrib = p.max
          else if (p.max < 0 && contrib < p.max) contrib = p.max
        }
        const existing = propOverrides.get(p.ref) ?? { replace: null, add: 0, base: p.base ?? 0 }
        if (p.mode === 'add') {
          existing.add += contrib
        } else {
          existing.replace = (existing.replace ?? 0) + contrib
        }
        propOverrides.set(p.ref, existing)
      }
    }
  }
  return { stats, propOverrides }
}

// ─── Spell Prop Overrides ───────────────────────────────────────────────────

/**
 * Clone a spell and override hit-count values using prop_overrides.
 * Looks up original unresolved string refs in atree_merged's replace_spell effects.
 *
 * Reference: js/solver/pure/boost.js:apply_spell_prop_overrides
 */
export function applySpellPropOverrides(
  spell: any,
  propOverrides: Map<string, PropOverride>,
  atreeMerged: Map<number, any> | null,
): any {
  if (!propOverrides || propOverrides.size === 0) return spell
  if (!atreeMerged) return spell

  // Build map of original hit string refs from atree
  const origPartHits = new Map<string, Record<string, any>>()
  for (const [, abil] of atreeMerged) {
    for (const effect of abil.effects) {
      if (effect.type !== 'replace_spell' || effect.base_spell !== spell.base_spell) continue
      for (const part of (effect.parts ?? [])) {
        if ('hits' in part) origPartHits.set(part.name, part.hits)
      }
    }
  }
  // Also collect from add_spell_prop effects
  for (const [, abil] of atreeMerged) {
    for (const effect of abil.effects) {
      if (effect.type !== 'add_spell_prop' || effect.base_spell !== spell.base_spell) continue
      if (effect.target_part && 'hits' in effect) {
        const existing = origPartHits.get(effect.target_part)
        if (existing) {
          origPartHits.set(effect.target_part, { ...existing, ...effect.hits })
        } else {
          origPartHits.set(effect.target_part, effect.hits)
        }
      }
    }
  }
  if (origPartHits.size === 0) return spell

  // Check if any string reference is in our overrides
  let needsClone = false
  for (const [, origHits] of origPartHits) {
    for (const origVal of Object.values(origHits)) {
      if (typeof origVal === 'string' && propOverrides.has(origVal)) {
        needsClone = true
        break
      }
    }
    if (needsClone) break
  }
  if (!needsClone) return spell

  const clone = structuredClone(spell)
  for (const part of clone.parts) {
    if (!('hits' in part)) continue
    const origHits = origPartHits.get(part.name)
    if (!origHits) continue
    for (const subName of Object.keys(part.hits)) {
      const origVal = origHits[subName]
      if (typeof origVal === 'string' && propOverrides.has(origVal)) {
        const ov = propOverrides.get(origVal)!
        if (ov.replace != null) {
          part.hits[subName] = (ov.base ?? 0) + ov.replace + ov.add
        } else {
          part.hits[subName] += ov.add
        }
      }
    }
  }
  return clone
}

// ─── Boost Registry Builder ─────────────────────────────────────────────────

/**
 * Build a boost registry from active ability nodes.
 * Extracts toggles (raw_stat with toggle) and sliders (stat_scaling with slider)
 * and converts them into BoostEntry objects for the combo engine.
 *
 * Reference: WB Beta js/solver/combo/boost.js:build_combo_boost_registry
 */
export function buildBoostRegistryFromAtree(activeNodes: AbilityNode[]): BoostEntry[] {
  const entries: BoostEntry[] = []
  const entryMap = new Map<string, BoostEntry>()

  for (const node of activeNodes) {
    for (const effect of node.effects) {
      // Toggle entries from raw_stat effects
      if (effect.type === 'raw_stat' && effect.toggle !== undefined) {
        const toggleName = typeof effect.toggle === 'string'
          ? effect.toggle : `toggle_${node.id}`

        let entry = entryMap.get(toggleName)
        if (!entry) {
          entry = {
            name: toggleName,
            type: 'toggle',
            aliases: [node.display_name],
            stat_bonuses: [],
            prop_bonuses: [],
          }
          entryMap.set(toggleName, entry)
          entries.push(entry)
        }

        // Extract stat bonuses from this effect
        const bonuses = effect.bonuses as Array<{
          type: string; name: string; value: number | string
          abil?: number; mult?: boolean
        }> | undefined
        if (bonuses) {
          for (const bonus of bonuses) {
            if (bonus.type === 'stat') {
              entry.stat_bonuses.push({
                key: String(bonus.name),
                value: typeof bonus.value === 'number' ? bonus.value : 0,
              })
            } else if (bonus.type === 'prop') {
              const targetAbil = bonus.abil ?? node.id
              entry.prop_bonuses.push({
                ref: `${targetAbil}.${bonus.name}`,
                value_per_unit: typeof bonus.value === 'number' ? bonus.value : 0,
              })
            }
          }
        }
      }

      // Slider entries from stat_scaling effects
      if (effect.type === 'stat_scaling' && (effect.slider === true || effect.slider_name !== undefined)) {
        const sliderName = typeof effect.slider_name === 'string'
          ? effect.slider_name as string : `slider_${node.id}`

        let entry = entryMap.get(sliderName)
        if (!entry) {
          entry = {
            name: sliderName,
            type: 'slider',
            aliases: [node.display_name],
            stat_bonuses: [],
            prop_bonuses: [],
          }
          entryMap.set(sliderName, entry)
          entries.push(entry)
        }

        // Extract scaling outputs as stat bonuses
        const output = effect.output as any
        const scaling = (effect.scaling as number[] | undefined)?.[0] ?? 0
        if (output) {
          const outputs = Array.isArray(output) ? output : [output]
          for (const out of outputs) {
            if (out.type === 'stat') {
              entry.stat_bonuses.push({
                key: String(out.name),
                value: scaling,
                round: effect.round !== false,
                max: typeof effect.max === 'number' ? effect.max as number : undefined,
              })
            } else if (out.type === 'prop') {
              const targetAbil = out.abil ?? node.id
              entry.prop_bonuses.push({
                ref: `${targetAbil}.${out.name}`,
                value_per_unit: scaling,
                round: effect.round === true,
                max: typeof effect.max === 'number' ? effect.max as number : undefined,
              })
              // Track which spells are affected
              if (!entry.prop_target_spells) entry.prop_target_spells = new Set()
              // We'd need to resolve the target spell, but for now mark the ability
            }
          }
        }
      }
    }
  }

  // Pre-compute lowercase names for hot-path matching
  for (const entry of entries) {
    entry._nameLower = entry.name.toLowerCase()
    entry._aliasesLower = (entry.aliases ?? []).map(a => a.toLowerCase())
  }

  return entries
}

/**
 * Convert AbilityNode[] to a Map<number, any> for use with extractHealthConfig
 * and applySpellPropOverrides (which expect WB's merged atree Map format).
 */
export function abilityNodesToMap(activeNodes: AbilityNode[]): Map<number, any> {
  const map = new Map<number, any>()
  for (const node of activeNodes) {
    map.set(node.id, {
      id: node.id,
      display_name: node.display_name,
      properties: node.properties,
      effects: node.effects,
    })
  }
  return map
}
