// Wynncraft aspect data

import type { ClassType } from './items'

export interface Aspect {
  name: string
  class: ClassType
  description: string
  stats: Record<string, number>
  id: number
}

export interface AspectSlot {
  class: ClassType
  index: number
  aspect?: Aspect
}

// Each class has aspect slots
export const ASPECT_SLOTS_PER_CLASS = 5

export function getAspectSlots(classType: ClassType): AspectSlot[] {
  return Array.from({ length: ASPECT_SLOTS_PER_CLASS }, (_, i) => ({
    class: classType,
    index: i,
  }))
}
