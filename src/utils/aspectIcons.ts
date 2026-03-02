import type { ClassType } from '../data/items'

const CLASS_ASPECT_ICONS: Record<ClassType, string> = {
  warrior: '/media/aspects/warrior.png',
  archer: '/media/aspects/archer.png',
  mage: '/media/aspects/mage.png',
  assassin: '/media/aspects/assassin.png',
  shaman: '/media/aspects/shaman.png',
}

function isClassType(value: string): value is ClassType {
  return Object.prototype.hasOwnProperty.call(CLASS_ASPECT_ICONS, value)
}

function normalizeClassType(className?: string | null): ClassType | null {
  const key = className?.toLowerCase()
  if (!key || !isClassType(key)) return null
  return key
}

export function getAspectIconPath({
  className,
}: {
  className?: string | null
}): string | null {
  const classType = normalizeClassType(className)
  if (!classType) return null
  return CLASS_ASPECT_ICONS[classType]
}
