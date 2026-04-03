// Game constants and timing utilities — ported from WynnBuilder Beta
// Reference: js/game/game_rules.js, js/game/build_utils.js, js/core/utils.js

// ─── Game Constants ─────────────────────────────────────────────────────────

/** Hidden base HP regen added to HPR per tick (not shown in UI) */
export const HIDDEN_BASE_HPR = 3

/** HP regen tick period in seconds */
export const HPR_TICK_SECONDS = 4

/** Base mana regen per MANA_TICK_SECONDS */
export const BASE_MANA_REGEN = 25

/** Mana regen tick period in seconds */
export const MANA_TICK_SECONDS = 5

/** Spell cast time in seconds */
export const SPELL_CAST_TIME = 0.3

/** Delay between spell casts in seconds */
export const SPELL_CAST_DELAY = 0.1

/** Mana penalty per consecutive recast of the same spell */
export const RECAST_MANA_PENALTY = 5

/** Attack speed names in order */
export const ATTACK_SPEEDS = [
  'SUPER_SLOW', 'VERY_SLOW', 'SLOW', 'NORMAL', 'FAST', 'VERY_FAST', 'SUPER_FAST',
] as const

/** Base damage multiplier per attack speed tier (index matches ATTACK_SPEEDS) */
export const BASE_DAMAGE_MULTIPLIER = [0.51, 0.83, 1.5, 2.05, 2.5, 3.1, 4.3] as const

/** Skill point order used by WB */
export const SKP_ORDER = ['str', 'dex', 'int', 'def', 'agi'] as const

// ─── Utility Functions ──────────────────────────────────────────────────────

/**
 * Round values very close to an integer to that integer.
 * Prevents floating-point drift (e.g., 2.9999999999 → 3).
 */
export function roundNear(value: number): number {
  const eps = 0.00000001
  if (Math.abs(value - Math.round(value)) < eps) {
    return Math.round(value)
  }
  return value
}

/**
 * Combine raw and percentage bonuses.
 * Positive raw: raw + raw * pct. Negative raw: min(0, raw - raw * pct).
 */
export function rawToPct(raw: number, pct: number): number {
  if (raw < 0) return Math.min(0, raw - raw * pct)
  if (raw > 0) return raw + raw * pct
  return 0
}

/**
 * Same as rawToPct but without clamping negative to 0.
 */
export function rawToPctUncapped(raw: number, pct: number): number {
  if (raw < 0) return raw - raw * pct
  if (raw > 0) return raw + raw * pct
  return 0
}

// ─── Timing Utilities ───────────────────────────────────────────────────────

/**
 * Compute wall-clock time delta for a single cast (melee or spell)
 * and the resulting melee cooldown.
 * Reference: js/solver/pure/utils.js:compute_wall_dt
 */
export function computeWallDt(
  isMelee: boolean,
  isSpell: boolean,
  meleeCd: number,
  meleePeriod: number,
  castTime: number,
  delay: number,
): { wallDt: number; meleeCd: number } {
  if (isMelee) {
    return { wallDt: meleeCd + delay, meleeCd: Math.max(0, meleePeriod - delay) }
  }
  if (isSpell) {
    const spellDt = castTime + delay
    return { wallDt: spellDt, meleeCd: Math.max(0, meleeCd - spellDt) }
  }
  return { wallDt: 0, meleeCd }
}

/**
 * Compute effective melee hit count for a "Melee Time" row.
 * Reference: js/solver/pure/utils.js:compute_melee_time_hits
 */
export function computeMeleeTimeHits(
  qtySeconds: number,
  atkSpdIndex: number,
  atkTier: number,
  delay: number = SPELL_CAST_DELAY,
): number {
  let adjAtkSpd = atkSpdIndex + atkTier
  adjAtkSpd = Math.max(0, Math.min(6, adjAtkSpd))
  const meleePeriod = 1 / BASE_DAMAGE_MULTIPLIER[adjAtkSpd]
  return qtySeconds / Math.max(meleePeriod, delay)
}

/**
 * Compute melee time hits from a SolverStatMap (convenience wrapper).
 * Extracts atkSpd index and atkTier from the map.
 */
export function computeMeleeTimeHitsFromMap(
  qtySeconds: number,
  baseStats: Map<string, any>,
  delay: number = SPELL_CAST_DELAY,
): number {
  const atkSpdIdx = ATTACK_SPEEDS.indexOf(baseStats.get('atkSpd') as any)
  const atkTier = baseStats.get('atkTier') ?? 0
  return computeMeleeTimeHits(qtySeconds, atkSpdIdx >= 0 ? atkSpdIdx : 3, atkTier, delay)
}

// ─── Combo Cycle Time ──────────────────────────────────────────────────────

/**
 * Compute combo cycle time from parsed combo rows and weapon stats.
 * Sums wall-clock time for each non-excluded cast, accounting for melee
 * cooldowns, spell cast times, and delays.
 * Reference: js/solver/pure/utils.js:compute_combo_cycle_time
 */
export function computeComboCycleTime(
  rows: { qty: number; spell: any; manaExcl?: boolean; isMeleeTime?: boolean; castTime?: number; delay?: number; pseudo?: string | null; simQty?: number }[],
  weaponStatMap: Map<string, any>,
): number {
  let adjAtkSpd = ATTACK_SPEEDS.indexOf((weaponStatMap.get('atkSpd') || 'NORMAL') as any)
    + (weaponStatMap.get('atkTier') ?? 0)
  adjAtkSpd = Math.max(0, Math.min(6, adjAtkSpd))
  const meleePeriod = 1 / BASE_DAMAGE_MULTIPLIER[adjAtkSpd]

  let autoTime = 0
  let meleeCd = 0
  for (const row of rows) {
    if (row.pseudo || !row.spell || row.manaExcl) continue
    if (row.isMeleeTime) {
      autoTime += row.qty
      meleeCd = 0
      continue
    }
    const recastBase = row.spell.mana_derived_from ?? row.spell.base_spell
    const isMelee = recastBase === 0
    const isSpell = row.spell.cost != null
    const effCastTime = isMelee ? 0 : (row.castTime ?? SPELL_CAST_TIME)
    const effDelay = row.delay ?? SPELL_CAST_DELAY
    const simQty = row.simQty ?? Math.round(row.qty)
    for (let i = 0; i < simQty; i++) {
      const dt = computeWallDt(isMelee, isSpell, meleeCd, meleePeriod, effCastTime, effDelay)
      autoTime += dt.wallDt
      meleeCd = dt.meleeCd
    }
  }
  // Flush remaining melee cooldown at end of combo
  autoTime += meleeCd
  return autoTime > 0 ? Math.round(autoTime * 100) / 100 : 0
}
