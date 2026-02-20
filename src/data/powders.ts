// Wynncraft powder data

import type { Element } from './items'

export interface PowderTier {
  element: Element
  tier: number // 1-6
  name: string
  // Weapon effects (added to damage)
  minDamage: number
  maxDamage: number
  // Armor effects (added to defense)
  defense: number
  defenseConversion: number // % of health converted
  // Special effect at tier 4+
  specialMin?: number
  specialMax?: number
}

export interface PowderSpecial {
  name: string
  element: Element
  description: string
}

// Powder data by element and tier
export const POWDER_DATA: Record<Element, PowderTier[]> = {
  earth: [
    { element: 'earth', tier: 1, name: 'Earth I', minDamage: 3, maxDamage: 6, defense: 2, defenseConversion: 0 },
    { element: 'earth', tier: 2, name: 'Earth II', minDamage: 5, maxDamage: 8, defense: 4, defenseConversion: 0 },
    { element: 'earth', tier: 3, name: 'Earth III', minDamage: 6, maxDamage: 10, defense: 8, defenseConversion: 0 },
    { element: 'earth', tier: 4, name: 'Earth IV', minDamage: 8, maxDamage: 14, defense: 14, defenseConversion: 0, specialMin: 50, specialMax: 120 },
    { element: 'earth', tier: 5, name: 'Earth V', minDamage: 11, maxDamage: 16, defense: 22, defenseConversion: 0, specialMin: 80, specialMax: 160 },
    { element: 'earth', tier: 6, name: 'Earth VI', minDamage: 13, maxDamage: 18, defense: 30, defenseConversion: 0, specialMin: 100, specialMax: 200 },
  ],
  thunder: [
    { element: 'thunder', tier: 1, name: 'Thunder I', minDamage: 1, maxDamage: 8, defense: 1, defenseConversion: 0 },
    { element: 'thunder', tier: 2, name: 'Thunder II', minDamage: 1, maxDamage: 12, defense: 2, defenseConversion: 0 },
    { element: 'thunder', tier: 3, name: 'Thunder III', minDamage: 2, maxDamage: 15, defense: 3, defenseConversion: 0 },
    { element: 'thunder', tier: 4, name: 'Thunder IV', minDamage: 3, maxDamage: 20, defense: 5, defenseConversion: 0, specialMin: 60, specialMax: 140 },
    { element: 'thunder', tier: 5, name: 'Thunder V', minDamage: 4, maxDamage: 24, defense: 9, defenseConversion: 0, specialMin: 100, specialMax: 180 },
    { element: 'thunder', tier: 6, name: 'Thunder VI', minDamage: 5, maxDamage: 28, defense: 13, defenseConversion: 0, specialMin: 120, specialMax: 220 },
  ],
  water: [
    { element: 'water', tier: 1, name: 'Water I', minDamage: 3, maxDamage: 4, defense: 3, defenseConversion: 0 },
    { element: 'water', tier: 2, name: 'Water II', minDamage: 4, maxDamage: 7, defense: 5, defenseConversion: 0 },
    { element: 'water', tier: 3, name: 'Water III', minDamage: 5, maxDamage: 9, defense: 9, defenseConversion: 0 },
    { element: 'water', tier: 4, name: 'Water IV', minDamage: 6, maxDamage: 12, defense: 14, defenseConversion: 0, specialMin: 40, specialMax: 100 },
    { element: 'water', tier: 5, name: 'Water V', minDamage: 8, maxDamage: 14, defense: 21, defenseConversion: 0, specialMin: 70, specialMax: 140 },
    { element: 'water', tier: 6, name: 'Water VI', minDamage: 10, maxDamage: 16, defense: 28, defenseConversion: 0, specialMin: 90, specialMax: 180 },
  ],
  fire: [
    { element: 'fire', tier: 1, name: 'Fire I', minDamage: 2, maxDamage: 5, defense: 2, defenseConversion: 0 },
    { element: 'fire', tier: 2, name: 'Fire II', minDamage: 4, maxDamage: 8, defense: 3, defenseConversion: 0 },
    { element: 'fire', tier: 3, name: 'Fire III', minDamage: 5, maxDamage: 10, defense: 5, defenseConversion: 0 },
    { element: 'fire', tier: 4, name: 'Fire IV', minDamage: 7, maxDamage: 14, defense: 9, defenseConversion: 0, specialMin: 70, specialMax: 130 },
    { element: 'fire', tier: 5, name: 'Fire V', minDamage: 9, maxDamage: 17, defense: 14, defenseConversion: 0, specialMin: 110, specialMax: 170 },
    { element: 'fire', tier: 6, name: 'Fire VI', minDamage: 11, maxDamage: 20, defense: 20, defenseConversion: 0, specialMin: 130, specialMax: 210 },
  ],
  air: [
    { element: 'air', tier: 1, name: 'Air I', minDamage: 2, maxDamage: 6, defense: 1, defenseConversion: 0 },
    { element: 'air', tier: 2, name: 'Air II', minDamage: 3, maxDamage: 10, defense: 2, defenseConversion: 0 },
    { element: 'air', tier: 3, name: 'Air III', minDamage: 4, maxDamage: 12, defense: 4, defenseConversion: 0 },
    { element: 'air', tier: 4, name: 'Air IV', minDamage: 5, maxDamage: 16, defense: 7, defenseConversion: 0, specialMin: 50, specialMax: 120 },
    { element: 'air', tier: 5, name: 'Air V', minDamage: 7, maxDamage: 19, defense: 11, defenseConversion: 0, specialMin: 80, specialMax: 160 },
    { element: 'air', tier: 6, name: 'Air VI', minDamage: 8, maxDamage: 22, defense: 16, defenseConversion: 0, specialMin: 100, specialMax: 200 },
  ],
}

// Weapon powder specials (activated from weapon slot)
export const POWDER_SPECIALS_WEAPON: PowderSpecial[] = [
  { name: 'Quake', element: 'earth', description: 'Deals earth damage in an area around you.' },
  { name: 'Chain Lightning', element: 'thunder', description: 'Bounces lightning between nearby enemies.' },
  { name: 'Curse', element: 'water', description: 'Slows enemies and reduces their damage.' },
  { name: 'Courage', element: 'fire', description: 'Deals fire damage and ignites enemies.' },
  { name: 'Wind Prison', element: 'air', description: 'Traps enemies in a wind vortex.' },
]

// Armor powder specials (activated from armor slots)
export const POWDER_SPECIALS_ARMOR: PowderSpecial[] = [
  { name: 'Bash', element: 'earth', description: 'Knocks back nearby enemies.' },
  { name: 'Static', element: 'thunder', description: 'Electrifies you, dealing thunder damage to attackers.' },
  { name: 'Concentration', element: 'water', description: 'Restores mana over time.' },
  { name: 'Endurance', element: 'fire', description: 'Temporarily reduces damage taken.' },
  { name: 'Dodge', element: 'air', description: 'Grants a chance to dodge incoming attacks.' },
]

// Legacy export (weapon specials for backwards compat)
export const POWDER_SPECIALS = POWDER_SPECIALS_WEAPON

export function getPowder(element: Element, tier: number): PowderTier | undefined {
  return POWDER_DATA[element]?.find(p => p.tier === tier)
}

export function getPowderDisplayName(element: Element, tier: number): string {
  const tierRoman = ['I', 'II', 'III', 'IV', 'V', 'VI'][tier - 1]
  const elementName = element.charAt(0).toUpperCase() + element.slice(1)
  return `${elementName} ${tierRoman}`
}
