import { useState, useEffect, useRef, useMemo } from 'react'
import type { EquipmentSlot } from '../../store/buildStore'
import { useBuildStore, slotToItemType, classToWeaponType } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import type { Item, ClassType, SkillPoints } from '../../data/items'
import { RARITY_COLORS } from '../../theme/colors'
import { decodeCraftedId, reconstructCraftedItem } from '../../calc/crafting'
import { decodeCraftedWBHash } from '../../calc/encoding'

interface ItemSearchProps {
  slot: EquipmentSlot
  onClose: () => void
}

const SKILL_LABELS: Record<string, string> = {
  strength: 'Str',
  dexterity: 'Dex',
  intelligence: 'Int',
  defense: 'Def',
  agility: 'Agi',
}

const WEAPON_TO_CLASS: Record<string, ClassType> = {
  spear: 'warrior',
  bow: 'archer',
  wand: 'mage',
  dagger: 'assassin',
  relik: 'shaman',
}

export function ItemSearch({ slot, onClose }: ItemSearchProps) {
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const setEquipment = useBuildStore((s) => s.setEquipment)
  const setClass = useBuildStore((s) => s.setClass)
  const classType = useBuildStore((s) => s.classType)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const allEquipment = useBuildStore((s) => s.equipment)
  const savedCraftedItems = useBuildStore((s) => s.savedCraftedItems)
  const saveCraftedItem = useBuildStore((s) => s.saveCraftedItem)
  const favoritedCraftedItemNames = useBuildStore((s) => s.favoritedCraftedItemNames)
  const toggleFavoriteCraftedItem = useBuildStore((s) => s.toggleFavoriteCraftedItem)
  const searchItems = useDataStore((s) => s.searchItems)
  const getItemsByType = useDataStore((s) => s.getItemsByType)

  // Effective SP = manual + bonuses from all currently equipped items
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

  function canEquip(item: Item): boolean {
    return Object.entries(item.skillReqs).every(
      ([skill, req]) => !req || req < 0 || effectiveSP[skill as keyof SkillPoints] >= req
    )
  }

  // For weapon slot, only show the class-appropriate weapon type
  const validTypes = useMemo(() => {
    if (slot === 'weapon') return [classToWeaponType(classType)]
    const t = slotToItemType(slot)
    return Array.isArray(t) ? t : [t]
  }, [slot, classType])

  // Saved crafted items matching this slot's types — favorites first
  const matchedCraftedItems = useMemo(() => {
    const q = query.toLowerCase().trim()
    const matched = savedCraftedItems.filter(item =>
      validTypes.includes(item.type) && (!q || item.name.toLowerCase().includes(q))
    )
    return matched.sort((a, b) => {
      const aFav = favoritedCraftedItemNames.includes(a.name)
      const bFav = favoritedCraftedItemNames.includes(b.name)
      if (aFav !== bFav) return aFav ? -1 : 1
      return 0
    })
  }, [savedCraftedItems, favoritedCraftedItemNames, validTypes, query])

  const results = useMemo(() => {
    let pool: Item[]
    if (query.trim() === '') {
      const allItems: Item[] = []
      for (const t of validTypes) allItems.push(...getItemsByType(t))
      pool = allItems.sort((a, b) => b.level - a.level).slice(0, 50)
    } else {
      const allResults: Item[] = []
      for (const t of validTypes) allResults.push(...searchItems(query, t))
      const seen = new Set<string>()
      pool = allResults
        .filter((item) => { if (seen.has(item.name)) return false; seen.add(item.name); return true })
        .sort((a, b) => {
          const aStarts = a.name.toLowerCase().startsWith(query.toLowerCase())
          const bStarts = b.name.toLowerCase().startsWith(query.toLowerCase())
          if (aStarts !== bStarts) return aStarts ? -1 : 1
          return b.level - a.level
        })
        .slice(0, 100)
    }
    // Equippable items first, unequippable items at the bottom
    return pool.sort((a, b) => {
      const aOk = canEquip(a)
      const bOk = canEquip(b)
      if (aOk === bOk) return 0
      return aOk ? -1 : 1
    })
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, validTypes, searchItems, getItemsByType, effectiveSP])

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleSelect(item: Item) {
    if (slot === 'weapon' && item.type in WEAPON_TO_CLASS) {
      const weaponClass = WEAPON_TO_CLASS[item.type]
      if (weaponClass !== classType) setClass(weaponClass)
    }
    setEquipment(slot, item)
    onClose()
  }

  function getSkillReqText(item: Item): string {
    const reqs: string[] = []
    for (const [skill, val] of Object.entries(item.skillReqs)) {
      if (val && val > 0) reqs.push(`${SKILL_LABELS[skill] || skill} ${val}`)
    }
    return reqs.join(' · ')
  }

  return (
    <div
      ref={containerRef}
      className="rounded-xl overflow-hidden border border-border bg-bg-deep shadow-2xl"
      style={{ minWidth: '280px' }}
    >
      <div className="p-2">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            const v = e.target.value
            // If user pastes a crafted item ID, decode and equip it immediately
            if (v.startsWith('crafted:')) {
              const decoded = decodeCraftedId(v)
              if (decoded && validTypes.includes(decoded.type)) {
                saveCraftedItem(decoded)
                handleSelect(decoded)
                return
              }
            }
            // If user pastes a WynnBuilder CR- hash, reconstruct and equip
            if (v.startsWith('CR-')) {
              const srcData = decodeCraftedWBHash(v)
              if (srcData) {
                const { recipes, ingredients } = useDataStore.getState()
                const item = reconstructCraftedItem(srcData, recipes, ingredients)
                if (item && validTypes.includes(item.type)) {
                  saveCraftedItem(item)
                  handleSelect(item)
                  return
                }
              }
            }
            setQuery(v)
          }}
          placeholder="Search items, paste crafted ID or CR-hash..."
          className="w-full rounded-lg text-sm text-text-primary bg-surface border border-border placeholder-text-muted transition-all outline-none focus:border-glow-purple/50 px-4 py-2.5"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const first = matchedCraftedItems[0] ?? results[0]
              if (first) handleSelect(first)
            }
          }}
        />
      </div>

      <div className="overflow-y-auto max-h-[400px] border-t border-border">
        {matchedCraftedItems.length > 0 && (
          <>
            <div className="px-3 py-1 text-[10px] text-text-muted uppercase tracking-wider bg-glow-purple/5 border-b border-border">
              Saved Crafted
            </div>
            {matchedCraftedItems.map((item) => {
              const reqText = getSkillReqText(item)
              const equippable = canEquip(item)
              const isFav = favoritedCraftedItemNames.includes(item.name)
              return (
                <div
                  key={`crafted-${item.name}`}
                  className={`flex items-center hover:bg-surface-hover transition-colors duration-150 ${!equippable ? 'opacity-55' : ''}`}
                >
                  <button
                    type="button"
                    className="flex items-center gap-2.5 px-3 py-2 cursor-pointer text-left flex-1 min-w-0"
                    onClick={() => handleSelect(item)}
                  >
                    <span className="w-[3px] self-stretch rounded-full shrink-0" style={{ backgroundColor: RARITY_COLORS[item.rarity] }} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate" style={{ color: RARITY_COLORS[item.rarity] }}>
                        {item.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-text-muted">Lv. {item.level}</span>
                        <span className="text-text-dim opacity-50">|</span>
                        <span className="text-glow-purple/70">crafted</span>
                        {reqText && <><span className="text-text-dim opacity-50">|</span><span className={equippable ? 'text-text-muted' : 'text-red-400'}>{reqText}</span></>}
                      </div>
                    </div>
                    {!equippable && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggleFavoriteCraftedItem(item.name) }}
                    className="px-2 py-2 text-sm cursor-pointer transition-colors shrink-0"
                    title={isFav ? 'Unfavorite' : 'Favorite'}
                    style={{ color: isFav ? '#FFAA00' : 'rgba(255,255,255,0.2)' }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill={isFav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
                      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                    </svg>
                  </button>
                </div>
              )
            })}
            {results.length > 0 && <div className="border-t border-border" />}
          </>
        )}
        {results.length === 0 && matchedCraftedItems.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-text-muted">No items found</div>
        ) : (
          results.map((item) => {
            const reqText = getSkillReqText(item)
            const equippable = canEquip(item)
            return (
              <button
                key={item.name}
                type="button"
                className={`w-full flex items-center gap-2.5 px-3 py-2 hover:bg-surface-hover cursor-pointer transition-colors duration-150 text-left ${
                  !equippable ? 'opacity-55' : ''
                }`}
                onClick={() => handleSelect(item)}
              >
                <span
                  className="w-[3px] self-stretch rounded-full shrink-0"
                  style={{ backgroundColor: RARITY_COLORS[item.rarity] }}
                />
                <div className="min-w-0 flex-1">
                  <div
                    className="text-sm font-medium truncate"
                    style={{ color: RARITY_COLORS[item.rarity] }}
                  >
                    {item.displayName || item.name}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-text-muted">Lv. {item.level}</span>
                    <span className="text-text-dim opacity-50">|</span>
                    <span className="text-text-muted capitalize">{item.type}</span>
                    {reqText && (
                      <>
                        <span className="text-text-dim opacity-50">|</span>
                        <span className={equippable ? 'text-text-muted' : 'text-red-400'}>
                          {reqText}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {!equippable && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                )}
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
