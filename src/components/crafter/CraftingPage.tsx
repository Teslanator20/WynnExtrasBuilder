import { useState, useMemo, useRef, useEffect } from 'react'
import { useDataStore } from '../../store/dataStore'
import { useBuildStore } from '../../store/buildStore'
import { useLoadData } from '../../data/useLoadData'
import { GlassCard } from '../ui/GlassCard'
import { calculateCraft, craftedResultToItem, encodeCraftedId } from '../../calc/crafting'
import type { CraftingRecipe, CraftingIngredient, CraftingSkill, CraftingType } from '../../data/crafting'
import { EQUIPPABLE_TYPES, SKILL_LABELS, TYPE_LABELS, INGRED_STAT_LABELS } from '../../data/crafting'
import type { CraftingSlot } from '../../calc/crafting'

// Custom dark-themed select component matching PurpleUI
function DarkSelect({
  value,
  onChange,
  options,
  placeholder,
  className = '',
}: {
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  placeholder: string
  className?: string
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const selected = options.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={`flex items-center gap-2 bg-surface border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none transition-all cursor-pointer whitespace-nowrap ${
          open ? 'border-glow-purple/60' : 'border-border hover:border-glow-purple/40'
        }`}
      >
        <span className={selected ? 'text-text-primary' : 'text-text-muted'}>
          {selected?.label ?? placeholder}
        </span>
        <svg
          width="10" height="6" viewBox="0 0 10 6" fill="none"
          className={`ml-0.5 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`}
        >
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open && (
        <div className="absolute top-full left-0 mt-1 rounded-lg border border-border bg-bg-deep overflow-hidden z-50 min-w-full shadow-xl">
          <button
            type="button"
            onClick={() => { onChange(''); setOpen(false) }}
            className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
              !value ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-muted hover:bg-surface-hover hover:text-text-primary'
            }`}
          >
            {placeholder}
          </button>
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onChange(o.value); setOpen(false) }}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                value === o.value ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-secondary hover:bg-surface-hover hover:text-text-primary'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00', '#FF55FF']
const TIER_LABELS = ['0', 'I', 'II', 'III']

// Ingredient slot grid (2 cols × 3 rows)
const SLOT_COUNT = 6

function IngredientSlotCard({
  slotIdx,
  ingredient,
  recipeSkill,
  onSelect,
  onClear,
}: {
  slotIdx: number
  ingredient: CraftingIngredient | null
  recipeSkill: CraftingSkill | null
  onSelect: (slot: number, ing: CraftingIngredient) => void
  onClear: (slot: number) => void
}) {
  const [searching, setSearching] = useState(false)
  const [query, setQuery] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const searchIngredients = useDataStore(s => s.searchIngredients)

  const results = useMemo(() => {
    if (!searching) return []
    return searchIngredients(query, recipeSkill || undefined)
  }, [searching, query, searchIngredients, recipeSkill])

  function openSearch() {
    setSearching(true)
  }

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

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => ingredient ? onClear(slotIdx) : openSearch()}
        className={`w-full text-left rounded-lg p-2 transition-all cursor-pointer min-h-[64px] ${
          ingredient
            ? 'glass-light hover:bg-white/8 border border-white/10'
            : 'border border-dashed border-white/10 hover:border-white/25 hover:bg-white/3'
        }`}
      >
        <span className="text-[9px] text-text-muted block mb-0.5">Slot {slotIdx + 1}</span>
        {ingredient ? (
          <div>
            <div className="flex items-center gap-1 mb-0.5">
              <span
                className="text-[10px] font-bold"
                style={{ color: TIER_COLORS[ingredient.tier] }}
              >
                [{TIER_LABELS[ingredient.tier]}]
              </span>
              <span className="text-xs text-white truncate">{ingredient.displayName}</span>
            </div>
            <span className="text-[9px] text-text-muted">Lv. {ingredient.level}</span>
            {Object.keys(ingredient.ids).length > 0 && (
              <span className="text-[9px] text-text-muted ml-2">
                {Object.keys(ingredient.ids).slice(0, 2).map(k => INGRED_STAT_LABELS[k] || k).join(', ')}
                {Object.keys(ingredient.ids).length > 2 ? '…' : ''}
              </span>
            )}
          </div>
        ) : (
          <span className="text-xs text-text-dim">Empty slot</span>
        )}
      </button>

      {searching && (
        <div
          className="absolute left-0 z-50 top-full mt-1 w-full"
          style={{ minWidth: '240px' }}
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Escape' && (setSearching(false), setQuery(''))}
            placeholder="Search ingredients..."
            className="w-full rounded-t-md text-xs text-white bg-bg-deep border border-white/20 placeholder-text-muted outline-none focus:border-glow-purple/60 px-2 py-1.5"
          />
          <div
            className="glass-strong rounded-b-lg overflow-y-auto"
            style={{ border: '1px solid rgba(255,255,255,0.12)', borderTop: 'none', maxHeight: '220px' }}
          >
            {results.length === 0 ? (
              <div className="px-3 py-2 text-xs text-text-muted">No ingredients found</div>
            ) : results.map(ing => (
              <button
                key={ing.id}
                type="button"
                className="w-full text-left px-2 py-1.5 hover:bg-white/10 cursor-pointer transition-colors text-xs"
                onClick={() => { onSelect(slotIdx, ing); setSearching(false); setQuery('') }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold shrink-0" style={{ color: TIER_COLORS[ing.tier] }}>
                    [{TIER_LABELS[ing.tier]}]
                  </span>
                  <div className="min-w-0">
                    <span className="text-white block truncate">{ing.displayName}</span>
                    <span className="text-[10px] text-text-muted">Lv. {ing.level}</span>
                    {Object.keys(ing.ids).length > 0 && (
                      <span className="text-[10px] text-text-muted ml-2">
                        {Object.keys(ing.ids).slice(0, 3).map(k => INGRED_STAT_LABELS[k] || k).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function RecipePicker({
  recipes,
  selected,
  onSelect,
}: {
  recipes: CraftingRecipe[]
  selected: CraftingRecipe | null
  onSelect: (r: CraftingRecipe) => void
}) {
  const [typeFilter, setTypeFilter] = useState<CraftingType | ''>('')
  const [skillFilter, setSkillFilter] = useState<CraftingSkill | ''>('')
  const [query, setQuery] = useState('')
  const [minLevel, setMinLevel] = useState(103)
  const [maxLevel, setMaxLevel] = useState(105)

  const filtered = useMemo(() => {
    return recipes.filter(r => {
      if (typeFilter && r.type !== typeFilter) return false
      if (skillFilter && r.skill !== skillFilter) return false
      if (query && !r.name.toLowerCase().includes(query.toLowerCase())) return false
      // Level range filter: recipe must intersect [minLevel, maxLevel]
      if (r.level.maximum < minLevel || r.level.minimum > maxLevel) return false
      return true
    }).slice(0, 80)
  }, [recipes, typeFilter, skillFilter, query, minLevel, maxLevel])

  const types = useMemo(() => {
    const s = new Set(recipes.map(r => r.type))
    return Array.from(s).sort().map(t => ({ value: t, label: TYPE_LABELS[t as CraftingType] || t }))
  }, [recipes])

  const skills = useMemo(() => {
    const s = new Set(recipes.map(r => r.skill))
    return Array.from(s).sort().map(s => ({ value: s, label: SKILL_LABELS[s as CraftingSkill] || s }))
  }, [recipes])

  return (
    <GlassCard padding="sm">
      <h3 className="text-sm font-medium text-text-secondary mb-2.5">Recipe</h3>

      {/* Filters row 1: type + skill */}
      <div className="flex flex-wrap gap-2 mb-2">
        <DarkSelect
          value={typeFilter}
          onChange={v => setTypeFilter(v as CraftingType | '')}
          options={types}
          placeholder="All Types"
        />
        <DarkSelect
          value={skillFilter}
          onChange={v => setSkillFilter(v as CraftingSkill | '')}
          options={skills}
          placeholder="All Skills"
        />
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search..."
          className="flex-1 min-w-[80px] bg-surface border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
        />
      </div>

      {/* Filters row 2: level range */}
      <div className="flex items-center gap-2 mb-2.5">
        <span className="text-[10px] text-text-muted uppercase tracking-wider">Level</span>
        <input
          type="number"
          min={1}
          max={106}
          value={minLevel}
          onChange={e => setMinLevel(Math.max(1, Math.min(106, parseInt(e.target.value) || 1)))}
          className="w-14 bg-surface border border-border rounded-lg px-2 py-1 text-xs text-text-primary text-center outline-none focus:border-glow-purple/50 transition-colors [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <span className="text-text-muted text-xs">–</span>
        <input
          type="number"
          min={1}
          max={106}
          value={maxLevel}
          onChange={e => setMaxLevel(Math.max(1, Math.min(106, parseInt(e.target.value) || 106)))}
          className="w-14 bg-surface border border-border rounded-lg px-2 py-1 text-xs text-text-primary text-center outline-none focus:border-glow-purple/50 transition-colors [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
        />
        <button
          type="button"
          onClick={() => { setMinLevel(1); setMaxLevel(106) }}
          className="text-[10px] text-text-dim hover:text-text-muted transition-colors cursor-pointer"
        >
          All
        </button>
      </div>

      <div className="max-h-[240px] overflow-y-auto flex flex-col gap-0.5">
        {filtered.map(r => (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelect(r)}
            className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
              selected?.id === r.id
                ? 'bg-glow-purple/20 border border-glow-purple/40 text-white'
                : 'hover:bg-surface-hover text-text-secondary border border-transparent'
            }`}
          >
            <span className="font-medium">{r.name}</span>
            <span className="text-text-muted ml-2">
              {TYPE_LABELS[r.type as CraftingType] || r.type} · Lv. {r.level.minimum}–{r.level.maximum}
            </span>
          </button>
        ))}
        {filtered.length === 0 && (
          <p className="text-xs text-text-muted px-2 py-2">No recipes match</p>
        )}
      </div>
    </GlassCard>
  )
}

