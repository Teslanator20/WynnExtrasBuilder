// Solver configuration — import from builder or paste WynnBuilder URL

import { useState, useEffect } from 'react'
import { useSolverStore } from '../../store/solverStore'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { applyAtreeEffects, computeNonToggleRawStatIdBonuses } from '../../calc/atreeEffects'
import { getTomeIdentifications, getTomeSkillBonuses } from '../../calc/stats'
import type { AbilityNode } from '../../data/atree'
import type { GuildTomeMode } from '../../calc/solverEngine'
import { buildBoostRegistryFromAtree, abilityNodesToMap } from '../../calc/boostRegistry'
import { extractHealthConfig } from '../../calc/manaSimulation'
import {
  extractWynnBuilderHash, decodeWynnBuilderHash, decodeWBAtreeBits,
  decodeWPBHash,
  decodeSolverParams, getRestrictionStatKey,
} from '../../calc/encoding'
import type { BuildDirections, StatThreshold, RollGroups } from '../../calc/solverEngine'
import { reconstructCraftedItem } from '../../calc/crafting'
import { optimizeSkillPoints } from '../../calc/skillpoints'
import { getMaxSkillPoints } from '../../calc/stats'
import { getGameConstants } from '../../data/powders'
import type { TomeSlot } from '../../data/tomes'
import { GlassCard } from '../ui/GlassCard'
import { PillButton } from '../ui/PillButton'
import { RARITY_COLORS } from '../../theme/colors'

const CLASS_LABELS: Record<string, string> = {
  warrior: 'Warrior', archer: 'Archer', mage: 'Mage', assassin: 'Assassin', shaman: 'Shaman',
}

const OUR_SLOTS = ['helmet', 'chestplate', 'leggings', 'boots', 'weapon', 'ring1', 'ring2', 'bracelet', 'necklace'] as const

/**
 * Import a WynnBuilder URL/hash directly into the builder store,
 * then pull into the solver. Returns true on success.
 */
