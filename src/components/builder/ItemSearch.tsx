import { useState, useEffect, useRef, useMemo } from 'react'
import type { EquipmentSlot } from '../../store/buildStore'
import { useBuildStore, slotToItemType, classToWeaponType } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import type { Item, ClassType } from '../../data/items'
import { RARITY_COLORS } from '../../theme/colors'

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

// Map weapon type to class for auto-switching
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
  const searchItems = useDataStore((s) => s.searchItems)
  const getItemsByType = useDataStore((s) => s.getItemsByType)

  // For weapon slot, only show the class-appropriate weapon type
  const validTypes = useMemo(() => {
    if (slot === 'weapon') {
      return [classToWeaponType(classType)]
    }
    const t = slotToItemType(slot)
    return Array.isArray(t) ? t : [t]
  }, [slot, classType])

  // Search results - show more items
  const results = useMemo(() => {
    if (query.trim() === '') {
      const allItems: Item[] = []
      for (const t of validTypes) {
        allItems.push(...getItemsByType(t))
      }
      return allItems
        .sort((a, b) => b.level - a.level)
        .slice(0, 50)
    }

    const allResults: Item[] = []
    for (const t of validTypes) {
      allResults.push(...searchItems(query, t))
    }
    const seen = new Set<string>()
    return allResults
      .filter((item) => {
        if (seen.has(item.name)) return false
        seen.add(item.name)
        return true
      })
      .sort((a, b) => {
        const aStarts = a.name.toLowerCase().startsWith(query.toLowerCase())
        const bStarts = b.name.toLowerCase().startsWith(query.toLowerCase())
        if (aStarts !== bStarts) return aStarts ? -1 : 1
        return b.level - a.level
      })
      .slice(0, 100)
  }, [query, validTypes, searchItems, getItemsByType])

  useEffect(() => {
    const timer = setTimeout(() => {
      inputRef.current?.focus()
    }, 50)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose()
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleSelect(item: Item) {
    // Auto-switch class when selecting a weapon
    if (slot === 'weapon' && item.type in WEAPON_TO_CLASS) {
      const weaponClass = WEAPON_TO_CLASS[item.type]
      if (weaponClass !== classType) {
        setClass(weaponClass)
      }
    }
    setEquipment(slot, item)
    onClose()
  }

  function getSkillReqDisplay(item: Item): string {
    const reqs: string[] = []
    for (const [skill, val] of Object.entries(item.skillReqs)) {
      if (val && val > 0) {
        reqs.push(`${SKILL_LABELS[skill] || skill} ${val}`)
      }
    }
    return reqs.join(', ')
  }

  return (
    <div
      ref={containerRef}
      className="absolute top-full left-0 right-0 z-50 mt-1 rounded-xl overflow-hidden border border-border"
      style={{ background: '#1a1025', minWidth: '280px' }}
    >
      <div className="p-2">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search items..."
          className="w-full rounded-lg text-sm text-text-primary bg-surface border border-border placeholder-text-muted transition-all outline-none focus:border-glow-purple/50 px-4 py-2.5"
        />
      </div>

      <div className="overflow-y-auto max-h-[400px] border-t border-border">
        {results.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-text-muted">
            No items found
          </div>
        ) : (
          results.map((item) => {
            const skillReqs = getSkillReqDisplay(item)
            return (
              <button
                key={item.name}
                type="button"
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-surface-hover cursor-pointer transition-colors duration-150 text-left"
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
                  <div className="flex items-center gap-2 text-xs text-text-muted">
                    <span>Lv. {item.level}</span>
                    <span className="opacity-50">|</span>
                    <span className="capitalize">{item.type}</span>
                    {skillReqs && (
                      <>
                        <span className="opacity-50">|</span>
                        <span>{skillReqs}</span>
                      </>
                    )}
                  </div>
                </div>
              </button>
            )
          })
        )}
      </div>
    </div>
  )
}
