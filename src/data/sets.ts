// Wynncraft item set definitions

export interface SetBonus {
  requiredItems: number
  bonuses: Record<string, number>
}

export interface ItemSet {
  name: string
  items: string[] // item names in the set
  bonuses: SetBonus[]
}

export function getActiveSetBonuses(
  set: ItemSet,
  equippedCount: number
): Record<string, number> {
  const activeBonuses: Record<string, number> = {}

  for (const bonus of set.bonuses) {
    if (equippedCount >= bonus.requiredItems) {
      for (const [stat, value] of Object.entries(bonus.bonuses)) {
        activeBonuses[stat] = (activeBonuses[stat] || 0) + value
      }
    }
  }

  return activeBonuses
}
