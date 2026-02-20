import { useState } from "react"
import { useBuildStore, type EquipmentSlot } from "../../store/buildStore"
import type { PowderAssignment } from "../../store/buildStore"
import type { Element } from "../../data/items"

const ELEMENTS: { element: Element; label: string; color: string }[] = [
  { element: "earth", label: "E", color: "#00AA00" },
  { element: "thunder", label: "T", color: "#FFAA00" },
  { element: "water", label: "W", color: "#55AAFF" },
  { element: "fire", label: "F", color: "#FF5555" },
  { element: "air", label: "A", color: "#EEEEEE" },
]

const ELEMENT_COLORS: Record<Element, string> = {
  earth: "#00AA00",
  thunder: "#FFAA00",
  water: "#55AAFF",
  fire: "#FF5555",
  air: "#EEEEEE",
}

const TIER_LABELS = ["I", "II", "III", "IV", "V", "VI"]

interface PowderSelectorProps {
  slot: EquipmentSlot
}

export function PowderSelector({ slot }: PowderSelectorProps) {
  const item = useBuildStore((s) => s.equipment[slot])
  const powders = useBuildStore((s) => s.powders[slot])
  const addPowder = useBuildStore((s) => s.addPowder)
  const removePowder = useBuildStore((s) => s.removePowder)

  const [selectedTier, setSelectedTier] = useState<number>(6)

  if (!item || item.powderSlots <= 0) return null

  const maxSlots = item.powderSlots
  const filledCount = powders.length

  function handleAddPowder(element: Element) {
    const powder: PowderAssignment = { element, tier: selectedTier }
    addPowder(slot, powder)
  }

  function handleRemovePowder(index: number) {
    removePowder(slot, index)
  }

  return (
    <div className="glass-light rounded-lg p-2.5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-medium text-text-secondary capitalize">{slot}</span>
        <span className="text-[10px] text-text-muted">
          {filledCount}/{maxSlots}
        </span>
      </div>

      {/* Filled powder slots */}
      <div className="flex flex-wrap gap-1.5 mb-2">
        {Array.from({ length: maxSlots }, (_, i) => {
          const powder = powders[i]

          if (powder) {
            const color = ELEMENT_COLORS[powder.element]
            return (
              <button
                key={i}
                onClick={() => handleRemovePowder(i)}
                className="w-7 h-7 rounded-full flex items-center justify-center
                  text-[10px] font-bold cursor-pointer transition-all
                  hover:scale-110 hover:brightness-125"
                style={{
                  backgroundColor: `${color}33`,
                  border: `2px solid ${color}`,
                  color: color,
                }}
                title={`${powder.element} T${powder.tier} - Click to remove`}
              >
                {powder.element.charAt(0).toUpperCase()}
                <span className="text-[7px] leading-none">{powder.tier}</span>
              </button>
            )
          }

          // Empty slot indicator
          return (
            <div
              key={i}
              className="w-7 h-7 rounded-full flex items-center justify-center text-text-dim text-[10px]"
              style={{ border: "2px dashed rgba(255,255,255,0.15)" }}
            >
              +
            </div>
          )
        })}
      </div>

      {/* Tier selector */}
      {filledCount < maxSlots && (
        <>
          <div className="flex gap-0.5 mb-1.5">
            {TIER_LABELS.map((label, idx) => {
              const tier = idx + 1
              return (
                <button
                  key={tier}
                  onClick={() => setSelectedTier(tier)}
                  className="flex-1 h-5 rounded text-[9px] font-bold cursor-pointer transition-all"
                  style={{
                    backgroundColor: selectedTier === tier
                      ? "rgba(176, 38, 255, 0.35)"
                      : "rgba(255,255,255,0.05)",
                    border: selectedTier === tier
                      ? "1px solid #B026FF"
                      : "1px solid rgba(255,255,255,0.1)",
                    color: selectedTier === tier ? "#FFA8FD" : "var(--color-text-muted)",
                  }}
                  title={`Tier ${tier}`}
                >
                  {label}
                </button>
              )
            })}
          </div>

          {/* Element picker */}
          <div className="flex gap-1">
            {ELEMENTS.map(({ element, label, color }) => (
              <button
                key={element}
                onClick={() => handleAddPowder(element)}
                className="flex-1 h-6 rounded text-[10px] font-bold cursor-pointer transition-all hover:brightness-125 hover:scale-105"
                style={{
                  backgroundColor: `${color}22`,
                  border: `1px solid ${color}66`,
                  color: color,
                }}
                title={`Add ${element} T${selectedTier} powder`}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
