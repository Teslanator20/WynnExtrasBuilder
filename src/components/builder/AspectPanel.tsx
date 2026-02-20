import { useState, useMemo, useRef, useEffect, useCallback } from "react"
import { useBuildStore } from "../../store/buildStore"
import { useDataStore } from "../../store/dataStore"
import { GlassCard } from "../ui/GlassCard"
import { RARITY_COLORS } from '../../theme/colors'
import type { ParsedAspect } from '../../data/parser'

const RARITY_ORDER: Record<string, number> = {
  mythic: 0,
  fabled: 1,
  legendary: 2,
  rare: 3,
  unique: 4,
  set: 5,
  normal: 6,
  crafted: 7,
}

const ASPECT_SLOTS = 3

interface AspectSlotCardProps {
  index: number
  classType: string
  selectedAspects: (ParsedAspect | null)[]
  onSelect: (index: number, aspect: ParsedAspect | null) => void
}

function AspectSlotCard({ index, classType, selectedAspects, onSelect }: AspectSlotCardProps) {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const getAspectsForClass = useDataStore((s) => s.getAspectsForClass)

  const currentAspect = selectedAspects[index]

  const classAspects = useMemo(() => {
    const aspects = getAspectsForClass(classType)
    return [...aspects].sort((a, b) => {
      const ra = RARITY_ORDER[a.rarity] ?? 99
      const rb = RARITY_ORDER[b.rarity] ?? 99
      if (ra !== rb) return ra - rb
      return a.name.localeCompare(b.name)
    })
  }, [classType, getAspectsForClass])

  // Whether a mythic is selected in another slot
  const mythicSelectedElsewhere = useMemo(
    () => selectedAspects.some((a, i) => i !== index && a?.rarity === 'mythic'),
    [selectedAspects, index]
  )

  const results = useMemo(() => {
    if (!searching) return []
    const q = query.toLowerCase().trim()
    return classAspects
      .filter(a => {
        // Hide already selected in other slots
        if (selectedAspects.some((sel, i) => i !== index && sel?.name === a.name)) return false
        return !q || a.name.toLowerCase().includes(q)
      })
      .slice(0, 30)
  }, [searching, query, classAspects, selectedAspects, index])

  function openSearch() {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: rect.width })
    }
    setSearching(true)
  }

  useEffect(() => {
    if (searching) {
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [searching])

  useEffect(() => {
    if (!searching) return
    function handleClick(e: MouseEvent) {
      const target = e.target as Node
      const inInput = inputRef.current?.contains(target)
      const inDropdown = dropdownRef.current?.contains(target)
      const inButton = buttonRef.current?.contains(target)
      if (!inInput && !inDropdown && !inButton) {
        setSearching(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [searching])

  return (
    <div className="relative">
      <button
        ref={buttonRef}
        onClick={() => {
          if (currentAspect) {
            onSelect(index, null)
          } else {
            openSearch()
          }
        }}
        className={`w-full text-left rounded-md p-2 transition-all cursor-pointer
          ${currentAspect
            ? "glass-light hover:bg-white/8"
            : "border border-dashed border-white/10 hover:border-white/25 hover:bg-white/3"
          }`}
        title={currentAspect ? `${currentAspect.name} - Click to remove` : `Aspect ${index + 1} - Click to select`}
      >
        <span className="text-[10px] text-text-muted block mb-0.5">Aspect {index + 1}</span>
        {currentAspect ? (
          <div>
            <span
              className="text-xs font-medium block truncate"
              style={{ color: RARITY_COLORS[currentAspect.rarity] || '#AAAAAA' }}
            >
              {currentAspect.name}
            </span>
            {currentAspect.tiers.length > 0 && (
              <span className="text-[10px] text-text-muted block mt-0.5 truncate">
                {currentAspect.tiers[0].description}
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-text-dim">Select Aspect</span>
        )}
      </button>

      {/* Dropdown rendered at fixed position so it always appears on top */}
      {searching && dropdownPos && (
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: dropdownPos.width,
            zIndex: 99999,
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') { setSearching(false); setQuery('') }
            }}
            placeholder="Search aspects..."
            className="w-full rounded-t-md text-xs text-white bg-[#1a0a2e] border border-white/20 placeholder-text-muted outline-none focus:border-glow-purple/60 px-2 py-1.5"
          />
          {results.length > 0 && (
            <div
              className="glass-strong rounded-b-lg overflow-hidden max-h-[220px] overflow-y-auto"
              style={{ border: '1px solid rgba(255,255,255,0.12)', borderTop: 'none' }}
            >
              {results.map((aspect) => {
                const isMythicBlocked = aspect.rarity === 'mythic' && mythicSelectedElsewhere
                return (
                  <button
                    key={aspect.id}
                    type="button"
                    disabled={isMythicBlocked}
                    className={`w-full text-left px-2 py-1.5 transition-colors text-xs ${
                      isMythicBlocked
                        ? 'opacity-30 cursor-not-allowed'
                        : 'hover:bg-white/10 cursor-pointer'
                    }`}
                    onClick={() => {
                      if (!isMythicBlocked) {
                        onSelect(index, aspect)
                        setSearching(false)
                        setQuery('')
                      }
                    }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className="w-[2px] self-stretch rounded-full shrink-0"
                        style={{ backgroundColor: RARITY_COLORS[aspect.rarity] || '#AAAAAA' }}
                      />
                      <div className="min-w-0">
                        <span
                          style={{ color: RARITY_COLORS[aspect.rarity] || '#AAAAAA' }}
                          className="block truncate text-xs"
                        >
                          {aspect.name}
                        </span>
                        {aspect.tiers.length > 0 && (
                          <span className="text-[10px] text-text-muted truncate block">
                            {aspect.tiers[0].description}
                          </span>
                        )}
                      </div>
                      {isMythicBlocked && (
                        <span className="ml-auto text-[9px] text-text-muted shrink-0">max 1</span>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
          {results.length === 0 && query && (
            <div
              className="glass-strong rounded-b-lg px-2 py-2 text-xs text-text-muted"
              style={{ border: '1px solid rgba(255,255,255,0.12)', borderTop: 'none' }}
            >
              No aspects found
            </div>
          )}
        </div>
      )}
    </div>
  )
}

export function AspectPanel() {
  const classType = useBuildStore((s) => s.classType)
  const classLabel = classType.charAt(0).toUpperCase() + classType.slice(1)

  const [selectedAspects, setSelectedAspects] = useState<(ParsedAspect | null)[]>(
    Array(ASPECT_SLOTS).fill(null)
  )

  // Reset when class changes
  useEffect(() => {
    setSelectedAspects(Array(ASPECT_SLOTS).fill(null))
  }, [classType])

  const handleSelect = useCallback((index: number, aspect: ParsedAspect | null) => {
    setSelectedAspects(prev => {
      const next = [...prev]
      next[index] = aspect
      return next
    })
  }, [])

  return (
    <GlassCard padding="sm">
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-sm font-medium text-text-secondary">Aspects</h3>
        <span className="text-[10px] text-text-muted">{classLabel}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        {Array.from({ length: ASPECT_SLOTS }, (_, i) => (
          <AspectSlotCard
            key={`${classType}-${i}`}
            index={i}
            classType={classType}
            selectedAspects={selectedAspects}
            onSelect={handleSelect}
          />
        ))}
      </div>
    </GlassCard>
  )
}
