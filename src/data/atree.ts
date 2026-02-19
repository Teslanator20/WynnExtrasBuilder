// Ability tree type definitions

export interface AbilityNodeDisplay {
  row: number
  col: number
  icon: string
}

export interface AbilityNodeEffect {
  type: string
  name?: string
  cost?: number
  base_spell?: number
  spell_type?: string
  display?: string
  target_part?: string
  multipliers?: number[]
  hits?: Record<string, number>
  parts?: {
    name: string
    type: string
    use_str?: boolean
    multipliers?: number[]
    hits?: Record<string, number>
  }[]
  [key: string]: unknown
}

export interface AbilityNode {
  display_name: string
  desc: string
  parents: number[]
  dependencies: number[]
  blockers: number[]
  cost: number
  display: AbilityNodeDisplay
  properties: Record<string, unknown>
  effects: AbilityNodeEffect[]
  id: number
  archetype?: string
  archetype_req?: number
  base_abil?: number
}

export type AbilityTree = Record<string, AbilityNode[]>
