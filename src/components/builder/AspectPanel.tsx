import { useState, useMemo, useRef, useEffect } from "react"
import { useBuildStore } from "../../store/buildStore"
import { useDataStore } from "../../store/dataStore"
import { GlassCard } from "../ui/GlassCard"
import { RARITY_COLORS } from '../../theme/colors'

interface AspectSlotProps {
  index: number
  classType: string
}

function AspectSlotCard({ index, classType }: AspectSlotProps) {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const [selectedAspect, setSelectedAspect] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const getAspectsForClass = useDataStore((s) => s.getAspectsForClass)

  const classAspects = useMemo(() => getAspectsForClass(classType), [classType, getAspectsForClass])

  const results = useMemo(() => {
    if (!searching) return []
    const q = query.toLowerCase().trim()
    if (!q) return classAspects.slice(0, 20)
    return classAspects
      .filter(a => a.name.toLowerCase().includes(q))
      .slice(0, 20)
  }, [searching, query, classAspects])

  const currentAspect = useMemo(() => {
    if (!selectedAspect) return null
    return classAspects.find(a => a.name === selectedAspect) || null
  }, [selectedAspect, classAspects])

  useEffect(() => {
    if (searching) {
      setTimeout(() => inputRef.current?.focus(), 50)
    }
  }, [searching])

  useEffect(() => {
    if (!searching) return
    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setSearching(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [searching])

  // Reset when class changes
  useEffect(() => {
    setSelectedAspect(null)
  }, [classType])

  if (searching) {
    return (
      <div ref={containerRef} className="relative">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setSearching(false)
              setQuery('')
            }
          }}
          placeholder="Search aspects..."
          className="w-full rounded-md text-xs text-text-primary bg-surface border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 px-2 py-1.5"
        />
        {results.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg overflow-hidden max-h-[200px] overflow-y-auto border border-border" style={{ background: '#1a1025' }}>
            {results.map((aspect) => (
              <button
                key={aspect.id}
                type="button"
                className="w-full text-left px-2 py-1.5 hover:bg-surface-hover cursor-pointer transition-colors text-xs"
                onClick={() => {
                  setSelectedAspect(aspect.name)
                  setSearching(false)
                  setQuery('')
                }}
              >
                <div className="flex items-center gap-1.5">
                  <span
                    className="w-[2px] self-stretch rounded-full shrink-0"
                    style={{ backgroundColor: RARITY_COLORS[aspect.rarity] || '#AAAAAA' }}
                  />
                  <div className="min-w-0">
                    <span style={{ color: RARITY_COLORS[aspect.rarity] || '#AAAAAA' }} className="block truncate">
                      {aspect.name}
                    </span>
                    {aspect.tiers.length > 0 && (
                      <span className="text-[10px] text-text-muted truncate block">
                        {aspect.tiers[0].description}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <button
      onClick={() => {
        if (currentAspect) {
          setSelectedAspect(null)
        } else {
          setSearching(true)
        }
      }}
      className={`w-full text-left rounded-md p-2 transition-all cursor-pointer
        ${
          currentAspect
            ? "glass-light hover:bg-surface-hover"
            : "border border-dashed border-border hover:border-glow-purple/30 hover:bg-surface"
        }`}
      title={currentAspect ? `${currentAspect.name} - Click to remove` : `Aspect ${index + 1} - Click to select`}
    >
      <span className="text-[10px] text-text-muted block mb-0.5">
        Aspect {index + 1}
      </span>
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
  )
}

export function AspectPanel() {
  const classType = useBuildStore((s) => s.classType)
  const classLabel = classType.charAt(0).toUpperCase() + classType.slice(1)

  return (
    <GlassCard padding="sm">
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-sm font-medium text-text-secondary">Aspects</h3>
        <span className="text-[10px] text-text-muted">{classLabel}</span>
      </div>

      <div className="flex flex-col gap-1.5">
        {[0, 1, 2, 3, 4].map((index) => (
          <AspectSlotCard key={`${classType}-${index}`} index={index} classType={classType} />
        ))}
      </div>
    </GlassCard>
  )
}
