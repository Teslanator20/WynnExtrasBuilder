import { useState, useMemo, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import type { EquipmentSlot as EquipmentSlotType } from '../../store/buildStore'
import { useBuildStore } from '../../store/buildStore'
import { useFavoritesStore } from '../../store/favoritesStore'
import { useProfileStore } from '../../store/profileStore'
import { useDataStore } from '../../store/dataStore'
import { Panel } from '../ui/Panel'
import { ItemIcon } from '../ui/ItemIcon'
import { ItemSearch } from './ItemSearch'
import { ItemTooltip } from './ItemTooltip'
import { RARITY_COLORS, RARITY_TEXT_COLORS } from '../../theme/colors'
import { ELEMENT_COLORS } from '../../theme/elements'
import { encodeCraftedWBHash } from '../../calc/encoding'
import { getTomeSkillBonuses } from '../../calc/stats'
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
  const navigate = useNavigate()

  const item = useBuildStore((s) => s.equipment[slot])
  const clearEquipment = useBuildStore((s) => s.clearEquipment)
  const powders = useBuildStore((s) => s.powders[slot])
  const craftedSource = useBuildStore((s) => s.craftedSources[slot])

  const isCrafted = item?.isCrafted ?? false
  const renameCraftedInSlot = useBuildStore((s) => s.renameCraftedInSlot)
  const [isRenaming, setIsRenaming] = useState(false)
  const [renameValue, setRenameValue] = useState('')

  const toggleFavItem = useFavoritesStore((s) => s.toggleItem)
  const toggleRecipe = useFavoritesStore((s) => s.toggleRecipe)
  const favItems = useFavoritesStore((s) => s.items)
  const favRecipes = useFavoritesStore((s) => s.recipes)
  const userId = useProfileStore((s) => s.userId)

  const crHashEncoded = isCrafted && craftedSource ? encodeCraftedWBHash(craftedSource) : undefined
  const isFavItem = item
    ? (isCrafted ? favRecipes.some((r) => r.crHash === crHashEncoded) : favItems.some((i) => i.name === item.name))
    : false

  function handleFavToggle(e: React.MouseEvent) {
    e.stopPropagation()
    if (!item) return
    if (isCrafted && craftedSource && crHashEncoded) {
      const recipe = useDataStore.getState().recipes.find(r => r.id === craftedSource.recipeId)
      toggleRecipe({
        recipeId: craftedSource.recipeId,
        name: item.displayName ?? item.name,
        skill: recipe?.skill ?? '',
        type: recipe?.type ?? item.type.toUpperCase(),
        crHash: crHashEncoded,
      }, userId)
    } else {
      toggleFavItem(item, undefined, userId)
    }
  }

  function handleLoadRecipe(e: React.MouseEvent) {
    e.stopPropagation()
    if (!craftedSource) return
    navigate(`/crafter?import=${encodeURIComponent(encodeCraftedWBHash(craftedSource))}`)
  }

  const handleStartRename = useCallback((e: React.MouseEvent) => {
    e.stopPropagation()
    if (!item) return
    setRenameValue(item.displayName || item.name)
    setIsRenaming(true)
  }, [item])

  const handleCommitRename = useCallback(() => {
    const trimmed = renameValue.trim()
    if (trimmed) renameCraftedInSlot(slot, trimmed)
    setIsRenaming(false)
  }, [renameValue, renameCraftedInSlot, slot])

  const handleRenameKeyDown = useCallback((e: React.KeyboardEvent) => {
    e.stopPropagation()
    if (e.key === 'Enter') handleCommitRename()
    else if (e.key === 'Escape') setIsRenaming(false)
  }, [handleCommitRename])

  const skillPoints = useBuildStore((s) => s.skillPoints)
  const allEquipment = useBuildStore((s) => s.equipment)
  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const allTomes = useDataStore((s) => s.tomes)

  const hasItem = item !== null

  const effectiveSP = useMemo<SkillPoints>(() => {
    const bonuses = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
    for (const equippedItem of Object.values(allEquipment)) {
      if (!equippedItem) continue
      for (const [skill, val] of Object.entries(equippedItem.skillBonuses)) {
        if (val) bonuses[skill as keyof SkillPoints] += val
      }
    }
    const tomeBonuses = getTomeSkillBonuses(tomes, allTomes)
    return {
      strength: skillPoints.strength + bonuses.strength + guildTomeSP.strength + tomeBonuses.strength,
      dexterity: skillPoints.dexterity + bonuses.dexterity + guildTomeSP.dexterity + tomeBonuses.dexterity,
      intelligence: skillPoints.intelligence + bonuses.intelligence + guildTomeSP.intelligence + tomeBonuses.intelligence,
      defense: skillPoints.defense + bonuses.defense + guildTomeSP.defense + tomeBonuses.defense,
      agility: skillPoints.agility + bonuses.agility + guildTomeSP.agility + tomeBonuses.agility,
    }
  }, [skillPoints, allEquipment, guildTomeSP, tomes, allTomes])

  const { reqsMet, totalMissing } = useMemo(() => {
    if (!item) return { reqsMet: true, totalMissing: 0 }
    let missing = 0
    for (const [skill, req] of Object.entries(item.skillReqs)) {
      if (!req || req <= 0) continue
      // Self-boost rule: only positive bonuses from this item don't count toward its own req.
      // Negative bonuses are already reducing effectiveSP and must stay in the check.
      const ownBonus = Math.max(0, item.skillBonuses[skill as keyof SkillPoints] || 0)
      const effective = effectiveSP[skill as keyof SkillPoints] - ownBonus
      const shortfall = Math.max(0, req - effective)
      missing += shortfall
    }
    return { reqsMet: missing === 0, totalMissing: missing }
  }, [item, effectiveSP])

  function updatePositions() {
    if (!slotRef.current) return
    const rect = slotRef.current.getBoundingClientRect()
    // Tooltip: to the right of the slot, clamped to viewport
    const tooltipW = 280
    const rawX = rect.right + 10
    const x = rawX + tooltipW > window.innerWidth
      ? rect.left - tooltipW - 10  // flip to left side if clipped
      : rawX
    const y = Math.max(0, Math.min(rect.top, window.innerHeight - 320))
    setTooltipPos({ x, y })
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
            zIndex: 'var(--z-tooltip)',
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
            zIndex: 'var(--z-dropdown)',
          }}
        >
          <ItemSearch slot={slot} onClose={() => setIsSearchOpen(false)} currentItem={item} />
        </div>,
        document.body
      )
    : null

  if (hasItem) {
    const rarityColor = RARITY_COLORS[item.rarity]
    const rarityTextColor = RARITY_TEXT_COLORS[item.rarity]
    const borderColor = reqsMet ? rarityColor : '#FF5555'
    const maxPowders = item.powderSlots || 0

    return (
      <>
        <div
          ref={slotRef}
          className="group relative"
          role="button"
          tabIndex={0}
          onKeyDown={(e) => { if (e.key === 'Enter' && !isRenaming) handleSlotClick() }}
          onMouseEnter={handleMouseEnter}
          onMouseLeave={() => setIsHovered(false)}
        >
          <Panel
            hoverable
            padding="sm"
            className={`cursor-pointer ${!reqsMet ? 'ring-1 ring-red-500/40' : ''}`}
            onClick={isRenaming ? undefined : handleSlotClick}
            glowColor={borderColor}
          >
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center gap-2">
                <ItemIcon item={item} className="w-6 h-6 shrink-0 rounded-sm" alt="" />
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] text-text-dim uppercase tracking-wider mb-0.5">
                    {label}
                  </div>
                  {isRenaming ? (
                    <input
                      autoFocus
                      value={renameValue}
                      onChange={e => setRenameValue(e.target.value)}
                      onBlur={handleCommitRename}
                      onKeyDown={handleRenameKeyDown}
                      onClick={e => e.stopPropagation()}
                      className="text-sm font-medium w-full bg-transparent border-b border-accent/60 outline-none pb-px"
                      style={{ color: rarityTextColor }}
                    />
                  ) : (
                    <div className="text-sm font-medium truncate" style={{ color: rarityTextColor }}>
                      {item.displayName || item.name}
                    </div>
                  )}
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-text-muted">Lv. {item.level}</span>
                    {!reqsMet && (
                      <span className="text-[10px] text-red-400 font-medium">-{totalMissing}</span>
                    )}
                    {maxPowders > 0 && (
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: maxPowders }).map((_, i) => {
                          const powder = powders?.[i]
                          return (
                            <span
                              key={i}
                              className="w-1.5 h-1.5 rounded-full"
                              style={{
                                backgroundColor: powder
                                  ? ELEMENT_COLORS[powder.element]
                                  : 'var(--color-surface-hover)',
                              }}
                            />
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {isCrafted && (
                <button
                  type="button"
                  onClick={handleStartRename}
                  className="p-1.5 text-text-dim group-hover:text-text-muted hover:!text-accent transition-colors duration-150 cursor-pointer shrink-0"
                  aria-label="Rename item"
                  title="Rename item"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                  </svg>
                </button>
              )}
              {isCrafted && craftedSource && (
                <button
                  type="button"
                  onClick={handleLoadRecipe}
                  className="p-1.5 text-text-dim group-hover:text-text-muted hover:!text-accent transition-colors duration-150 cursor-pointer shrink-0"
                  aria-label="Load recipe in Crafter"
                  title="Load recipe in Crafter"
                >
                  {/* wrench / recipe icon */}
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
                  </svg>
                </button>
              )}
              <button
                type="button"
                onClick={handleFavToggle}
                className={`p-1.5 transition-colors duration-150 cursor-pointer shrink-0 text-sm leading-none ${
                  isFavItem ? 'text-yellow-400' : 'text-text-dim group-hover:text-text-muted hover:!text-yellow-400'
                }`}
                aria-label={isFavItem ? 'Remove from Library' : 'Save to Library'}
                title={isFavItem ? 'Remove from Library' : 'Save to Library'}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill={isFavItem ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
                  <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                </svg>
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="p-1.5 text-text-dim group-hover:text-text-muted hover:!text-error transition-colors duration-150 cursor-pointer shrink-0"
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
          </Panel>
        </div>
        {tooltipPortal}
        {searchPortal}
      </>
    )
  }

  return (
    <>
      <div
        ref={slotRef}
        className="relative"
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter') handleSlotClick()
        }}
      >
        <Panel hoverable padding="sm" className="cursor-pointer" onClick={handleSlotClick} style={{ borderStyle: 'dashed', borderColor: 'var(--color-border)' }}>
          <div className="text-[10px] text-text-dim uppercase tracking-wider">{label}</div>
          <div className="text-sm text-text-muted flex items-center gap-1 mt-5">
            <span className="text-base leading-none">+</span>
            <span>Empty</span>
          </div>
        </Panel>
      </div>
      {searchPortal}
    </>
  )
}
