import { useState, useMemo, useRef, useEffect } from "react"
import { useBuildStore } from "../../store/buildStore"
import { useDataStore } from "../../store/dataStore"
import { getTomeSlotLabel, type TomeSlot } from "../../data/tomes"
import type { SkillPoints } from "../../data/items"
import { GlassCard } from "../ui/GlassCard"
import { RARITY_COLORS } from '../../theme/colors'

const WEAPON_TOME_SLOTS: TomeSlot[] = ["weapon_tome_1"]
const ARMOR_TOME_SLOTS: TomeSlot[] = ["armor_tome_1"]
const OTHER_TOME_SLOTS: TomeSlot[] = [
  'guild_tome_1', 'guild_tome_2', 'guild_tome_3', 'guild_tome_4', 'guild_tome_5',
]

const TOME_RARITY_ORDER: Record<string, number> = {
  mythic: 0, fabled: 1, legendary: 2, rare: 3, unique: 4, set: 5, normal: 6,
}

function slotToTomeTypes(slot: TomeSlot): string[] {
  if (slot === 'weapon_tome_1') return ['weaponTome']
  if (slot === 'armor_tome_1') return ['armorTome']
  if (slot === 'guild_tome_1') return ['guildTome']
  if (slot === 'guild_tome_2') return ['mobXpTome']
  if (slot === 'guild_tome_3') return ['dungeonXpTome']
  if (slot === 'guild_tome_4') return ['gatherXpTome']
  if (slot === 'guild_tome_5') return ['lootrunTome']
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
  const allTomes = useDataStore((s) => s.tomes)
  const label = getTomeSlotLabel(slot)

  const validTypes = slotToTomeTypes(slot)

  const selectedTome = useMemo(
    () => tomeName ? allTomes.find(t => t.name === tomeName) : null,
    [tomeName, allTomes]
  )

  const results = useMemo(() => {
    if (!searching) return []
    const allResults = validTypes.flatMap(t => searchTomes(query, t))
    const seen = new Set<string>()
    return allResults
      .filter(t => {
        if (seen.has(t.name)) return false
        seen.add(t.name)
        return true
      })
      .sort((a, b) => {
        const ra = TOME_RARITY_ORDER[a.rarity] ?? 99
        const rb = TOME_RARITY_ORDER[b.rarity] ?? 99
        if (ra !== rb) return ra - rb
        return b.level - a.level
      })
      .slice(0, 20)
  }, [searching, query, validTypes, searchTomes])

  useEffect(() => {
    if (searching) setTimeout(() => inputRef.current?.focus(), 50)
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
            if (e.key === 'Escape') { setSearching(false); setQuery('') }
          }}
          placeholder={`Search ${label}...`}
          className="w-full rounded-md text-xs text-text-primary bg-surface border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 px-2 py-1.5"
        />
        {results.length > 0 && (
          <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg overflow-hidden max-h-[200px] overflow-y-auto border border-border bg-bg-deep">
            {results.map((tome) => (
              <button
                key={tome.id}
                type="button"
                className="w-full text-left px-2 py-1.5 hover:bg-surface-hover cursor-pointer transition-colors text-xs flex items-center gap-1.5"
                onClick={() => { setTome(slot, tome.name); setSearching(false); setQuery('') }}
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
      onClick={() => { if (isFilled) setTome(slot, null); else setSearching(true) }}
      className={`w-full text-left rounded-md p-1.5 transition-all cursor-pointer
        ${isFilled
          ? "glass-light hover:bg-surface-hover"
          : "border border-dashed border-border hover:border-glow-purple/30 hover:bg-surface"
        }`}
      title={isFilled ? `${label}: ${tomeName} - Click to remove` : `${label} - Click to select`}
    >
      {isFilled ? (
        <span
          className="text-xs truncate block"
          style={{ color: selectedTome ? (RARITY_COLORS[selectedTome.rarity] || '#AAAAAA') : '#AAAAAA' }}
        >
          {tomeName}
        </span>
      ) : (
        <div className="flex items-center justify-center h-5">
          <span className="text-text-dim text-xs">+</span>
        </div>
      )}
    </button>
  )
}

const GUILD_SKILLS: { key: keyof SkillPoints; label: string; color: string }[] = [
  { key: 'strength',     label: 'STR', color: '#00AA00' },
  { key: 'dexterity',    label: 'DEX', color: '#FFAA00' },
  { key: 'intelligence', label: 'INT', color: '#55AAFF' },
  { key: 'defense',      label: 'DEF', color: '#FF5555' },
  { key: 'agility',      label: 'AGI', color: '#EEEEEE' },
]

function GuildTomeSelector() {
  const guildTomeSkillPoints = useBuildStore((s) => s.guildTomeSkillPoints)
  const setGuildTomeSkillPoint = useBuildStore((s) => s.setGuildTomeSkillPoint)

  return (
    <div className="space-y-1.5">
      {GUILD_SKILLS.map(({ key, label, color }) => {
        const current = guildTomeSkillPoints[key]
        return (
          <div key={key} className="flex items-center gap-2">
            <span
              className="text-[10px] font-bold w-7 shrink-0"
              style={{ color }}
            >
              {label}
            </span>
            <div className="flex gap-1">
              {[0, 1, 2, 3, 4].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setGuildTomeSkillPoint(key, val)}
                  className={`w-6 h-6 rounded text-[11px] font-mono transition-all cursor-pointer border ${
                    current === val
                      ? 'border-transparent text-bg-base font-bold'
                      : 'border-border text-text-dim hover:border-glow-purple/40 hover:text-text-secondary'
                  }`}
                  style={current === val ? { backgroundColor: color, boxShadow: `0 0 6px ${color}66` } : {}}
                >
                  {val}
                </button>
              ))}
            </div>
            {current > 0 && (
              <span className="text-[10px] text-text-muted">+{current}</span>
            )}
          </div>
        )
      })}
    </div>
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
      <div className="mb-3">
        <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
          Armor Tome
        </span>
        {ARMOR_TOME_SLOTS.map((slot) => (
          <TomeSlotCard key={slot} slot={slot} />
        ))}
      </div>

      {/* Other Tomes */}
      <div className="mb-3">
        <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1">
          Other Tomes
        </span>
        <div className="flex flex-col gap-1">
          {OTHER_TOME_SLOTS.map((slot) => (
            <div key={slot} className="flex items-center gap-1.5">
              <span className="text-[10px] text-text-dim w-20 shrink-0">{getTomeSlotLabel(slot)}</span>
              <div className="flex-1">
                <TomeSlotCard slot={slot} />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Guild Tome Skill Points */}
      <div>
        <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-2">
          Guild Tome SP Bonus
        </span>
        <GuildTomeSelector />
      </div>
    </GlassCard>
  )
}
