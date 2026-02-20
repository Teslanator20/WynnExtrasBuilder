import { useState, useMemo } from 'react'
import { useBuildStore, EQUIPMENT_SLOTS } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { encodeBuild, decodeBuild, extractWynnBuilderHash, decodeWynnBuilderHash } from '../../calc/encoding'
import type { EquipmentSlot, PowderAssignment } from '../../store/buildStore'

// Our slot order
const OUR_SLOTS: EquipmentSlot[] = [
  'helmet', 'chestplate', 'leggings', 'boots',
  'weapon', 'ring1', 'ring2', 'bracelet', 'necklace',
]

export function BuildShareBar() {
  const [copied, setCopied] = useState(false)
  const [showImport, setShowImport] = useState(false)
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

  function applyBuildResult(result: { classType?: string; level: number; skillPoints: { strength: number; dexterity: number; intelligence: number; defense: number; agility: number }; itemIds: (number | null)[]; powders: PowderAssignment[][] }) {
    let detectedClass = classType
    if (result.classType) {
      detectedClass = result.classType as typeof classType
    } else {
      const weaponId = result.itemIds[4]
      if (weaponId !== null) {
        const weaponItem = getItemById(weaponId)
        if (weaponItem?.classReq) {
          detectedClass = weaponItem.classReq
        }
      }
    }

    setClass(detectedClass)
    setLevel(result.level)
    setSkillPoints(result.skillPoints)

    for (const slot of OUR_SLOTS) {
      setEquipment(slot, null)
    }

    for (let i = 0; i < 9; i++) {
      const slot = OUR_SLOTS[i]
      const itemId = result.itemIds[i]
      if (itemId !== null) {
        const item = getItemById(itemId)
        if (item) {
          setEquipment(slot, item)
          if (result.powders[i]?.length > 0) {
            setPowders(slot, result.powders[i])
          }
        }
      }
    }

    setImportStatus('success')
    setImportUrl('')
    setShowImport(false)
    setTimeout(() => setImportStatus('idle'), 2000)
  }

  function handleImport() {
    const input = importUrl.trim()
    if (!input) {
      setImportStatus('error')
      setTimeout(() => setImportStatus('idle'), 2000)
      return
    }

    // Try our own format first (URL with hash or raw hash)
    let ownHash: string | null = null
    const ownUrlMatch = input.match(/\/builder#(.+)/)
    if (ownUrlMatch) {
      ownHash = ownUrlMatch[1]
    } else if (!input.includes('wynnbuilder')) {
      // Could be a raw hash in our format
      ownHash = input.startsWith('#') ? input.slice(1) : input
    }

    if (ownHash) {
      const ownResult = decodeBuild(ownHash)
      if (ownResult) {
        applyBuildResult({
          ...ownResult,
          classType: ownResult.classType,
        })
        return
      }
    }

    // Try WynnBuilder format
    const wbHash = extractWynnBuilderHash(input)
    if (wbHash) {
      const wbResult = decodeWynnBuilderHash(wbHash)
      if (wbResult) {
        applyBuildResult(wbResult)
        return
      }
    }

    setImportStatus('error')
    setTimeout(() => setImportStatus('idle'), 2000)
  }

  return (
    <div className="flex items-center gap-2">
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
          onClick={() => setShowImport(!showImport)}
          className="px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary transition-all cursor-pointer"
        >
          Import
        </button>

        {showImport && (
          <div className="absolute right-0 top-full mt-2 z-50 rounded-xl p-3 w-80 border border-border" style={{ background: '#1a1025' }}>
            <div className="text-xs text-text-muted mb-2">Import build URL</div>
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
                  if (e.key === 'Escape') setShowImport(false)
                }}
                placeholder="Paste build URL..."
                className="flex-1 bg-surface border border-border rounded-lg px-3 py-1.5 text-xs text-text-primary placeholder-text-muted font-mono outline-none focus:border-glow-purple/50 transition-colors"
                autoFocus
              />
              <button
                onClick={handleImport}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shrink-0 cursor-pointer ${
                  importStatus === 'success'
                    ? 'bg-green-500/20 text-green-400'
                    : importStatus === 'error'
                    ? 'bg-red-500/20 text-red-400'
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
