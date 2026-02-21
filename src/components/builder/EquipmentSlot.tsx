import { useState, useMemo, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { EquipmentSlot as EquipmentSlotType } from '../../store/buildStore'
import { useBuildStore } from '../../store/buildStore'
import { useFavoritesStore } from '../../store/favoritesStore'
import { GlassCard } from '../ui/GlassCard'
import { ItemSearch } from './ItemSearch'
import { ItemTooltip } from './ItemTooltip'
import { RARITY_COLORS } from '../../theme/colors'
import type { SkillPoints } from '../../data/items'

interface EquipmentSlotProps {
  slot: EquipmentSlotType
  label: string
}

export function EquipmentSlot({ slot, label }: EquipmentSlotProps) {
  const [isSearchOpen, setIsSearchOpen] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 })
  const [searchRect, setSearchRect] = useState({ x: 0, y: 0, width: 300 })
  const slotRef = useRef<HTMLDivElement>(null)

  const item = useBuildStore((s) => s.equipment[slot])
  const clearEquipment = useBuildStore((s) => s.clearEquipment)
  const toggleFavItem = useFavoritesStore((s) => s.toggleItem)
  const checkFav = useFavoritesStore((s) => s.hasItem)
  const isFavItem = item ? checkFav(item.name) : false
  const powders = useBuildStore((s) => s.powders[slot])
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const allEquipment = useBuildStore((s) => s.equipment)

  const hasItem = item !== null

  const effectiveSP = useMemo<SkillPoints>(() => {
    const bonuses = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
    for (const equippedItem of Object.values(allEquipment)) {
      if (!equippedItem) continue
      for (const [skill, val] of Object.entries(equippedItem.skillBonuses)) {
        if (val) bonuses[skill as keyof SkillPoints] += val
      }
    }
    return {
      strength: skillPoints.strength + bonuses.strength,
      dexterity: skillPoints.dexterity + bonuses.dexterity,
      intelligence: skillPoints.intelligence + bonuses.intelligence,
      defense: skillPoints.defense + bonuses.defense,
      agility: skillPoints.agility + bonuses.agility,
    }
  }, [skillPoints, allEquipment])

  const reqsMet = useMemo(() => {
    if (!item) return true
    return Object.entries(item.skillReqs).every(
      ([skill, req]) => !req || effectiveSP[skill as keyof SkillPoints] >= req
    )
  }, [item, effectiveSP])

  function updatePositions() {
    if (!slotRef.current) return
    const rect = slotRef.current.getBoundingClientRect()
    // Tooltip: to the right of the slot
    setTooltipPos({ x: rect.right + 10, y: rect.top })
    // Search: below the slot, fixed 300px wide
    setSearchRect({ x: rect.left, y: rect.bottom + 4, width: 300 })
  }

  function handleSlotClick() {
    updatePositions()
    setIsSearchOpen((prev) => !prev)
  }

  function handleClear(e: React.MouseEvent) {
    e.stopPropagation()
    clearEquipment(slot)
    setIsSearchOpen(false)
  }

  function handleMouseEnter() {
    updatePositions()
    setIsHovered(true)
  }

  // Portal: item tooltip
  const tooltipPortal = isHovered && !isSearchOpen && item
    ? createPortal(
        <div
          style={{
            position: 'fixed',
            left: tooltipPos.x,
            top: tooltipPos.y,
            zIndex: 99999,
            pointerEvents: 'none',
          }}
        >
          <ItemTooltip item={item} effectiveSP={effectiveSP} />
        </div>,
        document.body
      )
    : null

  // Portal: item search dropdown
  const searchPortal = isSearchOpen
    ? createPortal(
        <div
          style={{
            position: 'fixed',
            left: searchRect.x,
            top: searchRect.y,
            width: searchRect.width,
            zIndex: 99999,
          }}
        >
          <ItemSearch slot={slot} onClose={() => setIsSearchOpen(false)} />
        </div>,
        document.body
      )
    : null

  if (hasItem) {
    const rarityColor = RARITY_COLORS[item.rarity]
    const borderColor = reqsMet ? rarityColor : '#FF5555'
    const powderCount = powders?.length || 0
    const maxPowders = item.powderSlots || 0

    return (
      <>
        <div
          ref={slotRef}
          className="relative"
          onMouseEnter={handleMouseEnter}
          onMouseLeave={() => setIsHovered(false)}
        >
          <GlassCard
            hoverable
            padding="sm"
            className={`cursor-pointer transition-all duration-200 ${!reqsMet ? 'ring-1 ring-red-500/40' : ''}`}
            onClick={handleSlotClick}
          >
            <div
              className="flex items-start gap-2"
              style={{ borderLeft: `3px solid ${borderColor}`, paddingLeft: '8px' }}
            >
              <div className="flex-1 min-w-0">
                <div className="text-[10px] text-text-dim uppercase tracking-wider mb-0.5">
                  {label}
                </div>
                <div className="text-sm font-medium truncate" style={{ color: rarityColor }}>
                  {item.displayName || item.name}
                </div>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-[10px] text-text-muted">Lv. {item.level}</span>
                  {!reqsMet && (
                    <span className="text-[10px] text-red-400 font-medium">⚠ reqs</span>
                  )}
                  {maxPowders > 0 && (
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: maxPowders }).map((_, i) => (
                        <span
                          key={i}
                          className="w-1.5 h-1.5 rounded-full"
                          style={{
                            backgroundColor:
                              i < powderCount
                                ? 'var(--color-glow-purple)'
                                : 'rgba(255,255,255,0.15)',
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); if (item) toggleFavItem(item) }}
                className={`p-1 transition-colors duration-150 cursor-pointer shrink-0 text-sm leading-none ${
                  isFavItem ? 'text-yellow-400' : 'text-text-muted hover:text-yellow-400'
                }`}
                aria-label={isFavItem ? 'Remove from Library' : 'Save to Library'}
                title={isFavItem ? 'Remove from Library' : 'Save to Library'}
              >
                {isFavItem ? '★' : '☆'}
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="p-1 text-text-muted hover:text-red-400 transition-colors duration-150 cursor-pointer shrink-0"
                aria-label="Remove item"
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 14 14"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                >
                  <line x1="3" y1="3" x2="11" y2="11" />
                  <line x1="11" y1="3" x2="3" y2="11" />
                </svg>
              </button>
            </div>
          </GlassCard>
        </div>
        {tooltipPortal}
        {searchPortal}
      </>
    )
  }

  return (
    <>
      <div ref={slotRef} className="relative">
        <div
          className="glass-light rounded-xl p-3 border border-dashed border-border cursor-pointer hover:border-glow-purple/30 hover:bg-surface transition-all duration-200"
          onClick={handleSlotClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleSlotClick()
          }}
        >
          <div className="text-[10px] text-text-dim uppercase tracking-wider mb-0.5">{label}</div>
          <div className="text-sm text-text-dim">Empty</div>
        </div>
      </div>
      {searchPortal}
    </>
  )
}
