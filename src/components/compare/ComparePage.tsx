import { useState, useMemo, useEffect, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { useDataStore } from '../../store/dataStore'
import { GlassCard } from '../ui/GlassCard'
import { ClassIcon } from '../ui/ClassIcon'
import {
  mergeEquipmentStats, getStatDisplayName, isPercentageStat, applyRadianceBoost,
  getMaxSkillPoints, type MergedStats,
} from '../../calc/stats'
import { optimizeSkillPoints } from '../../calc/skillpoints'
import {
  decodeWPBHash,
  decodeWynnBuilderHash,
  extractWynnBuilderHash,
  encodeWPBHash,
  decodeWBAtreeBits,
} from '../../calc/encoding'
import { reconstructCraftedItem } from '../../calc/crafting'
import {
  calculateMeleeDamage, calculateSpellDamage, calculateSpellCost,
  CLASS_SPELLS, getCraftedIngredientPowderPids, type DamageResult, type SpellDamageResult,
} from '../../calc/damage'
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '../../calc/atreeEffects'
import type { AbilityNode } from '../../data/atree'
import {
  slotToItemType, classToWeaponType,
} from '../../store/buildStore'
import type { Item, ClassType, SkillPoints, ItemType } from '../../data/items'
import type { EquipmentSlot, PowderAssignment } from '../../store/buildStore'
import { RARITY_COLORS } from '../../theme/colors'

const OUR_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots',
  'weapon', 'ring1', 'ring2', 'bracelet', 'necklace',
]
const SLOT_LABELS: Record<EquipmentSlot, string> = {
  helmet: 'Helmet', chestplate: 'Chest', leggings: 'Legs', boots: 'Boots',
  weapon: 'Weapon', ring1: 'Ring 1', ring2: 'Ring 2', bracelet: 'Bracelet', necklace: 'Necklace',
}
const COMPARE_STAT_ORDER = [
  'healthBonus',
  'spellDamage', 'rawSpellDamage', 'mainAttackDamage', 'rawMainAttackDamage',
  'earthDamage', 'thunderDamage', 'waterDamage', 'fireDamage', 'airDamage',
  'manaRegen', 'manaSteal', 'lifeSteal', 'healthRegen', 'rawHealthRegen', 'healingBonus',
  'spellCostPct1', 'spellCostRaw1', 'spellCostPct2', 'spellCostRaw2',
  'spellCostPct3', 'spellCostRaw3', 'spellCostPct4', 'spellCostRaw4',
  'walkSpeed', 'sprint', 'exploding', 'poison', 'thorns', 'reflection',
  'criticalDamageBonus', 'xpBonus', 'lootBonus', 'lootQuality',
]

interface DecodedBuild {
  classType: ClassType
  level: number
  buildName: string
  equipment: Record<EquipmentSlot, Item | null>
  powders: Record<EquipmentSlot, PowderAssignment[]>
  skillPoints: SkillPoints
  aspects: (string | null)[]
  activeAbilityNodes: number[]
  dataSource?: import('../../store/dataStore').DataSource
}
interface BuildDamages {
  stats: MergedStats
  melee: DamageResult | null
  spells: (SpellDamageResult | null)[]
  spellNames: string[]
  spellCosts: number[]
}
interface Buffs {
  radiance: boolean; divineHonor: boolean; warScream: boolean
  emboldCry: boolean; vengefulSpirit: boolean; fortitude: boolean; eldritchCall: boolean
}
const BUFF_LABELS: Array<{ key: keyof Buffs; label: string }> = [
  { key: 'radiance', label: 'Radiance' },
  { key: 'divineHonor', label: 'Divine Honor' },
  { key: 'warScream', label: 'War Scream' },
  { key: 'emboldCry', label: 'Embolden Cry' },
  { key: 'vengefulSpirit', label: 'Vengeful Spirit' },
  { key: 'fortitude', label: 'Fortitude' },
  { key: 'eldritchCall', label: 'Eldritch Call' },
]

type CraftingRecipe = import('../../data/crafting').CraftingRecipe
type CraftingIngredient = import('../../data/crafting').CraftingIngredient

