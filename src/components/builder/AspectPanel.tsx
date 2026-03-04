import { useState, useMemo, useRef, useEffect } from "react"
import { createPortal } from "react-dom"
import { useBuildStore } from "../../store/buildStore"
import { useDataStore } from "../../store/dataStore"
import { GlassCard } from "../ui/GlassCard"
import { ClassIcon } from "../ui/ClassIcon"
import { RARITY_COLORS } from '../../theme/colors'
import { getAspectIconPath } from '../../utils/aspectIcons'
import type { ParsedAspect } from '../../data/parser'

const RARITY_ORDER: Record<string, number> = {
  mythic: 0, fabled: 1, legendary: 2, rare: 3, unique: 4, set: 5, normal: 6, crafted: 7,
}

const ASPECT_SLOTS = 5

interface AspectSlotCardProps {
  index: number
  classType: string
  selectedAspects: (ParsedAspect | null)[]
  onSelect: (index: number, aspect: ParsedAspect | null) => void
}

function AspectSlotCard({ index, classType, selectedAspects, onSelect }: AspectSlotCardProps) {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const getAspectsForClass = useDataStore((s) => s.getAspectsForClass)

  const currentAspect = selectedAspects[index]
  const currentAspectIcon = currentAspect
    ? getAspectIconPath({ className: currentAspect.class })
    : null

  const classAspects = useMemo(() => {
    const aspects = getAspectsForClass(classType)
    return [...aspects].sort((a, b) => {
      const ra = RARITY_ORDER[a.rarity] ?? 99
      const rb = RARITY_ORDER[b.rarity] ?? 99
      return ra !== rb ? ra - rb : a.name.localeCompare(b.name)
    })
  }, [classType, getAspectsForClass])

  const mythicSelectedElsewhere = useMemo(
    () => selectedAspects.some((a, i) => i !== index && a?.rarity === 'mythic'),
    [selectedAspects, index]
  )

  const results = useMemo(() => {
    if (!searching) return []
    const q = query.toLowerCase().trim()
    return classAspects
      .filter(a => {
        if (selectedAspects.some((sel, i) => i !== index && sel?.name === a.name)) return false
        return !q || a.name.toLowerCase().includes(q)
      })
      .slice(0, 30)
  }, [searching, query, classAspects, selectedAspects, index])

  function openSearch() {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownPos({ top: rect.bottom + 2, left: rect.left, width: rect.width })
    }
    setSearching(true)
  }

  useEffect(() => {
    if (searching) setTimeout(() => inputRef.current?.focus(), 50)
  }, [searching])

  useEffect(() => {
    if (!searching) return
    function handleClick(e: MouseEvent) {
      const target = e.target as Node
      if (!inputRef.current?.contains(target) && !dropdownRef.current?.contains(target) && !buttonRef.current?.contains(target)) {
        setSearching(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [searching])

  return (
    <div>
      <button
        ref={buttonRef}
        onClick={() => { if (currentAspect) { onSelect(index, null) } else { openSearch() } }}
        className={`w-full text-left rounded-md p-2 transition-all duration-100 cursor-pointer ${
          currentAspect
            ? "glass-light hover:bg-surface-hover"
            : "border border-solid border-white/[0.08] hover:border-white/[0.14] hover:bg-white/[0.03]"
        }`}
        title={currentAspect ? `${currentAspect.name} - Click to remove` : `Aspect ${index + 1} - Click to select`}
      >
        <span className="text-[10px] text-text-muted block mb-0.5">Aspect {index + 1}</span>
        {currentAspect ? (
          <div>
            <div className="flex items-center gap-1.5 min-w-0">
              {currentAspectIcon && (
                <img
                  src={currentAspectIcon}
                  alt=""
                  className="w-4 h-4 rounded-sm shrink-0 aspect-icon-pixel"
                  loading="lazy"
                />
              )}
              <span className="text-xs font-medium block truncate" style={{ color: RARITY_COLORS[currentAspect.rarity] || '#AAAAAA' }}>
                {currentAspect.name}
              </span>
            </div>
            {currentAspect.tiers.length > 0 && (
              <span className="text-[10px] text-text-muted block mt-0.5 truncate">{currentAspect.tiers[0].description}</span>
            )}
          </div>
        ) : (
          <span className="text-xs text-text-muted">Select Aspect</span>
        )}
      </button>

      {searching && dropdownPos && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-[9999] rounded-lg overflow-hidden border border-border bg-bg-deep shadow-xl"
          style={{ top: dropdownPos.top, left: dropdownPos.left, width: dropdownPos.width, minWidth: '200px' }}
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') { setSearching(false); setQuery('') } }}
            placeholder="Search aspects..."
            className="w-full text-xs text-text-primary bg-transparent border-b border-border placeholder-text-muted outline-none focus:border-glow-purple/50 px-2 py-1.5"
          />
          {results.length > 0 && (
            <div className="max-h-[220px] overflow-y-auto">
              {results.map((aspect) => {
                const isMythicBlocked = aspect.rarity === 'mythic' && mythicSelectedElsewhere
                const iconPath = getAspectIconPath({ className: aspect.class })
                return (
                  <button
                    key={aspect.id}
                    type="button"
                    disabled={isMythicBlocked}
                    className={`w-full text-left px-2 py-1.5 transition-colors text-xs ${
                      isMythicBlocked ? 'opacity-30 cursor-not-allowed' : 'hover:bg-surface-hover cursor-pointer'
                    }`}
                    onClick={() => { if (!isMythicBlocked) { onSelect(index, aspect); setSearching(false); setQuery('') } }}
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="w-[2px] self-stretch rounded-full shrink-0" style={{ backgroundColor: RARITY_COLORS[aspect.rarity] || '#AAAAAA' }} />
                      {iconPath && (
                        <img
                          src={iconPath}
                          alt=""
                          className="w-4 h-4 rounded-sm shrink-0 aspect-icon-pixel"
                          loading="lazy"
                        />
                      )}
                      <div className="min-w-0">
                        <span style={{ color: RARITY_COLORS[aspect.rarity] || '#AAAAAA' }} className="block truncate">{aspect.name}</span>
                        {aspect.tiers.length > 0 && (
                          <span className="text-[10px] text-text-muted truncate block">{aspect.tiers[0].description}</span>
                        )}
                      </div>
                      {isMythicBlocked && <span className="ml-auto text-[9px] text-text-muted shrink-0">max 1</span>}
                    </div>
                  </button>
                )
              })}
            </div>
          )}
          {results.length === 0 && query && (
            <div className="px-2 py-2 text-xs text-text-muted">No aspects found</div>
          )}
        </div>,
        document.body
      )}
    </div>
  )
}

export function AspectPanel() {
  const classType = useBuildStore((s) => s.classType)
  const aspectNames = useBuildStore((s) => s.aspects)
  const aspectTiers = useBuildStore((s) => s.aspectTiers)
  const setAspect = useBuildStore((s) => s.setAspect)
  const setAspectTier = useBuildStore((s) => s.setAspectTier)
  const classLabel = classType.charAt(0).toUpperCase() + classType.slice(1)
  const getAspectsForClass = useDataStore((s) => s.getAspectsForClass)

  // Resolve aspect names → ParsedAspect objects
  const classAspectMap = useMemo(() => {
    const map = new Map<string, ParsedAspect>()
    for (const a of getAspectsForClass(classType)) map.set(a.name, a)
    return map
  }, [classType, getAspectsForClass])

  const selectedAspects = useMemo<(ParsedAspect | null)[]>(
    () => aspectNames.map(name => (name ? (classAspectMap.get(name) ?? null) : null)),
    [aspectNames, classAspectMap]
  )

  function handleSelect(index: number, aspect: ParsedAspect | null) {
    setAspect(index, aspect?.name ?? null)
    if (!aspect) setAspectTier(index, 0)
  }

  return (
    <GlassCard padding="sm">
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-xs text-text-muted uppercase tracking-wider">Aspects</h3>
        <div className="flex items-center gap-1">
          <ClassIcon classType={classType as import('../../data/items').ClassType} size={14} />
          <span className="text-[10px] text-text-muted">{classLabel}</span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        {Array.from({ length: ASPECT_SLOTS }, (_, i) => {
          const asp = selectedAspects[i]
          return (
            <div key={`${classType}-${i}`}>
              <AspectSlotCard index={i} classType={classType} selectedAspects={selectedAspects} onSelect={handleSelect} />
              {asp && asp.tiers.length > 1 && (
                <div className="flex gap-0.5 mt-0.5 ml-1">
                  {asp.tiers.map((tier, ti) => (
                    <button
                      key={ti}
                      type="button"
                      onClick={() => setAspectTier(i, ti + 1)}
                      className="text-[9px] px-1.5 py-0.5 rounded cursor-pointer transition-all duration-100"
                      style={{
                        background: (aspectTiers[i] === ti + 1 || (aspectTiers[i] === 0 && ti === 0))
                          ? 'rgba(176,38,255,0.25)' : 'rgba(255,255,255,0.04)',
                        border: (aspectTiers[i] === ti + 1 || (aspectTiers[i] === 0 && ti === 0))
                          ? '1px solid rgba(176,38,255,0.5)' : '1px solid rgba(255,255,255,0.08)',
                        color: (aspectTiers[i] === ti + 1 || (aspectTiers[i] === 0 && ti === 0))
                          ? '#c060ff' : '#555',
                      }}
                      title={`Tier ${ti + 1} (lv${tier.threshold}+): ${tier.description}`}
                    >
                      T{ti + 1}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </GlassCard>
  )
}
