import { describe, expect, it } from 'vitest'
import { parseItem } from './parser'

describe('parseItem icon normalization', () => {
  it('normalizes attribute icon metadata with object value', () => {
    const item = parseItem({
      name: 'Test Armor',
      type: 'helmet',
      tier: 'Legendary',
      lvl: 100,
      icon: {
        format: 'attribute',
        value: {
          name: 'helmet.diamond',
          id: 'minecraft:diamond_helmet',
          customModelData: { rangeDispatch: [8] },
        },
      },
    } as never)

    expect(item.icon).toEqual({
      format: 'attribute',
      value: {
        name: 'helmet.diamond',
        id: 'minecraft:diamond_helmet',
      },
    })
  })

  it('normalizes legacy icon metadata with string value', () => {
    const item = parseItem({
      name: 'Legacy Dagger',
      type: 'dagger',
      tier: 'Rare',
      lvl: 60,
      icon: {
        format: 'legacy',
        value: '352:0',
      },
    } as never)

    expect(item.icon).toEqual({
      format: 'legacy',
      value: '352:0',
    })
  })

  it('normalizes skin icon metadata with string hash', () => {
    const hash = '8883ef0dd8855c83874046a5f569f98b9666d7b0410caf3c93b6d3b3fff27352'
    const item = parseItem({
      name: 'Mask',
      type: 'helmet',
      tier: 'Unique',
      lvl: 20,
      icon: {
        format: 'skin',
        value: hash,
      },
    } as never)

    expect(item.icon).toEqual({
      format: 'skin',
      value: hash,
    })
  })

  it('drops unknown icon formats and malformed icon values', () => {
    const withUnknownFormat = parseItem({
      name: 'Unknown Format',
      type: 'ring',
      tier: 'Unique',
      lvl: 30,
      icon: {
        format: 'somethingElse',
        value: 'foo',
      },
    } as never)

    const withMalformedAttributeValue = parseItem({
      name: 'Malformed Attribute',
      type: 'helmet',
      tier: 'Legendary',
      lvl: 90,
      icon: {
        format: 'attribute',
        value: {
          customModelData: 2,
        },
      },
    } as never)

    expect(withUnknownFormat.icon).toBeUndefined()
    expect(withMalformedAttributeValue.icon).toBeUndefined()
  })
})
