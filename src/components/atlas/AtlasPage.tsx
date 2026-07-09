import { useState, useMemo, useRef, useEffect, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { motion } from 'framer-motion'
import { useDataStore } from '../../store/dataStore'
import { useLoadData } from '../../data/useLoadData'
import { RARITY_COLORS } from '../../theme/colors'
import { ItemTooltip } from '../builder/ItemTooltip'
import { DarkSelect } from '../ui/DarkSelect'
import { ItemIcon } from '../ui/ItemIcon'
import type { Item, ItemType, Rarity, ClassType } from '../../data/items'
import type { CraftingIngredient, CraftingSkill } from '../../data/crafting'
import { INGRED_STAT_LABELS, SKILL_LABELS } from '../../data/crafting'

type ViewMode = 'equipment' | 'ingredient'

const TIER_COLORS = ['#AAAAAA', '#55FF55', '#FFAA00', '#FF55FF']
const TIER_LABELS = ['0', '1', '2', '3']
const TIER_NAMES = ['Common', 'Refined', 'Pristine', 'Flawless']

const ALL_TIERS: { value: string; label: string }[] = [
  { value: '0', label: 'T0 — Common' },
  { value: '1', label: 'T1 — Refined' },
  { value: '2', label: 'T2 — Pristine' },
  { value: '3', label: 'T3 — Flawless' },
]

const ALL_SKILLS = [
  { value: 'WEAPONSMITHING', label: 'Weaponsmithing' },
  { value: 'WOODWORKING', label: 'Woodworking' },
  { value: 'ARMOURING', label: 'Armouring' },
  { value: 'TAILORING', label: 'Tailoring' },
  { value: 'JEWELING', label: 'Jeweling' },
  { value: 'COOKING', label: 'Cooking' },
  { value: 'ALCHEMISM', label: 'Alchemism' },
  { value: 'SCRIBING', label: 'Scribing' },
]

const POS_MOD_LABELS: Record<string, string> = {
  left: 'Left Neighbor',
  right: 'Right Neighbor',
  above: 'Above',
  under: 'Below',
  touching: 'Adjacent',
  notTouching: 'Non-Adjacent',
}

function fmtVal(v: number) { return v > 0 ? `+${v}` : `${v}` }

function IngredientTooltip({ ingredient }: { ingredient: CraftingIngredient }) {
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

  return (
    <div
      className="w-64 rounded-lg p-3 text-xs font-mono leading-relaxed"
      style={{ background: 'rgba(16, 0, 32, 0.95)', border: `1px solid ${color}44`, boxShadow: `0 0 20px ${color}22` }}
    >
      <div className="font-bold mb-0.5" style={{ color }}>
        [{TIER_LABELS[ingredient.tier]}] {ingredient.displayName}
      </div>
      <div className="text-text-muted mb-2">{TIER_NAMES[ingredient.tier]} · Lv. {ingredient.level}</div>
      <div className="text-text-muted mb-2 text-[10px]">{ingredient.skills.join(', ')}</div>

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

const ALL_TYPES: { value: ItemType | ''; label: string }[] = [
  { value: '', label: 'All Types' },
  { value: 'helmet', label: 'Helmet' },
  { value: 'chestplate', label: 'Chestplate' },
  { value: 'leggings', label: 'Leggings' },
  { value: 'boots', label: 'Boots' },
  { value: 'spear', label: 'Spear' },
  { value: 'bow', label: 'Bow' },
  { value: 'wand', label: 'Wand' },
  { value: 'dagger', label: 'Dagger' },
  { value: 'relik', label: 'Relik' },
  { value: 'ring', label: 'Ring' },
  { value: 'bracelet', label: 'Bracelet' },
  { value: 'necklace', label: 'Necklace' },
]

const ALL_RARITIES: { value: Rarity | ''; label: string }[] = [
  { value: '', label: 'All Rarities' },
  { value: 'mythic', label: 'Mythic' },
  { value: 'fabled', label: 'Fabled' },
  { value: 'legendary', label: 'Legendary' },
  { value: 'rare', label: 'Rare' },
  { value: 'unique', label: 'Unique' },
  { value: 'set', label: 'Set' },
  { value: 'normal', label: 'Normal' },
]

const RARITY_ORDER: Record<string, number> = {
  mythic: 0, fabled: 1, legendary: 2, rare: 3, unique: 4, set: 5, normal: 6, crafted: 7,
}

const ALL_CLASSES: { value: ClassType | ''; label: string }[] = [
  { value: '', label: 'All Classes' },
  { value: 'warrior', label: 'Warrior' },
  { value: 'archer', label: 'Archer' },
  { value: 'mage', label: 'Mage' },
  { value: 'assassin', label: 'Assassin' },
  { value: 'shaman', label: 'Shaman' },
]

const POWDER_SLOT_OPTIONS = [
  { value: '1', label: '1+' },
  { value: '2', label: '2+' },
  { value: '3', label: '3+' },
  { value: '4', label: '4+' },
  { value: '5', label: '5+' },
  { value: '6', label: '6' },
]

type SortKey = 'level' | 'rarity' | 'name' | 'type' | 'health' | 'powderSlots' | 'stat'

const PAGE_SIZE = 60

// Curated identification list with friendly labels for the stat filter
const STAT_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: '', label: 'Any stat...' },
  { value: 'spellDamage', label: 'Spell Damage %' },
  { value: 'rawSpellDamage', label: 'Spell Damage Raw' },
  { value: 'mainAttackDamage', label: 'Main Attack Dmg %' },
  { value: 'rawMainAttackDamage', label: 'Main Attack Raw' },
  { value: 'healthRegen', label: 'Health Regen %' },
  { value: 'rawHealthRegen', label: 'Health Regen Raw' },
  { value: 'manaRegen', label: 'Mana Regen' },
  { value: 'manaSteal', label: 'Mana Steal' },
  { value: 'lifeSteal', label: 'Life Steal' },
  { value: 'rawLifeSteal', label: 'Life Steal Raw' },
  { value: 'rawHealth', label: 'Bonus HP' },
  { value: 'walkSpeed', label: 'Walk Speed' },
  { value: 'rawStrength', label: 'Strength' },
  { value: 'rawDexterity', label: 'Dexterity' },
  { value: 'rawIntelligence', label: 'Intelligence' },
  { value: 'rawDefence', label: 'Defense' },
  { value: 'rawAgility', label: 'Agility' },
  { value: 'earthDamage', label: 'Earth Damage %' },
  { value: 'thunderDamage', label: 'Thunder Damage %' },
  { value: 'waterDamage', label: 'Water Damage %' },
  { value: 'fireDamage', label: 'Fire Damage %' },
  { value: 'airDamage', label: 'Air Damage %' },
  { value: 'earthDefence', label: 'Earth Defense' },
  { value: 'thunderDefence', label: 'Thunder Defense' },
  { value: 'waterDefence', label: 'Water Defense' },
  { value: 'fireDefence', label: 'Fire Defense' },
  { value: 'airDefence', label: 'Air Defense' },
  { value: 'xpBonus', label: 'XP Bonus' },
  { value: 'lootBonus', label: 'Loot Bonus' },
  { value: 'thorns', label: 'Thorns' },
  { value: 'reflection', label: 'Reflection' },
  { value: 'poison', label: 'Poison' },
  { value: 'exploding', label: 'Exploding' },
  { value: 'stealing', label: 'Stealing' },
  { value: 'sprint', label: 'Sprint' },
  { value: 'knockback', label: 'Knockback' },
  { value: 'jumpHeight', label: 'Jump Height' },
  { value: 'healingBonus', label: 'Healing Efficiency' },
  { value: 'criticalDamageBonus', label: 'Critical Damage' },
  { value: 'weakenEnemy', label: 'Weaken Enemy' },
  { value: 'slowEnemy', label: 'Slow Enemy' },
  { value: 'lootQuality', label: 'Loot Quality' },
  { value: 'sprintRegen', label: 'Sprint Regen' },
  { value: 'spellCostPct1', label: '1st Spell Cost %' },
  { value: 'spellCostRaw1', label: '1st Spell Cost Raw' },
  { value: 'spellCostPct2', label: '2nd Spell Cost %' },
  { value: 'spellCostRaw2', label: '2nd Spell Cost Raw' },
  { value: 'spellCostPct3', label: '3rd Spell Cost %' },
  { value: 'spellCostRaw3', label: '3rd Spell Cost Raw' },
  { value: 'spellCostPct4', label: '4th Spell Cost %' },
  { value: 'spellCostRaw4', label: '4th Spell Cost Raw' },
]

function getStatValue(item: Item, statName: string): number {
  if (!statName) return 0
  const id = item.identifications.find(i => i.name === statName)
  return id ? Math.max(id.min, id.max) : 0
}


export function AtlasPage() {
  const { isLoading } = useLoadData()
  const items = useDataStore(s => s.items)
  const ingredients = useDataStore(s => s.ingredients)

  const [viewMode, setViewMode] = useState<ViewMode>('equipment')
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<ItemType | ''>('')
  const [rarityFilter, setRarityFilter] = useState<Rarity | ''>('')
  const [classFilter, setClassFilter] = useState<ClassType | ''>('')
  const [minLevel, setMinLevel] = useState('')
  const [maxLevel, setMaxLevel] = useState('')
  const [equipStatFilters, setEquipStatFilters] = useState<{ key: string; min: string }[]>([])
  const [powderSlotsMin, setPowderSlotsMin] = useState('')
  const [tierFilter, setTierFilter] = useState('')
  const [skillFilter, setSkillFilter] = useState('')
  const [sortKey, setSortKey] = useState<SortKey>('level')
  const [sortAsc, setSortAsc] = useState(false)
  const [page, setPage] = useState(0)
  const [hoveredItem, setHoveredItem] = useState<Item | null>(null)
  const [hoveredIngredient, setHoveredIngredient] = useState<CraftingIngredient | null>(null)
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 })
  const [statQuery, setStatQuery] = useState('')
  const [statFocused, setStatFocused] = useState(false)
  const statInputRef = useRef<HTMLInputElement>(null)
  const statDropdownRef = useRef<HTMLDivElement>(null)

  // Ingredient identification filter (multi-select with min values)
  const [ingStatFilters, setIngStatFilters] = useState<{ key: string; min: string }[]>([])
  const [ingStatQuery, setIngStatQuery] = useState('')
  const [ingStatFocused, setIngStatFocused] = useState(false)
  const ingStatInputRef = useRef<HTMLInputElement>(null)
  const ingStatDropdownRef = useRef<HTMLDivElement>(null)
  const [ingStatDropdownPos, setIngStatDropdownPos] = useState<{ top: number; left: number } | null>(null)
  const [statDropdownPos, setStatDropdownPos] = useState<{ top: number; left: number } | null>(null)

  const INGRED_STAT_OPTIONS = useMemo(() =>
    Object.entries(INGRED_STAT_LABELS).map(([value, label]) => ({ value, label })),
    []
  )

  const equipStatKeys = useMemo(() => new Set(equipStatFilters.map(f => f.key)), [equipStatFilters])

  const statSuggestions = useMemo(() => {
    const available = STAT_FILTER_OPTIONS.filter(s => s.value !== '' && !equipStatKeys.has(s.value))
    if (!statQuery) return available
    const q = statQuery.toLowerCase()
    return available.filter(s => s.label.toLowerCase().includes(q))
  }, [statQuery, equipStatKeys])

  const ingStatKeySet = useMemo(() => new Set(ingStatFilters.map(f => f.key)), [ingStatFilters])

  const ingStatSuggestions = useMemo(() => {
    const available = INGRED_STAT_OPTIONS.filter(s => !ingStatKeySet.has(s.value))
    if (!ingStatQuery) return available
    const q = ingStatQuery.toLowerCase()
    return available.filter(s => s.label.toLowerCase().includes(q))
  }, [ingStatQuery, ingStatKeySet, INGRED_STAT_OPTIONS])

  const handleStatAdd = useCallback((value: string) => {
    setEquipStatFilters(prev => prev.some(f => f.key === value) ? prev : [...prev, { key: value, min: '' }])
    setStatQuery('')
    setStatFocused(false)
    setPage(0)
  }, [])

  const handleStatRemove = useCallback((value: string) => {
    setEquipStatFilters(prev => prev.filter(f => f.key !== value))
    setPage(0)
  }, [])

  const handleStatMinChange = useCallback((key: string, min: string) => {
    setEquipStatFilters(prev => prev.map(f => f.key === key ? { ...f, min } : f))
    setPage(0)
  }, [])

  const handleIngStatAdd = useCallback((value: string) => {
    setIngStatFilters(prev => prev.some(f => f.key === value) ? prev : [...prev, { key: value, min: '' }])
    setIngStatQuery('')
    setIngStatFocused(false)
    setPage(0)
  }, [])

  const handleIngStatRemove = useCallback((value: string) => {
    setIngStatFilters(prev => prev.filter(f => f.key !== value))
    setPage(0)
  }, [])

  const handleIngStatMinChange = useCallback((key: string, min: string) => {
    setIngStatFilters(prev => prev.map(f => f.key === key ? { ...f, min } : f))
    setPage(0)
  }, [])

  // Position dropdown portals relative to their inputs
  const updateStatDropdownPos = useCallback(() => {
    if (statInputRef.current) {
      const rect = statInputRef.current.getBoundingClientRect()
      setStatDropdownPos({ top: rect.bottom + 4, left: rect.left })
    }
  }, [])

  const updateIngStatDropdownPos = useCallback(() => {
    if (ingStatInputRef.current) {
      const rect = ingStatInputRef.current.getBoundingClientRect()
      setIngStatDropdownPos({ top: rect.bottom + 4, left: rect.left })
    }
  }, [])

  // Close dropdowns on outside click
  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      const target = e.target as Node
      if (
        statInputRef.current && !statInputRef.current.contains(target) &&
        statDropdownRef.current && !statDropdownRef.current.contains(target)
      ) {
        setStatFocused(false)
      }
      if (
        ingStatInputRef.current && !ingStatInputRef.current.contains(target) &&
        ingStatDropdownRef.current && !ingStatDropdownRef.current.contains(target)
      ) {
        setIngStatFocused(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim()
    const minLv = minLevel ? parseInt(minLevel) : 0
    const maxLv = maxLevel ? parseInt(maxLevel) : 999
    const minSlots = powderSlotsMin ? parseInt(powderSlotsMin) : 0

    return items
      .filter(item => {
        if (item.rarity === 'crafted') return false
        if (typeFilter && item.type !== typeFilter) return false
        if (rarityFilter && item.rarity !== rarityFilter) return false
        if (classFilter && item.classReq && item.classReq !== classFilter) return false
        if (classFilter && !item.classReq && ['spear','bow','wand','dagger','relik'].includes(item.type)) return false
        if (item.level < minLv || item.level > maxLv) return false
        if (q && !item.name.toLowerCase().includes(q)) return false
        if (minSlots > 0 && item.powderSlots < minSlots) return false
        for (const sf of equipStatFilters) {
          const val = getStatValue(item, sf.key)
          if (sf.min) {
            const threshold = parseInt(sf.min)
            if (!isNaN(threshold) && val <= threshold) return false
          } else if (val === 0) return false
        }
        return true
      })
      .sort((a, b) => {
        let cmp = 0
        switch (sortKey) {
          case 'level': cmp = a.level - b.level; break
          case 'rarity': cmp = (RARITY_ORDER[a.rarity] ?? 9) - (RARITY_ORDER[b.rarity] ?? 9); break
          case 'name': cmp = a.name.localeCompare(b.name); break
          case 'type': cmp = a.type.localeCompare(b.type); break
          case 'health': cmp = (a.health ?? 0) - (b.health ?? 0); break
          case 'powderSlots': cmp = a.powderSlots - b.powderSlots; break
          case 'stat':
            if (equipStatFilters.length > 0) {
              const lastKey = equipStatFilters[equipStatFilters.length - 1].key
              cmp = getStatValue(a, lastKey) - getStatValue(b, lastKey)
            }
            break
        }
        return sortAsc ? cmp : -cmp
      })
  }, [items, query, typeFilter, rarityFilter, classFilter, minLevel, maxLevel, equipStatFilters, powderSlotsMin, sortKey, sortAsc])

  const filteredIngredients = useMemo(() => {
    const q = query.toLowerCase().trim()
    const minLv = minLevel ? parseInt(minLevel) : 0
    const maxLv = maxLevel ? parseInt(maxLevel) : 999
    const tierVal = tierFilter !== '' ? parseInt(tierFilter) : -1

    return ingredients
      .filter(ing => {
        if (ing.level < minLv || ing.level > maxLv) return false
        if (q && !ing.name.toLowerCase().includes(q) && !ing.displayName.toLowerCase().includes(q)) return false
        if (tierVal >= 0 && ing.tier !== tierVal) return false
        if (skillFilter && !ing.skills.includes(skillFilter as CraftingSkill)) return false
        if (ingStatFilters.length > 0 && !ingStatFilters.every(sf => {
          const stat = ing.ids[sf.key]
          if (!stat) return false
          if (sf.min) {
            const threshold = parseInt(sf.min)
            if (!isNaN(threshold) && stat.maximum <= threshold) return false
          }
          return true
        })) return false
        return true
      })
      .sort((a, b) => {
        let cmp = 0
        switch (sortKey) {
          case 'level': cmp = a.level - b.level; break
          case 'name': cmp = a.name.localeCompare(b.name); break
          case 'rarity': cmp = a.tier - b.tier; break
          case 'stat':
            if (ingStatFilters.length > 0) {
              const lastKey = ingStatFilters[ingStatFilters.length - 1].key
              const aVal = a.ids[lastKey]?.maximum ?? 0
              const bVal = b.ids[lastKey]?.maximum ?? 0
              cmp = aVal - bVal
            }
            break
          default: cmp = a.level - b.level; break
        }
        return sortAsc ? cmp : -cmp
      })
  }, [ingredients, query, minLevel, maxLevel, tierFilter, skillFilter, ingStatFilters, sortKey, sortAsc])

  const activeList = viewMode === 'equipment' ? filtered : filteredIngredients
  const totalPages = Math.ceil(activeList.length / PAGE_SIZE)
  const pagedItems = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const pagedIngredients = filteredIngredients.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)

  function handleSort(key: SortKey) {
    if (sortKey === key) setSortAsc(a => !a)
    else { setSortKey(key); setSortAsc(false) }
    setPage(0)
  }

  function resetFilters() {
    setQuery(''); setTypeFilter(''); setRarityFilter(''); setClassFilter('')
    setMinLevel(''); setMaxLevel(''); setEquipStatFilters([])
    setPowderSlotsMin(''); setTierFilter(''); setSkillFilter('')
    setIngStatFilters([]); setIngStatQuery(''); setStatQuery(''); setPage(0)
  }

  function renderSortArrow(k: SortKey) {
    if (sortKey !== k) {
      return (
        <svg className="inline-block ml-1 opacity-30" width="8" height="12" viewBox="0 0 8 12" fill="none">
          <path d="M4 1L7 4.5H1L4 1Z" fill="currentColor"/>
          <path d="M4 11L1 7.5H7L4 11Z" fill="currentColor"/>
        </svg>
      )
    }
    return (
      <svg className="inline-block ml-1 text-glow-purple" width="8" height="12" viewBox="0 0 8 12" fill="none">
        {sortAsc ? (
          <path d="M4 1L7 5H1L4 1Z" fill="currentColor"/>
        ) : (
          <path d="M4 11L1 7H7L4 11Z" fill="currentColor"/>
        )}
      </svg>
    )
  }


  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-glow-purple border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-text-muted text-sm">Loading item database...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      <motion.div
        className="mb-6 flex items-end justify-between gap-4"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Item Database</h1>
          <p className="text-sm text-text-muted">{activeList.length.toLocaleString()} {viewMode === 'equipment' ? 'items' : 'ingredients'}</p>
        </div>
        <div className="flex gap-1 bg-surface border border-border rounded-full p-1">
          {([['equipment', 'Equipment'], ['ingredient', 'Ingredients']] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => { setViewMode(key); setPage(0) }}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                viewMode === key ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-muted hover:text-text-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </motion.div>

      {/* Filters */}
      <motion.div
        className="glass-light rounded-xl p-4 mb-6 border border-white/[0.06]"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
      >
        <div className="flex flex-wrap gap-3 items-end">
          <div className="flex-1 min-w-[180px]">
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Search</label>
            <input
              type="text"
              value={query}
              onChange={e => { setQuery(e.target.value); setPage(0) }}
              placeholder="Item name..."
              className="w-full bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
            />
          </div>

          {viewMode === 'equipment' && (
            <>
              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Type</label>
                <DarkSelect
                  value={typeFilter}
                  onChange={v => { setTypeFilter(v as ItemType | ''); setPage(0) }}
                  options={ALL_TYPES.filter(t => t.value !== '')}
                  placeholder="All Types"
                />
              </div>

              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Rarity</label>
                <DarkSelect
                  value={rarityFilter}
                  onChange={v => { setRarityFilter(v as Rarity | ''); setPage(0) }}
                  options={ALL_RARITIES.filter(r => r.value !== '')}
                  placeholder="All Rarities"
                />
              </div>

              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Class</label>
                <DarkSelect
                  value={classFilter}
                  onChange={v => { setClassFilter(v as ClassType | ''); setPage(0) }}
                  options={ALL_CLASSES.filter(c => c.value !== '')}
                  placeholder="All Classes"
                />
              </div>
            </>
          )}

          {viewMode === 'ingredient' && (
            <>
              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Tier</label>
                <DarkSelect
                  value={tierFilter}
                  onChange={v => { setTierFilter(v); setPage(0) }}
                  options={ALL_TIERS}
                  placeholder="All Tiers"
                />
              </div>

              <div>
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Skill</label>
                <DarkSelect
                  value={skillFilter}
                  onChange={v => { setSkillFilter(v); setPage(0) }}
                  options={ALL_SKILLS}
                  placeholder="All Skills"
                />
              </div>

              <div className="relative">
                <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Identifications</label>
                <input
                  ref={ingStatInputRef}
                  type="text"
                  value={ingStatQuery}
                  onChange={e => {
                    setIngStatQuery(e.target.value)
                    setIngStatFocused(true)
                    updateIngStatDropdownPos()
                  }}
                  onFocus={() => { setIngStatFocused(true); updateIngStatDropdownPos() }}
                  placeholder={ingStatFilters.length ? 'Add more...' : 'Search stats...'}
                  className="w-44 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
                />
              </div>
            </>
          )}

          <div>
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Level</label>
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={minLevel}
                onChange={e => { setMinLevel(e.target.value); setPage(0) }}
                placeholder="0"
                min={0} max={106}
                className="w-14 bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 text-center"
              />
              <span className="text-text-muted text-xs">–</span>
              <input
                type="number"
                value={maxLevel}
                onChange={e => { setMaxLevel(e.target.value); setPage(0) }}
                placeholder="106"
                min={0} max={106}
                className="w-14 bg-surface border border-border rounded-lg px-2 py-1.5 text-sm text-text-primary outline-none focus:border-glow-purple/50 text-center"
              />
            </div>
          </div>

          <button
            onClick={resetFilters}
            className="px-3 py-1.5 rounded-lg text-xs text-text-muted border border-border hover:text-text-primary hover:border-white/25 transition-colors cursor-pointer"
          >
            Reset
          </button>
        </div>

        {/* Selected ingredient ID chips with min inputs */}
        {viewMode === 'ingredient' && ingStatFilters.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-white/[0.06]">
            <span className="text-[10px] text-text-dim uppercase tracking-wider self-center mr-1">Has:</span>
            {ingStatFilters.map(sf => (
              <span
                key={sf.key}
                className="inline-flex items-center gap-1.5 text-[11px] pl-2 pr-1 py-0.5 rounded-md bg-glow-purple/15 text-glow-purple border border-glow-purple/20"
              >
                {INGRED_STAT_LABELS[sf.key] || sf.key}
                <span className="text-text-muted">&gt;</span>
                <input
                  type="number"
                  value={sf.min}
                  onChange={e => handleIngStatMinChange(sf.key, e.target.value)}
                  placeholder="any"
                  className="w-12 bg-transparent border-b border-glow-purple/30 text-glow-purple text-[11px] text-center outline-none focus:border-glow-purple"
                />
                <button
                  type="button"
                  onClick={() => handleIngStatRemove(sf.key)}
                  className="hover:text-white cursor-pointer ml-0.5"
                >
                  <svg width="10" height="10" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="5" x2="13" y2="13"/><line x1="13" y1="5" x2="5" y2="13"/></svg>
                </button>
              </span>
            ))}
          </div>
        )}

        {/* Second row: stat filter + powder slots (equipment only) */}
        {viewMode === 'equipment' && <div className="flex flex-wrap gap-3 items-end mt-3 pt-3 border-t border-white/[0.06]">
          <div className="relative">
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Identifications</label>
            <input
              ref={statInputRef}
              type="text"
              value={statQuery}
              onChange={e => {
                setStatQuery(e.target.value)
                setStatFocused(true)
                updateStatDropdownPos()
              }}
              onFocus={() => { setStatFocused(true); updateStatDropdownPos() }}
              placeholder={equipStatFilters.length ? 'Add more...' : 'Search stats...'}
              className="w-44 bg-surface border border-border rounded-lg px-3 py-1.5 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
            />
          </div>

          <div>
            <label className="block text-[10px] text-text-muted mb-1 uppercase tracking-wider">Min Powder Slots</label>
            <DarkSelect
              value={powderSlotsMin}
              onChange={v => { setPowderSlotsMin(v); setPage(0) }}
              options={POWDER_SLOT_OPTIONS}
              placeholder="Any"
            />
          </div>

          <button
            onClick={() => handleSort('powderSlots')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              sortKey === 'powderSlots'
                ? 'bg-glow-purple/20 text-glow-purple border-glow-purple/30'
                : 'text-text-muted border-border hover:text-text-primary hover:border-white/25'
            }`}
          >
            <span className="inline-flex items-center gap-1">Sort by Slots{sortKey === 'powderSlots' && renderSortArrow('powderSlots')}</span>
          </button>

          <button
            onClick={() => handleSort('health')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              sortKey === 'health'
                ? 'bg-glow-purple/20 text-glow-purple border-glow-purple/30'
                : 'text-text-muted border-border hover:text-text-primary hover:border-white/25'
            }`}
          >
            <span className="inline-flex items-center gap-1">Sort by HP{sortKey === 'health' && renderSortArrow('health')}</span>
          </button>
        </div>}

        {/* Selected equipment stat chips with min inputs */}
        {viewMode === 'equipment' && equipStatFilters.length > 0 && (
          <div className="flex flex-wrap gap-2 mt-3 pt-3 border-t border-white/[0.06]">
            <span className="text-[10px] text-text-dim uppercase tracking-wider self-center mr-1">Has:</span>
            {equipStatFilters.map(sf => (
              <span
                key={sf.key}
                className="inline-flex items-center gap-1.5 text-[11px] pl-2 pr-1 py-0.5 rounded-md bg-glow-purple/15 text-glow-purple border border-glow-purple/20"
              >
                {STAT_FILTER_OPTIONS.find(s => s.value === sf.key)?.label || sf.key}
                <span className="text-text-muted">&gt;</span>
                <input
                  type="number"
                  value={sf.min}
                  onChange={e => handleStatMinChange(sf.key, e.target.value)}
                  placeholder="any"
                  className="w-12 bg-transparent border-b border-glow-purple/30 text-glow-purple text-[11px] text-center outline-none focus:border-glow-purple"
                />
                <button
                  type="button"
                  onClick={() => handleStatRemove(sf.key)}
                  className="hover:text-white cursor-pointer ml-0.5"
                >
                  <svg width="10" height="10" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><line x1="5" y1="5" x2="13" y2="13"/><line x1="13" y1="5" x2="5" y2="13"/></svg>
                </button>
              </span>
            ))}
          </div>
        )}
      </motion.div>

      {/* Table */}
      <motion.div
        className="glass-light rounded-xl border border-white/[0.06] overflow-hidden relative"
        initial={{ opacity: 0, y: 0 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2, ease: 'easeOut' }}
        style={{ zIndex: 0 }}
      >
        <div className="overflow-x-auto">
          {viewMode === 'equipment' ? (
          <table className="w-full text-sm table-fixed">
            <colgroup>
              <col style={{ width: '40%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '20%' }} />
              <col className="hidden md:table-column" style={{ width: '15%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                <th
                  className="px-4 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('name')}
                >
                  <span className="inline-flex items-center gap-1">Name {renderSortArrow('name')}</span>
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('type')}
                >
                  <span className="inline-flex items-center gap-1">Type {renderSortArrow('type')}</span>
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('level')}
                >
                  <span className="inline-flex items-center gap-1">Lv. {renderSortArrow('level')}</span>
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('rarity')}
                >
                  <span className="inline-flex items-center gap-1">Rarity {renderSortArrow('rarity')}</span>
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider hidden md:table-cell cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('powderSlots')}
                >
                  <span className="inline-flex items-center gap-1">Slots {renderSortArrow('powderSlots')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {pagedItems.map((item) => (
                <tr
                  key={`${item.id}-${item.name}`}
                  className="border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors relative cursor-default"
                  onMouseEnter={(e) => {
                    setHoveredItem(item)
                    setTooltipPos({ x: e.clientX + 16, y: e.clientY - 10 })
                  }}
                  onMouseMove={(e) => setTooltipPos({ x: e.clientX + 16, y: e.clientY - 10 })}
                  onMouseLeave={() => setHoveredItem(null)}
                >
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <ItemIcon item={item} className="w-4 h-4 rounded-sm shrink-0" alt="" />
                      <span className="font-medium truncate" style={{ color: RARITY_COLORS[item.rarity] || '#FFFFFF' }}>
                        {item.name}
                      </span>
                      {item.classReq && (
                        <span className="text-[10px] text-text-muted capitalize shrink-0">{item.classReq}</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-secondary capitalize">{item.type}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-primary">{item.level}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className="text-[11px] px-1.5 py-0.5 rounded capitalize"
                      style={{
                        color: RARITY_COLORS[item.rarity] || '#FFFFFF',
                        background: RARITY_COLORS[item.rarity]
                          ? `${RARITY_COLORS[item.rarity]}18`
                          : 'transparent',
                      }}
                    >
                      {item.rarity}
                    </span>
                  </td>
                  <td className="px-3 py-2 hidden md:table-cell">
                    <span className="text-xs text-text-muted">
                      {item.powderSlots > 0 ? `[${item.powderSlots}]` : '—'}
                    </span>
                  </td>
                </tr>
              ))}
              {pagedItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-muted text-sm">
                    No items match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          ) : (
          <table className="w-full text-sm table-fixed">
            <colgroup>
              <col style={{ width: '30%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '18%' }} />
              <col className="hidden lg:table-column" style={{ width: '34%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                <th
                  className="px-4 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('name')}
                >
                  <span className="inline-flex items-center gap-1">Name {renderSortArrow('name')}</span>
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('level')}
                >
                  <span className="inline-flex items-center gap-1">Lv. {renderSortArrow('level')}</span>
                </th>
                <th
                  className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider cursor-pointer hover:text-text-primary select-none"
                  onClick={() => handleSort('rarity')}
                >
                  <span className="inline-flex items-center gap-1">Tier {renderSortArrow('rarity')}</span>
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider">
                  Skills
                </th>
                <th className="px-3 py-2.5 text-left text-[11px] text-text-muted uppercase tracking-wider hidden lg:table-cell">
                  Identifications
                </th>
              </tr>
            </thead>
            <tbody>
              {pagedIngredients.map((ing) => (
                <tr
                  key={ing.id}
                  className="border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors cursor-default"
                  onMouseEnter={(e) => {
                    setHoveredIngredient(ing)
                    setTooltipPos({ x: e.clientX + 16, y: e.clientY - 10 })
                  }}
                  onMouseMove={(e) => setTooltipPos({ x: e.clientX + 16, y: e.clientY - 10 })}
                  onMouseLeave={() => setHoveredIngredient(null)}
                >
                  <td className="px-4 py-2">
                    <span className="font-medium truncate block" style={{ color: TIER_COLORS[ing.tier] }}>
                      {ing.displayName || ing.name}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-primary">{ing.level}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className="text-[11px] px-1.5 py-0.5 rounded font-medium"
                      style={{ color: TIER_COLORS[ing.tier], background: `${TIER_COLORS[ing.tier]}18` }}
                    >
                      T{TIER_LABELS[ing.tier]}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span className="text-xs text-text-muted">{ing.skills.map(s => SKILL_LABELS[s] || s).join(', ')}</span>
                  </td>
                  <td className="px-3 py-2 hidden lg:table-cell">
                    <div className="flex flex-wrap gap-1">
                      {Object.entries(ing.ids)
                        .filter(([, v]) => v.maximum !== 0)
                        .slice(0, 3)
                        .map(([k, v]) => {
                          const label = INGRED_STAT_LABELS[k] || k.replace(/([A-Z])/g, ' $1').trim()
                          const pos = v.maximum > 0
                          const val = v.minimum === v.maximum
                            ? fmtVal(v.maximum)
                            : `${fmtVal(v.minimum)}/${fmtVal(v.maximum)}`
                          return (
                            <span
                              key={k}
                              className="text-[10px] px-1.5 py-0.5 rounded-md whitespace-nowrap"
                              style={{
                                color: pos ? '#55FF55' : '#FF5555',
                                background: pos ? 'rgba(85,255,85,0.08)' : 'rgba(255,85,85,0.08)',
                              }}
                            >
                              {val} {label}
                            </span>
                          )
                        })}
                    </div>
                  </td>
                </tr>
              ))}
              {pagedIngredients.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-text-muted text-sm">
                    No ingredients match your filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          )}
        </div>
      </motion.div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-4">
          <span className="text-xs text-text-dim tabular-nums">
            {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, activeList.length)} of {activeList.length}
          </span>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setPage(0)}
              disabled={page === 0}
              className="w-7 h-7 flex items-center justify-center rounded-md bg-white/[0.04] text-text-muted hover:bg-white/[0.08] hover:text-text-primary disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M7 2L3 6l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M11 2L7 6l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            <button
              onClick={() => setPage(p => p - 1)}
              disabled={page === 0}
              className="w-7 h-7 flex items-center justify-center rounded-md bg-white/[0.04] text-text-muted hover:bg-white/[0.08] hover:text-text-primary disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M8 2L4 6l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            {Array.from({ length: Math.min(7, totalPages) }, (_, i) => {
              const p = Math.max(0, Math.min(totalPages - 7, page - 3)) + i
              return (
                <button
                  key={p}
                  onClick={() => setPage(p)}
                  className={`w-7 h-7 flex items-center justify-center rounded-md text-xs font-medium tabular-nums transition-all cursor-pointer ${
                    p === page
                      ? 'bg-glow-purple/20 text-glow-purple shadow-[0_0_8px_rgba(199, 125, 255,0.2)]'
                      : 'bg-white/[0.04] text-text-muted hover:bg-white/[0.08] hover:text-text-primary'
                  }`}
                >
                  {p + 1}
                </button>
              )
            })}
            <button
              onClick={() => setPage(p => p + 1)}
              disabled={page >= totalPages - 1}
              className="w-7 h-7 flex items-center justify-center rounded-md bg-white/[0.04] text-text-muted hover:bg-white/[0.08] hover:text-text-primary disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M4 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
            <button
              onClick={() => setPage(totalPages - 1)}
              disabled={page >= totalPages - 1}
              className="w-7 h-7 flex items-center justify-center rounded-md bg-white/[0.04] text-text-muted hover:bg-white/[0.08] hover:text-text-primary disabled:opacity-25 disabled:cursor-not-allowed cursor-pointer transition-all"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" fill="none"><path d="M1 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M5 2l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </button>
          </div>
        </div>
      )}

      {/* Hover tooltip — portalled to body to escape stacking contexts */}
      {hoveredItem && createPortal(
        <div
          style={{
            position: 'fixed',
            left: tooltipPos.x,
            top: tooltipPos.y,
            zIndex: 'var(--z-tooltip)',
            pointerEvents: 'none',
            maxWidth: 320,
          }}
        >
          <ItemTooltip item={hoveredItem} />
        </div>,
        document.body
      )}
      {hoveredIngredient && createPortal(
        <div
          style={{
            position: 'fixed',
            left: tooltipPos.x,
            top: tooltipPos.y,
            zIndex: 'var(--z-tooltip)',
            pointerEvents: 'none',
            maxWidth: 320,
          }}
        >
          <IngredientTooltip ingredient={hoveredIngredient} />
        </div>,
        document.body
      )}

      {/* Portalled autocomplete dropdowns — escape glass backdrop-filter stacking context */}
      {statFocused && statSuggestions.length > 0 && statDropdownPos && createPortal(
        <div
          ref={statDropdownRef}
          style={{ position: 'fixed', top: statDropdownPos.top, left: statDropdownPos.left, zIndex: 'var(--z-dropdown)', width: 224 }}
          className="max-h-52 overflow-y-auto bg-bg-deep border border-border rounded-lg shadow-xl"
        >
          {statSuggestions.map(s => (
            <button
              key={s.value}
              type="button"
              onMouseDown={() => handleStatAdd(s.value)}
              className="w-full text-left px-3 py-1.5 text-xs hover:bg-white/[0.06] cursor-pointer transition-colors text-text-secondary"
            >
              {s.label}
            </button>
          ))}
        </div>,
        document.body
      )}
      {ingStatFocused && ingStatSuggestions.length > 0 && ingStatDropdownPos && createPortal(
        <div
          ref={ingStatDropdownRef}
          style={{ position: 'fixed', top: ingStatDropdownPos.top, left: ingStatDropdownPos.left, zIndex: 'var(--z-dropdown)', width: 224 }}
          className="max-h-52 overflow-y-auto bg-bg-deep border border-border rounded-lg shadow-xl"
        >
          {ingStatSuggestions.map(s => (
            <button
              key={s.value}
              type="button"
              onMouseDown={() => handleIngStatAdd(s.value)}
              className={`w-full text-left px-3 py-1.5 text-xs hover:bg-white/[0.06] cursor-pointer transition-colors text-text-secondary`}
            >
              {s.label}
            </button>
          ))}
        </div>,
        document.body
      )}
    </div>
  )
}
