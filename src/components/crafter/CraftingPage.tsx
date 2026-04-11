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
  calculateCraft, craftedItemName, estimateCraftXp,
  detectCraftMaterialType, computeIngBase, computeIngBaseFullTier,
  computeMatMult, estimateCraftsToLevel,
} from '../../calc/crafting'
import type { AttackSpeedCraft, CraftMaterialType } from '../../calc/crafting'
import { encodeCraftedWBHash, decodeCraftedWBHash } from '../../calc/encoding'
import { getStatDisplayName, STAT_ORDER_MAP, STAT_UNIT } from '../../calc/stats'
import type { CraftingRecipe, CraftingIngredient, CraftingSkill, CraftingType } from '../../data/crafting'
import { EQUIPPABLE_TYPES, SKILL_LABELS, TYPE_LABELS, INGRED_STAT_LABELS } from '../../data/crafting'
import type { CraftingSlot } from '../../calc/crafting'
import { startReverseSearch, buildCandidatePool, type ReverseSearchResult } from '../../calc/craftReverse'
import { isWynntilsEncoded, decodeWynntilsForReverseSearch } from '../../calc/wynntilsEncoding'

const CRAFTER_LAST_KEY = 'wynnextras-crafter-last-hash'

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
  recentIds,
  onSelect,
  onClear,
}: {
  slotIdx: number
  ingredient: CraftingIngredient | null
  recipeSkill: CraftingSkill | null
  effectiveness: number
  recentIds: number[]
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
    const base = searchIngredients(query, recipeSkill || undefined)
    if (recentIds.length === 0 || query.trim()) return base
    // Boost recently used ingredients to the top when no search query
    const recentSet = new Set(recentIds)
    const recent = recentIds.map(id => base.find(i => i.id === id)).filter(Boolean) as CraftingIngredient[]
    const rest = base.filter(i => !recentSet.has(i.id))
    return [...recent, ...rest]
  }, [searching, query, searchIngredients, recipeSkill, recentIds])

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
  onCopyCraftLink,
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
  onCopyCraftLink?: () => void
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
  const [copiedLink, setCopiedLink] = useState(false)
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
        {onCopyCraftLink && (
          <button
            onClick={() => { onCopyCraftLink(); setCopiedLink(true); setTimeout(() => setCopiedLink(false), 2000) }}
            title="Copy shareable link to this crafted item"
            className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer shrink-0 border ${
              copiedLink
                ? 'bg-green-500/20 border-green-500/40 text-green-400'
                : 'bg-blue-500/20 border-blue-500/40 text-blue-400 hover:bg-blue-500/30'
            }`}
          >
            {copiedLink ? 'Copied!' : 'Share Link'}
          </button>
        )}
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

// -- Stat option list for the reverse search stat picker --
const REVERSE_STAT_OPTIONS = Object.entries(INGRED_STAT_LABELS)
  .map(([value, label]) => ({ value, label }))
  .sort((a, b) => a.label.localeCompare(b.label))

// -- Reverse map: display name → raw ingredient stat key --
// Built from INGRED_STAT_LABELS + Wynntils in-game display names
const DISPLAY_NAME_TO_STAT_KEY: Record<string, string> = (() => {
  const map: Record<string, string> = {}
  // From INGRED_STAT_LABELS (reversed)
  for (const [key, label] of Object.entries(INGRED_STAT_LABELS)) {
    map[label.toLowerCase()] = key
    // Also without trailing " %"
    if (label.endsWith(' %')) map[label.slice(0, -2).toLowerCase()] = key
  }
  // Wynntils in-game aliases (American spelling, alternate names)
  const aliases: Record<string, string> = {
    'health bonus': 'hpBonus', 'health': 'hpBonus',
    'health regen': 'hprPct', 'raw health regen': 'hprRaw',
    'raw spell damage': 'sdRaw', 'raw main attack damage': 'mdRaw',
    'critical damage bonus': 'critDamPct', 'crit damage': 'critDamPct',
    // American "defense" spelling
    'earth defense': 'eDefPct', 'earth defense %': 'eDefPct',
    'thunder defense': 'tDefPct', 'thunder defense %': 'tDefPct',
    'water defense': 'wDefPct', 'water defense %': 'wDefPct',
    'fire defense': 'fDefPct', 'fire defense %': 'fDefPct',
    'air defense': 'aDefPct', 'air defense %': 'aDefPct',
    'walk speed': 'spd', 'xp bonus': 'xpb', 'loot bonus': 'lb', 'loot quality': 'lq',
    'emerald stealing': 'eSteal', 'soul point regen': 'spRegen',
    'healing bonus': 'healPct', 'weaken enemy': 'weakenEnemy', 'slow enemy': 'slowEnemy',
    'spell 1 cost': 'spRaw1', '1st spell cost': 'spRaw1',
    'spell 2 cost': 'spRaw2', '2nd spell cost': 'spRaw2',
    'spell 3 cost': 'spRaw3', '3rd spell cost': 'spRaw3',
    'spell 4 cost': 'spRaw4', '4th spell cost': 'spRaw4',
    'spell 1 cost %': 'spPct1', '1st spell cost %': 'spPct1',
    'spell 2 cost %': 'spPct2', '2nd spell cost %': 'spPct2',
    'spell 3 cost %': 'spPct3', '3rd spell cost %': 'spPct3',
    'spell 4 cost %': 'spPct4', '4th spell cost %': 'spPct4',
    'neutral damage raw': 'nDamRaw', 'damage': 'damPct',
    'knockback': 'kb', 'thorns': 'thorns', 'reflection': 'ref', 'exploding': 'expd',
    'poison': 'poison', 'jump height': 'jh', 'sprint': 'sprint', 'sprint regen': 'sprintReg',
    'attack speed': 'atkTier', 'raw attack speed': 'atkTier',
    'max mana': 'maxMana', 'raw max mana': 'maxMana',
    'gather speed': 'gSpd', 'gather xp': 'gXp', 'gather xp bonus': 'gXp',
    'rainbow damage': 'rDamPct', 'rainbow damage %': 'rDamPct',
    'rainbow defence': 'rDefPct', 'rainbow defense': 'rDefPct',
    'air damage raw': 'aDamRaw', 'raw air damage': 'aDamRaw',
    'thunder damage raw': 'tDamRaw', 'raw thunder damage': 'tDamRaw',
    'water damage raw': 'wDamRaw', 'raw water damage': 'wDamRaw',
    'fire damage raw': 'fDamRaw', 'raw fire damage': 'fDamRaw',
    'earth spell damage': 'eSdPct', 'earth spell damage %': 'eSdPct',
    'air spell damage': 'aSdPct', 'air spell damage %': 'aSdPct',
    'fire spell damage': 'fSdPct', 'fire spell damage %': 'fSdPct',
    'water spell damage': 'wSdPct', 'water spell damage %': 'wSdPct',
  }
  for (const [name, key] of Object.entries(aliases)) map[name] = key
  return map
})()

/** Parse a Wynntils stat block paste (format: lowValue\nStatName:\nhighValue repeating) */
function parseStatBlock(text: string): { key: string; value: string }[] {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean)
  const results: { key: string; value: string }[] = []

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    // Check if this line is a stat name (ends with ":")
    if (!line.endsWith(':')) continue

    const statName = line.slice(0, -1).trim().toLowerCase()
    const statKey = DISPLAY_NAME_TO_STAT_KEY[statName]
    if (!statKey) continue

    // High value is the line AFTER the stat name
    const highLine = lines[i + 1]
    if (!highLine) continue

    // Parse value: strip %, /5s, etc.
    const val = parseStatValue(highLine)
    if (val === null) continue

    results.push({ key: statKey, value: String(val) })
  }

  return results
}

/** Extract numeric value from Wynntils stat display (e.g. "8/5s" → 8, "11%" → 11, "-3186" → -3186) */
function parseStatValue(raw: string): number | null {
  const s = raw.trim()
  // Handle "/5s" format (e.g. "8/5s" → 8)
  if (s.includes('/')) {
    const num = parseInt(s.split('/')[0])
    return isNaN(num) ? null : num
  }
  // Strip % and parse
  const num = parseInt(s.replace('%', ''))
  return isNaN(num) ? null : num
}

// -- Hardcoded priority ingredients for reverse search (commonly used endgame crafting ingredients) --
const PRIORITY_INGREDIENT_NAMES = new Set([
  'decaying heart', 'elephelk trunk', 'negative rafflesia', 'cursed wings',
  'enhanced behaviour microchip', 'lunar charm', 'mixed jewel deposit',
  'enhanced pathfinding microchip', 'black hole', 'mahogany heartwood',
  'zealous illuminator', 'deep ice core', 'defective circuits',
  "haros' broken badge", 'remnant of the ruined', 'doom stone', 'naval stone',
  'glowing tree sap', 'enhanced potential microchip', 'blueshift beacon',
  "photophobic kelp", "bob's tear", 'calcified ligament', 'borange fluff', 'lost heirloom',
  'ironwood chips', 'obelisk core',
])

// -- All type options for reverse search item type picker --
const ALL_TYPE_OPTIONS: { value: CraftingType; label: string }[] = [
  ...['HELMET', 'CHESTPLATE', 'LEGGINGS', 'BOOTS'] as CraftingType[],
  ...['RING', 'BRACELET', 'NECKLACE'] as CraftingType[],
  ...['SPEAR', 'BOW', 'WAND', 'DAGGER', 'RELIK'] as CraftingType[],
  ...['FOOD', 'POTION', 'SCROLL'] as CraftingType[],
].map(t => ({ value: t, label: TYPE_LABELS[t] }))

function ReverseSearchPanel({
  recipes,
  ingredients,
  onLoadResult,
}: {
  recipes: CraftingRecipe[]
  ingredients: CraftingIngredient[]
  onLoadResult: (result: ReverseSearchResult, recipe: CraftingRecipe) => void
}) {
  const [open, setOpen] = useState(false)

  // Search inputs
  const [revType, setRevType] = useState<CraftingType>('BOOTS')
  const [revLevelMin, setRevLevelMin] = useState(103)
  const [revLevelMax, setRevLevelMax] = useState(105)
  const [revAtkSpd, setRevAtkSpd] = useState<AttackSpeedCraft>('NORMAL')
  const [revStats, setRevStats] = useState<{ key: string; value: string }[]>([])
  const [revReqs, setRevReqs] = useState({ str: '', dex: '', int: '', def: '', agi: '' })
  const [revMatTiers, setRevMatTiers] = useState<[boolean, boolean, boolean]>([true, true, true])
  const [revMinDura, setRevMinDura] = useState('')
  const [revMinDuration, setRevMinDuration] = useState('')
  const [revExpanded, setRevExpanded] = useState(false)
  const [revIngMinLevel, setRevIngMinLevel] = useState('')
  const [revIngTiers, setRevIngTiers] = useState<[boolean, boolean, boolean, boolean]>([true, true, true, true])
  const [statQuery, setStatQuery] = useState('')
  const [statDropdownOpen, setStatDropdownOpen] = useState(false)
  const statInputRef = useRef<HTMLInputElement>(null)

  // Search state
  const [searching, setSearching] = useState(false)
  const [progress, setProgress] = useState({ checked: 0, total: 0 })
  const [results, setResults] = useState<(ReverseSearchResult & { recipe: CraftingRecipe })[]>([])
  const [poolSize, setPoolSize] = useState<number | null>(null)
  const [searchDone, setSearchDone] = useState(false)
  const [searchPhase, setSearchPhase] = useState<'priority' | 'full'>('full')
  const cancelRef = useRef<(() => void) | null>(null)

  // Find matching recipe for current type + level range
  const matchedRecipe = useMemo(() => {
    return recipes.find(r =>
      r.type === revType &&
      r.level.minimum >= revLevelMin &&
      r.level.maximum <= revLevelMax
    ) ?? null
  }, [recipes, revType, revLevelMin, revLevelMax])

  // Available level ranges
  const levelRangeOptions = useMemo(() => {
    const pairs = new Set<string>()
    recipes.forEach(r => pairs.add(`${r.level.minimum}-${r.level.maximum}`))
    return Array.from(pairs).sort((a, b) => parseInt(b) - parseInt(a))
  }, [recipes])

  const isWeaponType = WEAPON_TYPES.has(revType)
  const isConsumableType = new Set(['FOOD', 'POTION', 'SCROLL']).has(revType)

  // Preview pool size when inputs change
  useEffect(() => {
    if (!matchedRecipe || revStats.length === 0) { setPoolSize(null); return }
    const targetKeys = new Set(revStats.map(s => s.key).filter(Boolean))
    if (targetKeys.size === 0) { setPoolSize(null); return }

    const pool = buildCandidatePool(
      ingredients, matchedRecipe.skill as CraftingSkill, targetKeys, revExpanded,
      parseInt(revIngMinLevel) || 0, revIngTiers, 99)
    setPoolSize(pool.length)
  }, [matchedRecipe, revStats, ingredients, revExpanded, revIngMinLevel, revIngTiers])

  // Filtered stat suggestions based on typed query
  const statSuggestions = useMemo(() => {
    const q = statQuery.toLowerCase().trim()
    return REVERSE_STAT_OPTIONS
      .filter(o => !revStats.some(s => s.key === o.value))
      .filter(o => !q || o.label.toLowerCase().includes(q) || o.value.toLowerCase().includes(q))
  }, [statQuery, revStats])

  function addStatByKey(key: string) {
    if (revStats.some(s => s.key === key)) return
    setRevStats(prev => [...prev, { key, value: '' }])
    setStatQuery('')
    setStatDropdownOpen(false)
  }

  function removeStat(idx: number) {
    setRevStats(prev => prev.filter((_, i) => i !== idx))
  }

  function updateStatValue(idx: number, value: string) {
    setRevStats(prev => prev.map((s, i) => i === idx ? { ...s, value } : s))
  }

  function handleSearch() {
    if (!matchedRecipe) return
    if (!revMatTiers.some(Boolean)) return  // at least one mat tier must be enabled
    const targetStats: Record<string, number> = {}
    for (const s of revStats) {
      if (!s.key || s.value === '') continue
      targetStats[s.key] = parseInt(s.value)
      if (isNaN(targetStats[s.key])) return
    }
    if (Object.keys(targetStats).length === 0) return

    const hasAnyReq = Object.values(revReqs).some(v => v !== '' && v !== '0')
    const targetSkillReqs = hasAnyReq ? {
      str: parseInt(revReqs.str) || 0,
      dex: parseInt(revReqs.dex) || 0,
      int: parseInt(revReqs.int) || 0,
      def: parseInt(revReqs.def) || 0,
      agi: parseInt(revReqs.agi) || 0,
    } : undefined

    const minDura = revMinDura ? parseInt(revMinDura) : undefined
    const minDur = revMinDuration ? parseInt(revMinDuration) : undefined

    // Resolve hardcoded priority ingredients
    const priorityIngredients = ingredients.filter(ing =>
      PRIORITY_INGREDIENT_NAMES.has(ing.name.toLowerCase()) ||
      PRIORITY_INGREDIENT_NAMES.has(ing.displayName.toLowerCase()))

    setSearching(true)
    setSearchDone(false)
    setResults([])
    setProgress({ checked: 0, total: 0 })
    setSearchPhase(priorityIngredients.length > 0 ? 'priority' : 'full')

    const collected: (ReverseSearchResult & { recipe: CraftingRecipe })[] = []

    const baseInput = {
      recipe: matchedRecipe,
      attackSpeed: revAtkSpd,
      targetStats,
      targetSkillReqs,
      enabledMatTiers: revMatTiers,
      minDurability: isNaN(minDura as number) ? undefined : minDura,
      minDuration: isNaN(minDur as number) ? undefined : minDur,
      expanded: revExpanded,
      ingMinLevel: parseInt(revIngMinLevel) || 0,
      ingTiers: revIngTiers,
      maxExtraStats: 99,
      priorityIngredients,
    }

    const onProgress = (checked: number, total: number, resultCount: number) => {
      setProgress({ checked, total })
      if (collected.length !== resultCount) setResults([...collected])
    }
    const onResult = (result: ReverseSearchResult) => {
      collected.push({ ...result, recipe: matchedRecipe })
      if (collected.length <= 10 || collected.length % 5 === 0) setResults([...collected])
    }

    // Two-phase search: priority ingredients first, then full pool
    const hasPriority = priorityIngredients.length > 0

    function startFullSearch() {
      setSearchPhase('full')
      const handle2 = startReverseSearch(
        { ...baseInput, priorityOnly: false },
        ingredients, onProgress, onResult,
        () => { setSearching(false); setSearchDone(true); setResults([...collected]) },
      )
      cancelRef.current = handle2.cancel
    }

    if (hasPriority) {
      // Phase 1: priority only (fast)
      const handle1 = startReverseSearch(
        { ...baseInput, priorityOnly: true },
        ingredients, onProgress, onResult,
        () => {
          // Phase 1 done — if not at max results, continue with full pool
          if (collected.length < 200) {
            startFullSearch()
          } else {
            setSearching(false); setSearchDone(true); setResults([...collected])
          }
        },
      )
      cancelRef.current = handle1.cancel
    } else {
      // Single phase
      const handle = startReverseSearch(
        { ...baseInput, priorityOnly: false },
        ingredients, onProgress, onResult,
        () => { setSearching(false); setSearchDone(true); setResults([...collected]) },
      )
      cancelRef.current = handle.cancel
    }
  }

  function handleCancel() {
    cancelRef.current?.()
    setSearching(false)
  }

  // Cleanup on unmount
  useEffect(() => () => { cancelRef.current?.() }, [])

  const progressPct = progress.total > 0 ? (progress.checked / progress.total) * 100 : 0

  return (
    <motion.div
      className="mt-6"
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.2, ease: 'easeOut' }}
    >
      <GlassCard padding="sm">
        {/* Collapsible header */}
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          className="w-full flex items-center justify-between cursor-pointer"
        >
          <h3 className="text-sm font-medium text-text-secondary">Reverse Search</h3>
          <svg
            width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"
            className={`text-text-muted transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="M3 5l4 4 4-4" />
          </svg>
        </button>

        {open && (
          <div className="mt-4 space-y-4">
            <p className="text-[10px] text-text-dim">
              Input the stats you see on a crafted item to find which ingredients could produce it.
            </p>

            {/* Item type + Level range row */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-text-muted block mb-1">Item Type</label>
                <DarkSelect
                  value={revType}
                  onChange={v => setRevType(v as CraftingType)}
                  options={ALL_TYPE_OPTIONS}
                  className="w-full"
                />
              </div>
              <div>
                <label className="text-[10px] text-text-muted block mb-1">Level Range</label>
                <DarkSelect
                  value={`${revLevelMin}-${revLevelMax}`}
                  onChange={v => {
                    const [min, max] = v.split('-').map(Number)
                    setRevLevelMin(min)
                    setRevLevelMax(max)
                  }}
                  options={levelRangeOptions.map(r => ({ value: r, label: r }))}
                  className="w-full"
                />
              </div>
            </div>

            {/* Attack speed (weapons only) */}
            {isWeaponType && (
              <div>
                <label className="text-[10px] text-text-muted block mb-1">Attack Speed</label>
                <div className="flex gap-1.5">
                  {ATK_SPD_OPTIONS.map(spd => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setRevAtkSpd(spd)}
                      className={`flex-1 py-1 rounded-md text-[10px] font-medium transition-all cursor-pointer border ${
                        revAtkSpd === spd
                          ? 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple'
                          : 'border-white/10 text-text-muted hover:bg-white/5'
                      }`}
                    >
                      {spd}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Skill requirements (optional) */}
            <div>
              <label className="text-[10px] text-text-muted block mb-1">Skill Requirements (optional)</label>
              <div className="flex gap-1.5">
                {(['str', 'dex', 'int', 'def', 'agi'] as const).map(key => (
                  <div key={key} className="flex flex-col items-center w-10">
                    <span className="text-[9px] text-text-dim uppercase mb-0.5">{key}</span>
                    <input
                      type="number"
                      value={revReqs[key]}
                      onChange={e => setRevReqs(prev => ({ ...prev, [key]: e.target.value }))}
                      placeholder="0"
                      className="w-full bg-surface border border-border rounded px-1 py-0.5 text-[10px] text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-dim text-center [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Material Tiers */}
            <div>
              <label className="text-[10px] text-text-muted block mb-1">Material Tiers to try</label>
              <div className="flex gap-1.5">
                {([1, 2, 3] as const).map((tier, i) => (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => setRevMatTiers(prev => {
                      const next: [boolean, boolean, boolean] = [...prev]
                      next[i] = !next[i]
                      return next
                    })}
                    className={`w-9 h-7 rounded text-[10px] font-bold transition-all cursor-pointer border ${
                      revMatTiers[i]
                        ? 'border-current opacity-100'
                        : 'border-white/10 text-text-muted opacity-40 hover:opacity-60'
                    }`}
                    style={revMatTiers[i] ? { color: MAT_TIER_COLORS[i], borderColor: MAT_TIER_COLORS[i] } : {}}
                  >
                    T{tier}
                  </button>
                ))}
              </div>
            </div>

            {/* Durability or Duration (depends on item type) */}
            <div className="w-40">
              <label className="text-[10px] text-text-muted block mb-1">
                Min {isConsumableType ? 'Duration' : 'Durability'}
              </label>
              <input
                type="number"
                value={isConsumableType ? revMinDuration : revMinDura}
                onChange={e => isConsumableType ? setRevMinDuration(e.target.value) : setRevMinDura(e.target.value)}
                placeholder="any"
                className="w-full bg-surface border border-border rounded px-2 py-0.5 text-xs text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-dim [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
              />
            </div>

            {/* Expanded search toggle */}
            <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={revExpanded}
                  onChange={e => setRevExpanded(e.target.checked)}
                  className="w-3 h-3 accent-purple-500 cursor-pointer"
                />
                <span className="text-[10px] text-text-muted">
                  Expanded search
                </span>
                <span className="text-[9px] text-text-dim">
                  — includes ingredients with extra stats (slower, needed for effectiveness-based crafts)
                </span>
              </label>

            {/* Pool filters */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] text-text-muted block mb-1">Min Ing. Level</label>
                <input
                  type="number"
                  value={revIngMinLevel}
                  onChange={e => setRevIngMinLevel(e.target.value)}
                  placeholder="0"
                  className="w-full bg-surface border border-border rounded px-2 py-0.5 text-xs text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-dim [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                />
              </div>
              <div>
                <label className="text-[10px] text-text-muted block mb-1">Ing. Tiers</label>
                <div className="flex gap-1">
                  {([0, 1, 2, 3] as const).map(tier => (
                    <button
                      key={tier}
                      type="button"
                      onClick={() => setRevIngTiers(prev => {
                        const next: [boolean, boolean, boolean, boolean] = [...prev]
                        next[tier] = !next[tier]
                        return next
                      })}
                      className={`w-7 h-6 rounded text-[10px] font-bold transition-all cursor-pointer border ${
                        revIngTiers[tier]
                          ? 'border-current opacity-100'
                          : 'border-white/10 text-text-muted opacity-40 hover:opacity-60'
                      }`}
                      style={revIngTiers[tier] ? { color: TIER_COLORS[tier], borderColor: TIER_COLORS[tier] } : {}}
                    >
                      {TIER_LABELS[tier]}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Pool info */}
            {poolSize !== null && (
              <div className={`text-[10px] ${poolSize > 25 ? 'text-amber-400' : 'text-text-dim'}`}>
                Pool: {poolSize} ingredients
                {poolSize > 25 && ' — increase min level, reduce max extra stats, or disable tiers to speed up'}
              </div>
            )}

            {/* Recipe warning */}
            {!matchedRecipe && revStats.length > 0 && (
              <div className="text-[10px] text-amber-400">
                No recipe found for {TYPE_LABELS[revType]} at level {revLevelMin}-{revLevelMax}
              </div>
            )}

            {/* Target stats — placed last so dropdown doesn't go behind other sections */}
            <div>
              <label className="text-[10px] text-text-muted block mb-1">Target Stats</label>
              <div className="space-y-1.5">
                {revStats.map((stat, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <span className="text-[10px] text-text-secondary flex-1 truncate">
                      {INGRED_STAT_LABELS[stat.key] || stat.key}
                    </span>
                    <input
                      type="number"
                      value={stat.value}
                      onChange={e => updateStatValue(i, e.target.value)}
                      placeholder="value"
                      className="w-20 bg-surface border border-border rounded px-2 py-0.5 text-xs text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-dim text-right [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeStat(i)}
                      className="text-text-dim hover:text-red-400 transition-colors cursor-pointer px-0.5"
                    >
                      <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                        <line x1="2" y1="2" x2="8" y2="8" /><line x1="8" y1="2" x2="2" y2="8" />
                      </svg>
                    </button>
                  </div>
                ))}
              </div>
              {/* Add stat — typeahead input */}
              <div className="relative mt-1.5">
                <input
                  ref={statInputRef}
                  type="text"
                  value={statQuery}
                  onChange={e => { setStatQuery(e.target.value); setStatDropdownOpen(true) }}
                  onFocus={() => setStatDropdownOpen(true)}
                  onBlur={() => setTimeout(() => setStatDropdownOpen(false), 150)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && statSuggestions.length > 0) {
                      addStatByKey(statSuggestions[0].value)
                    }
                    if (e.key === 'Escape') setStatDropdownOpen(false)
                  }}
                  onPaste={e => {
                    const text = e.clipboardData.getData('text')
                    if (isWynntilsEncoded(text)) {
                      e.preventDefault()
                      const decoded = decodeWynntilsForReverseSearch(text)
                      if (decoded && decoded.stats.length > 0) {
                        setRevStats(decoded.stats.map(s => ({ key: s.key, value: String(s.value) })))
                        if (decoded.craftType) setRevType(decoded.craftType as CraftingType)
                        const r = decoded.skillReqs
                        setRevReqs({
                          str: r.str ? String(r.str) : '',
                          dex: r.dex ? String(r.dex) : '',
                          int: r.int ? String(r.int) : '',
                          def: r.def ? String(r.def) : '',
                          agi: r.agi ? String(r.agi) : '',
                        })
                        setStatQuery('')
                      }
                      return
                    }
                    if (text.includes('\n')) {
                      e.preventDefault()
                      const parsed = parseStatBlock(text)
                      if (parsed.length > 0) {
                        setRevStats(prev => {
                          const existing = new Set(prev.map(s => s.key))
                          const merged = [...prev]
                          for (const s of parsed) {
                            if (!existing.has(s.key)) {
                              merged.push(s)
                              existing.add(s.key)
                            }
                          }
                          return merged
                        })
                        setStatQuery('')
                      }
                    }
                  }}
                  placeholder="Type to add stat, or paste Wynntils stats..."
                  className="w-full bg-surface border border-border rounded-lg px-2.5 py-1 text-xs text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-dim"
                />
                {statDropdownOpen && statSuggestions.length > 0 && (() => {
                  const rect = statInputRef.current?.getBoundingClientRect()
                  if (!rect) return null
                  let container = document.getElementById('overlay-root')
                  if (!container) {
                    container = document.createElement('div')
                    container.id = 'overlay-root'
                    Object.assign(container.style, { position: 'fixed', top: '0', left: '0', width: '0', height: '0', zIndex: '999999', pointerEvents: 'none' })
                    document.body.appendChild(container)
                  }
                  return createPortal(
                    <div
                      className="fixed max-h-40 overflow-y-auto border border-border rounded-lg shadow-lg backdrop-blur-xl bg-bg-deep/80"
                      style={{ pointerEvents: 'auto', left: rect.left, top: rect.bottom + 4, width: rect.width }}
                    >
                      {statSuggestions.map(opt => (
                        <button
                          key={opt.value}
                          type="button"
                          onMouseDown={e => { e.preventDefault(); addStatByKey(opt.value) }}
                          className="w-full text-left px-2.5 py-1 text-xs text-text-secondary hover:bg-white/[0.06] hover:text-text-primary cursor-pointer transition-colors"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>,
                    container,
                  )
                })()}
              </div>
            </div>

            {/* Search / Cancel buttons */}
            <div className="flex items-center gap-2">
              {!searching ? (
                <button
                  type="button"
                  onClick={handleSearch}
                  disabled={!matchedRecipe || revStats.length === 0 || revStats.some(s => s.value === '') || !revMatTiers.some(Boolean)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 disabled:opacity-30 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  Search
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleCancel}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/20 border border-red-500/30 text-red-400 hover:bg-red-500/30 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              )}
              {searching && (
                <span className="text-[10px] text-text-muted">
                  {searchPhase === 'priority' && <span className="text-glow-purple font-medium mr-1">Priority</span>}
                  {searchPhase === 'full' && <span className="text-text-dim font-medium mr-1">Full pool</span>}
                  {progress.checked.toLocaleString()} / {progress.total.toLocaleString()}
                  {' '}({progressPct.toFixed(1)}%)
                </span>
              )}
            </div>

            {/* Progress bar */}
            {searching && (
              <div className="w-full bg-surface rounded-full h-1.5 overflow-hidden">
                <div
                  className="h-full bg-glow-purple/60 transition-all duration-300 rounded-full"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            )}

            {/* Results */}
            {(results.length > 0 || searchDone) && (
              <div>
                <div className="text-[10px] text-text-muted mb-2">
                  {results.length} match{results.length !== 1 ? 'es' : ''} found
                  {searchDone && results.length >= 200 && ' (limit reached)'}
                </div>
                <div className="space-y-2 max-h-[400px] overflow-y-auto pr-1">
                  {results.map((result, i) => (
                    <div
                      key={i}
                      className="p-2 rounded-lg bg-surface/50 border border-white/[0.06] hover:border-glow-purple/20 transition-colors"
                    >
                      {/* 3x2 ingredient grid */}
                      <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 mb-1.5">
                        {result.ingredients.map((ing, s) => (
                          <div key={s} className="flex items-center justify-between text-[10px]">
                            <span style={{ color: ing ? TIER_COLORS[ing.tier] : '#555' }}>
                              {ing ? ing.displayName : 'Empty'}
                            </span>
                            <span className="text-text-dim ml-1">{result.effectiveness[s]}%</span>
                          </div>
                        ))}
                      </div>
                      {/* Computed stats summary */}
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[9px] text-text-muted border-t border-white/[0.04] pt-1">
                        {Object.entries(result.stats).map(([key, range]) => (
                          <span key={key}>
                            {INGRED_STAT_LABELS[key] || key}: {range.min === range.max
                              ? (range.max > 0 ? `+${range.max}` : `${range.max}`)
                              : `${range.min > 0 ? '+' : ''}${range.min} to ${range.max > 0 ? '+' : ''}${range.max}`}
                          </span>
                        ))}
                      </div>
                      {/* Material tiers + durability or duration */}
                      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[9px] text-text-dim mt-0.5">
                        <span>Mat: T{result.materialTiers[0]}/T{result.materialTiers[1]}</span>
                        {result.duration.max > 0 ? (
                          <span>Duration: {result.duration.min === result.duration.max
                            ? result.duration.max
                            : `${result.duration.min}-${result.duration.max}`}s</span>
                        ) : (
                          <span>Dura: {result.durability.min === result.durability.max
                            ? result.durability.max
                            : `${result.durability.min}-${result.durability.max}`}</span>
                        )}
                      </div>
                      {/* Skill reqs if non-zero */}
                      {Object.values(result.skillReqs).some(v => v !== 0) && (
                        <div className="text-[9px] text-text-dim mt-0.5">
                          Reqs: {(['str', 'dex', 'int', 'def', 'agi'] as const)
                            .filter(k => result.skillReqs[k] !== 0)
                            .map(k => `${k} ${result.skillReqs[k]}`)
                            .join(', ')}
                        </div>
                      )}
                      {/* Load button */}
                      <button
                        type="button"
                        onClick={() => onLoadResult(result, result.recipe)}
                        className="mt-1.5 px-2 py-0.5 rounded text-[10px] font-medium bg-glow-purple/15 border border-glow-purple/25 text-glow-purple hover:bg-glow-purple/25 transition-colors cursor-pointer"
                      >
                        Load in Crafter
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </GlassCard>
    </motion.div>
  )
}

export function CraftingPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const isBeta = false // Fruma is now production — beta toggle removed
  const { isLoading } = useLoadData('production')
  const recipes = useDataStore(s => s.recipes)
  const ingredients = useDataStore(s => s.ingredients)
  const toggleRecipe    = useFavoritesStore(s => s.toggleRecipe)
  const savedRecipes    = useFavoritesStore(s => s.recipes)
  const userId          = useProfileStore(s => s.userId)

  const [selectedRecipe, setSelectedRecipe] = useState<CraftingRecipe | null>(null)
  const [slots, setSlots] = useState<CraftingSlot[]>(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))
  const [craftMinLevel, setCraftMinLevel] = useState(isBeta ? 117 : 103)
  const [craftMaxLevel, setCraftMaxLevel] = useState(isBeta ? 119 : 105)

  // Reset level range and re-match recipe when data source changes
  useEffect(() => {
    const newMin = isBeta ? 117 : 103
    const newMax = isBeta ? 119 : 105
    setCraftMinLevel(newMin)
    setCraftMaxLevel(newMax)
    // Re-match selected recipe to equivalent in new data source
    setSelectedRecipe(prev => {
      if (!prev || recipes.length === 0) return null
      const match = recipes.find(r =>
        r.type === prev.type &&
        r.level.minimum >= newMin &&
        r.level.maximum <= newMax
      )
      if (match) setItemName(craftedItemName(match))
      return match ?? null
    })
  }, [isBeta, recipes])
  const [materialTiers, setMaterialTiers] = useState<[number, number]>([3, 3])
  const [speedMode, setSpeedMode] = useState(false)
  const [attackSpeed, setAttackSpeed] = useState<AttackSpeedCraft>('NORMAL')

  const [itemName, setItemName] = useState('Crafted Item')

  const [professionLevel, setProfessionLevel] = useState(1)

  const [recentIngredientIds, setRecentIngredientIds] = useState<number[]>([])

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
  // Also supports /crafter/#CR-HASH or /crafter/#BAREHASH format (hash fragment).
  // Falls back to a localStorage-persisted "last viewed" craft when neither
  // source has a hash, so navigating away and back restores what you had.
  // The initial import only runs once per mount — after that, URL sync takes
  // over and effect re-firing (e.g. savedRecipes changing) must not clobber state.
  const initialImportDoneRef = useRef(false)
  useEffect(() => {
    const importHash = searchParams.get('import')
    if (importHash) {
      queueMicrotask(() => applyImportedCraftHash(importHash))
      return
    }
    if (initialImportDoneRef.current) return
    const fragment = window.location.hash.slice(1)
    const fromFragment = fragment.startsWith('CR-') ? fragment : fragment.length >= 17 ? fragment : null
    const fromStorage = fromFragment ? null : (typeof window !== 'undefined' ? localStorage.getItem(CRAFTER_LAST_KEY) : null)
    const hash = fromFragment ?? fromStorage
    if (!hash) {
      initialImportDoneRef.current = true
      return
    }
    if (recipes.length === 0 || ingredients.length === 0) return // wait for data
    initialImportDoneRef.current = true
    queueMicrotask(() => applyImportedCraftHash(hash))
  }, [searchParams, applyImportedCraftHash, recipes.length, ingredients.length])

  function handleRecipeSelect(recipe: CraftingRecipe) {
    setSelectedRecipe(recipe)
    setSlots(Array(SLOT_COUNT).fill(null).map(() => ({ ingredient: null })))
    setMaterialTiers([1, 1])
    setAttackSpeed('NORMAL')
    setItemName(craftedItemName(recipe))
  }

  function handleIngredientSelect(slotIdx: number, ing: CraftingIngredient) {
    setSlots(prev => prev.map((s, i) => i === slotIdx ? { ingredient: ing } : s))
    setRecentIngredientIds(prev => [ing.id, ...prev.filter(id => id !== ing.id)].slice(0, 20))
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

  // Shareable hash — updates as soon as a recipe is picked. Empty slots use the
  // 4000 sentinel (matches decoder), so the URL reflects partial state as the
  // user builds. Distinct from currentCRHash, which only exists for complete crafts.
  const shareableCRHash = useMemo(() => {
    if (!selectedRecipe) return null
    return encodeCraftedWBHash({
      ingredientIds: slots.map(s => s.ingredient?.id ?? 4000),
      recipeId: selectedRecipe.id,
      materialTiers,
      attackSpeedIndex: Math.max(0, ATK_SPD_OPTIONS.indexOf(attackSpeed)),
    })
  }, [selectedRecipe, slots, materialTiers, attackSpeed])

  // Keep URL hash in sync with the current craft, so copy-link / browser back
  // always reflect what's on screen. Also persists to localStorage so navigating
  // away and back to /crafter restores the last-viewed craft.
  // Uses replaceState so we don't spam history.
  useEffect(() => {
    const current = window.location.hash.slice(1)
    const next = shareableCRHash ?? ''
    if (current !== next) {
      const base = window.location.pathname + window.location.search
      window.history.replaceState(null, '', next ? `${base}#${next}` : base)
    }
    try {
      if (next) localStorage.setItem(CRAFTER_LAST_KEY, next)
      else localStorage.removeItem(CRAFTER_LAST_KEY)
    } catch { /* storage unavailable — non-fatal */ }
  }, [shareableCRHash])

  function handleImportCR() {
    const raw = importCRInput.trim()
    if (!raw) return
    setImportCRError(null)
    // Extract hash from WynnBuilder crafter URLs (e.g. wynnbuilder.github.io/crafter/#HASH or wynnbuilder-beta.github.io/crafter/#HASH)
    const urlMatch = raw.match(/crafter\/#([A-Za-z0-9+\-_]+)/)
    const hash = urlMatch ? urlMatch[1] : raw
    const srcData = decodeCraftedWBHash(hash)
    if (!srcData) { setImportCRError('Invalid CR hash'); return }
    let recipe = recipes.find(r => r.id === srcData.recipeId)
    if (!recipe) {
      setImportCRError('Recipe not found in database')
      return
    }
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

  async function handleCopyCraftLink(): Promise<void> {
    const srcData = buildCraftSourceData()
    if (!srcData) return
    const hash = encodeCraftedWBHash(srcData)
    const base = `${window.location.origin}/crafter/#${hash}`
    try {
      await navigator.clipboard.writeText(base)
    } catch {
      const input = document.createElement('input')
      input.value = base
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
    <div className="max-w-7xl mx-auto px-4 py-8 pb-[50vh]">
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
                placeholder="Paste CR- hash or WynnBuilder URL..."
                autoFocus
                className="w-72 bg-surface border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary outline-none focus:border-glow-purple/50 placeholder-text-muted"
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
                      recentIds={recentIngredientIds}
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
            onCopyCraftLink={selectedRecipe ? handleCopyCraftLink : undefined}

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

      {/* Reverse Search */}
      <ReverseSearchPanel
        recipes={recipes}
        ingredients={ingredients}
        onLoadResult={(result, recipe) => {
          setSelectedRecipe(recipe)
          setCraftMinLevel(recipe.level.minimum)
          setCraftMaxLevel(recipe.level.maximum)
          setSlots(result.ingredients.map(ing => ({ ingredient: ing })))
          setMaterialTiers(result.materialTiers)
          setAttackSpeed('NORMAL')
          setItemName(craftedItemName(recipe))
        }}
      />
    </div>
  )
}
