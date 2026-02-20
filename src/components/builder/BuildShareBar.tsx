import { useState, useMemo, useEffect } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { encodeWynnBuilderHash, extractWynnBuilderHash, decodeWynnBuilderHash } from '../../calc/encoding'
import { GlassCard } from '../ui/GlassCard'
import type { EquipmentSlot } from '../../store/buildStore'

// Our slot order
const OUR_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots',
  'weapon', 'ring1', 'ring2', 'bracelet', 'necklace',
]

export function BuildShareBar() {
  const [copied, setCopied] = useState(false)
  const [importUrl, setImportUrl] = useState('')
  const [importStatus, setImportStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const classType = useBuildStore((s) => s.classType)
  const level = useBuildStore((s) => s.level)
  const setEquipment = useBuildStore((s) => s.setEquipment)
  const setPowders = useBuildStore((s) => s.setPowders)
  const setSkillPoints = useBuildStore((s) => s.setSkillPoints)
  const setLevel = useBuildStore((s) => s.setLevel)
  const setClass = useBuildStore((s) => s.setClass)
  const getItemById = useDataStore((s) => s.getItemById)
  const isLoaded = useDataStore((s) => s.isLoaded)

  // Encode build in WynnBuilder-compatible binary format
  const buildHash = useMemo(() => {
    const itemIds = EQUIPMENT_SLOTS.map(slot => equipment[slot]?.id ?? null)
    const powderArrays = EQUIPMENT_SLOTS.map(slot => powders[slot])
    return encodeWynnBuilderHash({ itemIds, powders: powderArrays, skillPoints, level })
  }, [equipment, powders, skillPoints, level])

  const shareUrl = `${window.location.origin}/builder#${buildHash}`

  // Load from URL hash on mount (after data is loaded)
  useEffect(() => {
    if (!isLoaded) return
    const hash = window.location.hash.slice(1)
    if (!hash) return
    const result = decodeWynnBuilderHash(hash)
    if (!result) return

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
      const itemId = result.itemIds[i]
      if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i].length > 0) setPowders(slot, result.powders[i])
        }
      }
    }

    // Clear hash after loading so it doesn't reload on re-mount
    window.history.replaceState(null, '', window.location.pathname)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl)
    } catch {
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

  function applyImport(hash: string) {
    const result = decodeWynnBuilderHash(hash)
    if (!result) {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 2000)
      return
    }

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
      const itemId = result.itemIds[i]
      if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i].length > 0) setPowders(slot, result.powders[i])
        }
      }
    }

    setImportStatus('success')
    setImportUrl('')
    setTimeout(() => setImportStatus('idle'), 2000)
  }

  function handleImport() {
    const hash = extractWynnBuilderHash(importUrl.trim())
    if (!hash) {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 2000)
      return
    }
    applyImport(hash)
  }

  return (
    <GlassCard padding="sm">
      <h3 className="text-sm font-medium text-text-secondary mb-2">Share Build</h3>
      <div className="flex gap-2 mb-3">
        <input
          readOnly
          value={shareUrl}
          className="flex-1 bg-white/5 border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-text-muted font-mono truncate outline-none"
        />
        <button
          onClick={handleCopy}
          className="px-4 py-1.5 rounded-full bg-white text-black text-xs font-medium hover:bg-white/90 transition-colors shrink-0 cursor-pointer"
        >
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>

      {/* WynnBuilder import - same format now */}
      <div className="border-t border-white/[0.06] pt-2.5">
        <h4 className="text-xs text-text-muted mb-1.5">Import from WynnBuilder / paste URL hash</h4>
        <div className="flex gap-2">
          <input
            type="text"
            value={importUrl}
            onChange={(e) => {
              setImportUrl(e.target.value)
              setImportStatus('idle')
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleImport()
            }}
            placeholder="Paste WynnBuilder URL or hash..."
            className="flex-1 bg-white/5 border border-white/[0.08] rounded-lg px-3 py-1.5 text-xs text-white placeholder-text-muted font-mono outline-none focus:border-glow-purple/50 transition-colors"
          />
          <button
            onClick={handleImport}
            className={`px-4 py-1.5 rounded-full text-xs font-medium transition-colors shrink-0 cursor-pointer ${
              importStatus === 'success'
                ? 'bg-green-500/20 text-green-400 border border-green-500/30'
                : importStatus === 'error'
                ? 'bg-red-500/20 text-red-400 border border-red-500/30'
                : 'bg-white/[0.06] text-white border border-white/15 hover:bg-white/10'
            }`}
          >
            {importStatus === 'success' ? 'Imported!' : importStatus === 'error' ? 'Invalid' : 'Import'}
          </button>
        </div>
      </div>
    </GlassCard>
  )
}
