// Solver equipment panel — shows current build's equipment with lock toggles
// Click a slot to search/change items. Locked items are kept by the solver.

import { useState, useRef } from 'react'
import { useBuildStore, type EquipmentSlot } from '../../store/buildStore'
import { useSolverStore } from '../../store/solverStore'
import { ItemSearch } from '../builder/ItemSearch'
import { handleImportFromBuilder } from './SolverConfig'
import { GlassCard } from '../ui/GlassCard'
import { ItemIcon } from '../ui/ItemIcon'
import { RARITY_COLORS } from '../../theme/colors'

const ARMOR_SLOTS: { slot: EquipmentSlot; label: string }[] = [
  { slot: 'helmet', label: 'Helmet' },
  { slot: 'chestplate', label: 'Chestplate' },
  { slot: 'leggings', label: 'Leggings' },
  { slot: 'boots', label: 'Boots' },
]

const ACCESSORY_SLOTS: { slot: EquipmentSlot; label: string }[] = [
  { slot: 'ring1', label: 'Ring 1' },
  { slot: 'ring2', label: 'Ring 2' },
  { slot: 'bracelet', label: 'Bracelet' },
  { slot: 'necklace', label: 'Necklace' },
]

function SlotRow({ slot, label, openSlot, setOpenSlot }: {
  slot: EquipmentSlot
  label: string
  openSlot: EquipmentSlot | null
  setOpenSlot: (s: EquipmentSlot | null) => void
}) {
  const item = useBuildStore(s => s.equipment[slot])
  const lockedSlots = useSolverStore(s => s.lockedSlots)
  const lockSlot = useSolverStore(s => s.lockSlot)
  const unlockSlot = useSolverStore(s => s.unlockSlot)
  const slotRef = useRef<HTMLDivElement>(null)

  const isLocked = !!lockedSlots[slot]
  const isWeapon = slot === 'weapon'
  const isSearchOpen = openSlot === slot

  function toggleLock(e: React.MouseEvent) {
    e.stopPropagation()
    if (isWeapon) return
    if (!item) return
    if (isLocked) {
      unlockSlot(slot)
    } else {
      lockSlot(slot, item)
    }
  }

  function handleSlotClick() {
    if (isSearchOpen) {
      setOpenSlot(null)
    } else {
      setOpenSlot(slot)
    }
  }

  function handleSearchClose() {
    setOpenSlot(null)
    // Re-import from builder to pick up equipment changes
    setTimeout(() => handleImportFromBuilder(), 50)
  }

  const rarityColor = item ? (RARITY_COLORS[item.rarity as keyof typeof RARITY_COLORS] ?? '#AAAAAA') : '#555'
  const borderColor = isWeapon ? '#B026FF' : isLocked ? '#2ecc71' : '#444'

  return (
    <div className="relative" ref={slotRef}>
      <div
        onClick={handleSlotClick}
        className="flex items-center gap-1.5 py-1 px-1.5 rounded transition-colors cursor-pointer hover:bg-white/5"
        style={{ borderLeft: `3px solid ${borderColor}` }}
      >
        {/* Lock toggle */}
        {!isWeapon ? (
          <button
            type="button"
            onClick={toggleLock}
            className="w-4 h-4 flex items-center justify-center shrink-0 cursor-pointer"
            title={isLocked ? 'Unlock — solver can replace this item' : 'Lock — solver will keep this item'}
            style={{ color: isLocked ? '#2ecc71' : '#666' }}
          >
            {isLocked ? (
              <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                <path d="M11 6V4a3 3 0 0 0-6 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1zM7 4a1 1 0 0 1 2 0v2H7V4z"/>
              </svg>
            ) : (
              <svg viewBox="0 0 16 16" width="12" height="12" fill="currentColor">
                <path d="M11 4a3 3 0 0 0-6 0H7a1 1 0 0 1 2 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1V4z"/>
              </svg>
            )}
          </button>
        ) : (
          <div className="w-4 h-4 flex items-center justify-center shrink-0" title="Weapon is always locked">
            <svg viewBox="0 0 16 16" width="12" height="12" fill="#B026FF">
              <path d="M11 6V4a3 3 0 0 0-6 0v2H4a1 1 0 0 0-1 1v7a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V7a1 1 0 0 0-1-1h-1zM7 4a1 1 0 0 1 2 0v2H7V4z"/>
            </svg>
          </div>
        )}

        {/* Item icon */}
        {item && (
          <div className="w-6 h-6 shrink-0">
            <ItemIcon item={item} className="w-6 h-6" />
          </div>
        )}

        {/* Item name or empty label */}
        <div className="flex-1 min-w-0">
          {item ? (
            <div
              className="text-[10px] font-medium truncate"
              style={{ color: rarityColor }}
              title={`${item.displayName || item.name} (Lv. ${item.level})`}
            >
              {item.displayName || item.name}
            </div>
          ) : (
            <div className="text-[10px] text-glow-purple/60 italic">{label} — click to search</div>
          )}
        </div>

        {/* Level badge */}
        {item && (
          <span className="text-[9px] text-text-dim shrink-0">Lv.{item.level}</span>
        )}
      </div>

      {/* Item search dropdown */}
      {isSearchOpen && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1" style={{ minWidth: 320 }}>
          <ItemSearch slot={slot} onClose={handleSearchClose} currentItem={item} />
        </div>
      )}
    </div>
  )
}

export function SolverEquipment() {
  const [openSlot, setOpenSlot] = useState<EquipmentSlot | null>(null)

  return (
    <GlassCard padding="sm">
      <h3 className="text-xs text-text-muted uppercase tracking-wider mb-2">Equipment</h3>
      <p className="text-[9px] text-text-dim mb-2">
        Click slot to change item. Click lock to keep it during solve.
      </p>

      <div className="grid grid-cols-2 gap-x-2">
        {/* Left: Armor */}
        <div className="flex flex-col gap-0.5">
          {ARMOR_SLOTS.map(s => (
            <SlotRow key={s.slot} slot={s.slot} label={s.label} openSlot={openSlot} setOpenSlot={setOpenSlot} />
          ))}
        </div>
        {/* Right: Accessories */}
        <div className="flex flex-col gap-0.5">
          {ACCESSORY_SLOTS.map(s => (
            <SlotRow key={s.slot} slot={s.slot} label={s.label} openSlot={openSlot} setOpenSlot={setOpenSlot} />
          ))}
        </div>
      </div>

      {/* Weapon — always locked, full width */}
      <div className="mt-1">
        <SlotRow slot="weapon" label="Weapon" openSlot={openSlot} setOpenSlot={setOpenSlot} />
      </div>
    </GlassCard>
  )
}
