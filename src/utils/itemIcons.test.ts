import { describe, expect, it } from 'vitest'
import type { Item } from '../data/items'
import {
  resolveItemIconCandidates,
  shouldDisableRemoteItemIcons,
} from './itemIcons'

type IconItem = Pick<Item, 'type' | 'icon'>

describe('resolveItemIconCandidates', () => {
  it('resolves attribute armor icons to local textures', () => {
    const item: IconItem = {
      type: 'helmet',
      icon: { format: 'attribute', value: { name: 'helmet.diamond', id: 'minecraft:diamond_helmet' } },
    }

    expect(resolveItemIconCandidates(item, { includeFallback: false })).toEqual([
      {
        src: '/media/items/armor/helmet/diamond_helmet.png',
        pixelated: true,
        remote: false,
      },
    ])
  })

  it('includes armor material alias fallbacks for known missing keys', () => {
    const item: IconItem = {
      type: 'helmet',
      icon: { format: 'attribute', value: { name: 'helmet.creeper' } },
    }

    const candidates = resolveItemIconCandidates(item, { includeFallback: false })
    expect(candidates.map((c) => c.src)).toEqual([
      '/media/items/armor/helmet/creeper_helmet.png',
      '/media/items/armor/helmet/leather_helmet.png',
    ])
  })

  it('resolves non-armor attribute icons to Wynncraft CDN', () => {
    const item: IconItem = {
      type: 'spear',
      icon: { format: 'attribute', value: { name: 'spear.basicWood' } },
    }

    expect(resolveItemIconCandidates(item, { includeFallback: false })).toEqual([
      {
        src: 'https://cdn.wynncraft.com/nextgen/itemguide/3.3/spear.basicWood.webp',
        pixelated: false,
        remote: true,
      },
    ])
  })

  it('adds known CDN alias fallback for misspelled upstream keys', () => {
    const item: IconItem = {
      type: 'necklace',
      icon: { format: 'attribute', value: { name: 'necklace.basicBroach' } },
    }

    const candidates = resolveItemIconCandidates(item, { includeFallback: false })
    expect(candidates.map((c) => c.src)).toEqual([
      'https://cdn.wynncraft.com/nextgen/itemguide/3.3/necklace.basicBroach.webp',
      'https://cdn.wynncraft.com/nextgen/itemguide/3.3/necklace.basicIron.webp',
    ])
  })

  it('resolves legacy icons by replacing colon with underscore', () => {
    const item: IconItem = {
      type: 'dagger',
      icon: { format: 'legacy', value: '352:0' },
    }

    expect(resolveItemIconCandidates(item, { includeFallback: false })).toEqual([
      {
        src: 'https://cdn.wynncraft.com/nextgen/itemguide/3.3/352_0.webp',
        pixelated: false,
        remote: true,
      },
    ])
  })

  it('resolves skin icons through mc-heads with pixel rendering', () => {
    const hash = '8883ef0dd8855c83874046a5f569f98b9666d7b0410caf3c93b6d3b3fff27352'
    const item: IconItem = {
      type: 'helmet',
      icon: { format: 'skin', value: hash },
    }

    expect(resolveItemIconCandidates(item, { includeFallback: false })).toEqual([
      {
        src: `https://mc-heads.net/head/${hash}`,
        pixelated: true,
        remote: true,
      },
    ])
  })

  it('falls back to a local generic icon when icon metadata is missing', () => {
    const item: IconItem = {
      type: 'ring',
      icon: undefined,
    }

    const candidates = resolveItemIconCandidates(item)
    expect(candidates).toHaveLength(1)
    expect(candidates[0].remote).toBe(false)
    expect(candidates[0].src.startsWith('data:image/svg+xml;utf8,')).toBe(true)
  })

  it('strips remote icon candidates in constrained bandwidth mode', () => {
    const item: IconItem = {
      type: 'spear',
      icon: { format: 'attribute', value: { name: 'spear.basicWood' } },
    }

    const candidates = resolveItemIconCandidates(item, { disableRemote: true })
    expect(candidates.every((candidate) => candidate.remote === false)).toBe(true)
    expect(candidates).toHaveLength(1)
  })
})

describe('shouldDisableRemoteItemIcons', () => {
  it('returns true for save-data connections', () => {
    expect(shouldDisableRemoteItemIcons({ saveData: true })).toBe(true)
  })

  it('returns true for slow-2g and 2g effective types', () => {
    expect(shouldDisableRemoteItemIcons({ effectiveType: 'slow-2g' })).toBe(true)
    expect(shouldDisableRemoteItemIcons({ effectiveType: '2g' })).toBe(true)
  })

  it('returns false for unconstrained connections', () => {
    expect(shouldDisableRemoteItemIcons({ effectiveType: '4g' })).toBe(false)
    expect(shouldDisableRemoteItemIcons(undefined)).toBe(false)
  })
})
