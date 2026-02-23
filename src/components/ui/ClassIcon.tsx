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
  // PNGs have ~22% transparent padding at the top; crop it by rendering the image
  // taller inside an overflow:hidden container aligned to the bottom.
  const imgHeight = Math.round(size * 1.28)
  return (
    <div
      className={className}
      style={{ width: size, height: size, overflow: 'hidden', display: 'flex', alignItems: 'flex-end', flexShrink: 0 }}
    >
      <img
        src={CLASS_IMAGES[classType]}
        alt={classType}
        width={size}
        height={imgHeight}
        style={{ imageRendering: 'pixelated', objectFit: 'contain', objectPosition: 'bottom', flexShrink: 0 }}
      />
    </div>
  )
}
