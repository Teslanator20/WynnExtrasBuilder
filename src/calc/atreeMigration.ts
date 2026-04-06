import type { AbilityNode } from '../data/atree'

export interface AtreeMigrationResult {
  migratedIds: number[]
  removedNames: string[]
  totalOriginal: number
}

/**
 * Migrate ability tree node selections from legacy (pre-Fruma) to current data
 * by matching nodes by display_name. Node IDs shifted in the Fruma update for
 * some classes (Mage, Shaman, Archer) but names are unique within each class tree.
 */
export function migrateAtreeNodes(
  oldNodeIds: number[],
  classType: string,
  legacyAtree: Record<string, AbilityNode[]>,
  newAtree: Record<string, AbilityNode[]>,
): AtreeMigrationResult {
  const classKey = classType.charAt(0).toUpperCase() + classType.slice(1).toLowerCase()
  const oldNodes = legacyAtree[classKey] ?? []
  const newNodes = newAtree[classKey] ?? []

  // Build name → new ID lookup
  const newByName = new Map(newNodes.map(n => [n.display_name, n.id]))

  const migratedIds: number[] = []
  const removedNames: string[] = []

  for (const oldId of oldNodeIds) {
    const oldNode = oldNodes.find(n => n.id === oldId)
    if (!oldNode) continue

    const newId = newByName.get(oldNode.display_name)
    if (newId !== undefined) {
      migratedIds.push(newId)
    } else {
      removedNames.push(oldNode.display_name)
    }
  }

  return { migratedIds, removedNames, totalOriginal: oldNodeIds.length }
}
