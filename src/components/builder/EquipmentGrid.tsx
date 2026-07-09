import { EquipmentSlot } from './EquipmentSlot'

const SLOT_PAIRS = [
  { armor: { slot: 'helmet' as const, label: 'Helmet' }, accessory: { slot: 'ring1' as const, label: 'Ring 1' } },
  { armor: { slot: 'chestplate' as const, label: 'Chestplate' }, accessory: { slot: 'ring2' as const, label: 'Ring 2' } },
  { armor: { slot: 'leggings' as const, label: 'Leggings' }, accessory: { slot: 'bracelet' as const, label: 'Bracelet' } },
  { armor: { slot: 'boots' as const, label: 'Boots' }, accessory: { slot: 'necklace' as const, label: 'Necklace' } },
]

export function EquipmentGrid() {
  return (
    <div className="flex flex-col gap-2">
      {/* 2-column grid: armor left, accessories right — interleaved for row alignment.
          Single column below 480px so item names stay readable. */}
      <div className="grid grid-cols-1 min-[480px]:grid-cols-2 gap-2">
        {SLOT_PAIRS.map(({ armor, accessory }) => (
          <div key={armor.slot} className="contents">
            <EquipmentSlot slot={armor.slot} label={armor.label} />
            <EquipmentSlot slot={accessory.slot} label={accessory.label} />
          </div>
        ))}
      </div>

      {/* Weapon: full width at bottom */}
      <div>
        <EquipmentSlot slot="weapon" label="Weapon" />
      </div>
    </div>
  )
}
