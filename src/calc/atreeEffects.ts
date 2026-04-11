// Ability tree effects engine
// Processes all 5 WynnBuilder effect types: replace_spell, add_spell_prop,
// convert_spell_conv, raw_stat, stat_scaling

import type { AbilityNode, AbilityNodeEffect } from '../data/atree'
import type { SpellDefinition, SpellPart } from './damage'
import { CLASS_SPELLS, CLASS_TO_WEAPON, DEFAULT_MELEE_SPELLS, round_near } from './damage'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** Internal mutable spell part, matching WynnBuilder's part structure */
interface MutableSpellPart {
  name: string
  type: 'damage' | 'heal' | 'total'
  multipliers: [number, number, number, number, number, number]
  power: number
  hits: Record<string, number>
  use_str: boolean
  display: boolean
  ignored_mults?: string[] // damMult keys to skip during this part's damage calculation
}

/** Internal mutable spell, mirrors SpellDefinition but with richer parts */
interface MutableSpell {
  name: string
  base_spell: number
  display: string
  manaCost: number
  use_atkspd?: boolean
  scaling?: 'melee' | 'spell'
  parts: MutableSpellPart[]
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Element conversion mapping for convert_spell_conv */
const CONVERSION_ELEMENTS: Record<string, number> = {
  e: 1, earth: 1,
  t: 2, thunder: 2,
  w: 3, water: 3,
  f: 4, fire: 4,
  a: 5, air: 5,
}

/** Map WynnBuilder raw_stat bonus names to our identification names */
const RAW_STAT_TO_ID: Record<string, string> = {
  // Core damage
  damRaw: 'rawDamage',
  damPct: 'damageBonus',
  mdRaw: 'rawMainAttackDamage',
  mdPct: 'mainAttackDamage',
  sdRaw: 'rawSpellDamage',
  sdPct: 'spellDamage',
  // Element-specific damage %
  eDamPct: 'earthDamage',
  tDamPct: 'thunderDamage',
  wDamPct: 'waterDamage',
  fDamPct: 'fireDamage',
  aDamPct: 'airDamage',
  // Regen
  hprRaw: 'rawHealthRegen',
  hprPct: 'healthRegen',
  mr: 'manaRegen',
  ms: 'manaSteal',
  ls: 'lifeSteal',
  // Crit
  critDamPct: 'criticalDamageBonus',
  // Spell costs
  spPct1: 'spellCostPct1',
  spPct2: 'spellCostPct2',
  spPct3: 'spellCostPct3',
  spPct4: 'spellCostPct4',
  spRaw1: 'spellCostRaw1',
  spRaw2: 'spellCostRaw2',
  spRaw3: 'spellCostRaw3',
  spRaw4: 'spellCostRaw4',
  // Movement
  ws: 'walkSpeed',
  jh: 'jumpHeight',
  // Loot / XP
  xpb: 'xpBonus',
  lb: 'lootBonus',
  lq: 'lootQuality',
  spRegen: 'soulPointRegen',
  eSteal: 'emeraldStealing',
  expd: 'exploding',
  // Rainbow
  rSdRaw: 'rainbowRawSpellDamage',
  rSdPct: 'rainbowSpellDamage',
  rMdRaw: 'rainbowRawMainAttackDamage',
  rMdPct: 'rainbowMainAttackDamage',
  rDamRaw: 'rainbowRawDamage',
  rDamPct: 'rainbowDamage',
  // Defence %
  rDefPct: 'rDefPct',
  eDefPct: 'earthDefence',
  tDefPct: 'thunderDefence',
  wDefPct: 'waterDefence',
  fDefPct: 'fireDefence',
  aDefPct: 'airDefence',
  // Health / heal
  hpBonus: 'healthBonus',
  healPct: 'healingBonus',
  // Misc
  poison: 'poison',
  thorns: 'thorns',
  ref: 'reflection',
  kb: 'knockback',
  weakenEnemy: 'weakenEnemy',
  slowEnemy: 'slowEnemy',
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Normalize a multipliers-like value into a fixed 6-tuple */
function toMults6(raw: number[] | undefined): [number, number, number, number, number, number] {
  if (!raw) return [0, 0, 0, 0, 0, 0]
  const out: [number, number, number, number, number, number] = [0, 0, 0, 0, 0, 0]
  for (let i = 0; i < 6 && i < raw.length; i++) {
    out[i] = raw[i] ?? 0
  }
  return out
}

/** Create a default mutable spell part */
function makeDefaultPart(name: string, type: 'damage' | 'heal' | 'total' = 'damage'): MutableSpellPart {
  return {
    name,
    type,
    multipliers: [0, 0, 0, 0, 0, 0],
    power: 0,
    hits: {},
    use_str: true, // WynnBuilder default is true
    display: true,
  }
}

/**
 * Infer part type from data fields (matching WynnBuilder behavior).
 * WynnBuilder determines type by which key is present:
 *   multipliers → damage, power → heal, hits → total
 * An explicit `type` field takes priority.
 */
function inferPartType(p: { type?: string; multipliers?: unknown; hits?: unknown; power?: unknown; max_hp_heal_pct?: unknown }): 'damage' | 'heal' | 'total' {
  if (p.type === 'heal') return 'heal'
  if (p.type === 'total') return 'total'
  if (p.type === 'damage') return 'damage'
  // Infer from fields
  if (p.hits && !p.multipliers) return 'total'
  if ((typeof p.power === 'number' || typeof p.max_hp_heal_pct === 'number') && !p.multipliers) return 'heal'
  return 'damage'
}

/**
 * Build a lookup of ability node id -> properties for resolving atree_translate references.
 * WynnBuilder uses string references like "999.range" to look up property values.
 *
 * Critical: WynnBuilder merges properties from nodes with `base_abil` into the
 * base ability's properties (additive). For example, if Arrow Storm (id 7) has
 * arrows_per_stream: 8 and Nimble String (base_abil: 7) has arrows_per_stream: 6,
 * the merged value at node 7 becomes 14.
 */
function buildPropertyMap(nodes: AbilityNode[]): Map<number, Record<string, unknown>> {
  const map = new Map<number, Record<string, unknown>>()

  // Pass 1: Initialize base abilities (nodes without base_abil, or base_abil targets)
  for (const node of nodes) {
    if (node.properties && Object.keys(node.properties).length > 0) {
      if (node.base_abil === undefined) {
        // Base ability: clone properties so we can mutate them
        map.set(node.id, { ...node.properties })
      }
    }
  }

  // Pass 2: Merge child nodes (those with base_abil) into their base ability's properties
  for (const node of nodes) {
    if (node.base_abil === undefined) continue
    if (!node.properties || Object.keys(node.properties).length === 0) continue

    let baseProps = map.get(node.base_abil)
    if (!baseProps) {
      baseProps = {}
      map.set(node.base_abil, baseProps)
    }

    for (const [propName, value] of Object.entries(node.properties)) {
      if (propName in baseProps && typeof baseProps[propName] === 'number' && typeof value === 'number') {
        baseProps[propName] = (baseProps[propName] as number) + value
      } else {
        baseProps[propName] = value
      }
    }
  }

  return map
}

/**
 * Resolve a value that might be a string reference (e.g. "999.range") into a number.
 * WynnBuilder's atree_translate resolves property references from the merged ability tree.
 */
function resolveValue(
  value: unknown,
  propMap: Map<number, Record<string, unknown>>,
): number {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return 0

  // Try "id.property" format
  const dotIdx = value.indexOf('.')
  if (dotIdx > 0) {
    const idStr = value.slice(0, dotIdx)
    const propName = value.slice(dotIdx + 1)
    const nodeId = parseInt(idStr, 10)
    if (!isNaN(nodeId)) {
      const props = propMap.get(nodeId)
      if (props && propName in props) {
        const resolved = props[propName]
        if (typeof resolved === 'number') return resolved
      }
    }
  }

  // Try plain number parse
  const parsed = parseFloat(value)
  return isNaN(parsed) ? 0 : parsed
}

/**
 * Resolve all string references in a hits map.
 */
function resolveHits(
  hits: Record<string, unknown> | undefined,
  propMap: Map<number, Record<string, unknown>>,
): Record<string, number> {
  if (!hits) return {}
  const resolved: Record<string, number> = {}
  for (const [key, val] of Object.entries(hits)) {
    resolved[key] = resolveValue(val, propMap)
  }
  return resolved
}

/**
 * Merge a stat value into the appropriate output bucket.
 * Handles damMult.*, defMult.*, healMult.* prefixes with special semantics.
 */
function mergeStatValue(
  identifications: Record<string, number>,
  damMult: Record<string, number>,
  defMult: Record<string, number>,
  healMult: Record<string, number>,
  name: string,
  value: number,
): void {
  if (name.startsWith('damMult.')) {
    const subkey = name.slice(8)
    if (subkey === 'Potion' || subkey === 'Vulnerability') {
      damMult[subkey] = Math.max(damMult[subkey] ?? 0, value)
    } else {
      damMult[subkey] = (damMult[subkey] ?? 0) + value
    }
  } else if (name.startsWith('defMult.')) {
    const subkey = name.slice(8)
    defMult[subkey] = (defMult[subkey] ?? 0) + value
  } else if (name.startsWith('healMult.')) {
    const subkey = name.slice(9)
    healMult[subkey] = (healMult[subkey] ?? 0) + value
  } else {
    // Map to our identification name if known, otherwise pass through
    const idName = RAW_STAT_TO_ID[name] ?? name
    identifications[idName] = (identifications[idName] ?? 0) + value
  }
}

/**
 * Convert a SpellDefinition into our internal MutableSpell format.
 */
function spellDefToMutable(def: SpellDefinition): MutableSpell {
  return {
    name: def.name,
    base_spell: def.base_spell,
    display: def.display,
    manaCost: def.manaCost,
    use_atkspd: def.use_atkspd,
    scaling: def.scaling,
    parts: def.parts.map(p => ({
      name: p.name,
      type: (p.type || 'damage') as 'damage' | 'heal' | 'total',
      multipliers: (p.multipliers ? [...p.multipliers] : [0, 0, 0, 0, 0, 0]) as [number, number, number, number, number, number],
      power: p.power || 0,
      hits: p.hits ? { ...p.hits } : {},
      use_str: p.use_str !== false,
      display: p.display !== false,
    })),
  }
}

/**
 * Convert a MutableSpell back into SpellDefinition for external consumption.
 * Only includes visible parts. Preserves type, multipliers, power, hits, and use_str.
 */
function mutableToSpellDef(spell: MutableSpell): SpellDefinition {
  const parts: SpellPart[] = []

  for (const p of spell.parts) {
    const part: SpellPart = { name: p.name, type: p.type }
    if (!p.display) part.display = false // preserve flag; hidden parts still needed for calculation

    if (p.type === 'damage') {
      part.multipliers = [...p.multipliers] as [number, number, number, number, number, number]
      part.use_str = p.use_str
      if (p.ignored_mults) part.ignored_mults = [...p.ignored_mults]
    } else if (p.type === 'heal') {
      part.power = p.power
    } else if (p.type === 'total') {
      part.hits = { ...p.hits }
    }

    parts.push(part)
  }

  return {
    name: spell.name,
    base_spell: spell.base_spell,
    display: spell.display,
    manaCost: spell.manaCost,
    use_atkspd: spell.use_atkspd,
    scaling: spell.scaling,
    parts,
  }
}

// ---------------------------------------------------------------------------
// Effect processors
// ---------------------------------------------------------------------------

/**
 * Process a replace_spell effect.
 * Creates a new spell or merges into an existing one (each key from effect overwrites).
 */
function processReplaceSpell(
  spells: Map<number, MutableSpell>,
  effect: AbilityNodeEffect,
  propMap: Map<number, Record<string, unknown>>,
): void {
  const bs = effect.base_spell
  if (bs === undefined) return

  const existing = spells.get(bs)

  if (existing) {
    // Merge: overwrite name/display/cost/scaling if provided
    if (effect.name && typeof effect.name === 'string') existing.name = effect.name
    if (effect.display && typeof effect.display === 'string') existing.display = effect.display
    if (typeof effect.cost === 'number') existing.manaCost = effect.cost
    if (typeof (effect as Record<string, unknown>).use_atkspd === 'boolean') existing.use_atkspd = (effect as Record<string, unknown>).use_atkspd as boolean
    if (typeof (effect as Record<string, unknown>).scaling === 'string') existing.scaling = (effect as Record<string, unknown>).scaling as 'melee' | 'spell'
  }

  // Build new parts from the effect
  const effectParts = effect.parts
  if (!effectParts || !Array.isArray(effectParts)) {
    // No parts to replace - if spell doesn't exist yet, create an empty one
    if (!existing) {
      const eff = effect as Record<string, unknown>
      spells.set(bs, {
        name: (typeof effect.name === 'string' ? effect.name : '') || `Spell ${bs}`,
        base_spell: bs,
        display: (typeof effect.display === 'string' ? effect.display : '') || 'Total Damage',
        manaCost: typeof effect.cost === 'number' ? effect.cost : 0,
        use_atkspd: typeof eff.use_atkspd === 'boolean' ? eff.use_atkspd : undefined,
        scaling: typeof eff.scaling === 'string' ? eff.scaling as 'melee' | 'spell' : undefined,
        parts: [],
      })
    }
    return
  }

  const newParts: MutableSpellPart[] = []
  for (const p of effectParts) {
    const partType = inferPartType(p as { type?: string; multipliers?: unknown; hits?: unknown; power?: unknown })
    const part = makeDefaultPart(p.name, partType)

    if (p.multipliers) {
      part.multipliers = toMults6(p.multipliers)
    }
    const pRec = p as Record<string, unknown>
    if (typeof pRec.power === 'number') {
      part.power = pRec.power as number
    } else if (typeof pRec.max_hp_heal_pct === 'number') {
      // WynnBuilder uses max_hp_heal_pct for heal parts; treat as an alias of power.
      part.power = pRec.max_hp_heal_pct as number
    }
    if (p.hits) {
      part.hits = resolveHits(p.hits as Record<string, unknown>, propMap)
    }
    if (p.use_str !== undefined) {
      part.use_str = !!p.use_str
    }
    if ((p as Record<string, unknown>).display === false) {
      part.display = false
    }

    newParts.push(part)
  }

  if (existing) {
    // WynnBuilder: replace_spell replaces the entire parts array when parts are provided
    // (via `for (const key in effect) { ret_spell[key] = structuredClone(effect[key]); }`)
    existing.parts = newParts
  } else {
    // Create new spell entry
    const eff = effect as Record<string, unknown>
    spells.set(bs, {
      name: (typeof effect.name === 'string' ? effect.name : '') || `Spell ${bs}`,
      base_spell: bs,
      display: (typeof effect.display === 'string' ? effect.display : '') || 'Total Damage',
      manaCost: typeof effect.cost === 'number' ? effect.cost : 0,
      use_atkspd: typeof eff.use_atkspd === 'boolean' ? eff.use_atkspd : undefined,
      scaling: typeof eff.scaling === 'string' ? eff.scaling as 'melee' | 'spell' : undefined,
      parts: newParts,
    })
  }
}

/**
 * Process an add_spell_prop effect.
 * Three behavior modes: merge (default), modify, overwrite.
 * Also handles cost, hide, and display changes.
 */
function processAddSpellProp(
  spells: Map<number, MutableSpell>,
  effect: AbilityNodeEffect,
  _extraIdentifications: Record<string, number>,
  propMap: Map<number, Record<string, unknown>>,
): void {
  const bs = effect.base_spell
  if (bs === undefined) return

  const spell = spells.get(bs)
  const behavior = (typeof effect.behavior === 'string' ? effect.behavior : 'merge') as 'merge' | 'modify' | 'overwrite'
  const targetPart = effect.target_part as string | undefined

  // Cost adjustments add directly to the spell's base cost (WynnBuilder atree.js line 976)
  if (typeof effect.cost === 'number' && effect.cost !== 0 && spell) {
    spell.manaCost += effect.cost
  }

  // Display name change
  if (typeof effect.display === 'string' && spell) {
    spell.display = effect.display
  }

  if (!spell) return

  // Hide part(s)
  if (effect.hide === true && targetPart) {
    for (const part of spell.parts) {
      if (targetPart === 'all' || part.name === targetPart) {
        part.display = false
      }
    }
  }

  // Nothing more to do if no target_part specified for multiplier/power/hits changes
  if (!targetPart) return

  // Gather the modification values
  const mults = effect.multipliers ? toMults6(effect.multipliers as number[]) : undefined
  const effRec = effect as Record<string, unknown>
  // WynnBuilder uses max_hp_heal_pct for heal parts; treat as an alias of power.
  const power = typeof effect.power === 'number'
    ? effect.power
    : typeof effRec.max_hp_heal_pct === 'number'
    ? (effRec.max_hp_heal_pct as number)
    : undefined
  const hits = effect.hits ? resolveHits(effect.hits as Record<string, unknown>, propMap) : undefined

  const hasModification = mults !== undefined || power !== undefined || hits !== undefined
  if (!hasModification) return

  // Find or create target part(s)
  const matchingParts = spell.parts.filter(
    p => targetPart === 'all' || p.name === targetPart,
  )

  if (matchingParts.length === 0) {
    if (behavior === 'merge') {
      // Create a new part — infer type from fields
      const inferredType = hits && !mults ? 'total' : power !== undefined && !mults ? 'heal' : 'damage'
      const newPart = makeDefaultPart(targetPart, inferredType)
      if (mults) newPart.multipliers = [...mults] as [number, number, number, number, number, number]
      if (power !== undefined) newPart.power = power
      if (hits) newPart.hits = { ...hits }
      spell.parts.push(newPart)
    }
    // modify and overwrite: skip if part not found
    return
  }

  // Extract ignored_mults from effect (WynnBuilder copies these to parts)
  const effectIgnoredMults = (effect as Record<string, unknown>).ignored_mults as string[] | undefined

  for (const part of matchingParts) {
    if (behavior === 'overwrite') {
      // Set values directly
      if (mults) part.multipliers = [...mults] as [number, number, number, number, number, number]
      if (power !== undefined) part.power = power
      if (hits) part.hits = { ...hits }
    } else {
      // merge and modify: add to existing values
      if (mults) {
        for (let i = 0; i < 6; i++) {
          part.multipliers[i] += mults[i]
        }
      }
      if (power !== undefined) {
        part.power += power
      }
      if (hits) {
        for (const [key, val] of Object.entries(hits)) {
          part.hits[key] = (part.hits[key] ?? 0) + val
        }
      }
    }

    // Copy ignored_mults from effect to part (WynnBuilder atree.js lines 1013-1015)
    if (effectIgnoredMults) {
      if (part.ignored_mults) {
        part.ignored_mults.push(...effectIgnoredMults)
      } else {
        part.ignored_mults = [...effectIgnoredMults]
      }
    }
  }
}

/**
 * Process a convert_spell_conv effect.
 * Converts all elemental damage to a single target element.
 * Neutral (index 0) is unchanged. Sums indices 1-5, puts total into target slot.
 */
function processConvertSpellConv(
  spells: Map<number, MutableSpell>,
  effect: AbilityNodeEffect,
): void {
  const bs = effect.base_spell
  if (bs === undefined) return

  const spell = spells.get(bs)
  if (!spell) return

  const targetPart = effect.target_part as string | undefined
  const conversion = effect.conversion as string | undefined
  if (!conversion) return

  const elemIdx = CONVERSION_ELEMENTS[conversion]
  if (elemIdx === undefined) return

  for (const part of spell.parts) {
    if (targetPart && targetPart !== 'all' && part.name !== targetPart) continue

    // Only convert parts that have multipliers (damage parts)
    if (part.type !== 'damage') continue

    let totalConv = 0
    for (let i = 1; i < 6; i++) {
      totalConv += part.multipliers[i]
    }

    const newMults: [number, number, number, number, number, number] = [part.multipliers[0], 0, 0, 0, 0, 0]
    newMults[elemIdx] = totalConv
    part.multipliers = newMults
  }
}

/**
 * Compute non-toggle raw_stat bonuses that go to identifications (not damMult/defMult/healMult).
 * WynnBuilder processes these BEFORE Radiance (via atree_raw_stats → pre_scale_agg_node).
 * The caller should merge these into item identifications before applying Radiance.
 */
export function computeNonToggleRawStatIdBonuses(activeNodes: AbilityNode[]): Record<string, number> {
  const bonuses: Record<string, number> = {}
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type !== 'raw_stat') continue
      if (effect.toggle !== undefined) continue
      const effectBonuses = effect.bonuses as Array<{ type: string; name: string; value: unknown }> | undefined
      if (!effectBonuses) continue
      for (const bonus of effectBonuses) {
        if (bonus.type !== 'stat') continue
        if (typeof bonus.name !== 'string' || typeof bonus.value !== 'number') continue
        const name = bonus.name
        if (name.startsWith('damMult.') || name.startsWith('defMult.') || name.startsWith('healMult.')) continue
        const idName = RAW_STAT_TO_ID[name] ?? name
        bonuses[idName] = (bonuses[idName] ?? 0) + bonus.value
      }
    }
  }
  return bonuses
}

