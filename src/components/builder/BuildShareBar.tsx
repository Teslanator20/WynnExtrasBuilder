import { useState, useMemo, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { useFavoritesStore } from '../../store/favoritesStore'
import {
  encodeWPBHash, decodeWPBHash,
  extractWynnBuilderHash, decodeWynnBuilderHash,
  decodeWBAtreeBits,
} from '../../calc/encoding'
import type { WPBDecodeResult } from '../../calc/encoding'
import { reconstructCraftedItem } from '../../calc/crafting'
import type { EquipmentSlot } from '../../store/buildStore'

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
  const { buildHash: urlBuildHash } = useParams<{ buildHash: string }>()
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [showReset, setShowReset] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle')
  // Track the last hash we pushed so we don't re-decode our own URL updates
  const autoSyncedHash = useRef<string | null>(null)

  const hasBuild   = useFavoritesStore((s) => s.hasBuild)
  const addBuild   = useFavoritesStore((s) => s.addBuild)
  const removeBuild = useFavoritesStore((s) => s.removeBuild)
  const allBuilds  = useFavoritesStore((s) => s.builds)

  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const classType = useBuildStore((s) => s.classType)
  const level = useBuildStore((s) => s.level)
  const buildName = useBuildStore((s) => s.buildName)
  const aspects = useBuildStore((s) => s.aspects)
  const tomes = useBuildStore((s) => s.tomes)
  const activeAbilityNodes = useBuildStore((s) => s.activeAbilityNodes)
  const setEquipment = useBuildStore((s) => s.setEquipment)
  const setPowders = useBuildStore((s) => s.setPowders)
  const setSkillPoints = useBuildStore((s) => s.setSkillPoints)
  const setLevel = useBuildStore((s) => s.setLevel)
  const setClass = useBuildStore((s) => s.setClass)
  const setBuildName = useBuildStore((s) => s.setBuildName)
  const setAspects = useBuildStore((s) => s.setAspects)
  const setActiveAbilityNodes = useBuildStore((s) => s.setActiveAbilityNodes)
  const saveCraftedItem = useBuildStore((s) => s.saveCraftedItem)
  const resetBuild = useBuildStore((s) => s.resetBuild)
  const getItemById = useDataStore((s) => s.getItemById)
  const isLoaded = useDataStore((s) => s.isLoaded)
  const atreeData = useDataStore((s) => s.atreeData)
  const setTome = useBuildStore((s) => s.setTome)

  // Encode in WPB1 format (supports crafted items + build name + aspects + tomes + ability tree)
  const buildHash = useMemo(() => {
    const items = EQUIPMENT_SLOTS.map(slot => equipment[slot])
    const powderArrays = EQUIPMENT_SLOTS.map(slot => powders[slot])
    const tomeArray = TOME_SLOT_KEYS.map(slot => tomes[slot])
    return encodeWPBHash({
      buildName, classType, level, items, powders: powderArrays,
      skillPoints, aspects, tomes: tomeArray, activeAbilityNodes,
    })
  }, [equipment, powders, skillPoints, level, buildName, classType, aspects, tomes, activeAbilityNodes])

  // Auto-sync URL with current build — replaces history entry so refresh works
  useEffect(() => {
    if (!isLoaded) return
    autoSyncedHash.current = buildHash
    navigate(`/builder/${buildHash}`, { replace: true })
  }, [buildHash, isLoaded, navigate])

  // Load from URL path param on startup — skip hashes we pushed ourselves
  useEffect(() => {
    if (!isLoaded || !urlBuildHash) return
    if (urlBuildHash === autoSyncedHash.current) return

    if (urlBuildHash.startsWith('WPB1:')) {
      const wpbResult = decodeWPBHash(urlBuildHash)
      if (wpbResult) { applyWPBResult(wpbResult); return }
    }

    const result = decodeWynnBuilderHash(urlBuildHash)
    if (result) { applyWBResult(result); return }

    // Legacy fragment hash fallback
    const fragmentHash = window.location.hash.slice(1)
    if (fragmentHash.startsWith('WPB1:')) {
      const wpbResult = decodeWPBHash(fragmentHash)
      if (wpbResult) { applyWPBResult(wpbResult); return }
    }
    const legacyResult = decodeWynnBuilderHash(fragmentHash)
    if (legacyResult) applyWBResult(legacyResult)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, urlBuildHash])

  function applyWPBResult(result: WPBDecodeResult) {
    setBuildName(result.buildName)
    setClass(result.classType)
    setLevel(result.level)
    setSkillPoints(result.skillPoints)
    if (result.aspects.length > 0) setAspects(result.aspects)
    // Tomes
    if (result.tomes) {
      for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
        setTome(TOME_SLOT_KEYS[i], result.tomes[i] ?? null)
      }
    }
    // Ability tree nodes
    if (result.activeAbilityNodes?.length) {
      setActiveAbilityNodes(result.activeAbilityNodes)
    }
    for (const slot of OUR_SLOTS) setEquipment(slot, null)
    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const craftedItem = result.craftedItems[i]
      const itemId = result.itemIds[i]
      if (craftedItem) {
        setEquipment(slot, craftedItem)
        if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i])
      } else if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i])
        }
      }
    }
  }

  function applyWBResult(result: import('../../calc/encoding').WynnBuilderImportResult) {
    let detectedClass = classType
    const weaponId = result.itemIds[4]
    if (weaponId !== null) {
      const weaponItem = getItemById(weaponId)
      if (weaponItem?.classReq) detectedClass = weaponItem.classReq
    }
    setClass(detectedClass)
    setLevel(result.level)
    setSkillPoints(result.skillPoints)
    for (const slot of OUR_SLOTS) setEquipment(slot, null)
    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const craftedSrc = result.craftedSourceData?.[i]
      const itemId = result.itemIds[i]
      if (craftedSrc) {
        const { recipes, ingredients } = useDataStore.getState()
        const item = reconstructCraftedItem(craftedSrc, recipes, ingredients)
        if (item) {
          saveCraftedItem(item)
          setEquipment(slot, item)
          if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i] as { element: import('../../data/items').Element; tier: number }[])
        }
      } else if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i]?.length > 0) setPowders(slot, result.powders[i] as { element: import('../../data/items').Element; tier: number }[])
        }
      }
    }

    // Aspects — map WynnBuilder aspect IDs to our aspect names
    if (result.aspectIds?.some(a => a !== null)) {
      const { aspects: allAspects } = useDataStore.getState()
      const classAspects = allAspects.filter(a => a.class === detectedClass)
      const idToName = new Map(classAspects.map(a => [a.id, a.name]))
      const aspectNames = result.aspectIds.map(entry => entry ? (idToName.get(entry.id) ?? null) : null)
      setAspects(aspectNames)
    }

    // Tomes — map WynnBuilder tome IDs to our tome names
    if (result.tomeIds?.some(t => t !== null)) {
      const { tomes: allTomes } = useDataStore.getState()
      const idToTome = new Map(allTomes.map(t => [t.id, t.name]))
      for (let i = 0; i < TOME_SLOT_KEYS.length; i++) {
        const tomeId = result.tomeIds[i]
        const tomeName = tomeId !== null ? (idToTome.get(tomeId) ?? null) : null
        setTome(TOME_SLOT_KEYS[i], tomeName)
      }
    }

    // Ability tree — decode DFS bits using the detected class tree structure
    if (result.atreeBits && result.atreeBits.length > 0) {
      const activeIds = decodeWBAtreeBits(result.atreeBits, detectedClass, atreeData)
      if (activeIds.length > 0) setActiveAbilityNodes(activeIds)
    }
  }

  // Shared import logic — returns true if successfully imported
  function doImport(input: string): boolean {
    if (!input) return false
    if (input.startsWith('WPB1:')) {
      const wpbResult = decodeWPBHash(input)
      if (wpbResult) { applyWPBResult(wpbResult); return true }
    }
    const hash = extractWynnBuilderHash(input)
    if (hash) {
      const result = decodeWynnBuilderHash(hash)
      if (result) { applyWBResult(result); return true }
    }
    return false
  }

  const isSaved = hasBuild(buildHash)
  function handleSave() {
    if (isSaved) {
      const found = allBuilds.find((b) => b.hash === buildHash)
      if (found) removeBuild(found.id)
    } else {
      addBuild({ name: buildName, hash: buildHash, classType, level })
    }
  }

  async function handleCopy() {
    const shareUrl = `${window.location.origin}/builder/${buildHash}`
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

  return (
    <div className="flex items-center gap-2">
      {/* Star / Save to Library */}
      <button
        onClick={handleSave}
        title={isSaved ? 'Remove from Library' : 'Save to Library'}
        className={`px-2.5 py-1.5 rounded-full text-sm transition-all cursor-pointer ${
          isSaved
            ? 'text-yellow-400 bg-yellow-400/10 border border-yellow-400/25 hover:bg-yellow-400/20'
            : 'text-text-muted border border-border hover:text-yellow-400 hover:border-yellow-400/25 hover:bg-yellow-400/10'
        }`}
      >
        {isSaved ? '★' : '☆'}
      </button>

      {/* Reset button with confirm */}
      <div className="relative">
        <button
          onClick={() => { setShowReset((v) => !v); setShowImport(false) }}
          className="px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-red-400 hover:border-red-400/25 hover:bg-red-400/10 transition-all cursor-pointer"
        >
          Reset
        </button>
        {showReset && (
          <div className="absolute right-0 top-full mt-2 z-50 glass-strong rounded-xl p-3 w-52 border border-border">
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
        )}
      </div>

      <button
        onClick={handleCopy}
        className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all cursor-pointer ${
          copied
            ? 'bg-green-500/20 text-green-400 border border-green-500/30'
            : 'bg-glow-purple/15 text-glow-purple border border-glow-purple/25 hover:bg-glow-purple/25'
        }`}
      >
        {copied ? 'Copied!' : 'Share'}
      </button>

      <div className="relative">
        <button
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

        {showImport && (
          <div className="absolute right-0 top-full mt-2 z-50 glass-strong rounded-xl p-3 w-80 border border-border">
            <div className="text-xs text-text-muted mb-2">Paste WynnBuilder URL, hash, or WPB1 link</div>
            <div className="flex gap-2">
              <input
                type="text"
                value={importUrl}
                onChange={(e) => { setImportUrl(e.target.value); setImportStatus('idle') }}
                onKeyDown={(e) => { if (e.key === 'Enter') handleImportSubmit(); if (e.key === 'Escape') setShowImport(false) }}
                placeholder="wynnbuilder.github.io/builder/#... or WPB1:..."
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
        )}
      </div>
    </div>
  )
}