function CraftResultPanel({
  recipe,
  slots,
  onAddToBuild,
}: {
  recipe: CraftingRecipe | null
  slots: CraftingSlot[]
  onAddToBuild: (name: string) => Promise<void>
}) {
  const [itemName, setItemName] = useState('Crafted Item')
  const [copied, setCopied] = useState(false)

  if (!recipe) {
    return (
      <GlassCard padding="sm">
        <h3 className="text-sm font-medium text-text-secondary mb-2">Result</h3>
        <p className="text-xs text-text-muted">Select a recipe to see the crafted item.</p>
      </GlassCard>
    )
  }

  const result = calculateCraft(recipe, slots)
  const isEquippable = EQUIPPABLE_TYPES.has(result.type as CraftingType)
  const isWeapon = ['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'].includes(result.type)

  const durPct = result.maxDurability > 0 ? Math.round((result.durability / result.maxDurability) * 100) : 0
  const durColor = durPct >= 60 ? '#55FF55' : durPct >= 30 ? '#FFAA00' : '#FF5555'

  const reqEntries = [
    ['STR', result.skillReqs.str],
    ['DEX', result.skillReqs.dex],
    ['INT', result.skillReqs.int],
    ['DEF', result.skillReqs.def],
    ['AGI', result.skillReqs.agi],
  ].filter(([, v]) => (v as number) > 0)

  return (
    <GlassCard padding="sm" glow="subtle">
      <h3 className="text-sm font-medium text-text-secondary mb-3">Crafted Result</h3>

      <div className="flex items-center gap-2 mb-3">
        <input
          type="text"
          value={itemName}
          onChange={e => setItemName(e.target.value)}
          placeholder="Item name..."
          className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-glow-purple/50"
        />
        {isEquippable && (
          <button
            onClick={async () => {
              await onAddToBuild(itemName)
              setCopied(true)
              setTimeout(() => setCopied(false), 2000)
            }}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border ${
              copied
                ? 'bg-green-500/20 border-green-500/40 text-green-400'
                : 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple hover:bg-glow-purple/30'
            }`}
          >
            {copied ? 'Copied!' : 'Copy ID'}
          </button>
        )}
      </div>

      <div className="space-y-1.5 text-xs">
        <div className="flex justify-between">
          <span className="text-text-muted">Type</span>
          <span className="text-white">{TYPE_LABELS[result.type as CraftingType] || result.type}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-text-muted">Level Range</span>
          <span className="text-white">{result.level.min}–{result.level.max}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-text-muted">Durability</span>
          <span style={{ color: durColor }}>{result.durability}/{result.maxDurability} ({durPct}%)</span>
        </div>
        <div className="flex justify-between">
          <span className="text-text-muted">{isWeapon ? 'Damage' : 'Health'}</span>
          <span className="text-white">{result.healthOrDamage.min}–{result.healthOrDamage.max}</span>
        </div>

        {reqEntries.length > 0 && (
          <div className="pt-1 border-t border-white/[0.06]">
            <span className="text-text-muted block mb-1">Requirements</span>
            <div className="flex gap-3 flex-wrap">
              {reqEntries.map(([label, val]) => (
                <span key={label as string} className="text-[11px]">
                  <span className="text-text-muted">{label as string} </span>
                  <span className="text-white">{val as number}</span>
                </span>
              ))}
            </div>
          </div>
        )}

        {result.identifications.length > 0 && (
          <div className="pt-1 border-t border-white/[0.06]">
            <span className="text-text-muted block mb-1">Identifications</span>
            <div className="space-y-0.5">
              {result.identifications.map(id => {
                const positive = (id.max || 0) > 0
                const color = positive ? '#55FF55' : '#FF5555'
                return (
                  <div key={id.name} className="flex justify-between">
                    <span className="text-text-muted text-[10px]">
                      {id.name.replace(/([A-Z])/g, ' $1').trim()}
                    </span>
                    <span className="text-[10px]" style={{ color }}>
                      {id.min !== id.max ? `${id.min} to ${id.max}` : `${id.max}`}
                      {!id.raw ? '%' : ''}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </GlassCard>
  )
}

export function CraftingPage() {
  const { isLoading } = useLoadData()
  const recipes = useDataStore(s => s.recipes)

  const [selectedRecipe, setSelectedRecipe] = useState<CraftingRecipe | null>(null)
  const [slots, setSlots] = useState<CraftingSlot[]>(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))

  // Reset slots when recipe changes
  function handleRecipeSelect(recipe: CraftingRecipe) {
    setSelectedRecipe(recipe)
    setSlots(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))
  }

  function handleIngredientSelect(slotIdx: number, ing: CraftingIngredient) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: ing } : s))
  }

  function handleIngredientClear(slotIdx: number) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: null } : s))
  }

  async function handleAddToBuild(name: string): Promise<void> {
    if (!selectedRecipe) return
    const result = calculateCraft(selectedRecipe, slots)
    const item = craftedResultToItem(result, name || 'Crafted Item')

    // Save to store so it's available in item search this session
    useBuildStore.getState().saveCraftedItem(item)

    // Encode to a portable ID string and copy to clipboard
    const id = encodeCraftedId(item)
    try {
      await navigator.clipboard.writeText(id)
    } catch {
      const input = document.createElement('input')
      input.value = id
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-glow-purple border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-text-muted text-sm">Loading crafting data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Crafting Simulator</h1>
        <p className="text-sm text-text-muted">
          Select a recipe and up to 6 ingredients to preview the crafted item's stats.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recipe picker */}
        <div className="lg:col-span-4">
          <RecipePicker
            recipes={recipes}
            selected={selectedRecipe}
            onSelect={handleRecipeSelect}
          />
        </div>

        {/* Ingredient slots */}
        <div className="lg:col-span-4">
          <GlassCard padding="sm">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-medium text-text-secondary">Ingredients</h3>
              {selectedRecipe && (
                <span className="text-[10px] text-text-muted">
                  {SKILL_LABELS[selectedRecipe.skill]}
                </span>
              )}
            </div>
            {!selectedRecipe ? (
              <p className="text-xs text-text-muted">Select a recipe first.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {slots.map((slot, i) => (
                    <IngredientSlotCard
                      key={i}
                      slotIdx={i}
                      ingredient={slot.ingredient}
                      recipeSkill={selectedRecipe.skill}
                      onSelect={handleIngredientSelect}
                      onClear={handleIngredientClear}
                    />
                  ))}
                </div>
                <div className="mt-2.5 pt-2 border-t border-white/[0.06]">
                  <div className="text-[10px] text-text-muted space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold" style={{ color: TIER_COLORS[0] }}>[0]</span>
                      <span>Common</span>
                      <span className="ml-auto font-bold" style={{ color: TIER_COLORS[1] }}>[I]</span>
                      <span>Refined</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="font-bold" style={{ color: TIER_COLORS[2] }}>[II]</span>
                      <span>Pristine</span>
                      <span className="ml-auto font-bold" style={{ color: TIER_COLORS[3] }}>[III]</span>
                      <span>Flawless</span>
                    </div>
                  </div>
                </div>
              </>
            )}
          </GlassCard>
        </div>

        {/* Result */}
        <div className="lg:col-span-4">
          <CraftResultPanel
            recipe={selectedRecipe}
            slots={slots}
            onAddToBuild={handleAddToBuild}
          />
        </div>
      </div>
    </div>
  )
}