function decodeBuild(
  hash: string,
  getItemById: (id: number) => Item | undefined,
  recipes: CraftingRecipe[],
  ingredients: CraftingIngredient[],
  atreeData: AtreeData,
): DecodedBuild | null {
  const emptyEquip = Object.fromEntries(OUR_SLOTS.map(s => [s, null])) as Record<EquipmentSlot, Item | null>
  const emptyPowders = Object.fromEntries(OUR_SLOTS.map(s => [s, [] as PowderAssignment[]])) as Record<EquipmentSlot, PowderAssignment[]>

  if (hash.startsWith('WPB1:')) {
    const r = decodeWPBHash(hash)
    if (!r) return null
    const equipment = { ...emptyEquip }
    const powders = { ...emptyPowders }
    for (let i = 0; i < OUR_SLOTS.length; i++) {
      const slot = OUR_SLOTS[i]
      if (r.craftedItems[i]) { equipment[slot] = r.craftedItems[i] }
      else if (r.itemIds[i] !== null) { equipment[slot] = getItemById(r.itemIds[i]!) ?? null }
      if (r.powders[i]?.length > 0) powders[slot] = r.powders[i] as PowderAssignment[]
    }
    return {
      classType: r.classType,
      level: r.level,
      buildName: r.buildName || 'Build',
      equipment,
      powders,
      skillPoints: optimizeSkillPoints(equipment, getMaxSkillPoints(r.level)),
      aspects: r.aspects ?? [],
      activeAbilityNodes: r.activeAbilityNodes ?? [],
      dataSource: r.dataSource,
    }
  }

  const extractResult = extractWynnBuilderHash(hash)
  const rawHash = extractResult?.hash ?? hash
  const r = decodeWynnBuilderHash(rawHash, extractResult?.sourceHint)
  if (!r) return null
  const equipment = { ...emptyEquip }
  const powders = { ...emptyPowders }
  let classType: ClassType = 'warrior'
  for (let i = 0; i < OUR_SLOTS.length; i++) {
    const slot = OUR_SLOTS[i]
    const craftedSrc = r.craftedSourceData?.[i]
    const itemId = r.itemIds[i]
    if (craftedSrc) {
      const item = reconstructCraftedItem(craftedSrc, recipes, ingredients)
      if (item) equipment[slot] = item
    } else if (itemId !== null) {
      const item = getItemById(itemId)
      if (item) { equipment[slot] = item; if (i === 4 && item.classReq) classType = item.classReq }
    }
    if (r.powders[i]?.length > 0) powders[slot] = r.powders[i] as PowderAssignment[]
  }
  // Decode WB atree bits → active node IDs (same as BuildShareBar.applyWBResult)
  let activeAbilityNodes: number[] = []
  if (r.atreeBits && r.atreeBits.length > 0) {
    activeAbilityNodes = decodeWBAtreeBits(r.atreeBits, classType, atreeData)
  }
  const weaponItem = equipment[OUR_SLOTS[4]]
  const weaponName = weaponItem ? (weaponItem.displayName ?? weaponItem.name) : undefined
  return { classType, level: r.level, buildName: weaponName ?? classType, equipment, powders, skillPoints: optimizeSkillPoints(equipment, getMaxSkillPoints(r.level)), aspects: [], activeAbilityNodes, dataSource: r.dataSource }
}

type ItemSetArr = Parameters<typeof mergeEquipmentStats>[6]
type AtreeData = Record<string, AbilityNode[]>

