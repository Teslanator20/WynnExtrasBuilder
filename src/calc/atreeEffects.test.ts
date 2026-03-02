import { describe, expect, it } from 'vitest'
import type { AbilityNode } from '../data/atree'
import { applyAtreeEffects } from './atreeEffects'

function makeNode(overrides: Partial<AbilityNode> = {}): AbilityNode {
  return {
    id: 1,
    display_name: 'Test Node',
    desc: 'Test description',
    parents: [],
    dependencies: [],
    blockers: [],
    cost: 0,
    display: { row: 0, col: 0, icon: '' },
    properties: {},
    effects: [],
    ...overrides,
  }
}

describe('applyAtreeEffects melee spell output', () => {
  it('returns the default base_spell 0 melee spell for classes with a weapon', () => {
    const result = applyAtreeEffects('warrior', [], {}, {}, {})

    expect(result.meleeSpell).not.toBeNull()
    expect(result.meleeSpell?.base_spell).toBe(0)
    expect(result.meleeSpell?.scaling).toBe('melee')
    expect(result.spells.every((spell) => spell.base_spell !== 0)).toBe(true)
  })

  it('exposes replace_spell(base_spell: 0) changes through meleeSpell', () => {
    const replaceMeleeNode = makeNode({
      id: 999,
      effects: [{
        type: 'replace_spell',
        base_spell: 0,
        name: 'Mastery Strike',
        display: 'Total',
        parts: [
          { name: 'Primary', type: 'damage', multipliers: [150, 0, 0, 0, 0, 0] },
          { name: 'Total', type: 'total', hits: { Primary: 2 } },
        ],
      }],
    })

    const result = applyAtreeEffects('warrior', [replaceMeleeNode], {}, {}, {})

    expect(result.meleeSpell).not.toBeNull()
    expect(result.meleeSpell?.name).toBe('Mastery Strike')
    expect(result.meleeSpell?.display).toBe('Total')
    expect(result.meleeSpell?.parts.map((part) => part.name)).toEqual(['Primary', 'Total'])
    expect(result.spells.every((spell) => spell.base_spell !== 0)).toBe(true)
  })
})
