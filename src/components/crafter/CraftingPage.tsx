import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useSearchParams, Link } from 'react-router-dom'
import { motion } from 'framer-motion'
import { useDataStore } from '../../store/dataStore'
import { useFavoritesStore } from '../../store/favoritesStore'
import { useProfileStore } from '../../store/profileStore'
import { useLoadData } from '../../data/useLoadData'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'
import {
  calculateCraft, craftedItemName, craftedResultToItem, estimateCraftXp,
  detectCraftMaterialType, computeIngBase, computeIngBaseFullTier,
  computeMatMult, estimateCraftsToLevel,
} from '../../calc/crafting'
import type { AttackSpeedCraft, CraftMaterialType } from '../../calc/crafting'
import { encodeCraftedWBHash, decodeCraftedWBHash, encodeCustomItemHash } from '../../calc/encoding'
import { getStatDisplayName, STAT_ORDER_MAP, STAT_UNIT } from '../../calc/stats'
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

const POS_MOD_LABELS: Record<string, string> = {
  left: 'Left Neighbor',
  right: 'Right Neighbor',
  above: 'Above',
  under: 'Below',
  touching: 'Adjacent',
  notTouching: 'Non-Adjacent',
}

function IngredientTooltipContent({ ingredient }: { ingredient: CraftingIngredient }) {
  const color = TIER_COLORS[ingredient.tier]
  const statsEntries = Object.entries(ingredient.ids)
  const posMods = Object.entries(ingredient.posMods).filter(([, v]) => v !== 0)
  const itemMods = [
    ingredient.itemIDs.dura !== 0 && ['Durability', ingredient.itemIDs.dura],
    ingredient.itemIDs.strReq !== 0 && ['Str Req', ingredient.itemIDs.strReq],
    ingredient.itemIDs.dexReq !== 0 && ['Dex Req', ingredient.itemIDs.dexReq],
    ingredient.itemIDs.intReq !== 0 && ['Int Req', ingredient.itemIDs.intReq],
    ingredient.itemIDs.defReq !== 0 && ['Def Req', ingredient.itemIDs.defReq],
    ingredient.itemIDs.agiReq !== 0 && ['Agi Req', ingredient.itemIDs.agiReq],
    ingredient.consumableIDs.dura !== 0 && ['Durability', ingredient.consumableIDs.dura],
    ingredient.consumableIDs.charges !== 0 && ['Charges', ingredient.consumableIDs.charges],
  ].filter(Boolean) as [string, number][]

  function fmtVal(v: number) { return v > 0 ? `+${v}` : `${v}` }

  return (
    <div className="text-xs" style={{ minWidth: 180 }}>
      <div className="font-bold mb-0.5" style={{ color }}>
        [{TIER_LABELS[ingredient.tier]}] {ingredient.displayName}
      </div>
      <div className="text-text-muted mb-2">{TIER_NAMES[ingredient.tier]} · Lv. {ingredient.level}</div>

      {statsEntries.length > 0 && (
        <div className="mb-2 space-y-0.5">
          {statsEntries.map(([key, range]) => {
            const label = INGRED_STAT_LABELS[key] || key
            const val = range.minimum === range.maximum
              ? fmtVal(range.minimum)
              : `${fmtVal(range.minimum)} to ${fmtVal(range.maximum)}`
            return (
              <div key={key} className="flex justify-between gap-6">
                <span className="text-text-muted">{label}</span>
                <span className="text-text-primary">{val}</span>
              </div>
            )
          })}
        </div>
      )}

      {itemMods.length > 0 && (
        <div className="mb-2 space-y-0.5">
          {itemMods.map(([label, val]) => (
            <div key={label} className="flex justify-between gap-6">
              <span className="text-text-muted">{label}</span>
              <span style={{ color: val >= 0 ? '#55FF55' : '#FF5555' }}>{fmtVal(val)}</span>
            </div>
          ))}
        </div>
      )}

      {posMods.length > 0 && (
        <div className="space-y-0.5">
          <div className="text-[10px] text-text-dim uppercase tracking-wide mb-1">Position</div>
          {posMods.map(([key, val]) => (
            <div key={key} className="flex justify-between gap-6">
              <span className="text-text-muted">{POS_MOD_LABELS[key] ?? key}</span>
              <span style={{ color: val >= 0 ? '#55FF55' : '#FF5555' }}>{fmtVal(val)}%</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}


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
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number } | null>(null)
  const [tooltipPos, setTooltipPos] = useState<{ x: number; y: number } | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const searchIngredients = useDataStore(s => s.searchIngredients)

  const results = useMemo(() => {
    if (!searching) return []
    return searchIngredients(query, recipeSkill || undefined)
  }, [searching, query, searchIngredients, recipeSkill])

  function openSearch() {
    if (buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      setDropdownPos({ top: rect.bottom + 4, left: rect.left, width: Math.max(rect.width, 240) })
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
      if (
        !buttonRef.current?.contains(target) &&
        !dropdownRef.current?.contains(target)
      ) {
        setSearching(false)
        setQuery('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [searching])

  const effColor = effectiveness >= 100 ? '#55FF55' : effectiveness >= 50 ? '#FFAA00' : '#FF5555'

  return (
    <div>
      <button
        ref={buttonRef}
        onClick={() => ingredient ? onClear(slotIdx) : openSearch()}
        onMouseEnter={(e) => {
          if (!ingredient || searching) return
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect()
          setTooltipPos({ x: rect.right + 8, y: rect.top })
        }}
        onMouseLeave={() => setTooltipPos(null)}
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
          <div className="flex items-center gap-1">
            <span className="text-[10px] font-bold shrink-0" style={{ color: TIER_COLORS[ingredient.tier] }}>
              [{TIER_LABELS[ingredient.tier]}]
            </span>
            <span className="text-xs text-white truncate">{ingredient.displayName}</span>
          </div>
        ) : (
          <span className="text-xs text-text-dim">Empty slot</span>
        )}
      </button>

      {tooltipPos && ingredient && createPortal(
        <div
          className="fixed z-[9999] rounded-lg px-3 py-2 shadow-xl pointer-events-none"
          style={{ top: tooltipPos.y, left: tooltipPos.x, maxWidth: 280, background: 'var(--tooltip-bg)', border: '1px solid var(--tooltip-border)' }}
        >
          <IngredientTooltipContent ingredient={ingredient} />
        </div>,
        document.body
      )}

      {searching && dropdownPos && createPortal(
        <div
          ref={dropdownRef}
          className="fixed z-[9999] rounded-lg overflow-hidden shadow-xl"
          style={{
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: dropdownPos.width,
            background: 'var(--dropdown-bg)',
            border: '1px solid var(--tooltip-border)',
          }}
        >
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Escape') { setSearching(false); setQuery('') }
              else if (e.key === 'Enter' && results.length > 0) { onSelect(slotIdx, results[0]); setSearching(false); setQuery('') }
            }}
            placeholder="Search ingredients..."
            className="w-full text-xs text-white border-b border-white/12 placeholder-text-muted outline-none focus:border-glow-purple/60 px-2 py-1.5"
            style={{ background: 'transparent' }}
          />
          <div className="overflow-y-auto" style={{ maxHeight: '220px' }}>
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
                    {Object.keys(ing.ids).length > 0 && (
                      <span className="text-[10px] text-text-muted">
                        {Object.keys(ing.ids).slice(0, 3).map(k => INGRED_STAT_LABELS[k] || k).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>,
        document.body
      )}
    </div>
  )
}

const EQUIPMENT_TYPE_ORDER: CraftingType[] = [
  'HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS',
  'RING', 'BRACELET', 'NECKLACE',
]
const CONSUMABLE_TYPE_ORDER: CraftingType[] = ['FOOD', 'POTION', 'SCROLL']
const WEAPON_TYPE_ORDER: CraftingType[] = ['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK']

function RecipePicker({
  recipes,
  selected,
  onSelect,
  minLevel,
  maxLevel,
}: {
  recipes: CraftingRecipe[]
  selected: CraftingRecipe | null
  onSelect: (r: CraftingRecipe) => void
  minLevel: number
  maxLevel: number
}) {
  const [skillFilter, setSkillFilter] = useState<CraftingSkill | ''>('')

  // One recipe per type, respecting level range and skill filter
  const recipeByType = useMemo(() => {
    const map = new Map<CraftingType, CraftingRecipe>()
    for (const r of recipes) {
      if (r.level.minimum < minLevel || r.level.maximum > maxLevel) continue
      if (skillFilter && r.skill !== skillFilter) continue
      if (!map.has(r.type)) map.set(r.type, r)
    }
    return map
  }, [recipes, minLevel, maxLevel, skillFilter])

  const skills = useMemo(() => {
    const s = new Set(recipes.map(r => r.skill))
    return Array.from(s).sort().map(sk => ({ value: sk, label: SKILL_LABELS[sk as CraftingSkill] || sk }))
  }, [recipes])

  function renderTypeButton(type: CraftingType) {
    const recipe = recipeByType.get(type)
    if (!recipe) return null
    const isSelected = selected?.type === type
    return (
      <button
        key={type}
        type="button"
        onClick={() => onSelect(recipe)}
        className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
          isSelected
            ? 'bg-glow-purple/20 border border-glow-purple/40 text-white'
            : 'hover:bg-surface-hover text-text-secondary border border-transparent'
        }`}
      >
        {TYPE_LABELS[type]}
      </button>
    )
  }

  const equipmentButtons = EQUIPMENT_TYPE_ORDER.map(renderTypeButton).filter(Boolean)
  const consumableButtons = CONSUMABLE_TYPE_ORDER.map(renderTypeButton).filter(Boolean)
  const weaponButtons = WEAPON_TYPE_ORDER.map(renderTypeButton).filter(Boolean)
  const anyResults = equipmentButtons.length > 0 || consumableButtons.length > 0 || weaponButtons.length > 0

  return (
    <GlassCard padding="sm">
      <div className="flex items-center justify-between mb-2.5">
        <h3 className="text-sm font-medium text-text-secondary">Recipe</h3>
        <DarkSelect
          value={skillFilter}
          onChange={v => setSkillFilter(v as CraftingSkill | '')}
          options={skills}
          placeholder="All Skills"
          className="w-32"
        />
      </div>

      <div className="flex flex-col gap-0.5">
        {equipmentButtons.length > 0 && (
          <>
            <div className="text-[9px] uppercase tracking-wider text-text-dim px-2.5 mb-0.5">Equipment</div>
            {equipmentButtons}
          </>
        )}
        {consumableButtons.length > 0 && (
          <>
            <div className="text-[9px] uppercase tracking-wider text-text-dim px-2.5 mt-2 mb-0.5">Consumables</div>
            {consumableButtons}
          </>
        )}
        {weaponButtons.length > 0 && (
          <>
            <div className="text-[9px] uppercase tracking-wider text-text-dim px-2.5 mt-2 mb-0.5">Weapons</div>
            {weaponButtons}
          </>
        )}
        {!anyResults && (
          <p className="text-xs text-text-muted px-2 py-2">No recipes at this level</p>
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
  durabilityBonus,
  itemName,
  onItemNameChange,
  onCopyCRHash,
  onCopyCIHash,
  onFavoriteRecipe,
  isRecipeFavorited,
  canFavorite,
  minLevel,
  maxLevel,
  onLevelRangeChange,
  levelRangeOptions,
  professionLevel,
  onProfessionLevelChange,
}: {
  recipe: CraftingRecipe | null
  slots: CraftingSlot[]
  materialTiers: [number, number]
  attackSpeed: AttackSpeedCraft
  durabilityBonus: number
  itemName: string
  onItemNameChange: (v: string) => void
  onCopyCRHash?: () => void
  onCopyCIHash?: () => void
  onFavoriteRecipe?: () => void
  isRecipeFavorited?: boolean
  canFavorite?: boolean
  minLevel: number
  maxLevel: number
  onLevelRangeChange: (min: number, max: number) => void
  levelRangeOptions: string[]
  professionLevel: number
  onProfessionLevelChange: (v: number) => void
}) {
  const [copiedCR, setCopiedCR] = useState(false)
  const [copiedCI, setCopiedCI] = useState(false)
  const [xpMultiplier, setXpMultiplier] = useState(2.0)
  const [targetLevel, setTargetLevel] = useState(110)
  const [profDraft, setProfDraft] = useState(String(professionLevel))
  const [targetDraft, setTargetDraft] = useState('110')

  function commitProfLevel(val: string) {
    const n = parseInt(val)
    const clamped = isNaN(n) ? professionLevel : Math.max(1, Math.min(132, n))
    onProfessionLevelChange(clamped)
    setProfDraft(String(clamped))
  }

  function commitTargetLevel(val: string) {
    const n = parseInt(val)
    const clamped = isNaN(n) ? targetLevel : Math.max(professionLevel + 1, Math.min(132, n))
    setTargetLevel(clamped)
    setTargetDraft(String(clamped))
  }

  const currentRangeValue = levelRangeOptions.includes(`${minLevel}-${maxLevel}`)
    ? `${minLevel}-${maxLevel}`
    : ''

  const levelInputs = (
    <div className="flex items-center gap-2 mb-3">
      <span className="text-[10px] text-text-muted uppercase tracking-wider shrink-0">Level</span>
      <DarkSelect
        value={currentRangeValue}
        onChange={(v) => {
          if (!v) { onLevelRangeChange(1, 106); return }
          const parts = v.split('-').map(Number)
          onLevelRangeChange(parts[0], parts[1])
        }}
        options={levelRangeOptions.map(lr => {
          const parts = lr.split('-').map(Number)
          return { value: lr, label: `Lv. ${parts[0]}–${parts[1]}` }
        })}
        placeholder="All Levels"
        className="flex-1"
      />
    </div>
  )

  if (!recipe) {
    return (
      <GlassCard padding="sm">
        <h3 className="text-sm font-medium text-text-secondary mb-3">Crafted Result</h3>
        {levelInputs}
        <p className="text-xs text-text-muted">Select a recipe to see the crafted item.</p>
      </GlassCard>
    )
  }

  const result = calculateCraft(recipe, slots, materialTiers, attackSpeed, durabilityBonus)
  const isEquippable = EQUIPPABLE_TYPES.has(result.type as CraftingType)
  const { category } = result
  const matType: CraftMaterialType = detectCraftMaterialType(recipe)
  const estXp = estimateCraftXp(slots, professionLevel, recipe, materialTiers, matType, xpMultiplier)

  // Durability color based on percentage of recipe max (only for non-consumables)
  const durPct = category !== 'consumable' && recipe.durability.maximum > 0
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

      {/* Name + actions */}
      <div className="flex items-center gap-2 mb-2">
        <input
          type="text"
          value={itemName}
          onChange={e => onItemNameChange(e.target.value)}
          placeholder="Item name..."
          className="flex-1 bg-white/5 border border-white/10 rounded-lg px-2 py-1 text-xs text-white outline-none focus:border-glow-purple/50"
        />
        {isEquippable && (
          <>
            {onCopyCRHash && (
              <button
                onClick={() => { onCopyCRHash(); setCopiedCR(true); setTimeout(() => setCopiedCR(false), 2000) }}
                title="Copy WynnBuilder-compatible CR- hash (paste into builder item search to equip)"
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border ${
                  copiedCR
                    ? 'bg-green-500/20 border-green-500/40 text-green-400'
                    : 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple hover:bg-glow-purple/30'
                }`}
              >
                {copiedCR ? 'Copied!' : 'Copy CR'}
              </button>
            )}
            {onCopyCIHash && (
              <button
                onClick={() => { onCopyCIHash(); setCopiedCI(true); setTimeout(() => setCopiedCI(false), 2000) }}
                title="Copy as WynnBuilder custom item (CI-) hash — works in WynnBuilder's custom item importer"
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border ${
                  copiedCI
                    ? 'bg-green-500/20 border-green-500/40 text-green-400'
                    : 'bg-amber-500/20 border-amber-500/40 text-amber-400 hover:bg-amber-500/30'
                }`}
              >
                {copiedCI ? 'Copied!' : 'Copy CI'}
              </button>
            )}
            {onFavoriteRecipe && (
              <button
                onClick={canFavorite ? onFavoriteRecipe : undefined}
                title={
                  !canFavorite
                    ? 'Fill all 6 ingredient slots to save this craft'
                    : isRecipeFavorited ? 'Remove from Library' : 'Save this exact craft to Library'
                }
                className={`px-2.5 py-1 rounded-full text-sm border transition-colors shrink-0 ${
                  !canFavorite
                    ? 'border-white/5 text-text-dim opacity-40 cursor-not-allowed'
                    : isRecipeFavorited
                      ? 'bg-yellow-400/10 border-yellow-400/25 text-yellow-400 hover:bg-yellow-400/20 cursor-pointer'
                      : 'border-white/10 text-text-muted hover:text-yellow-400 hover:border-yellow-400/25 hover:bg-yellow-400/10 cursor-pointer'
                }`}
              >
                <svg width="13" height="13" viewBox="0 0 24 24" fill={isRecipeFavorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
                  <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                </svg>
              </button>
            )}
          </>
        )}
      </div>

      {/* Level range filter */}
      {levelInputs}

      <div className="space-y-1.5 text-xs">
        <div className="flex justify-between">
          <span className="text-text-muted">Type</span>
          <span className="text-white">{TYPE_LABELS[result.type as CraftingType] || result.type}</span>
        </div>

        {/* Prof XP row */}
        <div className="pt-1 border-t border-white/[0.06]">
          <div className="flex items-center justify-between mb-1">
            <span className="text-text-muted flex items-center gap-1.5">
              Prof XP
              <span
                className="text-[9px] px-1 rounded"
                style={{
                  background: matType === 'dernic' ? 'rgba(176,38,255,0.15)' : 'rgba(85,255,255,0.1)',
                  color: matType === 'dernic' ? '#B026FF' : '#55FFFF',
                }}
                title={matType === 'dernic' ? 'Dernic materials: XP decay starts at profession level 114' : 'Sky/Voidstone materials: XP decay starts at profession level 111'}
              >
                {matType === 'dernic' ? 'Dernic' : 'Sky'}
              </span>
            </span>
            <span
              className="tabular-nums font-medium"
              style={{ color: estXp > 0 ? '#FFAA00' : '#555555' }}
              title="Estimated profession XP per craft — actual gain is slightly random (±~10%)"
            >
              {estXp > 0 ? `~${estXp.toLocaleString()} XP` : '—'}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] text-text-dim shrink-0">Prof level</span>
            <input
              type="text"
              inputMode="numeric"
              value={profDraft}
              onChange={e => setProfDraft(e.target.value)}
              onBlur={() => commitProfLevel(profDraft)}
              onKeyDown={e => { if (e.key === 'Enter') { commitProfLevel(profDraft); e.currentTarget.blur() } }}
              title="Your profession level (affects XP decay at high levels)"
              className="w-12 text-center bg-white/5 border border-white/10 rounded px-1 py-0.5 text-[10px] text-text-secondary outline-none focus:border-glow-purple/40 tabular-nums"
            />
            <span className="text-[10px] text-text-dim shrink-0">Bonus</span>
            <div className="flex gap-0.5 flex-wrap">
              {[1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0].map(mult => (
                <button
                  key={mult}
                  type="button"
                  onClick={() => setXpMultiplier(mult)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono transition-all cursor-pointer border ${
                    xpMultiplier === mult
                      ? 'border-yellow-500/50 bg-yellow-500/15 text-yellow-400'
                      : 'border-white/8 text-text-dim hover:text-text-muted hover:border-white/20'
                  }`}
                >
                  {mult}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Crafts-to-level calculator */}
        {(() => {
          const clampedTarget = Math.max(professionLevel + 1, Math.min(132, targetLevel))
          const matMult = computeMatMult(materialTiers, recipe)
          const ingBaseT3 = computeIngBaseFullTier(recipe.level.maximum, 3)
          const ingBaseT2 = computeIngBaseFullTier(recipe.level.maximum, 2)
          const ingBaseCur = computeIngBase(slots)
          const craftsT3 = estimateCraftsToLevel(professionLevel, clampedTarget, ingBaseT3, matMult, xpMultiplier, matType)
          const craftsT2 = estimateCraftsToLevel(professionLevel, clampedTarget, ingBaseT2, matMult, xpMultiplier, matType)
          const craftsCur = ingBaseCur > 0
            ? estimateCraftsToLevel(professionLevel, clampedTarget, ingBaseCur, matMult, xpMultiplier, matType)
            : null
          const fmtCrafts = (n: number | null) => n == null ? '—' : n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1_000 ? `${(n / 1_000).toFixed(1)}k` : String(n)
          return (
            <div className="pt-1 border-t border-white/[0.06]">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-text-muted shrink-0">Crafts to level</span>
                <input
                  type="text"
                  inputMode="numeric"
                  value={targetDraft}
                  onChange={e => setTargetDraft(e.target.value)}
                  onBlur={() => commitTargetLevel(targetDraft)}
                  onKeyDown={e => { if (e.key === 'Enter') { commitTargetLevel(targetDraft); e.currentTarget.blur() } }}
                  className="w-14 text-center bg-white/5 border border-white/10 rounded px-1 py-0.5 text-[10px] text-text-secondary outline-none focus:border-glow-purple/40 tabular-nums"
                />
              </div>
              <div className="space-y-0.5 text-[10px]">
                <div className="flex justify-between">
                  <span className="text-text-dim">T3 ingredients (lv {recipe.level.maximum})</span>
                  <span className="tabular-nums" style={{ color: craftsT3 != null ? '#55FF55' : '#555555' }}>{fmtCrafts(craftsT3)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-text-dim">T2 ingredients (lv {recipe.level.maximum})</span>
                  <span className="tabular-nums" style={{ color: craftsT2 != null ? '#FFAA00' : '#555555' }}>{fmtCrafts(craftsT2)}</span>
                </div>
                {craftsCur != null && (
                  <div className="flex justify-between">
                    <span className="text-text-dim">Your recipe</span>
                    <span className="tabular-nums text-white">{fmtCrafts(craftsCur)}</span>
                  </div>
                )}
              </div>
            </div>
          )
        })()}

        {/* Durability — only non-consumables */}
        {category !== 'consumable' && (
          <div className="flex justify-between items-center">
            <span className="text-text-muted">Durability</span>
            <span style={{ color: durColor }}>
              {result.durability.min}–{result.durability.max}
              <span className="text-text-dim ml-1">({durPct}%)</span>
            </span>
          </div>
        )}

        {/* Duration + charges — only consumables */}
        {category === 'consumable' && (
          <>
            <div className="flex justify-between">
              <span className="text-text-muted">Duration</span>
              <span className="text-white">{result.duration.min}–{result.duration.max}s {(() => {
                const avg = (result.duration.min + result.duration.max) / 2
                const mins = Math.floor(avg / 60)
                return mins >= 60
                  ? `(~${Math.floor(mins / 60)}h ${mins % 60}min)`
                  : `(~${mins} min)`
              })()}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Charges</span>
              <span className="text-white">{result.charges}</span>
            </div>
          </>
        )}

        {/* Weapon: nDam high/low + attack speed */}
        {category === 'weapon' && (
          <>
            <div className="flex justify-between">
              <span className="text-text-muted">Damage (high)</span>
              <span className="text-white">{result.nDam.min}–{result.nDam.max}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Damage (low)</span>
              <span className="text-text-secondary">{result.nDamLow.min}–{result.nDamLow.max}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-text-muted">Attack Speed</span>
              <span className="text-white">{attackSpeed}</span>
            </div>
          </>
        )}

        {/* Armor: health (hp and hpLow) */}
        {category === 'armor' && result.hp > 0 && (
          <div className="flex justify-between">
            <span className="text-text-muted">Health</span>
            <span className="text-white">{result.hpLow}–{result.hp}</span>
          </div>
        )}

        {/* Consumable (allNone): health */}
        {category === 'consumable' && result.hp > 0 && (
          <div className="flex justify-between">
            <span className="text-text-muted">Health</span>
            <span className="text-white">{result.hpLow}–{result.hp}</span>
          </div>
        )}

        {/* Accessory: no health, no damage — nothing shown here */}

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
              {[...result.identifications].sort((a, b) => (STAT_ORDER_MAP.get(a.name) ?? 9999) - (STAT_ORDER_MAP.get(b.name) ?? 9999)).map(id => {
                const positive = (id.max || 0) > 0
                const color = positive ? '#55FF55' : '#FF5555'
                const suffix = STAT_UNIT[id.name] ?? (id.raw ? '' : '%')
                return (
                  <div key={id.name} className="flex justify-between">
                    <span className="text-text-muted text-[10px]">{getStatDisplayName(id.name)}</span>
                    <span className="text-[10px]" style={{ color }}>
                      {id.min !== id.max
                        ? `${id.min > 0 ? '+' : ''}${id.min}${suffix} to ${id.max > 0 ? '+' : ''}${id.max}${suffix}`
                        : `${id.max > 0 ? '+' : ''}${id.max}${suffix}`}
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
  const [searchParams, setSearchParams] = useSearchParams()
  const isBeta = searchParams.has('beta')
  const { isLoading } = useLoadData(isBeta ? 'beta' : 'production')
  const recipes = useDataStore(s => s.recipes)
  const ingredients = useDataStore(s => s.ingredients)
  const toggleRecipe    = useFavoritesStore(s => s.toggleRecipe)
  const savedRecipes    = useFavoritesStore(s => s.recipes)
  const userId          = useProfileStore(s => s.userId)

  const [selectedRecipe, setSelectedRecipe] = useState<CraftingRecipe | null>(null)
  const [slots, setSlots] = useState<CraftingSlot[]>(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))
  const [craftMinLevel, setCraftMinLevel] = useState(isBeta ? 117 : 103)
  const [craftMaxLevel, setCraftMaxLevel] = useState(isBeta ? 119 : 105)

  // Reset level range when data source changes (beta recipes use different level ranges)
  useEffect(() => {
    setCraftMinLevel(isBeta ? 117 : 103)
    setCraftMaxLevel(isBeta ? 119 : 105)
  }, [isBeta])
  const [materialTiers, setMaterialTiers] = useState<[number, number]>([3, 3])
  const [speedMode, setSpeedMode] = useState(false)
  const [attackSpeed, setAttackSpeed] = useState<AttackSpeedCraft>('NORMAL')

  const [itemName, setItemName] = useState('Crafted Item')

  const [professionLevel, setProfessionLevel] = useState(1)

  const [importCROpen, setImportCROpen] = useState(false)
  const [importCRInput, setImportCRInput] = useState('')
  const [importCRError, setImportCRError] = useState<string | null>(null)

  const levelRangeOptions = useMemo(() => {
    const pairs = new Set<string>()
    recipes.forEach(r => pairs.add(`${r.level.minimum}-${r.level.maximum}`))
    // 113-115 and 117-119 come from beta recipes.json automatically
    return Array.from(pairs).sort((a, b) => parseInt(b) - parseInt(a))
  }, [recipes, isBeta])

  const applyImportedCraftHash = useCallback((importHash: string) => {
    if (!importHash || recipes.length === 0 || ingredients.length === 0) return
    const srcData = decodeCraftedWBHash(importHash)
    if (!srcData) return
    const recipe = recipes.find(r => r.id === srcData.recipeId)
    if (!recipe) return

    const newSlots: CraftingSlot[] = srcData.ingredientIds.map(id => ({
      ingredient: id === 4000 ? null : (ingredients.find(i => i.id === id) ?? null),
    }))

    setSelectedRecipe(recipe)
    setSlots(newSlots)
    setMaterialTiers(srcData.materialTiers)
    setAttackSpeed(ATK_SPD_OPTIONS[srcData.attackSpeedIndex] ?? 'NORMAL')
    setCraftMinLevel(recipe.level.minimum)
    setCraftMaxLevel(recipe.level.maximum)

    // Restore saved name if this hash is in favorites
    const savedName = savedRecipes.find(r => r.crHash === importHash)?.name
    setItemName(savedName || craftedItemName(recipe))
    setSearchParams({}, { replace: true })
  }, [recipes, ingredients, savedRecipes, setSearchParams])

  // Auto-import from URL ?import=HASH (used by Library "Load" button)
  // Also supports /crafter/#CR-HASH format (hash fragment)
  useEffect(() => {
    const importHash = searchParams.get('import')
    const fragment = window.location.hash.slice(1)
    const hash = importHash || (fragment.startsWith('CR-') ? fragment : null)
    if (!hash) return
    queueMicrotask(() => applyImportedCraftHash(hash))
  }, [searchParams, applyImportedCraftHash])

  function handleRecipeSelect(recipe: CraftingRecipe) {
    setSelectedRecipe(recipe)
    setSlots(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))
    setMaterialTiers([1, 1])
    setAttackSpeed('NORMAL')
    setItemName(craftedItemName(recipe))
  }

  function handleIngredientSelect(slotIdx: number, ing: CraftingIngredient) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: ing } : s))
  }

  function handleIngredientClear(slotIdx: number) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: null } : s))
  }

  function handleLevelChange(min: number, max: number) {
    setCraftMinLevel(min)
    setCraftMaxLevel(max)
    if (selectedRecipe) {
      const matching = recipes.find(r =>
        r.type === selectedRecipe.type &&
        r.level.minimum >= min &&
        r.level.maximum <= max
      )
      if (!matching) {
        setSelectedRecipe(null)
        setMaterialTiers([1, 1])
      } else if (matching.id !== selectedRecipe.id) {
        setSelectedRecipe(matching)
        setMaterialTiers([1, 1])
        setItemName(craftedItemName(matching))
      }
    }
  }

  // Compute per-slot effectiveness for display (mirrors calcEffectiveness in crafting.ts)
  const effectivenessPerSlot = useMemo(() => {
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
    return [eff[0][0], eff[0][1], eff[1][0], eff[1][1], eff[2][0], eff[2][1]]
  }, [slots])

  function buildCraftSourceData() {
    if (!selectedRecipe) return undefined
    return {
      ingredientIds: slots.map(s => s.ingredient?.id ?? 4000),
      recipeId: selectedRecipe.id,
      materialTiers,
      attackSpeedIndex: Math.max(0, ATK_SPD_OPTIONS.indexOf(attackSpeed)),
    }
  }

  // Hash of the full craft — only defined when all 6 ingredient slots are filled
  const currentCRHash = useMemo(() => {
    if (!selectedRecipe) return null
    if (slots.some(s => !s.ingredient)) return null
    return encodeCraftedWBHash({
      ingredientIds: slots.map(s => s.ingredient!.id),
      recipeId: selectedRecipe.id,
      materialTiers,
      attackSpeedIndex: Math.max(0, ATK_SPD_OPTIONS.indexOf(attackSpeed)),
    })
  }, [selectedRecipe, slots, materialTiers, attackSpeed])

  function handleImportCR() {
    const hash = importCRInput.trim()
    if (!hash) return
    setImportCRError(null)
    const srcData = decodeCraftedWBHash(hash)
    if (!srcData) { setImportCRError('Invalid CR hash'); return }
    const recipe = recipes.find(r => r.id === srcData.recipeId)
    if (!recipe) { setImportCRError('Recipe not found in database'); return }
    const newSlots: CraftingSlot[] = srcData.ingredientIds.map(id => ({
      ingredient: id === 4000 ? null : (ingredients.find(i => i.id === id) ?? null),
    }))
    setSelectedRecipe(recipe)
    setSlots(newSlots)
    setMaterialTiers(srcData.materialTiers)
    setAttackSpeed(ATK_SPD_OPTIONS[srcData.attackSpeedIndex] ?? 'NORMAL')
    setCraftMinLevel(recipe.level.minimum)
    setCraftMaxLevel(recipe.level.maximum)
    setImportCRInput('')
    setImportCROpen(false)
  }

  // Star is filled only when current full craft (all 6 ingredients) matches a saved favorite
  const isRecipeFavorited = currentCRHash
    ? savedRecipes.some(r => r.crHash === currentCRHash)
    : false

  function handleFavoriteRecipe() {
    if (!selectedRecipe || !currentCRHash) return
    toggleRecipe({
      recipeId: selectedRecipe.id,
      name: itemName.trim() || selectedRecipe.name,
      skill: selectedRecipe.skill,
      type: selectedRecipe.type,
      crHash: currentCRHash,
    }, userId)
  }

  async function handleCopyCRHash(): Promise<void> {
    const srcData = buildCraftSourceData()
    if (!srcData) return
    const hash = encodeCraftedWBHash(srcData)
    try {
      await navigator.clipboard.writeText(hash)
    } catch {
      const input = document.createElement('input')
      input.value = hash
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
  }

  async function handleCopyCIHash(): Promise<void> {
    if (!selectedRecipe) return
    const result = calculateCraft(selectedRecipe, slots, materialTiers, attackSpeed)
    const name = itemName.trim() || craftedItemName(selectedRecipe, slots.find(s => s.ingredient)?.ingredient?.name)
    const item = craftedResultToItem(result, name)
    const hash = encodeCustomItemHash(item)
    try {
      await navigator.clipboard.writeText(hash)
    } catch {
      const input = document.createElement('input')
      input.value = hash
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

  const isWeaponRecipe = selectedRecipe ? WEAPON_TYPES.has(selectedRecipe.type) : false

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <motion.div
        className="mb-6 flex items-start justify-between gap-4 flex-wrap"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Crafting Simulator</h1>
          <p className="text-sm text-text-muted">
            Select a recipe, material tiers, and up to 6 ingredients to preview the crafted item's stats.
          </p>
        </div>
        {/* Import CR */}
        <div className="flex items-center gap-2 shrink-0">
          {importCROpen ? (
            <>
              <input
                type="text"
                value={importCRInput}
                onChange={e => { setImportCRInput(e.target.value); setImportCRError(null) }}
                onKeyDown={e => { if (e.key === 'Enter') handleImportCR(); if (e.key === 'Escape') { setImportCROpen(false); setImportCRError(null) } }}
                placeholder="Paste CR- hash..."
                autoFocus
                className="w-52 bg-surface border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-muted"
              />
              <button
                onClick={handleImportCR}
                disabled={!importCRInput.trim()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                Import
              </button>
              <button
                onClick={() => { setImportCROpen(false); setImportCRError(null) }}
                className="text-text-muted hover:text-text-primary transition-colors cursor-pointer px-1"
              >
                <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <line x1="3" y1="3" x2="11" y2="11" /><line x1="11" y1="3" x2="3" y2="11" />
                </svg>
              </button>
              {importCRError && <span className="text-red-400 text-xs">{importCRError}</span>}
            </>
          ) : (
            <>
              <button
                onClick={() => setImportCROpen(true)}
                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:border-glow-purple/30 transition-colors cursor-pointer"
              >
                Import CR
              </button>
              <button
                onClick={() => {
                  const next = new URLSearchParams(searchParams)
                  if (isBeta) next.delete('beta')
                  else next.set('beta', '1')
                  setSearchParams(next, { replace: true })
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  isBeta
                    ? 'bg-amber-500/20 border border-amber-500/40 text-amber-400'
                    : 'bg-surface border border-border text-text-secondary hover:text-text-primary hover:border-glow-purple/30'
                }`}
              >
                Beta
              </button>
            </>
          )}
        </div>
      </motion.div>

      <motion.div
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.12, ease: 'easeOut' }}
      >
        {/* Recipe picker */}
        <div className="lg:col-span-4">
          <RecipePicker
            recipes={recipes}
            selected={selectedRecipe}
            onSelect={handleRecipeSelect}
            minLevel={craftMinLevel}
            maxLevel={craftMaxLevel}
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
              <div className="text-center py-4">
                <p className="text-xs text-text-muted mb-2">Select a recipe first.</p>
                <p className="text-xs text-text-dim">
                  Click{' '}
                  <Link to="/atlas" className="text-glow-purple hover:underline">
                    here
                  </Link>
                  {' '}to search for ingredients
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-1.5">
                  {slots.map((slot, i) => (
                    <IngredientSlotCard
                      key={i}
                      slotIdx={i}
                      ingredient={slot.ingredient}
                      recipeSkill={selectedRecipe.skill}
                      effectiveness={effectivenessPerSlot[i]}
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
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-sm font-medium text-text-secondary">Material Tiers</h3>
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={speedMode}
                    onChange={e => setSpeedMode(e.target.checked)}
                    className="w-3 h-3 accent-purple-500 cursor-pointer"
                  />
                  <span className="text-[10px] text-text-muted">Speed</span>
                </label>
              </div>
              <div className="flex flex-col gap-2">
                {selectedRecipe.materials.map((mat, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-[10px] text-text-muted flex-1 truncate" title={mat.item}>
                      ×{speedMode ? Math.ceil(mat.amount / 2) : mat.amount} {mat.item}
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
            durabilityBonus={0}
            itemName={itemName}
            onItemNameChange={setItemName}
            onCopyCRHash={selectedRecipe ? handleCopyCRHash : undefined}
            onCopyCIHash={selectedRecipe ? handleCopyCIHash : undefined}
            onFavoriteRecipe={selectedRecipe ? handleFavoriteRecipe : undefined}
            isRecipeFavorited={isRecipeFavorited}
            canFavorite={!!currentCRHash}
            minLevel={craftMinLevel}
            maxLevel={craftMaxLevel}
            onLevelRangeChange={handleLevelChange}
            levelRangeOptions={levelRangeOptions}
            professionLevel={professionLevel}
            onProfessionLevelChange={setProfessionLevel}
          />
        </div>
      </motion.div>
    </div>
  )
}
