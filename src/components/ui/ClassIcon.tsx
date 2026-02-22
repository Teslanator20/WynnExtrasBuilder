import type { ClassType } from '../../data/items'

interface ClassIconProps {
  classType: ClassType
  size?: number
  className?: string
}

const CLASS_IMAGES: Record<ClassType, string> = {
  warrior:  '/media/classes/class_warrior.png',
  archer:   '/media/classes/class_archer.png',
  mage:     '/media/classes/class_mage.png',
  assassin: '/media/classes/class_assassin.png',
  shaman:   '/media/classes/class_shaman.png',
}

export function ClassIcon({ classType, size = 20, className = '' }: ClassIconProps) {
  return (
    <img
      src={CLASS_IMAGES[classType]}
      alt={classType}
      width={size}
      height={size}
      className={className}
      style={{ imageRendering: 'pixelated', objectFit: 'contain' }}
    />
  )
}