function handleImportFromURL(input: string): string | true {
  // Returns true on success, or an error string on failure
  const bs = useBuildStore.getState()
  const ds = useDataStore.getState()
  const { getItemById, atreeData, tomes: allTomes, recipes, ingredients } = ds

  // Try WPB1: format first
  if (input.trim().startsWith('WPB1:')) {
    const r = decodeWPBHash(input.trim())
    if (!r) return 'Could not decode WPB hash'
  }

  // Extract and decode WynnBuilder hash
  const extracted = extractWynnBuilderHash(input.trim())
  if (!extracted) return 'Could not parse URL'

  // Auto-redirect if data source doesn't match current page
  const isBetaPage = window.location.pathname.includes('/beta')
  if (extracted.sourceHint === 'beta' && !isBetaPage) {
    sessionStorage.setItem('solver_pending_import', input.trim())
    window.location.href = '/beta/solver'
    return true
  }
  if (extracted.sourceHint !== 'beta' && isBetaPage) {
    sessionStorage.setItem('solver_pending_import', input.trim())
    window.location.href = '/solver'
    return true
  }

  const result = decodeWynnBuilderHash(extracted.hash, extracted.sourceHint)
  if (!result) return 'Could not decode build hash'

  // Detect class from weapon
  let detectedClass = bs.classType
  const weaponId = result.itemIds[4]
  if (weaponId !== null) {
    const weaponItem = getItemById(weaponId)
    if (weaponItem?.classReq) detectedClass = weaponItem.classReq
  }
  if (result.detectedClassType) detectedClass = result.detectedClassType

  // Apply to builder store
  const {
    setClass, setLevel, setEquipment, setPowders, setSkillPoints,
    setActiveAbilityNodes, setAspects, setAspectTiers, setTome,
    saveCraftedItem, setCraftedSource,
  } = bs

  setClass(detectedClass)
  setLevel(result.level, getGameConstants(result.dataSource).maxLevel)

  // Clear all slots first
  for (const slot of OUR_SLOTS) setEquipment(slot, null)

  // Resolve weapon name for crafted item prefixes
  let weaponName: string | undefined
  const weaponCraftedSrc = result.craftedSourceData?.[4]
  if (weaponCraftedSrc) {
    try {
      const item = reconstructCraftedItem(weaponCraftedSrc, recipes, ingredients)
      weaponName = item?.displayName ?? item?.name
    } catch { /* ignore */ }
  } else if (weaponId !== null) {
    const item = getItemById(weaponId)
    weaponName = item?.displayName ?? item?.name
  }

  // Apply equipment
  for (let i = 0; i < 9; i++) {
    const slot = OUR_SLOTS[i]
    const craftedSrc = result.craftedSourceData?.[i]
    const itemId = result.itemIds[i]
    if (craftedSrc) {
      try {
        const prefix = i !== 4 ? weaponName : undefined
        const item = reconstructCraftedItem(craftedSrc, recipes, ingredients, prefix)
        if (item) {
          saveCraftedItem(item)
          setEquipment(slot, item)
          setCraftedSource(slot, craftedSrc)
          if (result.powders[i]?.length > 0)
            setPowders(slot, result.powders[i] as { element: import('../../data/items').Element; tier: number }[])
        }
      } catch { /* ignore */ }
    } else if (itemId !== null) {
      const item = getItemById(itemId)
      if (item) {
        setEquipment(slot, item)
        if (result.powders[i]?.length > 0)
          setPowders(slot, result.powders[i] as { element: import('../../data/items').Element; tier: number }[])
      }
    }
  }

  // Aspects
  if (result.aspectIds?.some(a => a !== null)) {
    const classAspectsData = ds.aspects.filter(a => a.class === detectedClass)
    const idToName = new Map(classAspectsData.map(a => [a.id, a.name]))
    const aspectNames = result.aspectIds.map(entry => entry ? (idToName.get(entry.id) ?? null) : null)
    const tiers = result.aspectIds.map(entry => entry ? entry.tier : 0)
    setAspects(aspectNames)
    setAspectTiers(tiers)
  }

  // Tomes
  const TOME_SLOT_KEYS: TomeSlot[] = [
    'weapon_tome_1', 'armor_tome_1',
    'guild_tome_1', 'guild_tome_2', 'guild_tome_3', 'guild_tome_4', 'guild_tome_5',
    'guild_tome_6', 'guild_tome_7',
  ]
  if (result.tomeIds?.some(t => t !== null)) {
    const idToTome = new Map(allTomes.map(t => [t.id, t.name]))
    for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
      const tomeId = result.tomeIds[i]
      const tomeName = tomeId !== null ? (idToTome.get(tomeId) ?? null) : null
      setTome(TOME_SLOT_KEYS[i], tomeName)
    }
  }

  // Ability tree
  if (result.atreeBits && result.atreeBits.length > 0) {
    const activeIds = decodeWBAtreeBits(result.atreeBits, detectedClass, atreeData)
    if (activeIds.length > 0) setActiveAbilityNodes(activeIds)
  }

  // Optimize skill points
  {
    const s = useBuildStore.getState()
    const tomeSP = getTomeSkillBonuses(s.tomes, allTomes)
    const guildSP = s.guildTomeSkillPoints
    setSkillPoints(optimizeSkillPoints(s.equipment, getMaxSkillPoints(result.level), {
      strength: guildSP.strength + tomeSP.strength,
      dexterity: guildSP.dexterity + tomeSP.dexterity,
      intelligence: guildSP.intelligence + tomeSP.intelligence,
      defense: guildSP.defense + tomeSP.defense,
      agility: guildSP.agility + tomeSP.agility,
    }))
  }

  // Now import from builder into solver
  const ok = handleImportFromBuilder()
  if (!ok) return 'Build imported but weapon missing'

  // Apply solver params from URL if present
  if (extracted.solverParams) {
    const sp = decodeSolverParams(extracted.solverParams)
    if (sp) {
      const ss = useSolverStore.getState()

      // Roll groups
      ss.setRollGroups(sp.rollGroups as RollGroups)

      // Build directions (5-bit mask: bit0=str, bit1=dex, bit2=int, bit3=def, bit4=agi)
      const dirs: BuildDirections = {
        strength: !!(sp.dirEnabled & 1),
        dexterity: !!(sp.dirEnabled & 2),
        intelligence: !!(sp.dirEnabled & 4),
        defense: !!(sp.dirEnabled & 8),
        agility: !!(sp.dirEnabled & 16),
      }
      ss.setBuildDirections(dirs)

      // Level range
      ss.setLevelMin(sp.lvlMin)
      ss.setLevelMax(sp.lvlMax)

      // No major IDs
      ss.setNoMajorIds(sp.nomaj)

      // Mana constraint
      ss.setManaEnabled(!sp.manaDisabled)

      // Allow downtime
      ss.setAllowDowntime(sp.dtime)

      // Guild tome mode
      if (sp.gtome === 1) ss.setGuildTomeMode('standard')
      else if (sp.gtome === 2) ss.setGuildTomeMode('rainbow')
      else ss.setGuildTomeMode('off')

      // Stat thresholds from restrictions
      const thresholds: StatThreshold[] = []
      for (const r of sp.restrictions) {
        const statKey = getRestrictionStatKey(r.statIndex)
        if (statKey) {
          thresholds.push({ stat: statKey, op: r.op === 0 ? 'ge' : 'le', value: r.value })
        }
      }
      ss.setThresholds(thresholds)

      // Combo rows from decoded binary
      // Note: We decode spell_node_id but can't fully resolve to spell names without atree context.
      // The combo rows will use spellIndex from the node ID (0=melee, 1-4=spells).
      if (sp.comboRows.length > 0) {
        const spells = ss.spells
        const comboRows = sp.comboRows.map((row, i) => {
          const spellIndex = row.spellNodeId <= 4 ? row.spellNodeId : 0
          const spell = spells.find(s => s.base_spell === spellIndex)
          return {
            id: `decoded_${Date.now()}_${i}`,
            spellIndex,
            spellName: spellIndex === 0 ? 'Melee' : (spell?.name ?? `Spell ${spellIndex}`),
            qty: row.qty || 1,
            manaExcl: row.manaExcl,
            dmgExcl: row.dmgExcl,
            dpsHitsOverride: row.hasHits ? row.hits : undefined,
            castTime: row.castTime,
            delay: row.delay,
          }
        })
        ss.setCombo(comboRows)
      }
    }
  }

  return true
}

