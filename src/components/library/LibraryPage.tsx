import { useState, useRef, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useFavoritesStore } from '../../store/favoritesStore'
import { useProfileStore } from '../../store/profileStore'
import { GlassCard } from '../ui/GlassCard'
import { ClassIcon } from '../ui/ClassIcon'
import { RARITY_COLORS } from '../../theme/colors'
import type { ClassType } from '../../data/items'

const CLASS_COLORS: Record<ClassType, string> = {
  warrior:  '#FF5555',
  archer:   '#55FF55',
  mage:     '#55FFFF',
  assassin: '#FFFF55',
  shaman:   '#FF55FF',
}

const SKILL_LABELS: Record<string, string> = {
  ARMOURING: 'Armouring', TAILORING: 'Tailoring', WEAPONSMITHING: 'Weaponsmithing',
  WOODWORKING: 'Woodworking', JEWELING: 'Jeweling', COOKING: 'Cooking',
  ALCHEMISM: 'Alchemism', SCRIBING: 'Scribing',
}

function timeAgo(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`
  return `${Math.floor(d / 86_400_000)}d ago`
}

const TrashIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
    <polyline points="3 6 5 6 21 6"/>
    <path d="m19 6-.867 14.142A2 2 0 0 1 16.138 22H7.862a2 2 0 0 1-1.995-1.858L5 6m5 0V4h4v2"/>
  </svg>
)

const ShareIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
    <polyline points="16 6 12 2 8 6"/>
    <line x1="12" y1="2" x2="12" y2="15"/>
  </svg>
)

const CraftingIcon = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" viewBox="0 0 24 24">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
  </svg>
)

const EmptyFolderIcon = () => (
  <svg width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.2" viewBox="0 0 24 24" className="opacity-30">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
    <line x1="9" y1="14" x2="15" y2="14"/>
  </svg>
)

const DownloadIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="7 10 12 15 17 10"/>
    <line x1="12" y1="15" x2="12" y2="3"/>
  </svg>
)

const UploadIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
    <polyline points="17 8 12 3 7 8"/>
    <line x1="12" y1="3" x2="12" y2="15"/>
  </svg>
)

const ClipboardIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <rect x="9" y="2" width="6" height="4" rx="1"/>
    <path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>
  </svg>
)

type Tab = 'builds' | 'items' | 'recipes'

const PencilIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
)

const CheckCircleIcon = ({ checked }: { checked: boolean }) => (
  <div className={`w-4 h-4 rounded-full border-2 flex items-center justify-center flex-shrink-0 transition-all ${
    checked ? 'bg-glow-purple border-glow-purple' : 'border-border bg-transparent hover:border-glow-purple/60'
  }`}>
    {checked && (
      <svg width="8" height="8" fill="none" stroke="white" strokeWidth="3" viewBox="0 0 24 24">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
    )}
  </div>
)

const WrenchIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
  </svg>
)

function RenameInput({ value, onChange, onCommit, onCancel, color }: {
  value: string; onChange: (v: string) => void
  onCommit: () => void; onCancel: () => void; color?: string
}) {
  return (
    <input
      autoFocus
      value={value}
      onChange={e => onChange(e.target.value)}
      onBlur={onCommit}
      onKeyDown={e => { if (e.key === 'Enter') onCommit(); else if (e.key === 'Escape') onCancel() }}
      onClick={e => e.stopPropagation()}
      className="text-sm font-semibold w-full bg-transparent border-b border-glow-purple/60 outline-none pb-px"
      style={color ? { color } : undefined}
    />
  )
}


export function LibraryPage() {
  const [tab, setTab] = useState<Tab>('builds')
  const [query, setQuery] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [importError, setImportError] = useState<string | null>(null)
  const [showExportMenu, setShowExportMenu] = useState(false)
  const [showImportMenu, setShowImportMenu] = useState(false)
  const [showSelExportMenu, setShowSelExportMenu] = useState(false)
  const [exportCopied, setExportCopied] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const importMenuRef = useRef<HTMLDivElement>(null)
  const selExportMenuRef = useRef<HTMLDivElement>(null)
  const navigate = useNavigate()

  const builds   = useFavoritesStore((s) => s.builds)
  const items    = useFavoritesStore((s) => s.items)
  const recipes  = useFavoritesStore((s) => s.recipes)
  const removeBuild  = useFavoritesStore((s) => s.removeBuild)
  const removeItem   = useFavoritesStore((s) => s.removeItem)
  const toggleRecipe = useFavoritesStore((s) => s.toggleRecipe)
  const renameItem   = useFavoritesStore((s) => s.renameItem)
  const renameBuild  = useFavoritesStore((s) => s.renameBuild)
  const renameRecipe = useFavoritesStore((s) => s.renameRecipe)
  const addBuild     = useFavoritesStore((s) => s.addBuild)
  const userId = useProfileStore((s) => s.userId)

  useEffect(() => {
    function handler(e: MouseEvent) {
      if (showExportMenu && exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node))
        setShowExportMenu(false)
      if (showImportMenu && importMenuRef.current && !importMenuRef.current.contains(e.target as Node))
        setShowImportMenu(false)
      if (showSelExportMenu && selExportMenuRef.current && !selExportMenuRef.current.contains(e.target as Node))
        setShowSelExportMenu(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showExportMenu, showImportMenu, showSelExportMenu])

  async function exportToClipboard(ids?: Set<string>) {
    const toExport = ids ? builds.filter(b => ids.has(b.id)) : builds
    const json = JSON.stringify({ version: 1, builds: toExport }, null, 2)
    try { await navigator.clipboard.writeText(json) } catch {
      const el = document.createElement('textarea')
      el.value = json
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      document.body.removeChild(el)
    }
    setExportCopied(true)
    setShowExportMenu(false)
    setShowSelExportMenu(false)
    setTimeout(() => setExportCopied(false), 2000)
    clearSelection()
  }

  async function handleImportClipboard() {
    setShowImportMenu(false)
    setImportError(null)
    try {
      const text = await navigator.clipboard.readText()
      const data = JSON.parse(text)
      if (!data?.builds || !Array.isArray(data.builds)) {
        setImportError('Clipboard does not contain a valid library export.')
        return
      }
      let imported = 0
      for (const b of data.builds) {
        if (b.hash && b.name && b.classType) {
          addBuild({ hash: b.hash, name: b.name, classType: b.classType, level: b.level ?? 106 }, userId)
          imported++
        }
      }
      setImportError(imported > 0 ? null : 'No valid builds found in clipboard.')
    } catch {
      setImportError('Failed to read or parse clipboard.')
    }
  }

  function startRename(id: string, currentName: string) {
    setRenameValue(currentName)
    setRenamingId(id)
  }

  function commitRename(action: (name: string) => void) {
    const trimmed = renameValue.trim()
    if (trimmed) action(trimmed)
    setRenamingId(null)
  }

  function toggleSelect(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function clearSelection() {
    setSelectedIds(new Set())
  }

  function deselect(id: string) {
    setSelectedIds(prev => { const next = new Set(prev); next.delete(id); return next })
  }

  function switchTab(t: Tab) {
    setTab(t)
    setQuery('')
    setSelectedIds(new Set())
  }

  // ── Export library (all or selected) ──
  function exportBuilds(ids?: Set<string>) {
    const toExport = ids
      ? builds.filter(b => ids.has(b.id))
      : builds
    const blob = new Blob([JSON.stringify({ version: 1, builds: toExport }, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `wynnpalace-builds-${Date.now()}.json`
    a.click()
    URL.revokeObjectURL(url)
    clearSelection()
  }

  // ── Import library ──
  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target?.result as string)
        if (!data?.builds || !Array.isArray(data.builds)) {
          setImportError('Invalid file format.')
          return
        }
        let imported = 0
        for (const b of data.builds) {
          if (b.hash && b.name && b.classType) {
            addBuild({ hash: b.hash, name: b.name, classType: b.classType, level: b.level ?? 106 }, userId)
            imported++
          }
        }
        setImportError(imported > 0 ? null : 'No valid builds found in file.')
      } catch {
        setImportError('Failed to parse file.')
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  // ── Delete selected ──
  function deleteSelected() {
    if (tab === 'builds') {
      selectedIds.forEach(id => removeBuild(id, userId))
    } else if (tab === 'items') {
      selectedIds.forEach(name => removeItem(name, userId))
    } else if (tab === 'recipes') {
      const toDelete = recipes.filter(r => selectedIds.has(r.crHash ?? String(r.recipeId)))
      toDelete.forEach(r => toggleRecipe(r, userId))
    }
    clearSelection()
  }

  const q = query.toLowerCase()
  const filteredBuilds  = builds.filter((b) => b.name.toLowerCase().includes(q))
  const filteredItems   = items.filter((i) => (i.displayName ?? i.name).toLowerCase().includes(q))
  const filteredRecipes = recipes.filter(
    (r) => r.name.toLowerCase().includes(q) || (SKILL_LABELS[r.skill] ?? r.skill).toLowerCase().includes(q),
  )

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'builds',  label: 'Builds',  count: builds.length },
    { key: 'items',   label: 'Items',   count: items.length },
    { key: 'recipes', label: 'Recipes', count: recipes.length },
  ]

  async function handleShare(hash: string, id: string) {
    const url = `${window.location.origin}/builder#${hash}`
    try { await navigator.clipboard.writeText(url) } catch {
      const inp = document.createElement('input')
      inp.value = url
      document.body.appendChild(inp)
      inp.select()
      document.execCommand('copy')
      document.body.removeChild(inp)
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const selCount = selectedIds.size

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      {/* Header */}
      <motion.div
        className="mb-6 flex items-start justify-between gap-4"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <div>
          <h1 className="text-2xl font-bold text-text-primary mb-1">Library</h1>
          <p className="text-sm text-text-muted">Your saved builds, items, and crafting recipes</p>
        </div>
        {/* Import / Export Library */}
        <div className="flex items-center gap-2 shrink-0">
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportFile} />

          {/* Import dropdown */}
          <div ref={importMenuRef} className="relative">
            <button
              onClick={() => { setImportError(null); setShowImportMenu(v => !v); setShowExportMenu(false) }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer"
            >
              <DownloadIcon /> Import Library
            </button>
            {showImportMenu && (
              <div className="absolute right-0 top-full mt-1 z-50 bg-surface border border-border rounded-xl overflow-hidden shadow-lg min-w-[170px]">
                <button
                  onClick={() => { setImportError(null); setShowImportMenu(false); fileInputRef.current?.click() }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <DownloadIcon /> From JSON File
                </button>
                <button
                  onClick={handleImportClipboard}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <ClipboardIcon /> Paste from Clipboard
                </button>
              </div>
            )}
          </div>

          {/* Export dropdown */}
          <div ref={exportMenuRef} className="relative">
            <button
              onClick={() => { setShowExportMenu(v => !v); setShowImportMenu(false) }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer"
            >
              <UploadIcon /> Export Library
            </button>
            {showExportMenu && (
              <div className="absolute right-0 top-full mt-1 z-50 bg-surface border border-border rounded-xl overflow-hidden shadow-lg min-w-[170px]">
                <button
                  onClick={() => { exportBuilds(); setShowExportMenu(false) }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <UploadIcon /> Export JSON File
                </button>
                <button
                  onClick={() => exportToClipboard()}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors cursor-pointer ${
                    exportCopied ? 'text-green-400' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <ClipboardIcon /> {exportCopied ? 'Copied!' : 'Copy to Clipboard'}
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {importError && (
        <div className="mb-4 px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-xs">
          {importError}
        </div>
      )}

      {/* Tabs */}
      <motion.div
        className="flex gap-1 bg-surface border border-border rounded-full p-1 w-fit mb-5"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
      >
        {tabs.map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => switchTab(key)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-full text-sm font-medium transition-all cursor-pointer ${
              tab === key
                ? 'bg-glow-purple/20 text-glow-purple'
                : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {label}
            <span className={`text-xs px-1.5 py-0.5 rounded-full ${
              tab === key ? 'bg-glow-purple/20 text-glow-purple' : 'bg-surface-hover text-text-dim'
            }`}>
              {count}
            </span>
          </button>
        ))}
      </motion.div>

      {/* Filter + Selection bar */}
      <motion.div
        className="mb-5 space-y-2"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.18, ease: 'easeOut' }}
      >
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Filter ${tab}…`}
            className="w-full bg-surface border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
          />
        </div>

        {/* Selection action bar */}
        <AnimatePresence>
          {selCount > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="flex items-center gap-2 px-3 py-2 rounded-xl bg-glow-purple/10 border border-glow-purple/20"
            >
              <span className="text-xs text-glow-purple font-medium flex-1">
                {selCount} selected
              </span>
              {tab === 'builds' && (
                <div ref={selExportMenuRef} className="relative">
                  <button
                    onClick={() => { setShowSelExportMenu(v => !v); setShowExportMenu(false) }}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer"
                  >
                    <UploadIcon /> Export
                  </button>
                  {showSelExportMenu && (
                    <div className="absolute left-0 top-full mt-1 z-50 bg-surface border border-border rounded-xl overflow-hidden shadow-lg min-w-[170px]">
                      <button
                        onClick={() => { exportBuilds(selectedIds); setShowSelExportMenu(false) }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <UploadIcon /> Export JSON File
                      </button>
                      <button
                        onClick={() => exportToClipboard(selectedIds)}
                        className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors cursor-pointer ${
                          exportCopied ? 'text-green-400' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                        }`}
                      >
                        <ClipboardIcon /> {exportCopied ? 'Copied!' : 'Copy to Clipboard'}
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button
                onClick={deleteSelected}
                className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-all cursor-pointer"
              >
                <TrashIcon /> Delete
              </button>
              <button
                onClick={clearSelection}
                className="px-3 py-1 rounded-full text-xs font-medium text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              >
                Clear
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ── Builds ── */}
      {tab === 'builds' && (
        <div className="space-y-2">
          {filteredBuilds.length === 0 && (
            <EmptyState
              empty={builds.length === 0}
              emptyMsg='No saved builds yet. Click the star in the builder to save a build.'
              filteredMsg="No builds match your filter."
            />
          )}
          {filteredBuilds.map((build, i) => {
            const cc = CLASS_COLORS[build.classType]
            const copied = copiedId === build.id
            const isRenaming = renamingId === build.id
            const isSelected = selectedIds.has(build.id)
            return (
              <motion.div
                key={build.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.24 + i * 0.06, ease: 'easeOut' }}
              >
              <GlassCard padding="sm" hoverable style={isSelected ? { borderColor: 'rgba(124,92,255,0.7)' } : undefined}>
                <div
                  className="flex items-center gap-4 cursor-pointer rounded-lg transition-colors"
                  onClick={() => !isRenaming && navigate(`/builder#${build.hash}`)}
                >
                  <button
                    onClick={e => { e.stopPropagation(); toggleSelect(build.id) }}
                    className="cursor-pointer"
                    title="Select"
                  >
                    <CheckCircleIcon checked={isSelected} />
                  </button>
                  <div
                    className="w-12 h-12 rounded-lg flex items-center justify-center shrink-0"
                    style={{ background: `${cc}18`, color: cc, border: `1px solid ${cc}33` }}
                  >
                    <ClassIcon classType={build.classType} size={42} />
                  </div>
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      <RenameInput
                        value={renameValue}
                        onChange={setRenameValue}
                        onCommit={() => commitRename((name) => renameBuild(build.id, name, userId))}
                        onCancel={() => setRenamingId(null)}
                      />
                    ) : (
                      <div className="text-sm font-semibold text-text-primary truncate">{build.name}</div>
                    )}
                    <div className="text-xs text-text-muted mt-0.5">
                      Lv.&nbsp;{build.level} · {build.classType.charAt(0).toUpperCase() + build.classType.slice(1)} · {timeAgo(build.savedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() => handleShare(build.hash, build.id)}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                        copied
                          ? 'bg-green-500/15 text-green-400 border-green-500/25'
                          : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                      }`}
                      title="Copy share link"
                    >
                      {copied ? (<><svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>Copied</>) : (<><ShareIcon />Share</>)}
                    </button>
                    <button
                      onClick={() => startRename(build.id, build.name)}
                      className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10"
                      title="Rename"
                    >
                      <PencilIcon />
                    </button>
                    <button
                      onClick={() => { removeBuild(build.id, userId); deselect(build.id) }}
                      className="p-1.5 text-text-muted hover:text-red-400 transition-colors cursor-pointer rounded-lg hover:bg-red-400/10"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </GlassCard>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* ── Items ── */}
      {tab === 'items' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {filteredItems.length === 0 && (
            <div className="col-span-2">
              <EmptyState
                empty={items.length === 0}
                emptyMsg="No saved items yet. Click the star on an equipped item to save it."
                filteredMsg="No items match your filter."
              />
            </div>
          )}
          {filteredItems.map((item, i) => {
            const color = (RARITY_COLORS as Record<string, string>)[item.rarity] ?? '#FFFFFF'
            const isRenaming = renamingId === item.name
            const isSelected = selectedIds.has(item.name)
            return (
              <motion.div
                key={item.name}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.24 + i * 0.05, ease: 'easeOut' }}
              >
              <GlassCard padding="sm" style={isSelected ? { borderColor: 'rgba(124,92,255,0.7)' } : undefined}>
                <div
                  className="flex items-center gap-3 rounded-lg transition-colors"
                  style={{ borderLeft: `3px solid ${color}`, paddingLeft: '10px' }}
                >
                  <button
                    onClick={() => toggleSelect(item.name)}
                    className="cursor-pointer"
                    title="Select"
                  >
                    <CheckCircleIcon checked={isSelected} />
                  </button>
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      <RenameInput
                        value={renameValue}
                        onChange={setRenameValue}
                        onCommit={() => commitRename((name) => renameItem(item.name, name, userId))}
                        onCancel={() => setRenamingId(null)}
                        color={color}
                      />
                    ) : (
                      <div className="text-sm font-medium truncate" style={{ color }}>
                        {item.displayName ?? item.name}
                      </div>
                    )}
                    <div className="text-xs text-text-muted capitalize mt-0.5">
                      {item.type.replace(/_/g, ' ')} · Lv.&nbsp;{item.level} · {timeAgo(item.savedAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    {item.crHash && (
                      <button
                        onClick={() => navigate(`/crafter?import=${encodeURIComponent(item.crHash!)}`)}
                        className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10"
                        title="Show recipe"
                      >
                        <WrenchIcon />
                      </button>
                    )}
                    <button
                      onClick={() => startRename(item.name, item.displayName ?? item.name)}
                      className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10"
                      title="Rename"
                    >
                      <PencilIcon />
                    </button>
                    <button
                      onClick={() => { removeItem(item.name, userId); deselect(item.name) }}
                      className="p-1.5 text-text-muted hover:text-red-400 transition-colors cursor-pointer rounded-lg hover:bg-red-400/10"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </GlassCard>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* ── Recipes ── */}
      {tab === 'recipes' && (
        <div className="space-y-2">
          {filteredRecipes.length === 0 && (
            <EmptyState
              empty={recipes.length === 0}
              emptyMsg="No saved recipes yet. Star a crafted item in the builder or use the star in the crafter."
              filteredMsg="No recipes match your filter."
            />
          )}
          {filteredRecipes.map((recipe, i) => {
            const key = recipe.crHash ?? String(recipe.recipeId)
            const isRenaming = renamingId === key
            const isSelected = selectedIds.has(key)
            return (
              <motion.div
                key={key}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.24 + i * 0.06, ease: 'easeOut' }}
              >
              <GlassCard padding="sm" hoverable style={isSelected ? { borderColor: 'rgba(124,92,255,0.7)' } : undefined}>
                <div
                  className="flex items-center gap-4 cursor-pointer rounded-lg transition-colors"
                  onClick={() => !isRenaming && recipe.crHash && navigate(`/crafter?import=${encodeURIComponent(recipe.crHash)}`)}
                >
                  <button
                    onClick={e => { e.stopPropagation(); toggleSelect(key) }}
                    className="cursor-pointer"
                    title="Select"
                  >
                    <CheckCircleIcon checked={isSelected} />
                  </button>
                  <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-surface-hover text-text-secondary shrink-0">
                    <CraftingIcon />
                  </div>
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      <RenameInput
                        value={renameValue}
                        onChange={setRenameValue}
                        onCommit={() => commitRename((name) => renameRecipe(recipe.crHash, name, userId))}
                        onCancel={() => setRenamingId(null)}
                      />
                    ) : (
                      <div className="text-sm font-semibold text-text-primary truncate">
                        {recipe.name}
                        {recipe.skill && (
                          <span className="ml-2 text-xs px-1.5 py-0.5 rounded-full bg-surface-hover text-text-muted font-normal">
                            {SKILL_LABELS[recipe.skill] ?? recipe.skill}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="text-xs text-text-muted mt-0.5">{timeAgo(recipe.savedAt)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                    {/* View button removed — row click navigates */}
                    <button
                      onClick={() => startRename(key, recipe.name)}
                      className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10"
                      title="Rename"
                    >
                      <PencilIcon />
                    </button>
                    <button
                      onClick={() => { toggleRecipe(recipe, userId); deselect(key) }}
                      className="p-1.5 text-text-muted hover:text-red-400 transition-colors cursor-pointer rounded-lg hover:bg-red-400/10"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
              </GlassCard>
              </motion.div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function EmptyState({ empty, emptyMsg, filteredMsg }: { empty: boolean; emptyMsg: string; filteredMsg: string }) {
  return (
    <div className="text-center py-16 text-text-muted text-sm">
      <div className="flex justify-center mb-3">
        <EmptyFolderIcon />
      </div>
      {empty ? emptyMsg : filteredMsg}
    </div>
  )
}
