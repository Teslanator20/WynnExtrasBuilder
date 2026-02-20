import { useState, useMemo, useRef, useEffect } from 'react'
import { useDataStore } from '../../store/dataStore'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import { useLoadData } from '../../data/useLoadData'
import { GlassCard } from '../ui/GlassCard'
import { calculateCraft, craftedResultToItem } from '../../calc/crafting'
import { encodeWynnBuilderHash } from '../../calc/encoding'
import type { CraftingRecipe, CraftingIngredient, CraftingSkill, CraftingType } from '../../data/crafting'
import { EQUIPPABLE_TYPES, SKILL_LABELS, TYPE_LABELS, INGRED_STAT_LABELS } from '../../data/crafting'
import type { CraftingSlot } from '../../calc/crafting'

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
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const searchIngredients = useDataStore(s => s.searchIngredients)

  const results = useMemo(() => {
    if (!searching) return []
    return searchIngredients(query, recipeSkill || undefined)
  }, [searching, query, searchIngredients, recipeSkill])

  function openSearch() {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 260) })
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
    <div className="relative">
      <button
        ref={buttonRef}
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
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Escape' && (setSearching(false), setQuery(''))}
            placeholder="Search ingredients..."
            className="w-full rounded-t-md text-xs text-white bg-[#1a0a2e] border border-white/20 placeholder-text-muted outline-none focus:border-glow-purple/60 px-2 py-1.5"
          />
          <div
            className="glass-strong rounded-b-lg overflow-hidden max-h-[240px] overflow-y-auto"
            style={{ border: '1px solid rgba(255,255,255,0.12)', borderTop: 'none' }}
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

  const filtered = useMemo(() => {
    return recipes.filter(r => {
      if (typeFilter && r.type !== typeFilter) return false
      if (skillFilter && r.skill !== skillFilter) return false
      if (query && !r.name.toLowerCase().includes(query.toLowerCase())) return false
      return true
    }).slice(0, 80)
  }, [recipes, typeFilter, skillFilter, query])

  const types = useMemo(() => {
    const s = new Set(recipes.map(r => r.type))
    return Array.from(s).sort()
  }, [recipes])

  const skills = useMemo(() => {
    const s = new Set(recipes.map(r => r.skill))
    return Array.from(s).sort()
  }, [recipes])

  return (
    <GlassCard padding="sm">
      <h3 className="text-sm font-medium text-text-secondary mb-2.5">Recipe</h3>
      <div className="flex flex-wrap gap-2 mb-2">
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value as CraftingType | '')}
          className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-glow-purple/50 cursor-pointer"
        >
          <option value="">All Types</option>
          {types.map(t => (
            <option key={t} value={t}>{TYPE_LABELS[t as CraftingType] || t}</option>
          ))}
        </select>
        <select
          value={skillFilter}
          onChange={e => setSkillFilter(e.target.value as CraftingSkill | '')}
          className="bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-glow-purple/50 cursor-pointer"
        >
          <option value="">All Skills</option>
          {skills.map(s => (
            <option key={s} value={s}>{SKILL_LABELS[s as CraftingSkill] || s}</option>
          ))}
        </select>
        <input
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          placeholder="Search recipes..."
          className="flex-1 min-w-[120px] bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white placeholder-text-muted outline-none focus:border-glow-purple/50"
        />
      </div>
      <div className="max-h-[240px] overflow-y-auto flex flex-col gap-1">
        {filtered.map(r => (
          <button
            key={r.id}
            type="button"
            onClick={() => onSelect(r)}
            className={`w-full text-left px-2 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
              selected?.id === r.id
                ? 'bg-glow-purple/20 border border-glow-purple/40 text-white'
                : 'hover:bg-white/8 text-text-secondary border border-transparent'
            }`}
          >
            <span className="font-medium">{r.name}</span>
            <span className="text-text-muted ml-2">
              {TYPE_LABELS[r.type as CraftingType] || r.type} · Lv. {r.level.minimum}-{r.level.maximum}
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
            {copied ? 'Copied!' : 'Add to Build'}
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
  const setEquipment = useBuildStore(s => s.setEquipment)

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

    // Map recipe type to equipment slot
    const slotMap: Record<string, string> = {
      HELMET: 'helmet', CHESTPLATE: 'chestplate', LEGGINGS: 'leggings', BOOTS: 'boots',
      SPEAR: 'weapon', BOW: 'weapon', WAND: 'weapon', DAGGER: 'weapon', RELIK: 'weapon',
      RING: 'ring1', BRACELET: 'bracelet', NECKLACE: 'necklace',
    }
    const slot = slotMap[result.type]
    if (!slot) return

    setEquipment(slot as Parameters<typeof setEquipment>[0], item)

    // Read updated build state and copy share URL to clipboard
    const state = useBuildStore.getState()
    const itemIds = EQUIPMENT_SLOTS.map(s => state.equipment[s]?.id ?? null)
    const powderArrays = EQUIPMENT_SLOTS.map(s => state.powders[s])
    const hash = encodeWynnBuilderHash({ itemIds, powders: powderArrays, skillPoints: state.skillPoints, level: state.level })
    const url = `${window.location.origin}/builder#${hash}`
    try {
      await navigator.clipboard.writeText(url)
    } catch {
      const input = document.createElement('input')
      input.value = url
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