/**
 * Process a raw_stat effect.
 * Each bonus with type 'stat' is merged into identifications/damMult/defMult/healMult.
 * Bonuses with type 'prop' write to ability node properties (used by stat_scaling inputs).
 * Toggle effects only apply when their named toggle is active.
 * skipNonToggleStatId: if true, skip non-toggle stat bonuses that map to identifications
 *   (these are pre-counted in preScaleStats to be Radiance-boosted correctly).
 */
function processRawStat(
  effect: AbilityNodeEffect,
  identifications: Record<string, number>,
  damMult: Record<string, number>,
  defMult: Record<string, number>,
  healMult: Record<string, number>,
  propMap: Map<number, Record<string, unknown>>,
  nodeId: number,
  toggleState?: Record<string, boolean>,
  skipNonToggleStatId = false,
  skipProps = false,
): void {
  const isToggle = effect.toggle !== undefined
  // Toggle effects only apply when their named toggle is ON (WynnBuilder atree.js lines 739-744)
  if (isToggle) {
    const toggleName = typeof effect.toggle === 'string' ? effect.toggle : `toggle_${nodeId}`
    if (!toggleState || !toggleState[toggleName]) return
  }

  const bonuses = effect.bonuses as Array<{ type: string; name: string; value: number | string; abil?: number; mult?: boolean }> | undefined
  if (!bonuses || !Array.isArray(bonuses)) return

  for (const bonus of bonuses) {
    if (typeof bonus.name !== 'string') continue
    // Values can be numbers or string property references like "7.lunatic_damage"
    const resolvedValue = resolveValue(bonus.value, propMap)

    if (bonus.type === 'stat') {
      // Skip non-toggle identification bonuses if they're pre-counted in preScaleStats
      if (skipNonToggleStatId && !isToggle) {
        const n = bonus.name
        if (!n.startsWith('damMult.') && !n.startsWith('defMult.') && !n.startsWith('healMult.')) continue
      }
      mergeStatValue(identifications, damMult, defMult, healMult, bonus.name, resolvedValue)
    } else if (bonus.type === 'prop') {
      // Prop bonuses are pre-applied into propMap before replace_spell runs (see pre-pass in
      // applyAtreeEffects). Skip them here to avoid double-applying.
      if (skipProps) continue
      // Write to target ability's properties (WynnBuilder atree.js lines 723-730)
      // bonus.abil specifies which ability node owns the property
      const targetAbil = bonus.abil ?? nodeId
      let props = propMap.get(targetAbil)
      if (!props) {
        props = {}
        propMap.set(targetAbil, props)
      }
      if (bonus.mult) {
        // Multiplicative: multiply existing value
        const existing = typeof props[bonus.name] === 'number' ? props[bonus.name] as number : 1
        props[bonus.name] = existing * resolvedValue
      } else {
        // Additive: add to existing value
        const existing = typeof props[bonus.name] === 'number' ? props[bonus.name] as number : 0
        props[bonus.name] = existing + resolvedValue
      }
    }
  }
}

