import type { RaidAspect, PlayerAspect } from '../api/wynnExtrasApi'

// Thresholds to enter each tier (tier 1 = 0 copies, tier N+1 reached at threshold[N-1])
const TIER_THRESHOLDS: Record<string, number[]> = {
  Mythic: [1, 5, 15],
  Fabled: [1, 15, 75],
  Legendary: [1, 5, 30, 150],
}

// Weight gained when advancing from tier N to tier N+1
const TIER_WEIGHTS: Record<string, number[]> = {
  Mythic: [13.55, 10.0, 6.45],
  Fabled: [0.65, 0.5, 0.15],
  Legendary: [0.4, 0.3, 0.2, 0.1],
}

export interface TierInfo {
  tier: number
  tierStart: number
  tierEnd: number | null
  remaining: number
  maxed: boolean
}

export function getTierInfo(rarity: string, amount: number): TierInfo {
  const thresholds = TIER_THRESHOLDS[rarity]
  if (!thresholds) return { tier: 1, tierStart: 0, tierEnd: null, remaining: 0, maxed: false }

  const maxThreshold = thresholds[thresholds.length - 1]
  if (amount >= maxThreshold) {
    return { tier: thresholds.length + 1, tierStart: maxThreshold, tierEnd: null, remaining: 0, maxed: true }
  }

  let tier = 1
  let tierStart = 0
  for (let i = 0; i < thresholds.length; i++) {
    if (amount >= thresholds[i]) {
      tier = i + 2
      tierStart = thresholds[i]
    } else {
      const tierEnd = thresholds[i]
      return { tier, tierStart, tierEnd, remaining: tierEnd - amount, maxed: false }
    }
  }

  return { tier, tierStart, tierEnd: null, remaining: 0, maxed: true }
}

export function calculateAspectScore(rarity: string, amount: number): number {
  const thresholds = TIER_THRESHOLDS[rarity]
  const weights = TIER_WEIGHTS[rarity]
  if (!thresholds || !weights) return 0

  const maxThreshold = thresholds[thresholds.length - 1]
  if (amount >= maxThreshold) return 0

  // Find current tier (0-indexed)
  let currentTier = 0
  for (let i = 0; i < thresholds.length; i++) {
    if (amount >= thresholds[i]) {
      currentTier = i + 1
    } else {
      break
    }
  }

  // Score = weight for the next tier transition
  return weights[currentTier] ?? 0
}

export function calculatePoolScore(
  poolAspects: RaidAspect[],
  playerAspects: PlayerAspect[],
): number {
  const playerMap = new Map(playerAspects.map(a => [a.name, a.amount]))

  let total = 0
  for (const aspect of poolAspects) {
    const amount = playerMap.get(aspect.name) ?? 0
    total += calculateAspectScore(aspect.rarity, amount)
  }
  return Math.round(total * 100) / 100
}

// Returns next weekly reset in ms from now (Friday 18:00 UTC = Friday 19:00 CET)
export function getNextWeeklyResetMs(): number {
  const now = new Date()
  const day = now.getUTCDay() // 0=Sun, 5=Fri
  const daysUntilFri = (5 - day + 7) % 7
  const reset = new Date(now)
  reset.setUTCDate(now.getUTCDate() + daysUntilFri)
  reset.setUTCHours(18, 0, 0, 0)
  if (reset <= now) reset.setUTCDate(reset.getUTCDate() + 7)
  return reset.getTime() - now.getTime()
}

// Returns next daily reset in ms from now (daily 18:00 UTC = 19:00 CET)
export function getNextDailyResetMs(): number {
  const now = new Date()
  const reset = new Date(now)
  reset.setUTCHours(18, 0, 0, 0)
  if (reset <= now) reset.setUTCDate(reset.getUTCDate() + 1)
  return reset.getTime() - now.getTime()
}

export function formatCountdown(ms: number): string {
  if (ms <= 0) return '0s'
  const totalSeconds = Math.floor(ms / 1000)
  const days = Math.floor(totalSeconds / 86400)
  const hours = Math.floor((totalSeconds % 86400) / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (days > 0) return `${days}d ${hours}h ${minutes}m`
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`
  return `${minutes}m ${seconds}s`
}