export function handleImportFromBuilder() {
  const bs = useBuildStore.getState()
  const atreeData = useDataStore.getState().atreeData
  const tomes = useDataStore.getState().tomes
  const importFromBuilder = useSolverStore.getState().importFromBuilder

  if (!bs.equipment.weapon) return false

  // Resolve active nodes
  const classKey = bs.classType.charAt(0).toUpperCase() + bs.classType.slice(1)
  const allNodes: AbilityNode[] = (atreeData as Record<string, AbilityNode[]>)[classKey] ?? []
  const nodeById = new Map(allNodes.map(n => [n.id, n]))
  const activeNodes = bs.activeAbilityNodes.flatMap(id => {
    const n = nodeById.get(id)
    return n ? [n] : []
  })

  // Compute atree raw stat bonuses
  const atreeRawStatIds = computeNonToggleRawStatIdBonuses(activeNodes)

  // Compute pre-scale stats for stat_scaling
  const preScaleStats: Record<string, number> = {}
  const tomeIds = getTomeIdentifications(bs.tomes, tomes)
  const tomeSP = getTomeSkillBonuses(bs.tomes, tomes)
  for (const [k, v] of Object.entries(atreeRawStatIds)) preScaleStats[k] = (preScaleStats[k] || 0) + v
  for (const [k, v] of Object.entries(tomeIds)) preScaleStats[k] = (preScaleStats[k] || 0) + v

  // Apply atree effects
  const atreeResult = applyAtreeEffects(
    bs.classType, activeNodes, preScaleStats, bs.atreeToggles, bs.atreeSliders,
  )

  // Detect guild tome mode
  const gtTotal = Object.values(bs.guildTomeSkillPoints).reduce((a, b) => a + b, 0)
  let guildTomeMode: GuildTomeMode = 'off'
  if (gtTotal >= 25) guildTomeMode = 'rainbow'
  else if (gtTotal >= 20) guildTomeMode = 'standard'

  const buildName = bs.customBuildName || bs.buildName || ''

  // Build boost registry from atree
  const boostRegistry = buildBoostRegistryFromAtree(activeNodes)

  // Build health config for Blood Pact / buff states
  const atreeMap = abilityNodesToMap(activeNodes)
  const healthConfig = extractHealthConfig(atreeMap)

  // Collect active major IDs from equipped items
  const activeMajorIDs = new Set<string>()
  for (const item of Object.values(bs.equipment)) {
    if (item?.majorIds) {
      for (const mid of item.majorIds) activeMajorIDs.add(mid)
    }
  }

  importFromBuilder({
    classType: bs.classType,
    level: bs.level,
    weapon: bs.equipment.weapon,
    weaponPowders: bs.powders.weapon || [],
    buildName,
    radianceEnabled: bs.radianceEnabled,
    divineHonorEnabled: bs.divineHonorEnabled,
    warScreamEnabled: bs.warScreamEnabled,
    emboldCryEnabled: bs.emboldCryEnabled,
    vengefulSpiritEnabled: bs.vengefulSpiritEnabled,
    fortitudeEnabled: bs.fortitudeEnabled,
    eldritchCallEnabled: bs.eldritchCallEnabled,
    spells: atreeResult.spells,
    meleeSpell: atreeResult.meleeSpell,
    extraIdentifications: atreeResult.extraIdentifications,
    damMult: atreeResult.damMult,
    defMult: atreeResult.defMult,
    healMult: atreeResult.healMult,
    atreeRawStatIds,
    tomeIdentifications: tomeIds,
    tomeSkillBonuses: tomeSP,
    guildTomeMode,
    boostRegistry,
    healthConfig,
    atreeMerged: atreeMap,
    activeMajorIDs,
  })

  return true
}