/**
 * Process a stat_scaling effect (non-slider variant only).
 * Reads stat values from preScaleStats or prop values from propMap,
 * multiplies by scaling factors, and outputs to a target stat or prop.
 */
function processStatScaling(
  effect: AbilityNodeEffect,
  preScaleStats: Record<string, number>,
  identifications: Record<string, number>,
  damMult: Record<string, number>,
  defMult: Record<string, number>,
  healMult: Record<string, number>,
  propMap: Map<number, Record<string, unknown>>,
  nodeId: number,
  sliderValues?: Record<string, number>,
): void {
  const isSlider = effect.slider === true || effect.slider_name !== undefined

  // Slider effects use slider value * scaling[0]; non-slider uses inputs * scaling
  let total = 0
  const scaling = effect.scaling as number[] | undefined
  const output = effect.output as { type: string; name: string } | Array<{ type: string; name: string }> | undefined

  if (!scaling || !output) return

  if (isSlider) {
    // Slider stat_scaling: total = sliderValue * scaling[0]
    const sliderName = (typeof effect.slider_name === 'string' ? effect.slider_name : `slider_${nodeId}`) as string
    const sliderVal = sliderValues?.[sliderName] ?? (typeof effect.slider_default === 'number' ? effect.slider_default : 0)
    const scale = Array.isArray(scaling) && scaling.length > 0 ? scaling[0] : 0

    if (effect.multiplicative) {
      // Exponential: ((100+scale)/100)^sliderVal - 1) * 100
      total = (Math.pow((100 + scale) / 100, sliderVal) - 1) * 100
    } else {
      total = sliderVal * scale
    }
  } else {
    // Non-slider: sum inputs[i] * scaling[i]
    const inputs = effect.inputs as Array<{ type: string; name: string }> | undefined
    if (!inputs || !Array.isArray(inputs) || !Array.isArray(scaling)) return

    for (let i = 0; i < inputs.length && i < scaling.length; i++) {
      const input = inputs[i]
      const scale = scaling[i]

      if (!input || typeof scale !== 'number') continue

      if (input.type === 'stat') {
        const rawName = input.name
        const mappedName = RAW_STAT_TO_ID[rawName] ?? rawName
        const statVal = preScaleStats[rawName] ?? preScaleStats[mappedName] ?? 0
        total += statVal * scale
      } else if (input.type === 'prop') {
        const abilInput = input as { type: string; name: string; abil?: number }
        if (abilInput.abil !== undefined) {
          const abilProps = propMap.get(abilInput.abil)
          if (abilProps && typeof abilProps[input.name] === 'number') {
            total += (abilProps[input.name] as number) * scale
          }
        } else {
          let propVal = 0
          for (const props of propMap.values()) {
            if (input.name in props && typeof props[input.name] === 'number') {
              propVal += props[input.name] as number
            }
          }
          total += propVal * scale
        }
      }
    }
  }

  // WynnBuilder defaults: non-slider → positive=true, round=true; slider → both false
  const shouldPositive = isSlider
    ? (effect.positive === true)
    : (effect.positive !== false) // default true for non-slider
  const shouldRound = isSlider
    ? (effect.round === true)
    : (effect.round !== false) // default true for non-slider

  // Apply positive clamping
  if (shouldPositive && total < 0) {
    total = 0
  }

  // Apply rounding
  if (shouldRound) {
    total = Math.floor(round_near(total))
  }

  // Apply max clamp (WynnBuilder: positive max caps upward, negative max caps downward)
  if (typeof effect.max === 'number') {
    if (effect.max > 0 && total > effect.max) total = effect.max
    if (effect.max < 0 && total < effect.max) total = effect.max
  }

  // Output: can be a single object or an array (WynnBuilder atree.js lines 795-802)
  const outputs = Array.isArray(output) ? output : [output]
  for (const out of outputs) {
    if (out.type === 'stat' && typeof out.name === 'string') {
      mergeStatValue(identifications, damMult, defMult, healMult, out.name, total)
    } else if (out.type === 'prop' && typeof out.name === 'string') {
      // Write to target ability's properties (WynnBuilder atree.js)
      const outAbil = (out as { type: string; name: string; abil?: number }).abil ?? nodeId
      let props = propMap.get(outAbil)
      if (!props) {
        props = {}
        propMap.set(outAbil, props)
      }
      const existing = typeof props[out.name] === 'number' ? props[out.name] as number : 0
      props[out.name] = existing + total
    }
  }
}

