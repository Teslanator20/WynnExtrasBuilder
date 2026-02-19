import { useBuildStore } from '../../store/buildStore'
import { EquipmentSlot } from './EquipmentSlot'

const ARMOR_SLOTS = [
  { slot: 'helmet' as const, label: 'Helmet' },
  { slot: 'chestplate' as const, label: 'Chestplate' },
  { slot: 'leggings' as const, label: 'Leggings' },
  { slot: 'boots' as const, label: 'Boots' },
]

const ACCESSORY_SLOTS = [
  { slot: 'ring1' as const, label: 'Ring 1' },
  { slot: 'ring2' as const, label: 'Ring 2' },
  { slot: 'bracelet' as const, label: 'Bracelet' },
  { slot: 'necklace' as const, label: 'Necklace' },
]

export function EquipmentGrid() {
  const weapon = useBuildStore((s) => s.equipment.weapon)

  return (
    <div>
      <h2 className="text-lg font-semibold text-white mb-4">Equipment</h2>

      {/* Desktop layout: armor | weapon | accessories */}
      <div className="hidden md:flex gap-3">
        {/* Left: Armor slots */}
        <div className="flex flex-col gap-3 flex-1">
          {ARMOR_SLOTS.map(({ slot, label }) => (
            <EquipmentSlot key={slot} slot={slot} label={label} />
          ))}
        </div>

        {/* Center: Weapon slot (larger, prominent) */}
        <div className="flex items-center justify-center flex-1">
          <div className={`w-full ${weapon === null ? 'animate-pulse-glow' : ''}`}>
            <EquipmentSlot slot="weapon" label="Weapon" />
          </div>
        </div>

        {/* Right: Accessory slots */}
        <div className="flex flex-col gap-3 flex-1">
          {ACCESSORY_SLOTS.map(({ slot, label }) => (
            <EquipmentSlot key={slot} slot={slot} label={label} />
          ))}
        </div>
      </div>

      {/* Mobile layout: weapon first, then all others stacked */}
      <div className="flex flex-col gap-3 md:hidden">
        <div className={weapon === null ? 'animate-pulse-glow' : ''}>
          <EquipmentSlot slot="weapon" label="Weapon" />
        </div>
        {ARMOR_SLOTS.map(({ slot, label }) => (
          <EquipmentSlot key={slot} slot={slot} label={label} />
        ))}
        {ACCESSORY_SLOTS.map(({ slot, label }) => (
          <EquipmentSlot key={slot} slot={slot} label={label} />
        ))}
      </div>
    </div>
  )
}
