import { useState, useMemo, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useLocation } from 'react-router-dom'
import { useDataSource } from '../../store/DataSourceContext'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import type { DataSource } from '../../store/dataStore'
import { useFavoritesStore } from '../../store/favoritesStore'
import { useProfileStore } from '../../store/profileStore'
import { fetchPublishedBuildById } from '../../lib/supabase'
import {
  encodeWynnBuilderHash, encodeWBAtreeBits, encodeWPBHash, compressWPBHash,
  decodeWPBHashAsync, extractWynnBuilderHash, decodeWynnBuilderHash,
  decodeWBAtreeBits, decodeCraftedWBHash, encodeCraftedWBHash,
} from '../../calc/encoding'
import type { WPBDecodeResult } from '../../calc/encoding'
import { reconstructCraftedItem } from '../../calc/crafting'
import { optimizeSkillPoints, MAX_SUPPORTED_MANUAL_SP } from '../../calc/skillpoints'
import { getMaxSkillPoints, getTomeSkillBonuses } from '../../calc/stats'
import { getGameConstants } from '../../data/powders'
import type { EquipmentSlot } from '../../store/buildStore'
import { publishBuild } from '../../lib/supabase'

const OUR_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots',
  'weapon', 'ring1', 'ring2', 'bracelet', 'necklace',
]

const TOME_SLOT_KEYS = [
  'weapon_tome_1', 'armor_tome_1',
  'guild_tome_1', 'guild_tome_2', 'guild_tome_3', 'guild_tome_4', 'guild_tome_5',
  'guild_tome_6', 'guild_tome_7', 'guild_tome_8', 'guild_tome_9', 'guild_tome_10',
  'guild_tome_11', 'guild_tome_12',
] as const