function computeDamages(build: DecodedBuild, buffs: Buffs, sets: ItemSetArr, atreeData: AtreeData): BuildDamages {
  const weapon = build.equipment.weapon

  // Step 1: base stats without effective SP — to read item skill bonuses
  const baseStats = mergeEquipmentStats(build.equipment, build.powders, build.level, undefined, weapon?.type, undefined, sets)

  // Step 2: effective SP = manual + item skill bonuses (no tomes in compare page)
  const sp: SkillPoints = {
    strength: build.skillPoints.strength + baseStats.skillBonuses.strength,
    dexterity: build.skillPoints.dexterity + baseStats.skillBonuses.dexterity,
    intelligence: build.skillPoints.intelligence + baseStats.skillBonuses.intelligence,
    defense: build.skillPoints.defense + baseStats.skillBonuses.defense,
    agility: build.skillPoints.agility + baseStats.skillBonuses.agility,
  }

  // Step 3: resolve active ability nodes from stored IDs (same as SpellDisplay)
  const classKey = build.classType.charAt(0).toUpperCase() + build.classType.slice(1)
  const classNodes = atreeData[classKey] ?? []
  const nodeById = new Map(classNodes.map(n => [n.id, n]))
  const activeNodes = build.activeAbilityNodes.map(id => nodeById.get(id)).filter(Boolean) as AbilityNode[]

  // Step 4: preScaleStats = base IDs + atree raw stat bonuses + Radiance (mirrors SpellDisplay)
  const preScaleStats: Record<string, number> = { ...baseStats.identifications }
  const rawStatBonuses = computeNonToggleRawStatIdBonuses(activeNodes)
  for (const [k, v] of Object.entries(rawStatBonuses)) {
    preScaleStats[k] = (preScaleStats[k] ?? 0) + v
  }
  applyRadianceBoost(preScaleStats, buffs.radiance, buffs.divineHonor)

  // Step 5: atree effects — empty toggles/sliders (not stored in hash)
  const {
    spells: atreeSpells,
    meleeSpell,
    extraIdentifications,
    damMult: atreeDamMult = {},
    defMult: atreeDefMult = {},
    healMult: atreeHealMult = {},
  } = applyAtreeEffects(build.classType, activeNodes, preScaleStats, {}, {})

  // Step 6: merge party buffs into damMult / defMult
  const damMult: Record<string, number> = { ...atreeDamMult }
  if (buffs.emboldCry)  damMult['Strength'] = (damMult['Strength'] ?? 0) + 8
  if (buffs.vengefulSpirit || buffs.fortitude) {
    damMult['Potion'] = Math.max(damMult['Potion'] ?? 0, buffs.vengefulSpirit ? 20 : 0, buffs.fortitude ? 40 : 0)
  }
  if (buffs.eldritchCall) damMult['Vulnerability'] = Math.max(damMult['Vulnerability'] ?? 0, 15)

  const defMult: Record<string, number> = { ...atreeDefMult }
  if (buffs.warScream) defMult['Potion']   = Math.max(defMult['Potion'] ?? 0, 20)
  if (buffs.emboldCry) defMult['Strength'] = (defMult['Strength'] ?? 0) + 5

  // Step 7: full stats with effectiveSP + defMult (for correct health/EHP used in heal calcs)
  const stats = mergeEquipmentStats(build.equipment, build.powders, build.level, sp, weapon?.type, defMult, sets, buffs.radiance, buffs.divineHonor)

  // Step 8: mergedIdentifications = preScaleStats + atree extra IDs
  const mergedIds: Record<string, number> = { ...preScaleStats }
  for (const [k, v] of Object.entries(extraIdentifications)) {
    mergedIds[k] = (mergedIds[k] ?? 0) + v
  }

  // Step 9: healMult = atree heal + item healingBonus
  const healMult: Record<string, number> = { ...atreeHealMult }
  const healPct = mergedIds['healingBonus'] ?? 0
  if (healPct) healMult['item'] = (healMult['item'] ?? 0) + healPct

  const wPowders = build.powders.weapon ?? []
  const ingredPowders = getCraftedIngredientPowderPids(weapon)
  // Use atree-modified spell defs if any, otherwise fall back to class defaults
  const spellDefs = atreeSpells.length > 0 ? atreeSpells : (CLASS_SPELLS[build.classType] ?? [])
  const melee = weapon ? calculateMeleeDamage(weapon, sp, mergedIds, wPowders, damMult, ingredPowders, meleeSpell ?? undefined) : null
  const spells = weapon
    ? spellDefs.map(spell => calculateSpellDamage(spell, weapon, sp, mergedIds, wPowders, damMult, stats.health, healMult, ingredPowders))
    : spellDefs.map(() => null)
  const spellCosts = spellDefs.map(spell =>
    calculateSpellCost(spell.base_spell, build.classType, sp, mergedIds, spell.manaCost || undefined)
  )
  return { stats, melee, spells, spellNames: spellDefs.map(s => s.name), spellCosts }
}