function AtreeSummary() {
  const bs = useBuildStore.getState()
  const atreeData = useDataStore.getState().atreeData
  const classKey = bs.classType.charAt(0).toUpperCase() + bs.classType.slice(1)
  const allNodes: AbilityNode[] = (atreeData as Record<string, AbilityNode[]>)[classKey] ?? []
  const nodeById = new Map(allNodes.map(n => [n.id, n]))
  const activeNodes = bs.activeAbilityNodes.flatMap(id => {
    const n = nodeById.get(id)
    return n ? [n] : []
  })
  if (activeNodes.length === 0) return null

  // Group by archetype
  const archetypes = new Map<string, number>()
  for (const node of activeNodes) {
    const arch = node.archetype || 'Base'
    archetypes.set(arch, (archetypes.get(arch) || 0) + 1)
  }
  const archSummary = [...archetypes.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, count]) => `${name} ${count}`)
    .join(', ')

  return (
    <div className="flex items-center gap-1.5">
      <span className="text-[10px] text-text-dim">Atree:</span>
      <span className="text-[11px] text-text-muted truncate">
        {activeNodes.length} nodes ({archSummary})
      </span>
    </div>
  )
}

const POWDER_COLORS: Record<string, string> = {
  earth: '#00AA00',
  thunder: '#FFAA00',
  water: '#55AAFF',
  fire: '#FF5555',
  air: '#EEEEEE',
}