// ---------------------------------------------------------------------------
// Toggle discovery
// ---------------------------------------------------------------------------

/**
 * Collect all toggle names from active ability nodes.
 * Returns a map of toggle name → node display_name for UI rendering.
 */
export function getAtreeToggles(activeNodes: AbilityNode[]): Map<string, string> {
  const toggles = new Map<string, string>()
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type === 'raw_stat' && effect.toggle !== undefined) {
        const toggleName = typeof effect.toggle === 'string' ? effect.toggle : `toggle_${node.id}`
        if (!toggles.has(toggleName)) {
          toggles.set(toggleName, node.display_name || toggleName)
        }
      }
    }
  }
  return toggles
}

// ---------------------------------------------------------------------------
// Slider discovery
// ---------------------------------------------------------------------------

export interface SliderInfo {
  name: string
  max: number
  step: number
  defaultVal: number
}

/**
 * Collect all sliders from active ability nodes.
 * Same-named sliders merge their max values (additive).
 * Returns a map of slider name → SliderInfo.
 */
export function getAtreeSliders(activeNodes: AbilityNode[]): Map<string, SliderInfo> {
  const sliders = new Map<string, SliderInfo>()
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type !== 'stat_scaling') continue
      if (effect.slider !== true && effect.slider_name === undefined) continue

      const sliderName = (typeof effect.slider_name === 'string' ? effect.slider_name : `slider_${node.id}`) as string
      const sliderMax = typeof effect.slider_max === 'number' ? effect.slider_max : 0
      const sliderStep = typeof effect.slider_step === 'number' ? effect.slider_step : 1
      const sliderDefault = typeof effect.slider_default === 'number' ? effect.slider_default : 0
      const behavior = (effect.behavior as string) || 'merge'

      const existing = sliders.get(sliderName)
      if (existing) {
        if (behavior === 'overwrite') {
          if (typeof effect.slider_max === 'number') existing.max = sliderMax
          if (typeof effect.slider_default === 'number') existing.defaultVal = sliderDefault
        } else {
          // merge: additive
          existing.max += sliderMax
          existing.defaultVal += sliderDefault
        }
      } else if (behavior === 'merge') {
        sliders.set(sliderName, {
          name: sliderName,
          max: sliderMax,
          step: sliderStep,
          defaultVal: sliderDefault,
        })
      }
    }
  }
  return sliders
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

