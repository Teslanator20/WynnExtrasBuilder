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
    <div className="flex flex-col gap-2">
      {/* 2-column grid: armor left, accessories right */}
      <div className="grid grid-cols-2 gap-2">
        {/* Left: Armor */}
        <div className="flex flex-col gap-2">
          {ARMOR_SLOTS.map(({ slot, label }) => (
            <EquipmentSlot key={slot} slot={slot} label={label} />
          ))}
        </div>
        {/* Right: Accessories */}
        <div className="flex flex-col gap-2">
          {ACCESSORY_SLOTS.map(({ slot, label }) => (
            <EquipmentSlot key={slot} slot={slot} label={label} />
          ))}
        </div>
      </div>

      {/* Weapon: full width at bottom */}
      <div className={weapon === null ? 'animate-pulse-glow' : ''}>
        <EquipmentSlot slot="weapon" label="Weapon" />
      </div>
    </div>
  )
}
