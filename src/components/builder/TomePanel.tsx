import { useState, useMemo, useRef, useEffect } from "react"
import { useBuildStore } from "../../store/buildStore"
import { useDataStore } from "../../store/dataStore"
import { TOME_SLOTS, getTomeSlotLabel, type TomeSlot } from "../../data/tomes"
import { GlassCard } from "../ui/GlassCard"
import { RARITY_COLORS } from '../../theme/colors'

const WEAPON_TOME_SLOTS: TomeSlot[] = ["weapon_tome_1"]
const ARMOR_TOME_SLOTS: TomeSlot[] = ["armor_tome_1"]
const GUILD_TOME_SLOTS: TomeSlot[] = TOME_SLOTS.filter((s) =>
  s.startsWith("guild_tome_")
)

// Map slot categories to tome types from the data
function slotToTomeTypes(slot: TomeSlot): string[] {
  if (slot === 'weapon_tome_1') return ['weaponTome']
  if (slot === 'armor_tome_1') return ['armorTome']
  // Guild tome slots accept all guild-related tomes
  return ['guildTome', 'mobXpTome', 'dungeonXpTome', 'gatherXpTome', 'lootrunTome']
}

interface TomeSlotCardProps {
  slot: TomeSlot
}

function TomeSlotCard({ slot }: TomeSlotCardProps) {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  const tomeName = useBuildStore((s) => s.tomes[slot])
  const setTome = useBuildStore((s) => s.setTome)
  const searchTomes = useDataStore((s) => s.searchTomes)
  const label = getTomeSlotLabel(slot)

  const validTypes = slotToTomeTypes(slot)

  const results = useMemo(() => {
    if (!searching) return []
    const allResults = validTypes.flatMap(t => searchTomes(query, t))
    // Deduplicate
    const seen = new Set<string>()
    return allResults.filter(t => {
      if (seen.has(t.name)) return false
      seen.add(t.name)
      return true
    }).slice(0, 20)
  }, [searching, query, validTypes, searchTomes])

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

  const isFilled = tomeName !== null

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
          placeholder={`Search ${label}...`}
          className="w-full rounded-md text-xs text-text-primary bg-surface border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 px-2 py-1.5"
        />
        {results.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg overflow-hidden max-h-[200px] overflow-y-auto border border-border" style={{ background: '#1a1025' }}>
            {results.map((tome) => (
              <button
                key={tome.id}
                type="button"
                className="w-full text-left px-2 py-1.5 hover:bg-surface-hover cursor-pointer transition-colors text-xs flex items-center gap-1.5"
                onClick={() => {
                  setTome(slot, tome.name)
                  setSearching(false)
                  setQuery('')
                }}
              >
                <span
                  className="w-[2px] self-stretch rounded-full shrink-0"
                  style={{ backgroundColor: RARITY_COLORS[tome.rarity] || '#AAAAAA' }}
                />
                <span style={{ color: RARITY_COLORS[tome.rarity] || '#AAAAAA' }} className="truncate">
                  {tome.displayName}
                </span>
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
        if (isFilled) {
          setTome(slot, null)
        } else {
          setSearching(true)
        }
      }}
      className={`w-full text-left rounded-md p-1.5 transition-all cursor-pointer
        ${
          isFilled
            ? "glass-light hover:bg-surface-hover"
            : "border border-dashed border-border hover:border-glow-purple/30 hover:bg-surface"
        }`}
      title={isFilled ? `${label}: ${tomeName} - Click to remove` : `${label} - Click to select`}
    >
      {isFilled ? (
        <span className="text-xs text-text-primary truncate block">{tomeName}</span>
      ) : (
        <div className="flex items-center justify-center h-5">
          <span className="text-text-dim text-xs">+</span>
        </div>
      )}
    </button>
  )
}

export function TomePanel() {
  return (
    <GlassCard padding="sm">
      <h3 className="text-sm font-medium text-text-secondary mb-2.5">Tomes</h3>

      {/* Weapon Tome */}
      <div className="mb-2">
        <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
          Weapon Tome
        </span>
        {WEAPON_TOME_SLOTS.map((slot) => (
          <TomeSlotCard key={slot} slot={slot} />
        ))}
      </div>

      {/* Armor Tome */}
      <div className="mb-2">
        <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
          Armor Tome
        </span>
        {ARMOR_TOME_SLOTS.map((slot) => (
          <TomeSlotCard key={slot} slot={slot} />
        ))}
      </div>

      {/* Guild Tomes */}
      <div>
        <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
          Guild Tomes
        </span>
        <div className="grid grid-cols-4 gap-1">
          {GUILD_TOME_SLOTS.map((slot) => (
            <TomeSlotCard key={slot} slot={slot} />
          ))}
        </div>
      </div>
    </GlassCard>
  )
}
