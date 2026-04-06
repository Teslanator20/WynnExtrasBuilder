import { describe, expect, it } from 'vitest'
import { encodeWPBHash, decodeWPBHash } from './encoding'

describe('WPB skill point encoding', () => {
  it('round-trips manual skill points above 100 up to the supported 150 cap', () => {
    const hash = encodeWPBHash({
      buildName: 'Potion Test',
      classType: 'warrior',
      level: 106,
      items: Array(9).fill(null),
      powders: Array.from({ length: 9 }, () => []),
      skillPoints: {
        strength: 120,
        dexterity: 150,
        intelligence: 0,
        defense: 99,
        agility: 5,
      },
      aspects: [null, null, null, null, null],
      dataSource: 'production',
    })

    const decoded = decodeWPBHash(hash)

    expect(decoded).not.toBeNull()
    expect(decoded!.skillPoints).toEqual({
      strength: 120,
      dexterity: 150,
      intelligence: 0,
      defense: 99,
      agility: 5,
    })
    expect(decoded!.dataSource).toBe('production')
  })
})
