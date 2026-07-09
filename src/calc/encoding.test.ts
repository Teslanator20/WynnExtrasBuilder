import { describe, expect, it } from 'vitest'
import {
  encodeWPBHash, decodeWPBHash,
  encodeWynnBuilderHash, decodeWynnBuilderHash, detectHashDataSource,
} from './encoding'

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

// WynnBuilder's custom Base64 alphabet (6 bits per char, LSB first)
const WB_B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz+-'

describe('WynnBuilder binary export', () => {
  const build = {
    itemIds: [10, 20, 30, 40, 50, 60, 70, 80, 90] as (number | null)[], // our slot order
    powders: Array.from({ length: 9 }, () => []),
    skillPoints: { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 },
    level: 121,
    dataSource: 'production' as const,
  }

  it('emits the binary VECTOR_FLAG (12) and the post-Fruma-merge version id 32 (2.2.2.0)', () => {
    const hash = encodeWynnBuilderHash(build)
    // Header layout (WB js/builder/build_encode_decode.js decodeHeader):
    // 6-bit binary flag (VECTOR_FLAG = 0xC), then 10-bit wynn_version_id.
    expect(WB_B64.indexOf(hash[0])).toBe(12)
    const versionId = WB_B64.indexOf(hash[1]) | ((WB_B64.indexOf(hash[2]) & 0xF) << 6)
    // In WB's post-Fruma-merge wynn_version_names (wynnbuilder.github.io commit
    // e0eeae2, 2026-07-08; 33 entries) '2.2.2.0' — the version our shipped
    // public/data matches — is index 32 = WYNN_VERSION_LATEST. Any id past the
    // list end makes WB reject the hash, which is what happened when we emitted
    // the old beta index 34; ids below LATEST trigger WB's "older version" prompt.
    expect(versionId).toBe(32)
    expect(versionId).toBeLessThanOrEqual(32)
  })

  it('round-trips through our own WB binary decoder as a production build', () => {
    const hash = encodeWynnBuilderHash(build)
    expect(detectHashDataSource(hash)).toBe('production')
    const decoded = decodeWynnBuilderHash(hash)
    expect(decoded).not.toBeNull()
    expect(decoded!.dataSource).toBe('production')
    expect(decoded!.itemIds).toEqual(build.itemIds)
    expect(decoded!.level).toBe(121)
    expect(decoded!.skillPoints).toEqual(build.skillPoints)
  })
})
