import { useState, useMemo, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useDataStore } from '../../store/dataStore'
import { useBuildStore } from '../../store/buildStore'
import { useLoadData } from '../../data/useLoadData'
import { GlassCard } from '../ui/GlassCard'
import { calculateCraft, craftedResultToItem } from '../../calc/crafting'
import type { AttackSpeedCraft } from '../../calc/crafting'
import type { CraftingRecipe, CraftingIngredient, CraftingSkill, CraftingType } from '../../data/crafting'
import { EQUIPPABLE_TYPES, SKILL_LABELS, TYPE_LABELS, INGRED_STAT_LABELS } from '../../data/crafting'
import type { CraftingSlot } from '../../calc/crafting'

const TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00', '#FF55FF']
const TIER_LABELS = ['0', 'I', 'II', 'III']
const TIER_NAMES = ['Common', 'Refined', 'Pristine', 'Flawless']
const MAT_TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00']
const ATK_SPD_OPTIONS: AttackSpeedCraft[] = ['SLOW', 'NORMAL', 'FAST']
const WEAPON_TYPES = new Set(['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'])

const SLOT_COUNT = 6

function IngredientSlotCard({
  slotIdx,
  ingredient,
  recipeSkill,
  effectiveness,
  onSelect,
  onClear,
}: {
  slotIdx: number
  ingredient: CraftingIngredient | null
  recipeSkill: CraftingSkill | null
  effectiveness: number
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

  function openSearch() { setSearching(true) }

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

  const effColor = effectiveness >= 100 ? '#55FF55' : effectiveness >= 50 ? '#FFAA00' : '#FF5555'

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
        <div className="flex items-center justify-between mb-0.5">
          <span className="text-[9px] text-text-muted">Slot {slotIdx + 1}</span>
          {ingredient && (
            <span className="text-[9px] font-mono" style={{ color: effColor }}>
              {effectiveness}%
            </span>
          )}
        </div>
        {ingredient ? (
          <div>
            <div className="flex items-center gap-1 mb-0.5">
              <span className="text-[10px] font-bold" style={{ color: TIER_COLORS[ingredient.tier] }}>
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
        <div className="absolute left-0 z-50 top-full mt-1 w-full" style={{ minWidth: '240px' }}>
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

  const filtered = useMemo(() => {
    return recipes.filter(r => {
      if (typeFilter && r.type !== typeFilter) return false
      if (skillFilter && r.skill !== skillFilter) return false
      if (query && !r.name.toLowerCase().includes(query.toLowerCase())) return false
      return true
    }).slice(0, 80)
  }, [recipes, typeFilter, skillFilter, query])

  const types = useMemo(() => Array.from(new Set(recipes.map(r => r.type))).sort(), [recipes])
  const skills = useMemo(() => Array.from(new Set(recipes.map(r => r.skill))).sort(), [recipes])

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
  materialTiers,
  attackSpeed,
  onAddToBuild,
}: {
  recipe: CraftingRecipe | null
  slots: CraftingSlot[]
  materialTiers: [number, number]
  attackSpeed: AttackSpeedCraft
  onAddToBuild: (name: string) => void
}) {
  const [itemName, setItemName] = useState('Crafted Item')
  const [added, setAdded] = useState(false)

  if (!recipe) {
    return (
      <GlassCard padding="sm">
        <h3 className="text-sm font-medium text-text-secondary mb-2">Result</h3>
        <p className="text-xs text-text-muted">Select a recipe to see the crafted item.</p>
      </GlassCard>
    )
  }

  const result = calculateCraft(recipe, slots, materialTiers, attackSpeed)
  const isEquippable = EQUIPPABLE_TYPES.has(result.type as CraftingType)

  const durPct = result.durability.max > 0
    ? Math.round((result.durability.max / recipe.durability.maximum) * 100)
    : 0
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
            onClick={() => { onAddToBuild(itemName); setAdded(true); setTimeout(() => setAdded(false), 2000) }}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border ${
              added
                ? 'bg-green-500/20 border-green-500/40 text-green-400'
                : 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple hover:bg-glow-purple/30'
            }`}
          >
            {added ? 'Added!' : 'Add to Build'}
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
          <span style={{ color: durColor }}>
            {result.durability.min}–{result.durability.max}
            <span className="text-text-dim ml-1">({durPct}%)</span>
          </span>
        </div>

        {result.isWeapon ? (
          <>
            <div className="flex justify-between">
              <span className="text-text-muted">Damage (high)</span>
              <span className="text-white">{result.healthOrDamage.min}–{result.healthOrDamage.max}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Damage (low)</span>
              <span className="text-text-secondary">{result.healthOrDamageLow.min}–{result.healthOrDamageLow.max}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Attack Speed</span>
              <span className="text-white">{attackSpeed}</span>
            </div>
          </>
        ) : (
          <div className="flex justify-between">
            <span className="text-text-muted">Health</span>
            <span className="text-white">{result.healthOrDamage.min}–{result.healthOrDamage.max}</span>
          </div>
        )}

        {result.powderSlots > 0 && (
          <div className="flex justify-between">
            <span className="text-text-muted">Powder Slots</span>
            <span className="text-white">{result.powderSlots}</span>
          </div>
        )}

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
  const saveCraftedItem = useBuildStore(s => s.saveCraftedItem)
  const navigate = useNavigate()

  const [selectedRecipe, setSelectedRecipe] = useState<CraftingRecipe | null>(null)
  const [slots, setSlots] = useState<CraftingSlot[]>(
    Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null }))
  )
  const [materialTiers, setMaterialTiers] = useState<[number, number]>([1, 1])
  const [attackSpeed, setAttackSpeed] = useState<AttackSpeedCraft>('NORMAL')

  function handleRecipeSelect(recipe: CraftingRecipe) {
    setSelectedRecipe(recipe)
    setSlots(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))
    setMaterialTiers([1, 1])
    setAttackSpeed('NORMAL')
  }

  function handleIngredientSelect(slotIdx: number, ing: CraftingIngredient) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: ing } : s))
  }

  function handleIngredientClear(slotIdx: number) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: null } : s))
  }

  // Compute effectiveness for display in each slot
  const { calcEffectivenessForDisplay } = useMemo(() => {
    // Import the same logic inline to avoid re-exporting the internal function
    const eff: number[][] = [[100, 100], [100, 100], [100, 100]]
    for (let n = 0; n < 6; n++) {
      const ing = slots[n]?.ingredient
      if (!ing) continue
      const i = Math.floor(n / 2)
      const j = n % 2
      const { above, under, left, right, touching, notTouching } = ing.posMods
      if (above !== 0) { for (let k = i - 1; k > -1; k--) eff[k][j] += above }
      if (under !== 0) { for (let k = i + 1; k < 3; k++) eff[k][j] += under }
      if (left !== 0 && j === 1) eff[i][0] += left
      if (right !== 0 && j === 0) eff[i][1] += right
      if (touching !== 0) {
        for (let k = 0; k < 3; k++) for (let l = 0; l < 2; l++) {
          if ((Math.abs(k - i) === 1 && Math.abs(l - j) === 0) ||
              (Math.abs(k - i) === 0 && Math.abs(l - j) === 1)) eff[k][l] += touching
        }
      }
      if (notTouching !== 0) {
        for (let k = 0; k < 3; k++) for (let l = 0; l < 2; l++) {
          if ((Math.abs(k - i) > 1) || (Math.abs(k - i) === 1 && Math.abs(l - j) === 1))
            eff[k][l] += notTouching
        }
      }
    }
    return { calcEffectivenessForDisplay: [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]] }
  }, [slots])

  function handleAddToBuild(name: string) {
    if (!selectedRecipe) return
    const result = calculateCraft(selectedRecipe, slots, materialTiers, attackSpeed)
    const item = craftedResultToItem(result, name || 'Crafted Item')
    saveCraftedItem(item)

    const slotMap: Record<string, string> = {
      HELMET: 'helmet', CHESTPLATE: 'chestplate', LEGGINGS: 'leggings', BOOTS: 'boots',
      SPEAR: 'weapon', BOW: 'weapon', WAND: 'weapon', DAGGER: 'weapon', RELIK: 'weapon',
      RING: 'ring1', BRACELET: 'bracelet', NECKLACE: 'necklace',
    }
    const slot = slotMap[result.type]
    if (!slot) return
    setEquipment(slot as Parameters<typeof setEquipment>[0], item)
    navigate('/builder')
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

  const isWeaponRecipe = selectedRecipe ? WEAPON_TYPES.has(selectedRecipe.type) : false

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Crafting Simulator</h1>
        <p className="text-sm text-text-muted">
          Select a recipe, material tiers, and up to 6 ingredients to preview the crafted item's stats.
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

        {/* Ingredient slots + material/attack speed controls */}
        <div className="lg:col-span-4 flex flex-col gap-4">
          <GlassCard padding="sm">
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="text-sm font-medium text-text-secondary">Ingredients</h3>
              {selectedRecipe && (
                <span className="text-[10px] text-text-muted">{SKILL_LABELS[selectedRecipe.skill]}</span>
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
                      effectiveness={calcEffectivenessForDisplay[i]}
                      onSelect={handleIngredientSelect}
                      onClear={handleIngredientClear}
                    />
                  ))}
                </div>
                <div className="mt-2.5 pt-2 border-t border-white/[0.06]">
                  <div className="text-[10px] text-text-muted flex flex-wrap gap-x-3 gap-y-0.5">
                    {TIER_NAMES.map((name, i) => (
                      <span key={i} className="flex items-center gap-1">
                        <span className="font-bold" style={{ color: TIER_COLORS[i] }}>[{TIER_LABELS[i]}]</span>
                        {name}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}
          </GlassCard>

          {/* Material tiers */}
          {selectedRecipe && (
            <GlassCard padding="sm">
              <h3 className="text-sm font-medium text-text-secondary mb-2.5">Material Tiers</h3>
              <div className="flex flex-col gap-2">
                {selectedRecipe.materials.map((mat, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-[10px] text-text-muted flex-1 truncate" title={mat.item}>
                      ×{mat.amount} {mat.item}
                    </span>
                    <div className="flex gap-1">
                      {[1, 2, 3].map(tier => (
                        <button
                          key={tier}
                          onClick={() => setMaterialTiers(prev => {
                            const next: [number, number] = [...prev] as [number, number]
                            next[idx] = tier
                            return next
                          })}
                          className={`w-7 h-6 rounded text-[10px] font-bold transition-all cursor-pointer border ${
                            materialTiers[idx] === tier
                              ? 'border-current opacity-100'
                              : 'border-white/10 text-text-muted opacity-60 hover:opacity-80'
                          }`}
                          style={materialTiers[idx] === tier ? { color: MAT_TIER_COLORS[tier - 1], borderColor: MAT_TIER_COLORS[tier - 1] } : {}}
                        >
                          {tier}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
          )}

          {/* Attack speed (weapons only) */}
          {isWeaponRecipe && (
            <GlassCard padding="sm">
              <h3 className="text-sm font-medium text-text-secondary mb-2.5">Attack Speed</h3>
              <div className="flex gap-2">
                {ATK_SPD_OPTIONS.map(spd => (
                  <button
                    key={spd}
                    onClick={() => setAttackSpeed(spd)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer border ${
                      attackSpeed === spd
                        ? 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple'
                        : 'border-white/10 text-text-muted hover:bg-white/5'
                    }`}
                  >
                    {spd}
                  </button>
                ))}
              </div>
            </GlassCard>
          )}
        </div>

        {/* Result */}
        <div className="lg:col-span-4">
          <CraftResultPanel
            recipe={selectedRecipe}
            slots={slots}
            materialTiers={materialTiers}
            attackSpeed={attackSpeed}
            onAddToBuild={handleAddToBuild}
          />
        </div>
      </div>
    </div>
  )
}