// ─── Inline slot search ──────────────────────────────────────────────────────
function SlotSearch({
  slot, classType, onSelect, onClose,
}: {
  slot: EquipmentSlot; classType: ClassType
  onSelect: (item: Item) => void; onClose: () => void
}) {
  const [query, setQuery] = useState('')
  const ref = useRef<HTMLDivElement>(null)
  const searchItems = useDataStore(s => s.searchItems)
  const getItemsByType = useDataStore(s => s.getItemsByType)

  const validTypes = useMemo((): ItemType[] => {
    if (slot === 'weapon') return [classToWeaponType(classType)]
    const t = slotToItemType(slot)
    return Array.isArray(t) ? t : [t]
  }, [slot, classType])

  const results = useMemo(() => {
    if (!query.trim()) {
      const all: Item[] = []
      for (const t of validTypes) all.push(...getItemsByType(t))
      return all.sort((a, b) => b.level - a.level).slice(0, 30)
    }
    const all: Item[] = []
    for (const t of validTypes) all.push(...searchItems(query, t))
    const seen = new Set<string>()
    return all.filter(i => { if (seen.has(i.name)) return false; seen.add(i.name); return true }).slice(0, 50)
  }, [query, validTypes, searchItems, getItemsByType])

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [onClose])

  return (
    <div ref={ref} className="absolute z-50 left-0 right-0 rounded-xl border border-border bg-bg-deep shadow-2xl overflow-hidden" style={{ top: '100%', marginTop: '4px' }}>
      <div className="p-1.5">
        <input
          autoFocus
          type="text"
          value={query}
          onChange={e => setQuery(e.target.value)}
          onKeyDown={e => {
            if (e.key === 'Escape') onClose()
            if (e.key === 'Enter' && results[0]) { onSelect(results[0]); onClose() }
          }}
          placeholder="Search…"
          className="w-full rounded-lg text-xs text-text-primary bg-surface border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 px-2.5 py-1.5"
        />
      </div>
      <div className="max-h-52 overflow-y-auto border-t border-border">
        {results.length === 0 && (
          <div className="px-3 py-3 text-xs text-text-muted text-center">No items found</div>
        )}
        {results.map(item => (
          <button
            key={item.name}
            type="button"
            onClick={() => { onSelect(item); onClose() }}
            className="w-full flex items-center gap-2 px-2.5 py-1.5 hover:bg-surface-hover text-left transition-colors cursor-pointer"
          >
            <span className="w-[3px] self-stretch rounded-full shrink-0" style={{ backgroundColor: RARITY_COLORS[item.rarity] }} />
            <div className="min-w-0 flex-1">
              <div className="text-xs truncate" style={{ color: RARITY_COLORS[item.rarity] }}>{item.displayName || item.name}</div>
              <div className="text-[10px] text-text-muted">Lv. {item.level} · {item.type}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}

// ─── Build column ────────────────────────────────────────────────────────────
function BuildColumn({
  label, hash, onHashChange, build, onSlotChange, side,
}: {
  label: string; hash: string; onHashChange: (h: string) => void
  build: DecodedBuild | null
  onSlotChange: (slot: EquipmentSlot, item: Item | null) => void
  side: 'a' | 'b'
}) {
  const [openSlot, setOpenSlot] = useState<EquipmentSlot | null>(null)

  return (
    <GlassCard padding="sm" className="flex flex-col gap-3">
      <div className="text-[10px] text-text-muted uppercase tracking-wider">{label}</div>
      <input
        type="text"
        value={hash}
        onChange={e => onHashChange(e.target.value)}
        placeholder="Paste WynnBuilder or WPB1: hash…"
        className="w-full rounded-lg text-xs text-text-primary bg-surface border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 px-3 py-2 font-mono"
      />
      {build && (
        <div>
          <div className="flex items-center gap-2 mb-2">
            <ClassIcon classType={build.classType} size={18} />
            <span className="text-sm font-medium text-text-primary truncate">{build.buildName}</span>
            <span className="text-xs text-text-muted ml-auto">Lv. {build.level}</span>
          </div>
          <div className="grid grid-cols-1 gap-0.5 text-[11px]">
            {OUR_SLOTS.map(slot => {
              const item = build.equipment[slot]
              const isOpen = openSlot === slot
              return (
                <div key={slot} className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenSlot(isOpen ? null : slot)}
                    className="w-full flex justify-between py-0.5 gap-2 hover:bg-surface/40 rounded px-1 -mx-1 cursor-pointer transition-colors text-left group"
                    title="Click to change item"
                  >
                    <span className="text-text-dim shrink-0">{SLOT_LABELS[slot]}</span>
                    {item ? (
                      <span className="font-medium truncate" style={{ color: RARITY_COLORS[item.rarity] ?? '#fff' }}>
                        {item.displayName || item.name}
                      </span>
                    ) : (
                      <span className="text-text-dim italic group-hover:text-text-muted transition-colors">empty</span>
                    )}
                  </button>
                  {isOpen && (
                    <SlotSearch
                      slot={slot}
                      classType={build.classType}
                      onSelect={newItem => { onSlotChange(slot, newItem); setOpenSlot(null) }}
                      onClose={() => setOpenSlot(null)}
                    />
                  )}
                </div>
              )
            })}
          </div>
          {/* Clear item hint */}
          <div className="text-[10px] text-text-dim mt-2">Click any slot to swap items</div>
        </div>
      )}
      {!build && hash && <div className="text-xs text-red-400">Could not decode hash</div>}
      {/* suppress side prop lint */}
      <span className="hidden">{side}</span>
    </GlassCard>
  )
}

// ─── Stat row ────────────────────────────────────────────────────────────────
function StatRow({
  label, aVal, bVal, isPercent, elementColor, showBoth = true,
}: {
  label: string; aVal: number; bVal: number | null; isPercent: boolean
  elementColor?: string; showBoth?: boolean
}) {
  const suffix = isPercent ? '%' : ''
  const diff = bVal !== null ? aVal - bVal : null
  const diffColor = diff === null || diff === 0 ? 'var(--color-text-muted)' : diff > 0 ? '#55FF55' : '#FF5555'

  function fmt(v: number) {
    const abs = Math.abs(v)
    const sign = v > 0 ? '+' : ''
    if (abs >= 10000) return sign + Math.round(v).toLocaleString() + suffix
    return sign + Math.round(v) + suffix
  }
  function fmtDiff(d: number) {
    const sign = d > 0 ? '+' : ''
    return sign + Math.round(d) + suffix
  }

  return (
    <tr className="border-b border-border/30 hover:bg-surface/30 transition-colors">
      <td className="py-1 pr-3" style={{ color: elementColor ?? undefined }}>
        <span className={elementColor ? '' : 'text-text-secondary'}>{label}</span>
      </td>
      <td className="py-1 px-2 text-right text-text-primary tabular-nums">{fmt(aVal)}</td>
      {showBoth && (
        <>
          <td className="py-1 px-2 text-center tabular-nums font-medium" style={{ color: diffColor }}>
            {diff === null ? '—' : diff === 0 ? '—' : fmtDiff(diff)}
          </td>
          <td className="py-1 pl-2 text-right text-text-primary tabular-nums">
            {bVal !== null ? fmt(bVal) : '—'}
          </td>
        </>
      )}
    </tr>
  )
}

function SectionHeader({ children, showBoth }: { children: React.ReactNode; showBoth: boolean }) {
  return (
    <tr>
      <td colSpan={showBoth ? 4 : 2} className="pt-3 pb-1 text-[10px] text-text-muted uppercase tracking-wider border-b border-border/50">
        {children}
      </td>
    </tr>
  )
}

// ─── Main page ───────────────────────────────────────────────────────────────
export function ComparePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()
  const hashA = searchParams.get('a') ?? ''
  const hashB = searchParams.get('b') ?? ''

  const [inputA, setInputA] = useState(hashA)
  const [inputB, setInputB] = useState(hashB)

  // Sync inputs with URL when user navigates back/forward
  useEffect(() => { setInputA(hashA) }, [hashA])
  useEffect(() => { setInputB(hashB) }, [hashB])

  const [buffs, setBuffs] = useState<Buffs>({
    radiance: false, divineHonor: false, warScream: false,
    emboldCry: false, vengefulSpirit: false, fortitude: false, eldritchCall: false,
  })

  const getItemById = useDataStore(s => s.getItemById)
  const items = useDataStore(s => s.items)
  const sets = useDataStore(s => s.sets)
  const atreeData = useDataStore(s => s.atreeData)
  const { recipes, ingredients } = useDataStore()

  function updateSearchParam(key: 'a' | 'b', value: string) {
    const p = new URLSearchParams(searchParams)
    if (value) { p.set(key, value) } else { p.delete(key) }
    setSearchParams(p, { replace: true })
  }
  function handleInputA(v: string) { setInputA(v); updateSearchParam('a', v.trim()) }
  function handleInputB(v: string) { setInputB(v); updateSearchParam('b', v.trim()) }
  function toggleBuff(key: keyof Buffs) { setBuffs(b => ({ ...b, [key]: !b[key] })) }

  // Decoded from hash — source of truth when no manual edits
  // NOTE: items + atreeData in deps because getItemById/atreeData have stable fn refs that
  // don't change on load; items.length and atreeData trigger re-run once data is ready
  const decodedA = useMemo(() => {
    if (!hashA || !items.length) return null
    return decodeBuild(hashA, getItemById, recipes, ingredients, atreeData)
  }, [hashA, items, atreeData, getItemById, recipes, ingredients])
  const decodedB = useMemo(() => {
    if (!hashB || !items.length) return null
    return decodeBuild(hashB, getItemById, recipes, ingredients, atreeData)
  }, [hashB, items, atreeData, getItemById, recipes, ingredients])

  // Mutable build state — initialized from decode, updated on slot click
  const [buildA, setBuildA] = useState<DecodedBuild | null>(null)
  const [buildB, setBuildB] = useState<DecodedBuild | null>(null)

  useEffect(() => { setBuildA(decodedA) }, [decodedA])
  useEffect(() => { setBuildB(decodedB) }, [decodedB])

  function changeSlotA(slot: EquipmentSlot, item: Item | null) {
    setBuildA(prev => {
      if (!prev) return prev
      const newEq = { ...prev.equipment, [slot]: item }
      return { ...prev, equipment: newEq, skillPoints: optimizeSkillPoints(newEq, getMaxSkillPoints(prev.level)) }
    })
  }
  function changeSlotB(slot: EquipmentSlot, item: Item | null) {
    setBuildB(prev => {
      if (!prev) return prev
      const newEq = { ...prev.equipment, [slot]: item }
      return { ...prev, equipment: newEq, skillPoints: optimizeSkillPoints(newEq, getMaxSkillPoints(prev.level)) }
    })
  }

  const damagesA = useMemo(() => buildA ? computeDamages(buildA, buffs, sets, atreeData) : null, [buildA, buffs, sets, atreeData])
  const damagesB = useMemo(() => buildB ? computeDamages(buildB, buffs, sets, atreeData) : null, [buildB, buffs, sets, atreeData])

  const showBoth = !!(buildA && buildB)
  const spellCount = Math.max(damagesA?.spells.length ?? 0, damagesB?.spells.length ?? 0)
  const nameA = buildA?.buildName || 'Build A'
  const nameB = buildB?.buildName || 'Build B'

  const hasSomeBuild = !!(buildA || buildB)

  return (
    <div className="max-w-[1200px] mx-auto px-4 py-6">
      <h1 className="text-xl font-bold text-text-primary mb-6">Build Comparison</h1>

      {/* Build inputs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-4">
        <BuildColumn label="Build A" hash={inputA} onHashChange={handleInputA} build={buildA} onSlotChange={changeSlotA} side="a" />
        <BuildColumn label="Build B" hash={inputB} onHashChange={handleInputB} build={buildB} onSlotChange={changeSlotB} side="b" />
      </div>

      {/* Buff toggles + actions */}
      <GlassCard padding="sm" className="mb-5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-[10px] text-text-muted uppercase tracking-wider shrink-0">Buffs</div>
          <div className="flex flex-wrap gap-1.5 flex-1">
            {BUFF_LABELS.map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleBuff(key)}
                className={`px-2.5 py-1 rounded-full text-xs transition-all cursor-pointer border ${
                  buffs[key]
                    ? 'bg-glow-purple/20 text-glow-purple border-glow-purple/40'
                    : 'bg-surface text-text-muted border-border hover:text-text-secondary'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {/* Copy A → B */}
          {buildA && (
            <button
              type="button"
              onClick={() => { handleInputB(inputA) }}
              className="px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-all cursor-pointer shrink-0"
              title="Copy Build A hash into Build B"
            >
              Copy A → B
            </button>
          )}
        </div>
      </GlassCard>

      {/* Load buttons */}
      {hasSomeBuild && (
        <div className="flex gap-3 mb-5">
          {buildA && (
            <button onClick={() => {
              const h = encodeWPBHash({ buildName: buildA.buildName, classType: buildA.classType, level: buildA.level, items: OUR_SLOTS.map(s => buildA.equipment[s]), powders: OUR_SLOTS.map(s => buildA.powders[s] ?? []), skillPoints: buildA.skillPoints, aspects: buildA.aspects, dataSource: buildA.dataSource })
              navigate(`/${buildA.dataSource === 'beta' ? 'beta' : buildA.dataSource === 'legacy' ? 'legacy' : 'builder'}/#${h}`)
            }} className="px-4 py-1.5 rounded-full text-xs font-medium bg-glow-purple/15 text-glow-purple border border-glow-purple/25 hover:bg-glow-purple/25 transition-all cursor-pointer">
              Load Build A in Builder
            </button>
          )}
          {buildB && (
            <button onClick={() => {
              const h = encodeWPBHash({ buildName: buildB.buildName, classType: buildB.classType, level: buildB.level, items: OUR_SLOTS.map(s => buildB.equipment[s]), powders: OUR_SLOTS.map(s => buildB.powders[s] ?? []), skillPoints: buildB.skillPoints, aspects: buildB.aspects, dataSource: buildB.dataSource })
              navigate(`/${buildB.dataSource === 'beta' ? 'beta' : buildB.dataSource === 'legacy' ? 'legacy' : 'builder'}/#${h}`)
            }} className="px-4 py-1.5 rounded-full text-xs font-medium bg-glow-purple/15 text-glow-purple border border-glow-purple/25 hover:bg-glow-purple/25 transition-all cursor-pointer">
              Load Build B in Builder
            </button>
          )}
        </div>
      )}

      {/* Comparison table — shows even with just one build */}
      {hasSomeBuild && (damagesA?.stats || damagesB?.stats) && (
        <GlassCard padding="sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-1.5 pr-3 text-text-muted font-normal w-1/3">Stat</th>
                  <th className="text-right py-1.5 px-2 text-text-secondary font-medium">{nameA}</th>
                  {showBoth && (
                    <>
                      <th className="text-center py-1.5 px-2 text-text-muted font-normal w-24">Diff</th>
                      <th className="text-right py-1.5 pl-2 text-text-secondary font-medium">{nameB}</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {/* Damage section */}
                {(damagesA || damagesB) && (
                  <>
                    <SectionHeader showBoth={showBoth}>Damage</SectionHeader>
                    {(damagesA?.melee || damagesB?.melee) && (
                      <StatRow
                        label="Melee DPS"
                        aVal={damagesA?.melee?.averageDps ?? 0}
                        bVal={showBoth ? (damagesB?.melee?.averageDps ?? 0) : null}
                        isPercent={false}
                        showBoth={showBoth}
                      />
                    )}
                    {Array.from({ length: spellCount }).map((_, i) => {
                      const sa = damagesA?.spells[i]
                      const sb = damagesB?.spells[i]
                      const name = damagesA?.spellNames[i] ?? damagesB?.spellNames[i] ?? `Spell ${i + 1}`
                      const costA = damagesA?.spellCosts[i]
                      const costB = showBoth ? damagesB?.spellCosts[i] : undefined
                      const isHeal = sa?.type === 'heal' || sb?.type === 'heal'
                      const aVal = isHeal ? (sa?.healAmount ?? 0) : (sa?.averageDamage ?? 0)
                      const bVal = isHeal ? (sb?.healAmount ?? 0) : (sb?.averageDamage ?? 0)
                      const costLabel = showBoth
                        ? ` (${costA?.toFixed(1) ?? '—'}/${costB?.toFixed(1) ?? '—'} ✦)`
                        : costA !== undefined ? ` (${costA.toFixed(1)} ✦)` : ''
                      return (
                        <StatRow
                          key={i}
                          label={`${name}${costLabel}`}
                          aVal={aVal}
                          bVal={showBoth ? bVal : null}
                          isPercent={false}
                          showBoth={showBoth}
                        />
                      )
                    })}
                  </>
                )}

                {/* Health & Sustain */}
                {(damagesA?.stats || damagesB?.stats) && (
                  <>
                    <SectionHeader showBoth={showBoth}>Health &amp; Sustain</SectionHeader>
                    <StatRow
                      label="HP"
                      aVal={damagesA?.stats?.health ?? 0}
                      bVal={showBoth ? (damagesB?.stats?.health ?? 0) : null}
                      isPercent={false}
                      showBoth={showBoth}
                    />
                    <StatRow
                      label="EHP"
                      aVal={damagesA?.stats?.ehp ?? 0}
                      bVal={showBoth ? (damagesB?.stats?.ehp ?? 0) : null}
                      isPercent={false}
                      showBoth={showBoth}
                    />
                    <StatRow
                      label="Mana Regen"
                      aVal={damagesA?.stats?.identifications['manaRegen'] ?? 0}
                      bVal={showBoth ? (damagesB?.stats?.identifications['manaRegen'] ?? 0) : null}
                      isPercent={false}
                      showBoth={showBoth}
                    />
                    <StatRow
                      label="Mana Steal"
                      aVal={damagesA?.stats?.identifications['manaSteal'] ?? 0}
                      bVal={showBoth ? (damagesB?.stats?.identifications['manaSteal'] ?? 0) : null}
                      isPercent={false}
                      showBoth={showBoth}
                    />
                  </>
                )}

                {/* Identifications */}
                {(() => {
                  const idsA = damagesA?.stats?.identifications ?? {}
                  const idsB = damagesB?.stats?.identifications ?? {}
                  const allKeys = new Set([...Object.keys(idsA), ...Object.keys(idsB)])
                  const ordered = [
                    ...COMPARE_STAT_ORDER.filter(k => allKeys.has(k)),
                    ...Array.from(allKeys).filter(k => !COMPARE_STAT_ORDER.includes(k)).sort(),
                  ].filter(k => (idsA[k] ?? 0) !== 0 || (idsB[k] ?? 0) !== 0)
                  .filter(k => k !== 'healthBonus' && k !== 'manaRegen' && k !== 'manaSteal')
                  if (ordered.length === 0) return null
                  return (
                    <>
                      <SectionHeader showBoth={showBoth}>Identifications</SectionHeader>
                      {ordered.map(key => (
                        <StatRow
                          key={key}
                          label={getStatDisplayName(key)}
                          aVal={idsA[key] ?? 0}
                          bVal={showBoth ? (idsB[key] ?? 0) : null}
                          isPercent={isPercentageStat(key)}
                          showBoth={showBoth}
                        />
                      ))}
                    </>
                  )
                })()}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {!hasSomeBuild && (
        <GlassCard padding="lg">
          <p className="text-center text-text-muted text-sm">
            Paste a build hash above to view stats — add a second to compare side by side.
            <br />
            <span className="text-text-dim text-xs mt-1 block">Accepts WynnPalace (WPB1:) and WynnBuilder URL/hash formats.</span>
          </p>
        </GlassCard>
      )}
    </div>
  )
}