export function BuildShareBar() {
  const navigate = useNavigate()
  const location = useLocation()
  const dataSource = useDataSource()
  const routePath = dataSource === 'legacy' ? '/legacy' : '/builder'
  // Hash-based URL: /builder#HASH  (same style as WynnBuilder's /builder/#HASH)
  const urlBuildHash = location.hash.slice(1)
  const [copied, setCopied] = useState(false)
  const [wikiCopied, setWikiCopied] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showReset, setShowReset] = useState(false)
  const [showShareMenu, setShowShareMenu] = useState(false)
  const [showPublishForm, setShowPublishForm] = useState(false)
  const [publishDesc, setPublishDesc] = useState('')
  const [isPublishing, setIsPublishing] = useState(false)
  const [publishStatus, setPublishStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [publishError, setPublishError] = useState<string | null>(null)
  const shareBtnRef = useRef<HTMLButtonElement>(null)
  const [shareRect, setShareRect] = useState<DOMRect | null>(null)

  const [importUrl, setImportUrl] = useState('')
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [importWarnings, setImportWarnings] = useState<string[]>([])
  // Track the last hash we pushed so we don't re-decode our own URL updates
  const autoSyncedHash = useRef<string | null>(null)
  // Guard: initial URL hash captured at mount, and whether we've done the first decode
  const initialHashRef = useRef(location.hash.slice(1))
  const hasDecodedRef = useRef(false)
  const [hasDecoded, setHasDecoded] = useState(false)
  // Refs + positions for portal-rendered dropdowns (escape backdrop-filter stacking context)
  const resetBtnRef = useRef<HTMLButtonElement>(null)
  const importBtnRef = useRef<HTMLButtonElement>(null)
  const [resetRect, setResetRect] = useState<DOMRect | null>(null)
  const [importRect, setImportRect] = useState<DOMRect | null>(null)

  const hasBuild   = useFavoritesStore((s) => s.hasBuild)
  const addBuild   = useFavoritesStore((s) => s.addBuild)
  const removeBuild = useFavoritesStore((s) => s.removeBuild)
  const allBuilds  = useFavoritesStore((s) => s.builds)
  const userId = useProfileStore((s) => s.userId)
  const username = useProfileStore((s) => s.username)
  const isLoggedIn = useProfileStore((s) => s.isLoggedIn)
  const seqCanView = useProfileStore((s) => s.seqCanView)

  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const classType = useBuildStore((s) => s.classType)
  const level = useBuildStore((s) => s.level)
  const buildName = useBuildStore((s) => s.buildName)
  const aspects = useBuildStore((s) => s.aspects)
  const aspectTiers = useBuildStore((s) => s.aspectTiers)
  const tomes = useBuildStore((s) => s.tomes)
  const activeAbilityNodes = useBuildStore((s) => s.activeAbilityNodes)
  const craftedSources = useBuildStore((s) => s.craftedSources)
  const setEquipment = useBuildStore((s) => s.setEquipment)
  const setPowders = useBuildStore((s) => s.setPowders)
  const setSkillPoints = useBuildStore((s) => s.setSkillPoints)
  const setLevel = useBuildStore((s) => s.setLevel)

  const setBuildName = useBuildStore((s) => s.setBuildName)
  const setCustomBuildName = useBuildStore((s) => s.setCustomBuildName)
  const setAspects = useBuildStore((s) => s.setAspects)
  const setAspectTiers = useBuildStore((s) => s.setAspectTiers)
  const saveCraftedItem = useBuildStore((s) => s.saveCraftedItem)
  const setCraftedSource = useBuildStore((s) => s.setCraftedSource)
  const resetBuild = useBuildStore((s) => s.resetBuild)
  const getItemById = useDataStore((s) => s.getItemById)
  const isLoaded = useDataStore((s) => s.isLoaded)
  const atreeData = useDataStore((s) => s.atreeData)
  const allTomes = useDataStore((s) => s.tomes)
  const allAspects = useDataStore((s) => s.aspects)
  const setTome = useBuildStore((s) => s.setTome)

  // Encode in WynnBuilder binary format (cross-compatible with wynnbuilder.github.io)
  const buildHash = useMemo(() => {
    const itemIds = EQUIPMENT_SLOTS.map(slot => {
      const item = equipment[slot]
      if (!item || item.isCrafted) return null
      return item.id ?? null
    })
    // Prefer explicit per-slot source (set on WB/CR import) but fall back to the
    // craftSourceData embedded on the Item itself — crafted items picked from the
    // saved-crafted list go through setEquipment only and never populate craftedSources.
    const craftedSourceArray = EQUIPMENT_SLOTS.map(slot => {
      const explicit = craftedSources[slot]
      if (explicit) return explicit
      const item = equipment[slot]
      return item?.isCrafted ? item.craftSourceData ?? null : null
    })
    const powderArrays = EQUIPMENT_SLOTS.map(slot => powders[slot])

    // Resolve tome names → WB numeric IDs
    const tomeNameToId = new Map(allTomes.map(t => [t.name, t.id]))
    const tomeIds = TOME_SLOT_KEYS.map(slot => {
      const name = tomes[slot]
      if (!name) return null
      return tomeNameToId.get(name) ?? null
    })

    // Resolve aspect names → WB numeric IDs (class-scoped)
    const classAspects = allAspects.filter(a => a.class === classType)
    const aspectNameToId = new Map(classAspects.map(a => [a.name, a.id]))
    const aspectIds = aspects.slice(0, 5).map((name, i) => {
      if (!name) return null
      const id = aspectNameToId.get(name)
      if (id === undefined) return null
      return { id, tier: aspectTiers[i] || 0 }
    })

    // Encode active ability tree nodes as WB DFS bits
    const atreeBits = encodeWBAtreeBits(activeAbilityNodes, classType, atreeData)

    return encodeWynnBuilderHash({
      itemIds,
      craftedSources: craftedSourceArray,
      powders: powderArrays,
      skillPoints,
      level,
      tomeIds,
      aspectIds,
      atreeBits,
      dataSource,
    })
  }, [equipment, powders, skillPoints, level, classType, aspects, aspectTiers, tomes, activeAbilityNodes, craftedSources, allTomes, allAspects, atreeData, dataSource])

  // Encode in WPB format for the auto-sync URL.  WPB stores ability tree node
  // IDs directly (the `abn` array) instead of encoding them as lossy WB DFS
  // bits, which drop nodes that aren't reachable through active parents.
  const wpbHash = useMemo(() => {
    const items = EQUIPMENT_SLOTS.map(slot => equipment[slot])
    const powderArrays = EQUIPMENT_SLOTS.map(slot => powders[slot])
    const tomeNames = TOME_SLOT_KEYS.map(slot => tomes[slot])
    return encodeWPBHash({
      buildName,
      classType,
      level,
      items,
      powders: powderArrays,
      skillPoints,
      aspects,
      aspectTiers,
      tomes: tomeNames,
      activeAbilityNodes,
      dataSource,
    })
  }, [equipment, powders, skillPoints, level, classType, buildName, aspects, aspectTiers, tomes, activeAbilityNodes, dataSource])

  // Auto-sync URL with current build — only fires after initial decode to avoid
  // overwriting the original URL hash before we've had a chance to decode it.
  // Uses WB binary format for compact URLs (~100 chars). Build name in query param.
  useEffect(() => {
    if (!isLoaded || !hasDecoded) return
    autoSyncedHash.current = buildHash
    const url = new URL(window.location.href)
    url.hash = '#' + buildHash
    if (buildName) url.searchParams.set('name', buildName)
    else url.searchParams.delete('name')
    window.history.replaceState(null, '', url.toString())
  }, [buildHash, buildName, isLoaded, hasDecoded])

  // Redirect to the correct route if the decoded build's source doesn't match.
  // Only redirects legacy→builder (production hash on legacy page).
  // Never redirects builder→legacy — /builder accepts any hash so that
  // "Open with current data" works and shared legacy URLs still load.
  function redirectIfNeeded(detectedSource: DataSource | undefined, hash: string) {
    if (!detectedSource) return // unknown source — don't redirect
    const currentPath = location.pathname.replace(/\/$/, '') // normalize trailing slash
    // Only redirect: legacy page with a production hash → go to /builder
    if (currentPath === '/legacy' && detectedSource !== 'legacy') {
      navigate(`/builder/#${hash}`, { replace: true })
    }
  }

  // Initial URL decode — fires exactly once when data is ready.
  // Does NOT depend on urlBuildHash so URL changes from auto-sync can't re-trigger it.
  useEffect(() => {
    if (!isLoaded || hasDecodedRef.current) return
    hasDecodedRef.current = true
    const hash = location.hash.slice(1)
    if (hash && hash.length <= 4000) {
      const applyNameFromUrl = () => {
        const nameFromUrl = new URLSearchParams(location.search).get('name')
        if (nameFromUrl) {
          setBuildName(nameFromUrl)
          setCustomBuildName(nameFromUrl)
          const cleanUrl = new URL(window.location.href)
          cleanUrl.searchParams.delete('name')
          window.history.replaceState(null, '', cleanUrl.toString())
        }
      }
      // Short link: ID:uuid → fetch published build hash, then decode
      if (hash.startsWith('ID:')) {
        const buildId = hash.substring(3)
        fetchPublishedBuildById(buildId).then(pb => {
          if (pb?.hash) {
            // Replace URL hash with the actual build hash
            window.history.replaceState(null, '', '#' + pb.hash)
            if (pb.hash.startsWith('WPB1:') || pb.hash.startsWith('WPB2:')) {
              decodeWPBHashAsync(pb.hash).then(r => {
                if (r) { redirectIfNeeded(r.dataSource, pb.hash); applyWPBResult(r) }
                if (pb.name) { setBuildName(pb.name); setCustomBuildName(pb.name) }
                setHasDecoded(true)
              })
            } else {
              const r = decodeWynnBuilderHash(pb.hash)
              if (r) { redirectIfNeeded(r.dataSource, pb.hash); applyWBResult(r) }
              if (pb.name) { setBuildName(pb.name); setCustomBuildName(pb.name) }
              setHasDecoded(true)
            }
          } else {
            setHasDecoded(true)
          }
        })
        return
      }
      if (hash.startsWith('WPB1:') || hash.startsWith('WPB2:')) {
        decodeWPBHashAsync(hash).then(r => {
          if (r) {
            redirectIfNeeded(r.dataSource, hash)
            applyWPBResult(r)
          }
          applyNameFromUrl()
          setHasDecoded(true)
        })
        return
      } else {
        const r = decodeWynnBuilderHash(hash)
        if (r) {
          redirectIfNeeded(r.dataSource, hash)
          applyWBResult(r)
        }
      }
      applyNameFromUrl()
    }
    setHasDecoded(true)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded])

  // Subsequent navigation — user clicks a Recent build or pastes an external link.
  // Skips the initial startup hash (already handled above) and our own auto-sync writes.
  useEffect(() => {
    if (!isLoaded || !hasDecoded) return
    if (!urlBuildHash || urlBuildHash === autoSyncedHash.current) return
    if (urlBuildHash === initialHashRef.current) return  // startup hash already decoded
    const scrollY = window.scrollY
    const restoreScroll = () => requestAnimationFrame(() => window.scrollTo(0, scrollY))
    if (urlBuildHash.startsWith('WPB1:') || urlBuildHash.startsWith('WPB2:')) {
      decodeWPBHashAsync(urlBuildHash).then(r => {
        if (r) {
          redirectIfNeeded(r.dataSource, urlBuildHash)
          applyWPBResult(r)
          restoreScroll()
        }
      })
      return
    }
    const r = decodeWynnBuilderHash(urlBuildHash)
    if (r) {
      redirectIfNeeded(r.dataSource, urlBuildHash)
      applyWBResult(r)
      restoreScroll()
    }
    // Apply build name from ?name= query param (used by share links)
    const nameFromUrl = new URLSearchParams(location.search).get('name')
    if (nameFromUrl) {
      setBuildName(nameFromUrl)
      setCustomBuildName(nameFromUrl)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, hasDecoded, urlBuildHash])

  function applyWPBResult(result: WPBDecodeResult) {
    setBuildName(result.buildName)
    // Preserve the imported name — don't let autoName override it.
    // Use null (auto-naming) only when buildName is empty.
    setCustomBuildName(result.buildName || null)
    // Set class AND ability nodes atomically to prevent the tree component
    // from seeing the intermediate empty state (setClass clears activeAbilityNodes)
    const abilityNodes = result.activeAbilityNodes?.length ? result.activeAbilityNodes : []
    useBuildStore.setState({
      classType: result.classType,
      aspects: result.aspects.length > 0 ? result.aspects : Array(5).fill(null),
      aspectTiers: result.aspectTiers.length > 0 ? result.aspectTiers : Array(5).fill(0),
      activeAbilityNodes: abilityNodes,
      atreeToggles: {},
      atreeSliders: {},
    })
    setLevel(result.level, getGameConstants(result.dataSource).maxLevel)
    // Tomes
    if (result.tomes) {
      for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
        setTome(TOME_SLOT_KEYS[i], result.tomes[i] ?? null)
      }
    }
    for (const slot of OUR_SLOTS) setEquipment(slot, null)
    const { recipes, ingredients } = useDataStore.getState()
    // Pre-resolve weapon name for crafted item naming
    let weaponName: string | undefined
    const weaponCraftSrc = result.craftedSourceData?.[4]
    if (weaponCraftSrc) {
      const w = reconstructCraftedItem(weaponCraftSrc, recipes, ingredients)
      weaponName = w?.displayName ?? w?.name
    } else if (result.craftedItems[4]) {
      weaponName = result.craftedItems[4].displayName ?? result.craftedItems[4].name
    } else if (result.itemIds[4] !== null) {
      const w = getItemById(result.itemIds[4])
      weaponName = w?.displayName ?? w?.name
    }
    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const craftedItem = result.craftedItems[i]
      const craftSrc = result.craftedSourceData?.[i]
      const itemId = result.itemIds[i]
      if (craftSrc) {
        // Compact craft source — reconstruct from recipe/ingredient data
        const prefix = i !== 4 ? weaponName : undefined
        const item = reconstructCraftedItem(craftSrc, recipes, ingredients, prefix)
        if (item) {
          saveCraftedItem(item)
          setEquipment(slot, item)
          setCraftedSource(slot, craftSrc)
          if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i])
          if (i === 4) weaponName = item.displayName ?? item.name
        }
      } else if (craftedItem) {
        saveCraftedItem(craftedItem)
        setEquipment(slot, craftedItem)
        if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i])
        if (i === 4) weaponName = craftedItem.displayName ?? craftedItem.name
      } else if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i])
          if (i === 4) weaponName = item.displayName ?? item.name
        }
      }
    }
    // Preserve stored manual skill points from our own format as long as they stay
    // within the builder's supported per-skill input range.
    const storedValues = Object.values(result.skillPoints)
    const hasStoredSkillPoints = storedValues.some(value => value > 0)
    const withinSupportedCap = storedValues.every(value => value <= MAX_SUPPORTED_MANUAL_SP)
    if (hasStoredSkillPoints && withinSupportedCap) {
      setSkillPoints(result.skillPoints)
    } else {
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

    // Apply link name from SEQ / Browse navigation (after weapon is resolved)
    applyLinkName(weaponName)
  }

  /** If the user navigated here from SEQ / Browse with a link label, build a name
   *  that prepends the weapon name when it's not already present in the label. */
  function applyLinkName(weaponName: string | undefined) {
    const linkName = (location.state as { linkName?: string } | null)?.linkName
    if (!linkName) return
    // Clear the state so refreshing the page doesn't re-apply
    window.history.replaceState(null, '', window.location.href)
    if (weaponName && !linkName.toLowerCase().includes(weaponName.toLowerCase())) {
      const name = `${weaponName} - ${linkName}`
      setBuildName(name)
      setCustomBuildName(name)
    } else {
      setBuildName(linkName)
      setCustomBuildName(linkName)
    }
  }

  function applyWBResult(result: import('../../calc/encoding').WynnBuilderImportResult) {
    setCustomBuildName(null)  // reset to auto-naming on load
    const warnings: string[] = []
    let detectedClass = classType
    const { recipes, ingredients } = useDataStore.getState()

    // Pre-resolve weapon name to use as prefix for other crafted items
    let weaponName: string | undefined
    const weaponId = result.itemIds[4]
    const weaponCraftedSrc = result.craftedSourceData?.[4]
    if (weaponCraftedSrc) {
      try {
        const weaponItem = reconstructCraftedItem(weaponCraftedSrc, recipes, ingredients)
        weaponName = weaponItem?.displayName ?? weaponItem?.name
        if (!weaponItem) warnings.push('Crafted weapon could not be reconstructed (recipe or ingredients may have changed)')
      } catch { warnings.push('Crafted weapon failed to reconstruct') }
    } else if (weaponId !== null) {
      const weaponItem = getItemById(weaponId)
      if (weaponItem?.classReq) detectedClass = weaponItem.classReq
      weaponName = weaponItem?.displayName ?? weaponItem?.name
      if (!weaponItem) warnings.push(`Weapon (ID ${weaponId}) not found in current data`)
    }
    // Custom weapons don't have an item ID or crafted source — use class extracted from binary blob
    if (result.detectedClassType) detectedClass = result.detectedClassType

    // Set class AND ability nodes atomically to prevent the tree component
    // from seeing the intermediate empty state (setClass clears activeAbilityNodes)
    {
      const atreeIds = (result.atreeBits && result.atreeBits.length > 0)
        ? decodeWBAtreeBits(result.atreeBits, detectedClass, atreeData)
        : []
      if (atreeIds.length === 0 && result.atreeBits?.some(b => b === 1)) {
        warnings.push('Ability tree could not be decoded (tree structure may have changed)')
      }
      useBuildStore.setState({
        classType: detectedClass,
        aspects: Array(5).fill(null),
        aspectTiers: Array(5).fill(0),
        activeAbilityNodes: atreeIds,
        atreeToggles: {},
        atreeSliders: {},
      })
    }
    setLevel(result.level, getGameConstants(result.dataSource).maxLevel)
    for (const slot of OUR_SLOTS) setEquipment(slot, null)
    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const craftedSrc = result.craftedSourceData?.[i]
      const itemId = result.itemIds[i]
      if (craftedSrc) {
        try {
          // Non-weapon crafteds use the weapon name as prefix; weapon uses ingredient fallback
          const prefix = i !== 4 ? weaponName : undefined
          const item = reconstructCraftedItem(craftedSrc, recipes, ingredients, prefix)
          if (item) {
            saveCraftedItem(item)
            setEquipment(slot, item)
            // Store source data so we can re-encode back to WB format
            setCraftedSource(slot, craftedSrc)
            if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i] as { element: import('../../data/items').Element; tier: number }[])
          } else {
            warnings.push(`Crafted ${slot} could not be reconstructed`)
          }
        } catch { warnings.push(`Crafted ${slot} failed to reconstruct`) }
      } else if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i] as { element: import('../../data/items').Element; tier: number }[])
        } else {
          warnings.push(`${slot} item (ID ${itemId}) not found in current data`)
        }
      }
    }

    // Aspects — map WynnBuilder aspect IDs to our aspect names + tiers
    if (result.aspectIds?.some(a => a !== null)) {
      const { aspects: allAspectsData } = useDataStore.getState()
      const classAspectsData = allAspectsData.filter(a => a.class === detectedClass)
      const idToName = new Map(classAspectsData.map(a => [a.id, a.name]))
      const aspectNames = result.aspectIds.map(entry => entry ? (idToName.get(entry.id) ?? null) : null)
      const tiers = result.aspectIds.map(entry => entry ? entry.tier : 0)
      const missingAspects = result.aspectIds.filter(entry => entry && !idToName.has(entry.id)).length
      if (missingAspects > 0) warnings.push(`${missingAspects} aspect(s) not found in current data`)
      setAspects(aspectNames)
      setAspectTiers(tiers)
    }

    // Tomes — map WynnBuilder tome IDs to our tome names
    if (result.tomeIds?.some(t => t !== null)) {
      const { tomes: allTomesData } = useDataStore.getState()
      const idToTome = new Map(allTomesData.map(t => [t.id, t.name]))
      let missingTomes = 0
      for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
        const tomeId = result.tomeIds[i]
        const tomeName = tomeId !== null ? (idToTome.get(tomeId) ?? null) : null
        if (tomeId !== null && !tomeName) missingTomes++
        setTome(TOME_SLOT_KEYS[i], tomeName)
      }
      if (missingTomes > 0) warnings.push(`${missingTomes} tome(s) not found in current data`)
    }

    setImportWarnings(warnings)
    // WB binary format encodes finalSp (manual + item bonuses combined),
    // NOT just manual SP. Always use the optimizer to find the correct
    // minimum manual assignment for the equipped items.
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

    // Apply link name from SEQ / Browse navigation (after weapon is resolved)
    applyLinkName(weaponName)
  }

  // Map crafted item type → equipment slot (ring fills ring1 first, then ring2)
  function crafterTypeToSlot(type: string): EquipmentSlot | null {
    switch (type) {
      case 'helmet':    return 'helmet'
      case 'chestplate': return 'chestplate'
      case 'leggings':  return 'leggings'
      case 'boots':     return 'boots'
      case 'spear': case 'bow': case 'wand': case 'dagger': case 'relik': return 'weapon'
      case 'ring':      return !equipment.ring1 ? 'ring1' : 'ring2'
      case 'bracelet':  return 'bracelet'
      case 'necklace':  return 'necklace'
      default:          return null
    }
  }

  // Shared import logic — returns true if successfully imported (or async import started)
  function doImport(input: string): boolean {
    if (!input) return false
    // Save scroll position — re-renders after import can shift the page
    const scrollY = window.scrollY
    const restoreScroll = () => requestAnimationFrame(() => window.scrollTo(0, scrollY))
    // Extract fragment from a full URL (e.g. http://localhost:5957/builder/#WPB1:...)
    const fragment = input.includes('#') ? input.slice(input.indexOf('#') + 1) : input
    if (fragment.startsWith('WPB1:') || fragment.startsWith('WPB2:')) {
      decodeWPBHashAsync(fragment).then(wpbResult => {
        if (wpbResult) {
          redirectIfNeeded(wpbResult.dataSource, fragment)
          applyWPBResult(wpbResult)
          restoreScroll()
        }
      })
      return true
    }
    // WynnBuilder crafter URL (wynnbuilder.github.io/crafter/#HASH) or bare CR- hash
    const crafterUrlMatch = input.match(/crafter\/#([A-Za-z0-9+-]+)/)
    const crafterHash = crafterUrlMatch?.[1] ?? (input.startsWith('CR-') ? input : null)
    if (crafterHash) {
      const { recipes, ingredients } = useDataStore.getState()
      const src = decodeCraftedWBHash(crafterHash)
      if (src) {
        const item = reconstructCraftedItem(src, recipes, ingredients)
        if (item) {
          saveCraftedItem(item)
          const slot = crafterTypeToSlot(item.type)
          if (slot) {
            setEquipment(slot, item)
            setCraftedSource(slot, src)
          }
          restoreScroll()
          return true
        }
      }
    }
    const extracted = extractWynnBuilderHash(input)
    if (extracted) {
      const result = decodeWynnBuilderHash(extracted.hash, extracted.isBeta)
      if (result) {
        redirectIfNeeded(result.dataSource, extracted.hash)
        applyWBResult(result)
        restoreScroll()
        return true
      }
    }
    return false
  }

  const isSaved = hasBuild(wpbHash)
  const atLimit = allBuilds.length >= 200
  function handleSave() {
    if (isSaved) {
      const found = allBuilds.find((b) => b.hash === wpbHash)
      if (found) removeBuild(found.id, userId)
    } else {
      if (atLimit) return
      addBuild({ name: buildName, hash: wpbHash, classType, level, dataSource }, userId)
    }
  }

  async function handleCopy() {
    const url = new URL(window.location.href)
    if (buildName) url.searchParams.set('name', buildName)
    const shareUrl = url.toString()
    try { await navigator.clipboard.writeText(shareUrl) } catch {
      const input = document.createElement('input')
      input.value = shareUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  async function handleCopyLong() {
    const compressed = await compressWPBHash(wpbHash)
    const url = new URL(window.location.href)
    url.hash = '#' + compressed
    if (buildName) url.searchParams.set('name', buildName)
    const shareUrl = url.toString()
    try { await navigator.clipboard.writeText(shareUrl) } catch {
      const input = document.createElement('input')
      input.value = shareUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function handleShareToggle() {
    if (!showShareMenu && shareBtnRef.current) {
      setShareRect(shareBtnRef.current.getBoundingClientRect())
    }
    setShowShareMenu(v => !v)
    setShowPublishForm(false)
    setPublishStatus('idle')
    setPublishError(null)
    setShowReset(false)
    setShowImport(false)
  }

  const handlePublishSubmit = useCallback(async () => {
    if (!userId) { setPublishError('Sign in to publish.'); return }
    setIsPublishing(true)
    setPublishError(null)
    try {
      await publishBuild(userId, username ?? 'Anonymous', {
        authorName: username ?? 'Anonymous',
        name: buildName,
        hash: wpbHash,
        classType,
        level,
        tags: [],
        description: publishDesc.trim(),
        weaponName: equipment.weapon ? (equipment.weapon.displayName ?? equipment.weapon.name) : undefined,
      })
      setPublishStatus('success')
      setTimeout(() => { setShowShareMenu(false); setShowPublishForm(false); setPublishStatus('idle'); setPublishDesc('') }, 2000)
    } catch (e) {
      setPublishError(e instanceof Error ? e.message : 'Failed to publish.')
    } finally {
      setIsPublishing(false)
    }
  }, [userId, username, buildName, wpbHash, classType, level, publishDesc, equipment.weapon])

  function handleResetToggle() {
    if (!showReset && resetBtnRef.current) {
      setResetRect(resetBtnRef.current.getBoundingClientRect())
    }
    setShowReset(v => !v)
    setShowImport(false)
  }

  function handleExportWB() {
    const wbUrl = dataSource === 'legacy'
      ? `https://wynnbuilder.github.io/builder/#${buildHash}`
      : `https://wynnbuilder-beta.github.io/builder/#${buildHash}`
    window.open(wbUrl, '_blank', 'noopener,noreferrer')
  }

  async function handleExportWiki() {
    // Wiki slot order: helmet, chestplate, leggings, boots, ring1, ring2, bracelet, necklace, weapon
    // Our slot order:  helmet(0), chestplate(1), leggings(2), boots(3), weapon(4), ring1(5), ring2(6), bracelet(7), necklace(8)
    const wikiSlotIndices = [0, 1, 2, 3, 5, 6, 7, 8, 4] // our indices in wiki order
    const slotCssClasses = ['slot-h', 'slot-c', 'slot-l', 'slot-b', 'slot-r', 'slot-r', 'slot-b', 'slot-n', 'slot-w']
    const powderableOurIndices = new Set([0, 1, 2, 3, 4]) // helmet, chestplate, leggings, boots, weapon
    const elementToPowderClass: Record<string, string> = { earth: 'p-e', thunder: 'p-t', water: 'p-w', fire: 'p-f', air: 'p-a' }

    const name = buildName || 'Unnamed Build'
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

    let slotsHtml = ''
    for (let wi = 0; wi < 9; wi++) {
      const ourIdx = wikiSlotIndices[wi]
      const slot = OUR_SLOTS[ourIdx]
      const item = equipment[slot]
      const cssClass = slotCssClasses[wi]

      let itemDisplay: string
      if (!item) {
        itemDisplay = 'Empty'
      } else if (item.isCrafted) {
        // Try to generate a crafter link for crafted items
        const src = craftedSources[slot]
        const displayName = item.displayName ?? item.name
        if (src) {
          const crafterHash = encodeCraftedWBHash(src)
          itemDisplay = `<a href="${window.location.origin}/crafter/#${crafterHash}" target="_blank">${displayName}</a>`
        } else {
          itemDisplay = displayName
        }
      } else {
        itemDisplay = item.displayName ?? item.name
      }

      // Powder divs for powderable slots
      let powderHtml = ''
      if (powderableOurIndices.has(ourIdx)) {
        const slotPowders = powders[slot] ?? []
        for (const p of slotPowders) {
          const pClass = elementToPowderClass[p.element] ?? 'p-e'
          powderHtml += `\n      <div class="powder ${pClass}${p.tier}"><br></div>`
        }
      }

      slotsHtml += `    <li class="build-slot ${cssClass}">${itemDisplay}${powderHtml}\n    </li>\n    <li>   </li>\n`
    }

    // Remove trailing empty <li> spacer
    slotsHtml = slotsHtml.replace(/ {4}<li> {3}<\/li>\n$/, '')

    const html = `<div class="build-card" id="bkmrk-${slug}">
  <span class="build-card-desc">
    <a class="build-card-title" href="${window.location.origin}${routePath}/#${wpbHash}" target="_blank">${name}</a><br>
  </span>
  <ol class="build-slots">
${slotsHtml}  </ol>
</div>`

    try { await navigator.clipboard.writeText(html) } catch {
      const ta = document.createElement('textarea')
      ta.value = html
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setWikiCopied(true)
    setTimeout(() => setWikiCopied(false), 2000)
  }

  // Click Import → try clipboard first; fall back to input panel
  async function handleImportClick() {
    try {
      const text = (await navigator.clipboard.readText()).trim()
      if (text && doImport(text)) {
        setImportStatus('success')
        setTimeout(() => setImportStatus('idle'), 2000)
        return
      }
      // Clipboard had content but wasn't a valid build — pre-fill the input
      if (text) setImportUrl(text)
    } catch {
      // Clipboard permission denied or unavailable — fall through
    }
    if (!showImport && importBtnRef.current) {
      setImportRect(importBtnRef.current.getBoundingClientRect())
    }
    setShowImport((v) => !v)
    setShowReset(false)
  }

  function handleImportSubmit() {
    const input = importUrl.trim()
    if (doImport(input)) {
      setImportStatus('success')
      setImportUrl('')
      setShowImport(false)
      setTimeout(() => setImportStatus('idle'), 2000)
    } else {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 2000)
    }
  }

  // Auto-dismiss import warnings after 8 seconds
  useEffect(() => {
    if (importWarnings.length === 0) return
    const t = setTimeout(() => setImportWarnings([]), 8000)
    return () => clearTimeout(t)
  }, [importWarnings])

  return (
    <div className="flex items-center gap-2">
      {/* Import warnings banner */}
      {importWarnings.length > 0 && createPortal(
        <div
          className="fixed top-16 left-1/2 z-50 -translate-x-1/2 glass-strong rounded-xl px-5 py-3 text-sm text-amber-400 shadow-glow-md max-w-md cursor-pointer"
          onClick={() => setImportWarnings([])}
        >
          <div className="font-medium mb-1">Build loaded with warnings:</div>
          {importWarnings.map((w, i) => <div key={i} className="text-amber-400/80 text-xs">- {w}</div>)}
        </div>,
        document.body
      )}
      {/* Star / Save to Library */}
      <button
        onClick={handleSave}
        disabled={!isSaved && atLimit}
        title={!isSaved && atLimit ? 'Build limit reached (200/200)' : isSaved ? 'Remove from Library' : 'Save to Library'}
        className={`px-2.5 py-1.5 rounded-full text-sm transition-all ${
          !isSaved && atLimit
            ? 'text-text-muted/50 border border-border/50 cursor-not-allowed opacity-50'
            : isSaved
            ? 'text-yellow-400 bg-yellow-400/10 border border-yellow-400/25 hover:bg-yellow-400/20 cursor-pointer'
            : 'text-text-muted border border-border hover:text-yellow-400 hover:border-yellow-400/25 hover:bg-yellow-400/10 cursor-pointer'
        }`}
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill={isSaved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
          <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
        </svg>
      </button>

      {/* Reset button with confirm */}
      <button
        ref={resetBtnRef}
        onClick={handleResetToggle}
        className="px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-red-400 hover:border-red-400/25 hover:bg-red-400/10 transition-all cursor-pointer"
      >
        Reset
      </button>
      {showReset && resetRect && createPortal(
        <>
          {/* Backdrop to close on outside click */}
          <div className="fixed inset-0 z-[9998]" onClick={() => setShowReset(false)} />
          <div
            className="glass-strong rounded-xl p-3 w-52 border border-border"
            style={{
              position: 'fixed',
              top: resetRect.bottom + 8,
              right: window.innerWidth - resetRect.right,
              zIndex: 9999,
            }}
          >
            <div className="text-xs font-medium text-text-primary mb-1">Reset build?</div>
            <div className="text-xs text-text-muted mb-3">All gear, skills, tomes, and aspects will be cleared.</div>
            <div className="flex gap-2">
              <button
                onClick={() => { resetBuild(); setShowReset(false) }}
                className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors cursor-pointer"
              >
                Reset
              </button>
              <button
                onClick={() => setShowReset(false)}
                className="flex-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-surface hover:bg-surface-hover text-text-secondary transition-colors cursor-pointer border border-border"
              >
                Cancel
              </button>
            </div>
          </div>
        </>,
        document.body
      )}

      <button
        ref={shareBtnRef}
        onClick={handleShareToggle}
        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
          copied || wikiCopied
            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
            : publishStatus === 'success'
            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
            : showShareMenu
            ? 'bg-glow-purple/25 text-glow-purple border border-glow-purple/40'
            : 'bg-glow-purple/15 text-glow-purple border border-glow-purple/25 hover:bg-glow-purple/25'
        }`}
      >
        {copied ? 'Copied!' : wikiCopied ? 'Wiki copied!' : publishStatus === 'success' ? 'Published!' : 'Share'}
      </button>
      {showShareMenu && shareRect && createPortal(
        <>
          <div className="fixed inset-0 z-[9998] backdrop-blur-sm bg-black/20" onClick={() => { setShowShareMenu(false); setShowPublishForm(false) }} />
          <div
            className="glass-strong rounded-xl border border-border overflow-hidden"
            style={{
              position: 'fixed',
              top: shareRect.bottom + 8,
              right: window.innerWidth - shareRect.right,
              zIndex: 9999,
              minWidth: showPublishForm ? 260 : 160,
            }}
          >
            {!showPublishForm ? (
              <div className="py-1">
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleCopy(); setShowShareMenu(false) }}
                  className="w-full text-left px-4 py-2 text-xs text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors cursor-pointer flex items-center gap-2"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                  </svg>
                  Copy link
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleCopyLong(); setShowShareMenu(false) }}
                  className="w-full text-left px-4 py-2 text-xs text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors cursor-pointer flex items-center gap-2"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
                  </svg>
                  Copy long link
                  <span className="text-[10px] text-text-muted ml-auto">embeds gear</span>
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setShowPublishForm(true) }}
                  className="w-full text-left px-4 py-2 text-xs text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors cursor-pointer flex items-center gap-2"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>
                  </svg>
                  Share publicly
                </button>
                {seqCanView && (
                  <button
                    type="button"
                    onClick={(e) => { e.stopPropagation(); handleExportWiki(); setShowShareMenu(false) }}
                    className="w-full text-left px-4 py-2 text-xs text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-colors cursor-pointer flex items-center gap-2"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>
                    </svg>
                    Wiki HTML
                  </button>
                )}
              </div>
            ) : (
              <div className="p-3" onClick={e => e.stopPropagation()}>
                <div className="text-xs font-medium text-text-primary mb-2.5">Share publicly</div>
                {!isLoggedIn ? (
                  <p className="text-xs text-text-muted">Sign in to publish builds to the community.</p>
                ) : (
                  <>
                    <textarea
                      value={publishDesc}
                      onChange={e => setPublishDesc(e.target.value)}
                      placeholder="Description (optional)"
                      rows={2}
                      className="w-full bg-surface border border-border rounded-lg px-2.5 py-1.5 text-xs text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors resize-none mb-2"
                    />
                    {publishError && <p className="text-[10px] text-error mb-2">{publishError}</p>}
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowPublishForm(false)}
                        className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-surface border border-border text-text-secondary hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        Back
                      </button>
                      <button
                        type="button"
                        onClick={handlePublishSubmit}
                        disabled={isPublishing}
                        className="flex-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-glow-purple/20 text-glow-purple hover:bg-glow-purple/30 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {isPublishing ? 'Publishing…' : 'Publish'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </>,
        document.body
      )}

      <button
        onClick={() => navigate(`/compare?a=${encodeURIComponent(wpbHash)}`)}
        title="Compare with another build"
        className="px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary"
      >
        Compare
      </button>

      <button
        onClick={handleExportWB}
        className="px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary"
        title="Open in WynnBuilder"
      >
        WynnBuilder
      </button>

      <button
        ref={importBtnRef}
        onClick={handleImportClick}
        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
          importStatus === 'success'
            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
            : importStatus === 'error'
            ? 'bg-red-500/20 text-red-400 border border-red-500/30'
            : 'bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary'
        }`}
      >
        {importStatus === 'success' ? 'Imported!' : importStatus === 'error' ? 'Invalid' : 'Import'}
      </button>
      {showImport && importRect && createPortal(
        <>
          <div className="fixed inset-0 z-[9998]" onClick={() => setShowImport(false)} />
          <div
            className="glass-strong rounded-xl p-3 w-80 border border-border"
            style={{
              position: 'fixed',
              top: importRect.bottom + 8,
              right: window.innerWidth - importRect.right,
              zIndex: 9999,
            }}
          >
            <div className="text-xs text-text-muted mb-2">Paste WynnBuilder URL or hash</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={importUrl}
                onChange={(e) => { setImportUrl(e.target.value); setImportStatus('idle') }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleImportSubmit(); if (e.key === 'Escape') setShowImport(false) }}
                placeholder="wynnbuilder.github.io/builder/#..."
                className="flex-1 bg-surface border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary placeholder-text-muted font-mono outline-none focus:border-glow-purple/50 transition-colors"
                autoFocus
              />
              <button
                onClick={handleImportSubmit}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
                  importStatus === 'success' ? 'bg-green-500/20 text-green-400'
                  : importStatus === 'error' ? 'bg-red-500/20 text-red-400'
                  : 'bg-glow-purple/20 text-glow-purple hover:bg-glow-purple/30'
                }`}
              >
                {importStatus === 'success' ? 'Done!' : importStatus === 'error' ? 'Invalid' : 'Go'}
              </button>
            </div>
          </div>
        </>,
        document.body
      )}
    </div>
  )
}
