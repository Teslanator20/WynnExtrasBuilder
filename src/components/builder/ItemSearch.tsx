import { useState, useEffect, useRef, useMemo, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { ItemTooltip } from './ItemTooltip'
import type { ItemCompareData } from './ItemTooltip'
import type { EquipmentSlot } from '../../store/buildStore'
import { useBuildStore, slotToItemType, classToWeaponType } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import type { Item, ItemType, ClassType, SkillPoints } from '../../data/items'
import { RARITY_COLORS, hexToRgb } from '../../theme/colors'
import { decodeCraftedId, reconstructCraftedItem } from '../../calc/crafting'
import { decodeCraftedWBHash } from '../../calc/encoding'
import { isWynntilsEncoded, decodeWynntilsToItem } from '../../calc/wynntilsEncoding'
import { mergeEquipmentStats, applyRadianceBoost, getTomeSkillBonuses, getTomeIdentifications } from '../../calc/stats'
import { calculateMeleeDamage, calculateSpellDamage, calculateSpellCost, CLASS_SPELLS, getCraftedIngredientPowderPids } from '../../calc/damage'
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '../../calc/atreeEffects'
import { getPowderSpecialDataForSource, getPowderSpecialPowerIndex } from '../../data/powders'
import type { AbilityNode, AbilityNodeEffect } from '../../data/atree'
import { ItemIcon } from '../ui/ItemIcon'

interface ItemSearchProps {
  slot: EquipmentSlot
  onClose: () => void
  currentItem?: Item | null
}

const SKILL_LABELS: Record<string, string> = {
  strength: 'Str',
  dexterity: 'Dex',
  intelligence: 'Int',
  defense: 'Def',
  agility: 'Agi',
}

const WEAPON_TO_CLASS: Record<string, ClassType> = {
  spear: 'warrior',
  bow: 'archer',
  wand: 'mage',
  dagger: 'assassin',
  relik: 'shaman',
}

export function ItemSearch({ slot, onClose, currentItem }: ItemSearchProps) {
  const source = useDataSource()
  const [query, setQuery] = useState('')
  const [hoveredItem, setHoveredItem] = useState<Item | null>(null)
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    return () => { if (hideTimerRef.current) clearTimeout(hideTimerRef.current) }
  }, [])
  function showTooltip(item: Item) {
    if (hideTimerRef.current) { clearTimeout(hideTimerRef.current); hideTimerRef.current = null }
    setHoveredItem(item)
  }
  function scheduleHide() {
    hideTimerRef.current = setTimeout(() => setHoveredItem(null), 80)
  }
  function cancelHide() {
    if (hideTimerRef.current) { clearTimeout(hideTimerRef.current); hideTimerRef.current = null }
  }
  const setEquipment = useBuildStore((s) => s.setEquipment)
  const setClass = useBuildStore((s) => s.setClass)
  const classType = useBuildStore((s) => s.classType)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const allEquipment = useBuildStore((s) => s.equipment)
  const savedCraftedItems = useBuildStore((s) => s.savedCraftedItems)
  const saveCraftedItem = useBuildStore((s) => s.saveCraftedItem)
  const setCraftedSource = useBuildStore((s) => s.setCraftedSource)
  const favoritedCraftedItemNames = useBuildStore((s) => s.favoritedCraftedItemNames)
  const toggleFavoriteCraftedItem = useBuildStore((s) => s.toggleFavoriteCraftedItem)
  const searchItems = useDataStore((s) => s.searchItems)
  const getItemsByType = useDataStore((s) => s.getItemsByType)

  // Effective SP = manual + bonuses from all currently equipped items
  const effectiveSP = useMemo<SkillPoints>(() => {
    const bonuses = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
    for (const equippedItem of Object.values(allEquipment)) {
      if (!equippedItem) continue
      for (const [skill, val] of Object.entries(equippedItem.skillBonuses)) {
        if (val) bonuses[skill as keyof SkillPoints] += val
      }
    }
    return {
      strength: skillPoints.strength + bonuses.strength,
      dexterity: skillPoints.dexterity + bonuses.dexterity,
      intelligence: skillPoints.intelligence + bonuses.intelligence,
      defense: skillPoints.defense + bonuses.defense,
      agility: skillPoints.agility + bonuses.agility,
    }
  }, [skillPoints, allEquipment])

  const canEquip = useCallback((item: Item): boolean => {
    return Object.entries(item.skillReqs).every(
      ([skill, req]) => !req || req < 0 || effectiveSP[skill as keyof SkillPoints] >= req
    )
  }, [effectiveSP])

  // For weapon slot, show all weapon types (selecting a different class weapon auto-swaps class)
  const ALL_WEAPON_TYPES: ItemType[] = ['spear', 'bow', 'wand', 'dagger', 'relik']
  const validTypes = useMemo(() => {
    if (slot === 'weapon') return ALL_WEAPON_TYPES
    const t = slotToItemType(slot)
    return Array.isArray(t) ? t : [t]
  }, [slot])

  // Saved crafted items matching this slot's types — favorites first
  const matchedCraftedItems = useMemo(() => {
    const q = query.toLowerCase().trim()
    const matched = savedCraftedItems.filter(item =>
      validTypes.includes(item.type) && (!q || item.name.toLowerCase().includes(q))
    )
    return matched.sort((a, b) => {
      const aFav = favoritedCraftedItemNames.includes(a.name)
      const bFav = favoritedCraftedItemNames.includes(b.name)
      if (aFav !== bFav) return aFav ? -1 : 1
      return 0
    })
  }, [savedCraftedItems, favoritedCraftedItemNames, validTypes, query])

  const results = useMemo(() => {
    let pool: Item[]
    if (query.trim() === '') {
      const allItems: Item[] = []
      for (const t of validTypes) allItems.push(...getItemsByType(t))
      pool = allItems.sort((a, b) => b.level - a.level).slice(0, 50)
    } else {
      const allResults: Item[] = []
      for (const t of validTypes) allResults.push(...searchItems(query, t))
      const seen = new Set<string>()
      pool = allResults
        .filter((item) => { if (seen.has(item.name)) return false; seen.add(item.name); return true })
        .sort((a, b) => {
          const aStarts = a.name.toLowerCase().startsWith(query.toLowerCase())
          const bStarts = b.name.toLowerCase().startsWith(query.toLowerCase())
          if (aStarts !== bStarts) return aStarts ? -1 : 1
          return b.level - a.level
        })
        .slice(0, 100)
    }
    // Equippable items first, then current-class weapons first, unequippable at bottom
    const currentWeaponType = slot === 'weapon' ? classToWeaponType(classType) : null
    return pool.sort((a, b) => {
      const aOk = canEquip(a)
      const bOk = canEquip(b)
      if (aOk !== bOk) return aOk ? -1 : 1
      if (currentWeaponType) {
        const aCur = a.type === currentWeaponType
        const bCur = b.type === currentWeaponType
        if (aCur !== bCur) return aCur ? -1 : 1
      }
      return 0
    })
  }, [query, validTypes, searchItems, getItemsByType, canEquip, slot, classType])

  // Build-level comparison for hovered item: compute EHP/damage deltas vs currently equipped item
  const hoveredBuildCompare = useMemo((): ItemCompareData | null => {
    if (!hoveredItem) return null

    const s = useBuildStore.getState()
    const ds = useDataStore.getState()

    const spellDefs = CLASS_SPELLS[classType] || []

    // Atree nodes (shared between both builds)
    const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
    const nodes = (ds.atreeData[classKey] || []) as AbilityNode[]
    const nodeById = new Map(nodes.map(n => [n.id, n]))
    const activeNodes = s.activeAbilityNodes.map(id => nodeById.get(id)).filter(Boolean) as AbilityNode[]

    // Aspect nodes (shared)
    const classAspects = ds.aspectsByClass?.get(classType.toLowerCase()) || []
    const aspectByName = new Map(classAspects.map((a: { name: string }) => [a.name, a]))
    const aspectNodes: AbilityNode[] = []
    s.aspects.forEach((name, slotIdx) => {
      if (!name) return
      const aspect = aspectByName.get(name) as { tiers: { description: string; abilities: { base_abil: number; properties: Record<string, unknown>; effects: unknown[] }[] }[] } | undefined
      if (!aspect) return
      const tierIdx = s.aspectTiers[slotIdx] > 0 ? Math.min(aspect.tiers.length - 1, s.aspectTiers[slotIdx] - 1) : 0
      const tier = aspect.tiers[tierIdx]
      if (!tier) return
      tier.abilities.forEach((ab, abilIdx) => {
        aspectNodes.push({
          id: -(1000 + slotIdx * 100 + abilIdx),
          display_name: name,
          desc: tier.description,
          parents: [], dependencies: [], blockers: [],
          cost: 0,
          display: { row: 0, col: 0, icon: '' },
          properties: ab.properties,
          effects: ab.effects as AbilityNodeEffect[],
          base_abil: ab.base_abil,
        })
      })
    })
    const allNodes = [...activeNodes, ...aspectNodes]

    // Tome data (shared)
    const tomeIds = getTomeIdentifications(s.tomes, ds.tomes)
    const rawStatBonuses = computeNonToggleRawStatIdBonuses(allNodes)
    const tomeSPBonuses = getTomeSkillBonuses(s.tomes, ds.tomes)
    const totalTomeSP: SkillPoints = {
      strength:     s.guildTomeSkillPoints.strength     + tomeSPBonuses.strength,
      dexterity:    s.guildTomeSkillPoints.dexterity    + tomeSPBonuses.dexterity,
      intelligence: s.guildTomeSkillPoints.intelligence + tomeSPBonuses.intelligence,
      defense:      s.guildTomeSkillPoints.defense      + tomeSPBonuses.defense,
      agility:      s.guildTomeSkillPoints.agility      + tomeSPBonuses.agility,
    }

    // Compute atree effects using current equipment's base stats
    const baseForAtree = mergeEquipmentStats(s.equipment, s.powders, s.level, undefined, undefined, undefined, undefined, undefined, undefined, undefined, source)
    const preScaleForAtree: Record<string, number> = { ...baseForAtree.identifications }
    for (const [k, v] of Object.entries(tomeIds)) preScaleForAtree[k] = (preScaleForAtree[k] ?? 0) + v
    for (const [k, v] of Object.entries(rawStatBonuses)) preScaleForAtree[k] = (preScaleForAtree[k] ?? 0) + v
    applyRadianceBoost(preScaleForAtree, s.radianceEnabled, s.divineHonorEnabled)

    const { spells: atreeSpells, meleeSpell, extraIdentifications, damMult: atreeDamMult, defMult: atreeDefMult, healMult: atreeHealMult } =
      applyAtreeEffects(classType, allNodes, preScaleForAtree, s.atreeToggles, s.atreeSliders)

    const damMult = { ...atreeDamMult }
    // WB key names: Strength (additive), Potion (MAX for Fortitude/VengefulSpirit), Vulnerability (MAX)
    if (s.emboldCryEnabled)  damMult['Strength'] = (damMult['Strength'] ?? 0) + 8
    if (s.vengefulSpiritEnabled || s.fortitudeEnabled) {
      damMult['Potion'] = Math.max(damMult['Potion'] ?? 0, s.vengefulSpiritEnabled ? 20 : 0, s.fortitudeEnabled ? 40 : 0)
    }
    if (s.eldritchCallEnabled) damMult['Vulnerability'] = Math.max(damMult['Vulnerability'] ?? 0, 15)
    // Weapon powder special toggles
    const WEAPON_ELEM_IDX: Record<string, number> = { Courage: 3, Curse: 2, 'Wind Prison': 4 }
    const ELEMS = ['earth', 'thunder', 'water', 'fire', 'air'] as const
    for (const [name, enabled] of Object.entries(s.powderSpecialToggles || {})) {
      if (!enabled) continue
      const ei = WEAPON_ELEM_IDX[name]
      if (ei === undefined) continue
      const sp = getPowderSpecialDataForSource(source)[ei]
      const boost = sp?.weaponEffects.find(e => e.label === 'Damage Boost')
      if (!boost) continue
      const wp = (s.powders.weapon || []).filter(p => p.element === ELEMS[ei]).map(p => p.tier).sort((a: number, b: number) => b - a)
      if (wp.length < 2) continue
      const pi = getPowderSpecialPowerIndex(wp[0], wp[1], source)
      if (pi >= 0) damMult[name] = (damMult[name] ?? 0) + boost.values[pi]
    }
    const defMult = { ...atreeDefMult }
    // WB keys: Potion (MAX for WarScream), Strength (additive for EmboldCry)
    if (s.warScreamEnabled)  defMult['Potion']   = Math.max(defMult['Potion'] ?? 0, 20)
    if (s.emboldCryEnabled)  defMult['Strength'] = (defMult['Strength'] ?? 0) + 5

    const spells = atreeSpells.length > 0 ? atreeSpells : spellDefs

    // Compute stats + damage for a given equipment set
    function computeBuildData(equip: Record<EquipmentSlot, Item | null>) {
      const w = equip.weapon

      const baseS = mergeEquipmentStats(equip, s.powders, s.level, undefined, undefined, undefined, undefined, undefined, undefined, undefined, source)
      const effSP: SkillPoints = {
        strength:     s.skillPoints.strength     + baseS.skillBonuses.strength     + totalTomeSP.strength,
        dexterity:    s.skillPoints.dexterity    + baseS.skillBonuses.dexterity    + totalTomeSP.dexterity,
        intelligence: s.skillPoints.intelligence + baseS.skillBonuses.intelligence + totalTomeSP.intelligence,
        defense:      s.skillPoints.defense      + baseS.skillBonuses.defense      + totalTomeSP.defense,
        agility:      s.skillPoints.agility      + baseS.skillBonuses.agility      + totalTomeSP.agility,
      }

      const preScale: Record<string, number> = { ...baseS.identifications }
      for (const [k, v] of Object.entries(tomeIds)) preScale[k] = (preScale[k] ?? 0) + v
      for (const [k, v] of Object.entries(rawStatBonuses)) preScale[k] = (preScale[k] ?? 0) + v
      applyRadianceBoost(preScale, s.radianceEnabled, s.divineHonorEnabled)
      const mergedIds: Record<string, number> = { ...preScale }
      for (const [k, v] of Object.entries(extraIdentifications)) mergedIds[k] = (mergedIds[k] || 0) + v
      // Armor powder boosts
      const ELEM_DAM: Record<string, string> = { earth: 'earthDamage', thunder: 'thunderDamage', water: 'waterDamage', fire: 'fireDamage', air: 'airDamage' }
      for (const [elem, val] of Object.entries(s.armorPowderBoosts || {})) {
        if (!val) continue
        const n = ELEM_DAM[elem]
        if (n) mergedIds[n] = (mergedIds[n] || 0) + val
      }

      const healMult = { ...atreeHealMult }
      const healPct = mergedIds['healingBonus'] || 0
      if (healPct) healMult['item'] = (healMult['item'] ?? 0) + healPct

      const fullStats = mergeEquipmentStats(equip, s.powders, s.level, effSP, w?.type, defMult, ds.sets || [], s.radianceEnabled, s.divineHonorEnabled, tomeIds, source)

      if (!w) return { fullStats, meleeDmg: null, spellDmgs: null as null, spellCosts: null as null, mergedIds }

      const wpPowders = s.powders.weapon || []
      const ingredPowders = getCraftedIngredientPowderPids(w)
      const meleeDmg = calculateMeleeDamage(w, effSP, mergedIds, wpPowders, damMult, ingredPowders, meleeSpell ?? undefined, source)
      const spellDmgs = spells.map(sp => calculateSpellDamage(sp, w, effSP, mergedIds, wpPowders, damMult, fullStats.health, healMult, ingredPowders, source))
      const spellCosts = spells.map(sp => calculateSpellCost(sp.base_spell, classType, effSP, mergedIds, sp.manaCost || undefined))
      return { fullStats, meleeDmg, spellDmgs, spellCosts, mergedIds }
    }

    const candEquip: Record<EquipmentSlot, Item | null> = { ...s.equipment }
    candEquip[slot] = hoveredItem
    const currEquip: Record<EquipmentSlot, Item | null> = { ...s.equipment }

    const cand = computeBuildData(candEquip)
    const curr = computeBuildData(currEquip)

    const ehpDelta = cand.fullStats.ehp - curr.fullStats.ehp
    const manaRegenDelta = (cand.mergedIds['manaRegen'] ?? 0) - (curr.mergedIds['manaRegen'] ?? 0)
    const manaStealDelta = (cand.mergedIds['manaSteal'] ?? 0) - (curr.mergedIds['manaSteal'] ?? 0)

    const spellEntries = spells.map((sp, i) => {
      const candDmg = cand.spellDmgs?.[i]
      const currDmg = curr.spellDmgs?.[i]
      const candVal = candDmg ? (candDmg.type === 'heal' ? candDmg.healAmount : candDmg.averageDamage) : 0
      const currVal = currDmg ? (currDmg.type === 'heal' ? currDmg.healAmount : currDmg.averageDamage) : 0
      const delta = Math.round(candVal - currVal)
      const isHeal = candDmg?.type === 'heal' || sp.parts.some(p => p.type === 'heal')
      const costCand = cand.spellCosts?.[i] ?? 0
      const costDelta = (cand.spellCosts?.[i] ?? 0) - (curr.spellCosts?.[i] ?? 0)
      return { name: sp.name, costCand, costDelta, avgDmgDelta: delta, isHeal }
    })

    return { ehpDelta, manaRegenDelta, manaStealDelta, spells: spellEntries }
  }, [hoveredItem, slot, classType, source])

  useEffect(() => {
    const timer = setTimeout(() => inputRef.current?.focus(), 50)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [onClose])

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  function handleSelect(item: Item) {
    if (slot === 'weapon' && item.type in WEAPON_TO_CLASS) {
      const weaponClass = WEAPON_TO_CLASS[item.type]
      if (weaponClass !== classType) setClass(weaponClass)
    }
    setEquipment(slot, item)
    onClose()
  }

  function getSkillReqText(item: Item): string {
    const reqs: string[] = []
    for (const [skill, val] of Object.entries(item.skillReqs)) {
      if (val && val > 0) reqs.push(`${SKILL_LABELS[skill] || skill} ${val}`)
    }
    return reqs.join(' · ')
  }

  const hoverTooltipPortal = (() => {
    if (!hoveredItem || !containerRef.current) return null
    const rect = containerRef.current.getBoundingClientRect()
    const tooltipW = 280
    const rawLeft = rect.right + 8
    const left = Math.max(0, Math.min(rawLeft, window.innerWidth - tooltipW - 8))
    const top = Math.max(0, Math.min(rect.top, window.innerHeight - 320))
    return createPortal(
      <div
        style={{ position: 'fixed', left, top, zIndex: 'var(--z-tooltip)' }}
        onMouseEnter={cancelHide}
        onMouseLeave={() => setHoveredItem(null)}
      >
        <ItemTooltip item={hoveredItem} compareWith={currentItem ?? undefined} buildCompare={hoveredBuildCompare ?? undefined} />
      </div>,
      document.body
    )
  })()

  return (
    <>
    <div
      ref={containerRef}
      className="rounded-xl overflow-hidden border border-border bg-bg-deep shadow-2xl"
      style={{ minWidth: '280px' }}
    >
      <div className="p-2">
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => {
            const v = e.target.value
            // If user pastes a crafted item ID, decode and equip it immediately
            if (v.startsWith('crafted:')) {
              const decoded = decodeCraftedId(v)
              if (decoded && validTypes.includes(decoded.type)) {
                const scrollY = window.scrollY
                saveCraftedItem(decoded)
                handleSelect(decoded)
                requestAnimationFrame(() => window.scrollTo(0, scrollY))
                return
              }
            }
            // If user pastes a Wynntils SPUA-encoded item, decode and equip
            if (isWynntilsEncoded(v)) {
              const item = decodeWynntilsToItem(v)
              if (item && validTypes.includes(item.type)) {
                const scrollY = window.scrollY
                saveCraftedItem(item)
                handleSelect(item)
                requestAnimationFrame(() => window.scrollTo(0, scrollY))
                return
              }
            }
            // If user pastes a WynnBuilder CR- hash, reconstruct and equip
            if (v.startsWith('CR-')) {
              const srcData = decodeCraftedWBHash(v)
              if (srcData) {
                const { recipes, ingredients } = useDataStore.getState()
                const item = reconstructCraftedItem(srcData, recipes, ingredients)
                if (item && validTypes.includes(item.type)) {
                  const scrollY = window.scrollY
                  saveCraftedItem(item)
                  handleSelect(item)
                  setCraftedSource(slot, srcData)
                  requestAnimationFrame(() => window.scrollTo(0, scrollY))
                  return
                }
              }
            }
            setQuery(v)
          }}
          placeholder="Search items, paste crafted ID or CR-hash..."
          className="w-full rounded-lg text-sm text-text-primary bg-surface border border-border placeholder-text-muted transition-all outline-none focus:border-glow-purple/50 px-4 py-2.5"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const first = matchedCraftedItems[0] ?? results[0]
              if (first) handleSelect(first)
            }
          }}
        />
      </div>

      <div className="overflow-y-auto max-h-[400px] border-t border-border">
        {matchedCraftedItems.length > 0 && (
          <>
            <div className="px-3 py-1 text-[10px] text-text-muted uppercase tracking-wider bg-glow-purple/5 border-b border-border">
              Saved Crafted
            </div>
            {matchedCraftedItems.map((item) => {
              const reqText = getSkillReqText(item)
              const equippable = canEquip(item)
              const isFav = favoritedCraftedItemNames.includes(item.name)
              return (
                <div
                  key={`crafted-${item.name}`}
                  className={`flex items-center rarity-hover-row ${!equippable ? 'opacity-55' : ''}`}
                  style={{ '--rarity-rgb': hexToRgb(RARITY_COLORS[item.rarity]) } as React.CSSProperties}
                >
                  <button
                    type="button"
                    className="flex items-center gap-2.5 px-3 py-2 cursor-pointer text-left flex-1 min-w-0"
                    onClick={() => handleSelect(item)}
                  >
                    <span className="w-[3px] self-stretch rounded-full shrink-0" style={{ backgroundColor: RARITY_COLORS[item.rarity] }} />
                    <ItemIcon item={item} className="w-4 h-4 shrink-0 rounded-sm" alt="" />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate" style={{ color: RARITY_COLORS[item.rarity] }}>
                        {item.name}
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <span className="text-text-muted">Lv. {item.level}</span>
                        <span className="text-text-dim opacity-50">|</span>
                        <span className="text-glow-purple/70">crafted</span>
                        {reqText && <><span className="text-text-dim opacity-50">|</span><span className={equippable ? 'text-text-muted' : 'text-red-400'}>{reqText}</span></>}
                      </div>
                    </div>
                    {!equippable && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); toggleFavoriteCraftedItem(item.name) }}
                    className="px-2 py-2 text-sm cursor-pointer transition-colors shrink-0"
                    title={isFav ? 'Unfavorite' : 'Favorite'}
                    style={{ color: isFav ? '#FFAA00' : 'var(--color-text-dim)' }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill={isFav ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
                      <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
                    </svg>
                  </button>
                </div>
              )
            })}
            {results.length > 0 && <div className="border-t border-border" />}
          </>
        )}
        {results.length === 0 && matchedCraftedItems.length === 0 ? (
          <div className="px-4 py-6 text-center text-sm text-text-muted">No items found</div>
        ) : (
          results.map((item) => {
            const reqText = getSkillReqText(item)
            const equippable = canEquip(item)
            return (
              <button
                key={item.name}
                type="button"
                className={`w-full flex items-center gap-2.5 px-3 py-2 rarity-hover-row cursor-pointer text-left ${
                  !equippable ? 'opacity-55' : ''
                }`}
                style={{ '--rarity-rgb': hexToRgb(RARITY_COLORS[item.rarity]) } as React.CSSProperties}
                onClick={() => handleSelect(item)}
                onMouseEnter={() => showTooltip(item)}
                onMouseLeave={scheduleHide}
              >
                <span
                  className="w-[3px] self-stretch rounded-full shrink-0"
                  style={{ backgroundColor: RARITY_COLORS[item.rarity] }}
                />
                <ItemIcon item={item} className="w-4 h-4 shrink-0 rounded-sm" alt="" />
                <div className="min-w-0 flex-1">
                  <div
                    className="text-sm font-medium truncate"
                    style={{ color: RARITY_COLORS[item.rarity] }}
                  >
                    {item.displayName || item.name}
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-text-muted">Lv. {item.level}</span>
                    <span className="text-text-dim opacity-50">|</span>
                    <span className="text-text-muted capitalize">{item.type}</span>
                    {reqText && (
                      <>
                        <span className="text-text-dim opacity-50">|</span>
                        <span className={equippable ? 'text-text-muted' : 'text-red-400'}>
                          {reqText}
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {!equippable && (
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                )}
              </button>
            )
          })
        )}
      </div>
    </div>
    {hoverTooltipPortal}
    </>
  )
}
