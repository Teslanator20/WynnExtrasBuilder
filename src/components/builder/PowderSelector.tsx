import { useState, useMemo, useEffect } from "react"
import { useBuildStore, type EquipmentSlot } from "../../store/buildStore"
import type { PowderAssignment } from "../../store/buildStore"
import type { Element } from "../../data/items"
import { ELEMENT_COLORS } from "../../theme/elements"
import { useDataSource } from "../../store/DataSourceContext"
import { getGameConstants } from "../../data/powders"

const ELEMENTS: { element: Element; label: string; color: string }[] = [
  { element: "earth", label: "E", color: ELEMENT_COLORS.earth },
  { element: "thunder", label: "T", color: ELEMENT_COLORS.thunder },
  { element: "water", label: "W", color: ELEMENT_COLORS.water },
  { element: "fire", label: "F", color: ELEMENT_COLORS.fire },
  { element: "air", label: "A", color: ELEMENT_COLORS.air },
]

const ALL_TIER_LABELS = ["I", "II", "III", "IV", "V", "VI", "VII"]

interface PowderSelectorProps {
  slot: EquipmentSlot
}

export function PowderSelector({ slot }: PowderSelectorProps) {
  const source = useDataSource()
  const maxTiers = getGameConstants(source).powderTiers
  const tierLabels = useMemo(() => ALL_TIER_LABELS.slice(0, maxTiers), [maxTiers])
  const item = useBuildStore((s) => s.equipment[slot])
  const powders = useBuildStore((s) => s.powders[slot])
  const addPowder = useBuildStore((s) => s.addPowder)
  const removePowder = useBuildStore((s) => s.removePowder)

  const [selectedTier, setSelectedTier] = useState<number>(maxTiers)

  useEffect(() => {
    setSelectedTier(prev => Math.min(prev, maxTiers))
  }, [maxTiers])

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
              className="w-7 h-7 rounded-full flex items-center justify-center text-text-dim text-[10px] border-2 border-dashed border-border"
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
            {tierLabels.map((label, idx) => {
              const tier = idx + 1
              return (
                <button
                  key={tier}
                  onClick={() => setSelectedTier(tier)}
                  className={`flex-1 h-5 rounded text-[9px] font-bold cursor-pointer transition-all ${
                    selectedTier === tier
                      ? 'bg-glow-purple/35 border border-glow-purple text-pink-300'
                      : 'bg-surface border border-white/10 text-text-muted hover:bg-surface-hover'
                  }`}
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
