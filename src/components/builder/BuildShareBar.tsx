import { useState, useMemo } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { encodeBuild, extractWynnBuilderHash, decodeWynnBuilderHash } from '../../calc/encoding'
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

  const buildHash = useMemo(() => {
    const itemIds = EQUIPMENT_SLOTS.map(slot => equipment[slot]?.id ?? null)
    const powderArrays = EQUIPMENT_SLOTS.map(slot => powders[slot])

    return encodeBuild({
      version: 1,
      classType,
      level,
      itemIds,
      powders: powderArrays,
      skillPoints,
    })
  }, [equipment, powders, skillPoints, classType, level])

  const shareUrl = `${window.location.origin}/builder#${buildHash}`

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      const input = document.createElement('input')
      input.value = shareUrl
      document.body.appendChild(input)
      input.select()
      document.execCommand('copy')
      document.body.removeChild(input)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  function handleImport() {
    const hash = extractWynnBuilderHash(importUrl.trim())
    if (!hash) {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 2000)
      return
    }

    const result = decodeWynnBuilderHash(hash)
    if (!result) {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 2000)
      return
    }

    // Apply the decoded build
    // First, determine the class from the weapon item
    let detectedClass = classType
    const weaponId = result.itemIds[4] // weapon is at index 4 in our order
    if (weaponId !== null) {
      const weaponItem = getItemById(weaponId)
      if (weaponItem?.classReq) {
        detectedClass = weaponItem.classReq
      }
    }

    // Set class first (no longer clears equipment)
    setClass(detectedClass)
    setLevel(result.level)
    setSkillPoints(result.skillPoints)

    // Clear all slots first, then set the imported items
    for (const slot of OUR_SLOTS) {
      setEquipment(slot, null)
    }

    // Set equipment and powders
    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const itemId = result.itemIds[i]
      if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i].length > 0) {
            setPowders(slot, result.powders[i])
          }
        }
      }
    }

    setImportStatus('success')
    setImportUrl('')
    setTimeout(() => setImportStatus('idle'), 2000)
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

      {/* WynnBuilder import */}
      <div className="border-t border-white/[0.06] pt-2.5">
        <h4 className="text-xs text-text-muted mb-1.5">Import from WynnBuilder</h4>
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
            placeholder="Paste WynnBuilder URL..."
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