export function SolverConfig() {
  const imported = useSolverStore(s => s.imported)
  const classType = useSolverStore(s => s.classType)
  const level = useSolverStore(s => s.level)
  const weapon = useSolverStore(s => s.weapon)
  const weaponPowders = useSolverStore(s => s.weaponPowders)
  const buildName = useSolverStore(s => s.buildName)
  const spells = useSolverStore(s => s.spells)
  const guildTomeMode = useSolverStore(s => s.guildTomeMode)

  const [pasteValue, setPasteValue] = useState('')
  const [pasteError, setPasteError] = useState('')
  const dataLoaded = useDataStore(s => s.items.length > 0)

  // Auto-import pending URL after redirect (beta ↔ production)
  useEffect(() => {
    if (!dataLoaded) return
    const pending = sessionStorage.getItem('solver_pending_import')
    if (pending) {
      sessionStorage.removeItem('solver_pending_import')
      const result = handleImportFromURL(pending)
      if (result !== true) setPasteError(typeof result === 'string' ? result : '')
    }
  }, [dataLoaded])

  // Check if builder has a weapon equipped
  const builderWeapon = useBuildStore(s => s.equipment.weapon)

  function handlePasteImport() {
    if (!pasteValue.trim()) return
    setPasteError('')
    const result = handleImportFromURL(pasteValue.trim())
    if (result === true) {
      setPasteValue('')
    } else {
      setPasteError(result)
    }
  }

  if (!imported) {
    return (
      <GlassCard padding="sm">
        <div className="text-center py-6">
          <div className="text-text-muted text-sm mb-1">Import your build to optimize it</div>
          <div className="text-text-dim text-[11px] mb-4">
            The solver keeps your weapon & ability tree fixed and finds the best armor + accessories
          </div>
          <PillButton
            variant="primary"
            onClick={() => handleImportFromBuilder()}
            disabled={!builderWeapon}
          >
            {builderWeapon ? 'Import from Builder' : 'No weapon in Builder'}
          </PillButton>

          <div className="mt-4 pt-3 border-t border-border">
            <div className="text-text-dim text-[10px] mb-2">Or paste a WynnBuilder URL</div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={pasteValue}
                onChange={e => { setPasteValue(e.target.value); setPasteError('') }}
                onKeyDown={e => e.key === 'Enter' && handlePasteImport()}
                placeholder="https://wynnbuilder.github.io/builder/#..."
                className="flex-1 text-[11px] bg-bg-secondary border border-border rounded px-2 py-1.5 text-text-primary placeholder-text-dim/50 focus:border-glow-purple/40 focus:outline-none"
              />
              <PillButton variant="secondary" size="sm" onClick={handlePasteImport} disabled={!pasteValue.trim()}>
                Import
              </PillButton>
            </div>
            {pasteError && (
              <div className="text-[10px] text-red-400 mt-1">{pasteError}</div>
            )}
          </div>

          {!builderWeapon && (
            <div className="text-[10px] text-text-dim mt-2">
              Go to /builder, equip a weapon and set up your ability tree first
            </div>
          )}
        </div>
      </GlassCard>
    )
  }

  return (
    <GlassCard padding="sm">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-xs text-text-muted uppercase tracking-wider">Imported Build</h3>
        <div className="flex gap-1">
          <PillButton variant="ghost" size="sm" onClick={() => handleImportFromBuilder()}>
            Re-import
          </PillButton>
        </div>
      </div>

      {/* Build summary */}
      <div className="space-y-1.5">
        {buildName && (
          <div className="text-sm font-medium text-text-primary truncate">{buildName}</div>
        )}
        <div className="flex items-center gap-3 text-xs">
          <span className="text-text-secondary">{CLASS_LABELS[classType] || classType}</span>
          <span className="text-text-dim">Lv{level}</span>
          {guildTomeMode !== 'off' && (
            <span className="text-text-dim">Guild: {guildTomeMode}</span>
          )}
          <span className={`text-[10px] px-1.5 py-0.5 rounded ${window.location.pathname.includes('/beta') ? 'bg-yellow-500/20 text-yellow-300' : 'bg-green-500/20 text-green-300'}`}>
            {window.location.pathname.includes('/beta') ? 'BETA' : 'PROD'}
          </span>
        </div>
        {weapon && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-dim">Weapon:</span>
            <span
              className="text-xs font-medium truncate"
              style={{ color: RARITY_COLORS[weapon.rarity] || '#fff' }}
            >
              {weapon.name}
            </span>
            {weaponPowders.length > 0 && (
              <span className="flex gap-0.5 ml-1">
                {weaponPowders.map((p, i) => (
                  <span
                    key={i}
                    className="w-2 h-2 rounded-full inline-block"
                    style={{ backgroundColor: POWDER_COLORS[p.element] || '#888' }}
                    title={`${p.element} T${p.tier}`}
                  />
                ))}
              </span>
            )}
          </div>
        )}
        {spells.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-dim">Spells:</span>
            <span className="text-[11px] text-text-muted truncate">
              {spells.map(s => s.name).join(', ')}
            </span>
          </div>
        )}
        <AtreeSummary />
      </div>

      {/* Paste URL to re-import a different build */}
      <div className="mt-2 pt-2 border-t border-border/50">
        <div className="flex gap-1.5">
          <input
            type="text"
            value={pasteValue}
            onChange={e => { setPasteValue(e.target.value); setPasteError('') }}
            onKeyDown={e => e.key === 'Enter' && handlePasteImport()}
            placeholder="Paste WynnBuilder URL to switch build..."
            className="flex-1 text-[10px] bg-bg-secondary border border-border rounded px-2 py-1 text-text-primary placeholder-text-dim/50 focus:border-glow-purple/40 focus:outline-none"
          />
          <PillButton variant="ghost" size="sm" onClick={handlePasteImport} disabled={!pasteValue.trim()}>
            Load
          </PillButton>
        </div>
        {pasteError && (
          <div className="text-[10px] text-red-400 mt-1">{pasteError}</div>
        )}
      </div>
    </GlassCard>
  )
}