/**
 * Apply active ability tree node effects to produce modified spell definitions
 * and bonus identifications/multiplier maps for use in damage calculations.
 *
 * Processing order:
 *   1. Spell effects: replace_spell, add_spell_prop, convert_spell_conv
 *   2. Stat effects: raw_stat, stat_scaling
 *
 * Effects are processed in node order (iterate activeNodes, then each node's effects).
 */
export function applyAtreeEffects(
  classType: string,
  activeNodes: AbilityNode[],
  preScaleStats?: Record<string, number>,
  toggleState?: Record<string, boolean>,
  sliderValues?: Record<string, number>,
): {
  spells: SpellDefinition[]
  meleeSpell: SpellDefinition | null
  extraIdentifications: Record<string, number>
  damMult: Record<string, number>
  defMult: Record<string, number>
  healMult: Record<string, number>
} {
  const baseSpells = CLASS_SPELLS[classType] ?? []
  const meleeWeaponType = CLASS_TO_WEAPON[classType]
  const baseMeleeSpell = meleeWeaponType ? DEFAULT_MELEE_SPELLS[meleeWeaponType] : undefined

  // Build mutable spell map from base class spells
  const spells = new Map<number, MutableSpell>()
  if (baseMeleeSpell) {
    spells.set(baseMeleeSpell.base_spell, spellDefToMutable(baseMeleeSpell))
  }
  for (const def of baseSpells) {
    spells.set(def.base_spell, spellDefToMutable(def))
  }

  // Build property map for atree_translate references
  const propMap = buildPropertyMap(activeNodes)

  // Pre-pass: Apply raw_stat 'prop' bonuses into propMap BEFORE replace_spell resolves hits.
  // WynnBuilder runs atree_scaling (which writes prop bonuses) before atree_translate (which
  // resolves hits). Example: Double/Triple Totem write num_totems into Aura's propMap entry
  // (abil:9) via raw_stat prop, which must be reflected when Aura's replace_spell resolveHits
  // reads "9.num_totems". Without this pre-pass, Aura always shows 1 totem regardless of
  // Double/Triple Totem being active.
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type !== 'raw_stat') continue
      if (effect.toggle !== undefined) {
        const toggleName = typeof effect.toggle === 'string' ? effect.toggle : `toggle_${node.id}`
        if (!toggleState?.[toggleName]) continue
      }
      const bonuses = effect.bonuses as Array<{ type: string; name: string; value: number | string; abil?: number; mult?: boolean }> | undefined
      if (!bonuses) continue
      for (const bonus of bonuses) {
        if (bonus.type !== 'prop' || typeof bonus.name !== 'string') continue
        const resolvedValue = resolveValue(bonus.value, propMap)
        const targetAbil = bonus.abil ?? node.id
        let props = propMap.get(targetAbil)
        if (!props) { props = {}; propMap.set(targetAbil, props) }
        if (bonus.mult) {
          props[bonus.name] = (typeof props[bonus.name] === 'number' ? props[bonus.name] as number : 1) * resolvedValue
        } else {
          props[bonus.name] = (typeof props[bonus.name] === 'number' ? props[bonus.name] as number : 0) + resolvedValue
        }
      }
    }
  }

  // Output accumulators
  const extraIdentifications: Record<string, number> = {}
  const damMult: Record<string, number> = {}
  const defMult: Record<string, number> = {}
  const healMult: Record<string, number> = {}

  // Pass 1a: ALL replace_spell effects first (WynnBuilder processes these in a separate loop)
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type === 'replace_spell') {
        processReplaceSpell(spells, effect, propMap)
      }
    }
  }

  // Pass 1b: add_spell_prop and convert_spell_conv (after all replace_spells are done)
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      if (effect.type === 'add_spell_prop') {
        processAddSpellProp(spells, effect, extraIdentifications, propMap)
      } else if (effect.type === 'convert_spell_conv') {
        processConvertSpellConv(spells, effect)
      }
    }
  }

  // Pass 2: Stat effects
  for (const node of activeNodes) {
    for (const effect of node.effects) {
      switch (effect.type) {
        case 'raw_stat':
          // skipNonToggleStatId=true: non-toggle id bonuses are pre-counted in preScaleStats (pre-Radiance)
          // skipProps=true: prop bonuses were already applied in the pre-pass above
          processRawStat(effect, extraIdentifications, damMult, defMult, healMult, propMap, node.id, toggleState, true, true)
          break
        case 'stat_scaling':
          processStatScaling(
            effect,
            preScaleStats ?? {},
            extraIdentifications,
            damMult,
            defMult,
            healMult,
            propMap,
            node.id,
            sliderValues,
          )
          break
      }
    }
  }

  // Convert mutable spells back to SpellDefinition[]
  // Maintain base spell order, then append any new spells from the atree
  const outputSpells: SpellDefinition[] = []
  const seen = new Set<number>()

  for (const def of baseSpells) {
    const mutable = spells.get(def.base_spell)
    if (mutable) {
      outputSpells.push(mutableToSpellDef(mutable))
    }
    seen.add(def.base_spell)
  }

  // Add any spells created by the atree that aren't in the base set
  for (const [bs, mutable] of spells) {
    if (bs === 0) continue // melee is handled separately in UI/calc
    if (!seen.has(bs)) {
      outputSpells.push(mutableToSpellDef(mutable))
    }
  }

  const meleeSpell = spells.has(0) ? mutableToSpellDef(spells.get(0)!) : null

  return {
    spells: outputSpells,
    meleeSpell,
    extraIdentifications,
    damMult,
    defMult,
    healMult,
  }
}
