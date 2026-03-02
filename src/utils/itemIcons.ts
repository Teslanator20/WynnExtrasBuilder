import type { Item, ItemIcon, ItemType } from '../data/items'

export interface ConnectionLike {
  saveData?: boolean
  effectiveType?: string
}

export interface ItemIconCandidate {
  src: string
  pixelated: boolean
  remote: boolean
}

export interface ResolveItemIconOptions {
  disableRemote?: boolean
  includeFallback?: boolean
}

const REMOTE_CONSTRAINED_TYPES = new Set(['2g', 'slow-2g'])

const ARMOR_TYPES = new Set<ItemType>(['helmet', 'chestplate', 'leggings', 'boots'])

// Known upstream key quirks where the canonical texture key differs from item payload value.
const ICON_NAME_ALIASES: Record<string, string[]> = {
  'necklace.basicBroach': ['necklace.basicIron'],
}

// Missing local armor keys in the 16x16 texture pack: map to visually close fallback materials.
const ARMOR_MATERIAL_ALIASES: Record<string, string[]> = {
  creeper: ['leather'],
  zombie: ['leather'],
  pumpkin: ['leather'],
  jackolantern: ['leather'],
}

const TYPE_ABBREVIATIONS: Record<ItemType, string> = {
  helmet: 'H',
  chestplate: 'C',
  leggings: 'L',
  boots: 'B',
  spear: 'Sp',
  bow: 'Bw',
  wand: 'Wd',
  dagger: 'Dg',
  relik: 'Rk',
  ring: 'Rg',
  bracelet: 'Br',
  necklace: 'Nk',
}

function isArmorType(type: ItemType): type is 'helmet' | 'chestplate' | 'leggings' | 'boots' {
  return ARMOR_TYPES.has(type)
}

function uniqueCandidates(candidates: ItemIconCandidate[]): ItemIconCandidate[] {
  const seen = new Set<string>()
  const deduped: ItemIconCandidate[] = []
  for (const candidate of candidates) {
    if (seen.has(candidate.src)) continue
    seen.add(candidate.src)
    deduped.push(candidate)
  }
  return deduped
}

function getIconName(icon?: ItemIcon): string | undefined {
  if (!icon) return undefined
  if (typeof icon.value === 'string') return icon.value
  return icon.value.name
}

function getLegacyValue(icon?: ItemIcon): string | undefined {
  if (!icon || icon.format !== 'legacy') return undefined
  return typeof icon.value === 'string' ? icon.value : undefined
}

function getSkinValue(icon?: ItemIcon): string | undefined {
  if (!icon || icon.format !== 'skin') return undefined
  return typeof icon.value === 'string' ? icon.value : undefined
}

function resolveAliases(name: string): string[] {
  return [name, ...(ICON_NAME_ALIASES[name] ?? [])]
}

function resolveArmorCandidates(type: ItemType, name: string): ItemIconCandidate[] {
  if (!isArmorType(type)) return []
  const [slotMaybe, materialMaybe] = name.split('.', 2)
  const slot = isArmorType(slotMaybe as ItemType) ? (slotMaybe as ItemType) : type
  const material = materialMaybe || name
  const materials = [material, ...(ARMOR_MATERIAL_ALIASES[material] ?? [])]

  return materials.map((m) => ({
    src: `/media/items/armor/${slot}/${m}_${slot}.png`,
    pixelated: true,
    remote: false,
  }))
}

function resolveCdnCandidates(name: string): ItemIconCandidate[] {
  return resolveAliases(name).map((iconName) => ({
    src: `https://cdn.wynncraft.com/nextgen/itemguide/3.3/${iconName}.webp`,
    pixelated: false,
    remote: true,
  }))
}

function typeFallbackColor(type: ItemType): string {
  if (isArmorType(type)) return '#6b7280'
  if (type === 'ring' || type === 'bracelet' || type === 'necklace') return '#ca8a04'
  return '#2563eb'
}

function buildTypeFallbackIcon(type: ItemType): string {
  const short = TYPE_ABBREVIATIONS[type] ?? '?'
  const bg = typeFallbackColor(type)
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 16 16">` +
    `<rect width="16" height="16" rx="3" fill="${bg}"/>` +
    `<text x="8" y="11" text-anchor="middle" font-size="7" font-family="monospace" fill="#ffffff">${short}</text>` +
    `</svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

export function shouldDisableRemoteItemIcons(connection?: ConnectionLike): boolean {
  if (!connection) return false
  if (connection.saveData === true) return true
  return !!connection.effectiveType && REMOTE_CONSTRAINED_TYPES.has(connection.effectiveType)
}

export function getNavigatorConnection(): ConnectionLike | undefined {
  if (typeof navigator === 'undefined') return undefined
  const nav = navigator as Navigator & { connection?: ConnectionLike }
  return nav.connection
}

export function resolveItemIconCandidates(
  item: Pick<Item, 'type' | 'icon'>,
  options: ResolveItemIconOptions = {},
): ItemIconCandidate[] {
  const includeFallback = options.includeFallback !== false
  const candidates: ItemIconCandidate[] = []
  const icon = item.icon

  if (icon?.format === 'attribute') {
    const name = getIconName(icon)
    if (name) {
      if (isArmorType(item.type)) {
        candidates.push(...resolveArmorCandidates(item.type, name))
      } else {
        candidates.push(...resolveCdnCandidates(name))
      }
    }
  } else if (icon?.format === 'legacy') {
    const value = getLegacyValue(icon)
    if (value) {
      const cdnName = value.replaceAll(':', '_')
      candidates.push(...resolveCdnCandidates(cdnName))
    }
  } else if (icon?.format === 'skin') {
    const hash = getSkinValue(icon)
    if (hash) {
      candidates.push({
        src: `https://mc-heads.net/head/${hash}`,
        pixelated: true,
        remote: true,
      })
    }
  }

  const filtered = options.disableRemote ? candidates.filter((candidate) => !candidate.remote) : candidates
  const deduped = uniqueCandidates(filtered)

  if (includeFallback) {
    deduped.push({
      src: buildTypeFallbackIcon(item.type),
      pixelated: false,
      remote: false,
    })
  }

  return deduped
}
