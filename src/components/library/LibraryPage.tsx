import { useState, useRef, useEffect, useMemo, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useFavoritesStore } from '../../store/favoritesStore'
import { useProfileStore } from '../../store/profileStore'
import { useDataStore } from '../../store/dataStore'
import { GlassCard } from '../ui/GlassCard'
import { ClassIcon } from '../ui/ClassIcon'
import { ItemIcon } from '../ui/ItemIcon'
import { RARITY_COLORS } from '../../theme/colors'
import type { ClassType, ItemType } from '../../data/items'
import type { AbilityTree } from '../../data/atree'
import { decodeWynnBuilderHash, extractWynnBuilderHash, decodeWPBHash, decodeWBAtreeBits, decodeCraftedWBHash, detectHashDataSource } from '../../calc/encoding'
import { calculateCraft } from '../../calc/crafting'
import type { CraftingSlot } from '../../calc/crafting'
import { Modal } from '../ui/Modal'
import { publishBuild, unpublishBuild, incrementBuildSaves } from '../../lib/supabase'
import { PREDEFINED_TAGS, TAG_COLORS, CLASS_ARCHETYPES, ARCHETYPE_COLORS } from './constants'

// ── Constants ────────────────────────────────────────────────────────────────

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

const ID_SHORT: Record<string, string> = {
  rawSpellDamage: 'RawSpell', spellDamage: 'SDmg',
  manaRegen: 'MR', manaSteal: 'MS',
  walkSpeed: 'Speed',
  thunderDamage: 'TDmg', fireDamage: 'FDmg', waterDamage: 'WDmg', airDamage: 'ADmg', earthDamage: 'EDmg',
  rawMainAttackDamage: 'RawAtk', mainAttackDamage: 'AtkDmg',
  healthBonus: 'HP', rawHealthRegen: 'RawHR', healthRegen: 'HR',
  lifeSteal: 'LS', xpBonus: 'XP', lootBonus: 'Loot',
  rawStrength: 'STR', rawDexterity: 'DEX', rawIntelligence: 'INT', rawDefence: 'DEF', rawAgility: 'AGI',
  soulPointRegen: 'SPR', reflection: 'Reflect', thorns: 'Thorns',
  exploding: 'Explo', poison: 'Poison', criticalDamageBonus: 'CritDmg',
  knockback: 'KB', sprint: 'Sprint', jumpHeight: 'JH',
  // Element-specific
  eMdPct: 'EAtk%', eMdRaw: 'EAtk', eSdPct: 'ESpell%', eSdRaw: 'ESpell', eDamRaw: 'EDmgR',
  tMdPct: 'TAtk%', tMdRaw: 'TAtk', tSdPct: 'TSpell%', tSdRaw: 'TSpell', tDamRaw: 'TDmgR',
  wMdPct: 'WAtk%', wMdRaw: 'WAtk', wSdPct: 'WSpell%', wSdRaw: 'WSpell', wDamRaw: 'WDmgR',
  fMdPct: 'FAtk%', fMdRaw: 'FAtk', fSdPct: 'FSpell%', fSdRaw: 'FSpell', fDamRaw: 'FDmgR',
  aMdPct: 'AAtk%', aMdRaw: 'AAtk', aSdPct: 'ASpell%', aSdRaw: 'ASpell', aDamRaw: 'ADmgR',
  nMdPct: 'NAtk%', nMdRaw: 'NAtk', nSdPct: 'NSpell%', nSdRaw: 'NSpell', nDamPct: 'NDmg%', nDamRaw: 'NDmgR',
  rainbowDamage: 'ElDmg', rainbowRawDamage: 'ElDmgR',
  rainbowSpellDamage: 'ElSpell', rainbowRawSpellDamage: 'ElSpellR',
  rainbowMainAttackDamage: 'ElAtk', rainbowRawMainAttackDamage: 'ElAtkR',
  rawAttackSpeed: 'AtkSpd', maxMana: 'Mana', damageBonus: 'Dmg%', rawDamage: 'DmgR',
}

const RECIPE_TYPE_DISPLAY: Record<string, string> = {
  FOOD: 'Food', POTION: 'Potion', SCROLL: 'Scroll',
  HELMET: 'Helmet', CHESTPLATE: 'Chest', LEGGINGS: 'Legs', BOOTS: 'Boots',
  RING: 'Ring', BRACELET: 'Bracelet', NECKLACE: 'Necklace',
  SPEAR: 'Spear', BOW: 'Bow', WAND: 'Wand', DAGGER: 'Dagger', RELIK: 'Relik',
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function timeAgo(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`
  return `${Math.floor(d / 86_400_000)}d ago`
}

// ── Icons ─────────────────────────────────────────────────────────────────────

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

const GlobeIcon = () => (
  <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <circle cx="12" cy="12" r="10"/>
    <line x1="2" y1="12" x2="22" y2="12"/>
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/>
  </svg>
)

const TagIcon = () => (
  <svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/>
    <line x1="7" y1="7" x2="7.01" y2="7"/>
  </svg>
)

const PencilIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
)

const WrenchIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>
  </svg>
)

const FolderClosedIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
  </svg>
)

const FolderOpenIcon = ({ size = 14 }: { size?: number }) => (
  <svg width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
    <polyline points="1 11 1 19 23 19 23 11 1 11"/>
  </svg>
)

const FolderPlusIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/>
    <line x1="12" y1="11" x2="12" y2="17"/><line x1="9" y1="14" x2="15" y2="14"/>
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

// ── Helpers ───────────────────────────────────────────────────────────────────

function computeArchetypesFromNodeIds(
  nodeIds: number[],
  classType: string,
  atreeData: AbilityTree,
  threshold = 4,
): string[] {
  const classKey = classType.charAt(0).toUpperCase() + classType.slice(1)
  const nodes = atreeData[classKey]
  if (!nodes) return []
  const nodeMap = new Map<number, { archetype?: string }>()
  for (const node of nodes) nodeMap.set(node.id, node)
  const counts: Record<string, number> = {}
  for (const id of nodeIds) {
    const arch = nodeMap.get(id)?.archetype
    if (arch) counts[arch] = (counts[arch] ?? 0) + 1
  }
  return Object.entries(counts).filter(([, c]) => c > threshold).map(([a]) => a)
}

// Try each class with the given atree bits; return the class with the most decoded nodes.
// Used to detect class when the weapon is crafted (no classReq) or when stored classType is wrong.
function detectClassFromAtreeBits(
  atreeBits: number[],
  atreeData: AbilityTree,
): ClassType | null {
  const classes: ClassType[] = ['warrior', 'archer', 'mage', 'assassin', 'shaman']
  let bestClass: ClassType | null = null
  let bestCount = 0
  for (const c of classes) {
    try {
      const nodes = decodeWBAtreeBits(atreeBits, c, atreeData)
      if (nodes.length > bestCount) { bestCount = nodes.length; bestClass = c }
    } catch {
      // Ignore decode errors while probing candidate classes.
    }
  }
  return bestCount > 0 ? bestClass : null
}

// ── Types ─────────────────────────────────────────────────────────────────────

type Tab = 'builds' | 'items' | 'recipes'

// ── Sub-components ────────────────────────────────────────────────────────────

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
      className="text-sm font-semibold w-full bg-surface border border-glow-purple/50 rounded-md px-2 py-1 outline-none focus:ring-2 focus:ring-glow-purple/50"
      style={color ? { color } : undefined}
    />
  )
}

function TagChips({ tags, archetypes, classType }: { tags?: string[]; archetypes: string[]; classType: ClassType }) {
  if (!tags?.length && !archetypes.length) return null
  return (
    <div className="flex flex-wrap gap-1 mt-1.5">
      {archetypes.map(arch => {
        const color = ARCHETYPE_COLORS[arch] ?? CLASS_COLORS[classType]
        return (
          <span
            key={arch}
            className="px-1.5 py-0.5 rounded-md text-[10px] font-medium border"
            style={{ color, borderColor: `${color}44`, background: `${color}12` }}
          >
            {arch}
          </span>
        )
      })}
      {tags?.map(tag => (
        <span
          key={tag}
          className="px-1.5 py-0.5 rounded-md text-[10px] font-bold"
          style={{ backgroundColor: `${TAG_COLORS[tag] ?? '#666'}22`, color: TAG_COLORS[tag] ?? '#AAA', border: `1px solid ${TAG_COLORS[tag] ?? '#666'}44` }}
        >
          {tag}
        </span>
      ))}
    </div>
  )
}

// ── Main Component ────────────────────────────────────────────────────────────

export function LibraryPage() {
  const [tab, setTab] = useState<Tab>('builds')
  const [query, setQuery] = useState('')
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [selectMode, setSelectMode] = useState(false)
  const [confirmDelistId, setConfirmDelistId] = useState<string | null>(null)
  const isDragSelecting = useRef(false)
  const dragSelectValue = useRef(true) // true = selecting, false = deselecting
  const [importError, setImportError] = useState<string | null>(null)

  // Import/export menus
  const [showExportMenu, setShowExportMenu] = useState(false)
  const [showImportDropdown, setShowImportDropdown] = useState(false)
  const [showSelExportMenu, setShowSelExportMenu] = useState(false)
  const [exportCopied, setExportCopied] = useState(false)
  const exportMenuRef = useRef<HTMLDivElement>(null)
  const importDropdownRef = useRef<HTMLDivElement>(null)
  const selExportMenuRef = useRef<HTMLDivElement>(null)

  // Import build
  const importBuildRef = useRef<HTMLDivElement>(null)
  const [showImportBuild, setShowImportBuild] = useState(false)
  const [importBuildUrl, setImportBuildUrl] = useState('')
  const [importBuildStatus, setImportBuildStatus] = useState<'idle' | 'success' | 'error'>('idle')

  // Filters (builds tab)
  const [filterClass, setFilterClass] = useState<ClassType | 'all'>('all')
  const [filterTags, setFilterTags] = useState<Set<string>>(new Set())
  const [filterArchetypes, setFilterArchetypes] = useState<Set<string>>(new Set())

  // Tag editor
  const [editingTagsBuildId, setEditingTagsBuildId] = useState<string | null>(null)

  // Publish modal
  const [publishBuildId, setPublishBuildId] = useState<string | null>(null)
  const [publishName, setPublishName] = useState('')
  const [publishDesc, setPublishDesc] = useState('')
  const [publishTags, setPublishTags] = useState<string[]>([])
  const [publishArchetypes, setPublishArchetypes] = useState<string[]>([])
  const [publishing, setPublishing] = useState(false)
  const [publishDone, setPublishDone] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  // Delete confirm
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null)

  // Bulk import
  const [showBulkImport, setShowBulkImport] = useState(false)
  const [bulkImportText, setBulkImportText] = useState('')
  const [bulkImportResult, setBulkImportResult] = useState<{ buildsAdded: number; recipesAdded: number; errors: string[] } | null>(null)

  // Folder share/import
  const [copiedFolderId, setCopiedFolderId] = useState<string | null>(null)
  const [copiedRecipeFolderId, setCopiedRecipeFolderId] = useState<string | null>(null)

  // Folder state (tracks expanded; empty = all closed by default)
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null)
  const [renameFolderValue, setRenameFolderValue] = useState('')
  const [showNewFolder, setShowNewFolder] = useState(false)
  const [newFolderName, setNewFolderName] = useState('')

  // Drag state
  const [dragBuildId, setDragBuildId] = useState<string | null>(null)
  const [dragOverFolderId, setDragOverFolderId] = useState<string | null>(null)
  const [dragRecipeCrHash, setDragRecipeCrHash] = useState<string | null>(null)
  const [dragOverRecipeFolderId, setDragOverRecipeFolderId] = useState<string | null>(null)

  // Recipe folder state (tracks expanded; empty = all closed by default)
  const [recipeExpandedFolders, setRecipeExpandedFolders] = useState<Set<string>>(new Set())
  const [renamingRecipeFolderId, setRenamingRecipeFolderId] = useState<string | null>(null)
  const [renamingRecipeFolderValue, setRenamingRecipeFolderValue] = useState('')
  const [showNewRecipeFolder, setShowNewRecipeFolder] = useState(false)
  const [newRecipeFolderName, setNewRecipeFolderName] = useState('')
  const [recipeFolderMenuCrHash, setRecipeFolderMenuCrHash] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement>(null)
  const navigate = useNavigate()

  // Store
  const builds   = useFavoritesStore((s) => s.builds)
  const items    = useFavoritesStore((s) => s.items)
  const recipes  = useFavoritesStore((s) => s.recipes)
  const folders  = useFavoritesStore((s) => s.folders)
  const removeBuild     = useFavoritesStore((s) => s.removeBuild)
  const removeItem      = useFavoritesStore((s) => s.removeItem)
  const toggleRecipe    = useFavoritesStore((s) => s.toggleRecipe)
  const renameItem      = useFavoritesStore((s) => s.renameItem)
  const renameBuild     = useFavoritesStore((s) => s.renameBuild)
  const renameRecipe    = useFavoritesStore((s) => s.renameRecipe)
  const addBuild        = useFavoritesStore((s) => s.addBuild)
  const updateBuildMeta = useFavoritesStore((s) => s.updateBuildMeta)
  const createFolder    = useFavoritesStore((s) => s.createFolder)
  const renameFolder    = useFavoritesStore((s) => s.renameFolder)
  const deleteFolder    = useFavoritesStore((s) => s.deleteFolder)
  const mergeFolders    = useFavoritesStore((s) => s.mergeFolders)
  const recipeFolders        = useFavoritesStore((s) => s.recipeFolders)
  const createRecipeFolder   = useFavoritesStore((s) => s.createRecipeFolder)
  const renameRecipeFolder   = useFavoritesStore((s) => s.renameRecipeFolder)
  const deleteRecipeFolder   = useFavoritesStore((s) => s.deleteRecipeFolder)
  const setRecipeFolder      = useFavoritesStore((s) => s.setRecipeFolder)
  const userId   = useProfileStore((s) => s.userId)
  const username = useProfileStore((s) => s.username)
  const getItemById = useDataStore((s) => s.getItemById)
  const atreeData = useDataStore((s) => s.atreeData)
  const isDataLoaded = useDataStore((s) => s.isLoaded)
  const syncFromSupabase = useFavoritesStore((s) => s.syncFromSupabase)

  // Auto-sync from Supabase on page mount to catch changes from the mod
  useEffect(() => {
    if (userId) syncFromSupabase(userId)
  }, [userId, syncFromSupabase])

  // Decode weapon names from build hashes (cached)
  const buildWeaponNames = useMemo(() => {
    const map = new Map<string, string>()
    for (const build of builds) {
      if (build.weaponName) { map.set(build.id, build.weaponName); continue }
      try {
        if (build.hash.startsWith('WPB1:')) continue
        const raw = build.hash.includes('#') ? build.hash.split('#').pop()! : build.hash
        const r = decodeWynnBuilderHash(raw)
        const wid = r?.itemIds[4]
        if (wid !== null && wid !== undefined) {
          const w = getItemById(wid)
          if (w) map.set(build.id, w.displayName ?? w.name)
        }
      } catch {
        // Ignore malformed or legacy hashes in local storage.
      }
    }
    return map
  }, [builds, getItemById])

  // Auto-detect archetypes from ability tree (cached per build)
  const buildAutoArchetypes = useMemo(() => {
    const map = new Map<string, string[]>()
    for (const build of builds) {
      try {
        let nodeIds: number[] = []
        let effectiveClass = build.classType
        if (build.hash.startsWith('WPB1:')) {
          const r = decodeWPBHash(build.hash)
          nodeIds = r?.activeAbilityNodes ?? []
        } else {
          const raw = build.hash.includes('#') ? build.hash.split('#').pop()! : build.hash
          const r = decodeWynnBuilderHash(raw)
          if (r?.atreeBits) {
            nodeIds = decodeWBAtreeBits(r.atreeBits, build.classType, atreeData)
            // If stored classType gives 0 nodes, try to detect the correct class
            if (nodeIds.length === 0) {
              const detected = detectClassFromAtreeBits(r.atreeBits, atreeData)
              if (detected) {
                effectiveClass = detected
                nodeIds = decodeWBAtreeBits(r.atreeBits, detected, atreeData)
              }
            }
          }
        }
        if (nodeIds.length > 0) {
          const archs = computeArchetypesFromNodeIds(nodeIds, effectiveClass, atreeData)
          if (archs.length > 0) map.set(build.id, archs)
        }
      } catch {
        // Ignore malformed or incompatible build data.
      }
    }
    return map
  }, [builds, atreeData])

  // Click-outside for menus
  useEffect(() => {
    function handler(e: MouseEvent) {
      if (showExportMenu && exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node))
        setShowExportMenu(false)
      if (showImportDropdown && importDropdownRef.current && !importDropdownRef.current.contains(e.target as Node))
        setShowImportDropdown(false)
      if (showSelExportMenu && selExportMenuRef.current && !selExportMenuRef.current.contains(e.target as Node))
        setShowSelExportMenu(false)
      if (showImportBuild && importBuildRef.current && !importBuildRef.current.contains(e.target as Node))
        setShowImportBuild(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [showExportMenu, showImportDropdown, showSelExportMenu, showImportBuild])

  // ── Functions ───────────────────────────────────────────────────────────────

  function toggleFilterTag(tag: string) {
    setFilterTags(prev => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })
  }

  function toggleFilterArchetype(arch: string) {
    setFilterArchetypes(prev => {
      const next = new Set(prev)
      if (next.has(arch)) next.delete(arch)
      else next.add(arch)
      return next
    })
  }

  function resetFilters() {
    setFilterClass('all')
    setFilterTags(new Set())
    setFilterArchetypes(new Set())
  }

  function handleImportBuild() {
    const input = importBuildUrl.trim()
    if (!input) return

    // Folder JSON (wpf format)
    if (input.startsWith('{')) {
      try {
        const data = JSON.parse(input)
        if (data.wpf && data.name && Array.isArray(data.builds)) {
          const newFolderId = createFolder(data.name as string, userId)
          for (const b of data.builds as { hash: string; name: string; classType: ClassType; level: number; tags?: string[]; archetypes?: string[]; description?: string; weaponName?: string }[]) {
            if (!b.hash || !b.classType) continue
            const existing = builds.find(e => e.hash === b.hash)
            if (existing) {
              const existingIds = existing.folderIds ?? (existing.folderId ? [existing.folderId] : [])
              if (!existingIds.includes(newFolderId))
                updateBuildMeta(existing.id, { folderIds: [...existingIds, newFolderId] }, userId)
            } else {
              addBuild({ hash: b.hash, name: b.name, classType: b.classType, level: b.level, tags: b.tags, archetypes: b.archetypes, description: b.description, weaponName: b.weaponName, folderIds: [newFolderId], dataSource: detectHashDataSource(b.hash) }, userId)
            }
          }
          setImportBuildStatus('success')
          setTimeout(() => { setImportBuildUrl(''); setImportBuildStatus('idle'); setShowImportBuild(false) }, 1200)
          return
        }
        if (data.wprf && data.name && Array.isArray(data.recipes)) {
          const newFolderId = createRecipeFolder(data.name as string, userId)
          for (const r of data.recipes as { crHash: string; name: string; skill: string; type: string }[]) {
            if (!r.crHash) continue
            const existing = useFavoritesStore.getState().recipes.find(e => e.crHash === r.crHash)
            if (!existing) {
              const decoded = decodeCraftedWBHash(r.crHash)
              toggleRecipe({ recipeId: decoded?.recipeId ?? 0, name: r.name || 'Crafted', skill: r.skill || '', type: r.type || 'HELMET', crHash: r.crHash }, userId)
            }
            setRecipeFolder(r.crHash, newFolderId, userId)
          }
          setImportBuildStatus('success')
          setTimeout(() => { setImportBuildUrl(''); setImportBuildStatus('idle'); setShowImportBuild(false) }, 1200)
          return
        }
      } catch {
        // Ignore invalid import payloads and continue with other formats.
      }
    }

    // WynnBuilder crafter URL or bare CR- hash → save to recipes tab
    const crafterUrlMatch = input.match(/crafter\/#([A-Za-z0-9+-]+)/)
    const crafterHash = crafterUrlMatch?.[1] ?? (input.startsWith('CR-') ? input : null)
    if (crafterHash) {
      try {
        const { recipes: dbRecipes, ingredients } = useDataStore.getState()
        const src = decodeCraftedWBHash(crafterHash)
        if (src) {
          const recipe = dbRecipes.find(r => r.id === src.recipeId)
          const typePart = recipe ? (RECIPE_TYPE_DISPLAY[recipe.type] ?? recipe.type) : 'Crafted'
          let name = typePart
          if (recipe) {
            try {
              const slots: CraftingSlot[] = src.ingredientIds.map(id => ({
                ingredient: id === 4000 ? null : (ingredients.find(i => i.id === id) ?? null),
              }))
              const craftResult = calculateCraft(recipe, slots, src.materialTiers)
              const top3 = [...craftResult.identifications]
                .filter(id => Math.abs(id.max) > 0)
                .sort((a, b) => Math.abs(b.max) - Math.abs(a.max))
                .slice(0, 3)
              const idPart = top3.map(id => ID_SHORT[id.name] ?? id.name).join('/')
              if (idPart) name = `${idPart} ${typePart}`
            } catch {
              // Ignore naming derivation failures and keep fallback name.
            }
          }
          if (!useFavoritesStore.getState().hasRecipe(crafterHash)) {
            toggleRecipe({ recipeId: src.recipeId, name, skill: recipe?.skill ?? '', type: recipe?.type ?? 'HELMET', crHash: crafterHash }, userId)
          }
          setImportBuildStatus('success')
          setTimeout(() => { setImportBuildUrl(''); setImportBuildStatus('idle'); setShowImportBuild(false) }, 1200)
          return
        }
      } catch {
        // Ignore crafter decode failures for this input.
      }
    }

    const wpbHash = input.includes('#') ? input.split('#').pop()! : input
    if (wpbHash.startsWith('WPB1:')) {
      const r = decodeWPBHash(wpbHash)
      if (r) {
        addBuild({ hash: wpbHash, name: r.buildName, classType: r.classType, level: r.level, dataSource: r.dataSource }, userId)
        setImportBuildStatus('success')
        setTimeout(() => { setImportBuildUrl(''); setImportBuildStatus('idle'); setShowImportBuild(false) }, 1200)
        return
      }
    }

    const extracted = extractWynnBuilderHash(input)
    if (extracted) {
      const r = decodeWynnBuilderHash(extracted.hash, extracted.isBeta)
      if (r) {
        let detectedClass: ClassType = 'warrior'
        let buildName = ''
        let classDetectedFromWeapon = false
        const weaponId = r.itemIds[4]
        if (weaponId !== null) {
          const weapon = getItemById(weaponId)
          if (weapon?.classReq) { detectedClass = weapon.classReq; classDetectedFromWeapon = true }
          if (weapon) buildName = weapon.displayName ?? weapon.name
        }
        // Fallback: if weapon is crafted/not found, detect class from atree bits
        if (!classDetectedFromWeapon && r.atreeBits && r.atreeBits.length > 0) {
          const detected = detectClassFromAtreeBits(r.atreeBits, atreeData)
          if (detected) detectedClass = detected
        }
        if (!buildName) buildName = detectedClass.charAt(0).toUpperCase() + detectedClass.slice(1)
        addBuild({ hash: extracted.hash, name: buildName, classType: detectedClass, level: r.level, dataSource: r.dataSource }, userId)
        setImportBuildStatus('success')
        setTimeout(() => { setImportBuildUrl(''); setImportBuildStatus('idle'); setShowImportBuild(false) }, 1200)
        return
      }
    }

    setImportBuildStatus('error')
  }

  async function shareFolder(folder: { id: string; name: string }, folderBuilds: typeof builds) {
    const payload = JSON.stringify({
      wpf: 1,
      name: folder.name,
      builds: folderBuilds.map(b => ({
        hash: b.hash,
        name: b.name,
        classType: b.classType,
        level: b.level,
        tags: b.tags,
        archetypes: b.archetypes,
        description: b.description,
        weaponName: b.weaponName,
        dataSource: b.dataSource,
      })),
    })
    try { await navigator.clipboard.writeText(payload) } catch {
      const inp = document.createElement('input')
      inp.value = payload; document.body.appendChild(inp); inp.select()
      document.execCommand('copy'); document.body.removeChild(inp)
    }
    setCopiedFolderId(folder.id)
    setTimeout(() => setCopiedFolderId(null), 2000)
  }

  async function shareRecipeFolder(folder: { id: string; name: string }, folderRecipes: typeof recipes) {
    const payload = JSON.stringify({
      wprf: 1,
      name: folder.name,
      recipes: folderRecipes.map(r => ({
        crHash: r.crHash,
        name: r.name,
        skill: r.skill,
        type: r.type,
      })),
    })
    try { await navigator.clipboard.writeText(payload) } catch {
      const inp = document.createElement('input')
      inp.value = payload; document.body.appendChild(inp); inp.select()
      document.execCommand('copy'); document.body.removeChild(inp)
    }
    setCopiedRecipeFolderId(folder.id)
    setTimeout(() => setCopiedRecipeFolderId(null), 2000)
  }

  function processBulkImport() {
    const result = { buildsAdded: 0, recipesAdded: 0, errors: [] as string[] }
    const { recipes: dbRecipes, ingredients, isLoaded } = useDataStore.getState()
    if (!isLoaded || dbRecipes.length === 0) {
      setBulkImportResult({ buildsAdded: 0, recipesAdded: 0, errors: ['Game data is still loading — please wait a moment and try again.'] })
      return
    }
    const urlRegex = /https?:\/\/wynnbuilder(?:-beta)?\.github\.io\/(?:(builder|crafter)\/)?#([A-Za-z0-9+-]+)/g
    let match: RegExpExecArray | null
    while ((match = urlRegex.exec(bulkImportText)) !== null) {
      const mode = match[1]
      const hash = match[2]
      if (mode === 'crafter') {
        try {
          const src = decodeCraftedWBHash(hash)
          if (!src) { result.errors.push(`Invalid crafter hash: ${hash.slice(0, 10)}…`); continue }
          const recipe = dbRecipes.find(r => r.id === src.recipeId)
          if (!recipe) { result.errors.push(`Recipe ID ${src.recipeId} not found`); continue }
          if (recipes.some(r => r.crHash === hash)) continue
          const slots: CraftingSlot[] = src.ingredientIds.map(id => ({
            ingredient: id === 4000 ? null : (ingredients.find(i => i.id === id) ?? null),
          }))
          const craftResult = calculateCraft(recipe, slots, src.materialTiers)
          const top3 = [...craftResult.identifications]
            .filter(id => Math.abs(id.max) > 0)
            .sort((a, b) => Math.abs(b.max) - Math.abs(a.max))
            .slice(0, 3)
          const idPart = top3.map(id => ID_SHORT[id.name] ?? id.name).join('/')
          const typePart = RECIPE_TYPE_DISPLAY[recipe.type] ?? recipe.type
          const name = idPart ? `${idPart} ${typePart}` : typePart
          toggleRecipe({ recipeId: src.recipeId, name, skill: recipe.skill, type: recipe.type, crHash: hash }, userId)
          result.recipesAdded++
        } catch {
          result.errors.push(`Failed to import crafter URL`)
        }
      } else {
        try {
          const r = decodeWynnBuilderHash(hash)
          if (!r) { result.errors.push(`Invalid builder hash: ${hash.slice(0, 10)}…`); continue }
          let detectedClass: ClassType = 'warrior'
          let classDetectedFromWeapon = false
          const weaponId = r.itemIds[4]
          if (weaponId !== null) {
            const weapon = getItemById(weaponId)
            if (weapon?.classReq) { detectedClass = weapon.classReq; classDetectedFromWeapon = true }
          }
          if (!classDetectedFromWeapon && r.atreeBits && r.atreeBits.length > 0) {
            const detected = detectClassFromAtreeBits(r.atreeBits, atreeData)
            if (detected) detectedClass = detected
          }
          let archetypes: string[] = []
          if (r.atreeBits && r.atreeBits.length > 0) {
            try {
              const nodeIds = decodeWBAtreeBits(r.atreeBits, detectedClass, atreeData)
              archetypes = computeArchetypesFromNodeIds(nodeIds, detectedClass, atreeData)
            } catch {
              // Ignore malformed atree bit payloads and keep empty archetypes.
            }
          }
          const className = detectedClass.charAt(0).toUpperCase() + detectedClass.slice(1)
          const name = archetypes.length > 0 ? `${className} - ${archetypes[0]}` : className
          addBuild({ hash, name, classType: detectedClass, level: r.level, archetypes, dataSource: r.dataSource }, userId)
          result.buildsAdded++
        } catch {
          result.errors.push(`Failed to import builder URL`)
        }
      }
    }
    setBulkImportResult(result)
  }

  function openPublish(build: { id: string; name: string; tags?: string[]; archetypes?: string[]; description?: string }) {
    const effectiveArchs = build.archetypes ?? buildAutoArchetypes.get(build.id) ?? []
    setPublishBuildId(build.id)
    setPublishName(build.name)
    setPublishTags(build.tags ?? [])
    setPublishArchetypes(effectiveArchs)
    setPublishDesc(build.description ?? '')
    setPublishDone(false)
    setPublishError(null)
    setPublishing(false)
  }

  async function handlePublish() {
    if (!userId) { setPublishError('Sign in to publish builds.'); return }
    if (!publishBuildId) return
    const build = builds.find(b => b.id === publishBuildId)
    if (!build) return
    // Block duplicate: same hash already published by this user
    const dupBuild = builds.find(b => b.hash === build.hash && b.publishedId && b.id !== publishBuildId)
    if (dupBuild) {
      setPublishError(`This build is already published as "${dupBuild.name}". Delist it first to re-publish.`)
      return
    }
    setPublishing(true)
    setPublishError(null)
    try {
      const result = await publishBuild(userId, username ?? 'Anonymous', {
        authorName: username ?? 'Anonymous',
        name: publishName || build.name,
        hash: build.hash,
        classType: build.classType,
        level: build.level,
        tags: publishTags,
        description: publishDesc,
        archetypes: publishArchetypes.length ? publishArchetypes : undefined,
        weaponName: buildWeaponNames.get(build.id),
      })
      await incrementBuildSaves(result.id)
      updateBuildMeta(publishBuildId, { publishedId: result.id }, userId)
      setPublishDone(true)
      setTimeout(() => { setPublishBuildId(null); setPublishDone(false); setPublishing(false) }, 2000)
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Failed to publish. Check the browser console for details.')
      setPublishing(false)
    }
  }

  async function handleDelist(build: { id: string; publishedId: string }) {
    if (!userId) return
    await unpublishBuild(userId, build.publishedId)
    updateBuildMeta(build.id, { publishedId: undefined }, userId)
  }

  function toggleFolderCollapse(id: string) {
    setExpandedFolders(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  function startRenameFolder(id: string, name: string) {
    setRenameFolderValue(name)
    setRenamingFolderId(id)
  }

  function commitFolderRename() {
    const trimmed = renameFolderValue.trim()
    if (trimmed && renamingFolderId) renameFolder(renamingFolderId, trimmed, userId)
    setRenamingFolderId(null)
  }

  function handleCreateFolder() {
    const name = newFolderName.trim()
    if (!name) return
    createFolder(name, userId)
    setNewFolderName('')
    setShowNewFolder(false)
  }

  function getBuildFolderIds(build: { folderIds?: string[]; folderId?: string }): string[] {
    if (build.folderIds !== undefined) return build.folderIds
    if (build.folderId) return [build.folderId]
    return []
  }

  function toggleBuildFolder(buildId: string, folderId: string) {
    const build = builds.find(b => b.id === buildId)
    if (!build) return
    const current = getBuildFolderIds(build)
    const next = current.includes(folderId)
      ? current.filter(id => id !== folderId)
      : [...current, folderId]
    updateBuildMeta(buildId, { folderIds: next, folderId: undefined }, userId)
  }

  function toggleRecipeFolderCollapse(id: string) {
    setRecipeExpandedFolders(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id); else next.add(id)
      return next
    })
  }

  function handleCreateRecipeFolder() {
    const name = newRecipeFolderName.trim()
    if (!name) return
    createRecipeFolder(name, userId)
    setNewRecipeFolderName('')
    setShowNewRecipeFolder(false)
  }

  function commitRecipeFolderRename() {
    const trimmed = renamingRecipeFolderValue.trim()
    if (trimmed && renamingRecipeFolderId) renameRecipeFolder(renamingRecipeFolderId, trimmed, userId)
    setRenamingRecipeFolderId(null)
  }

  async function exportToClipboard(ids?: Set<string>) {
    const toExport = ids ? builds.filter(b => ids.has(b.id)) : builds
    const payload: Record<string, unknown> = { version: 1, builds: toExport }
    if (!ids) payload.folders = folders
    const json = JSON.stringify(payload, null, 2)
    try { await navigator.clipboard.writeText(json) } catch {
      const el = document.createElement('textarea')
      el.value = json; document.body.appendChild(el); el.select()
      document.execCommand('copy'); document.body.removeChild(el)
    }
    setExportCopied(true)
    setShowExportMenu(false); setShowSelExportMenu(false)
    setTimeout(() => setExportCopied(false), 2000)
    clearSelection()
  }

  async function handleImportClipboard() {
    setShowImportDropdown(false); setImportError(null)
    try {
      const text = await navigator.clipboard.readText()
      const data = JSON.parse(text)
      if (!data?.builds || !Array.isArray(data.builds)) {
        setImportError('Clipboard does not contain a valid library export.')
        return
      }
      if (data.folders && Array.isArray(data.folders)) mergeFolders(data.folders, userId)
      let imported = 0
      for (const b of data.builds) {
        if (b.hash && b.name && b.classType) {
          addBuild({ hash: b.hash, name: b.name, classType: b.classType, level: b.level ?? 121, folderIds: b.folderIds, dataSource: b.dataSource ?? detectHashDataSource(b.hash) }, userId)
          imported++
        }
      }
      setImportError(imported > 0 ? null : 'No valid builds found in clipboard.')
    } catch { setImportError('Failed to read or parse clipboard.') }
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

  function clearSelection() { setSelectedIds(new Set()) }

  function deselect(id: string) {
    setSelectedIds(prev => { const next = new Set(prev); next.delete(id); return next })
  }

  // Drag-select: mousedown starts, mousemove over cards continues, mouseup ends
  useEffect(() => {
    const stop = () => { isDragSelecting.current = false }
    window.addEventListener('mouseup', stop)
    return () => window.removeEventListener('mouseup', stop)
  }, [])

  const startDragSelect = useCallback((id: string) => {
    if (!selectMode) return
    const willSelect = !selectedIds.has(id)
    dragSelectValue.current = willSelect
    isDragSelecting.current = true
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (willSelect) next.add(id)
      else next.delete(id)
      return next
    })
  }, [selectMode, selectedIds])

  const continueDragSelect = useCallback((id: string) => {
    if (!isDragSelecting.current || !selectMode) return
    setSelectedIds(prev => {
      const next = new Set(prev)
      if (dragSelectValue.current) next.add(id)
      else next.delete(id)
      return next
    })
  }, [selectMode])

  function switchTab(t: Tab) {
    setTab(t); setQuery(''); setSelectedIds(new Set()); setSelectMode(false)
  }

  function exportBuilds(ids?: Set<string>) {
    const toExport = ids ? builds.filter(b => ids.has(b.id)) : builds
    const payload: Record<string, unknown> = { version: 1, builds: toExport }
    if (!ids) payload.folders = folders
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `wynnextras-builds-${Date.now()}.json`; a.click()
    URL.revokeObjectURL(url); clearSelection()
  }

  function handleImportFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onerror = () => setImportError('Failed to read file.')
    reader.onload = (ev) => {
      try {
        const raw = ev.target?.result
        if (typeof raw !== 'string') { setImportError('Failed to read file.'); return }
        const data = JSON.parse(raw)
        if (!data?.builds || !Array.isArray(data.builds)) { setImportError('Invalid file format.'); return }
        if (data.folders && Array.isArray(data.folders)) mergeFolders(data.folders, userId)
        let imported = 0
        for (const b of data.builds) {
          if (b.hash && b.name && b.classType) {
            addBuild({ hash: b.hash, name: b.name, classType: b.classType, level: b.level ?? 121, folderIds: b.folderIds, dataSource: b.dataSource ?? detectHashDataSource(b.hash) }, userId)
            imported++
          }
        }
        setImportError(imported > 0 ? null : 'No valid builds found in file.')
      } catch { setImportError('Failed to parse file.') }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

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

  async function handleShare(hash: string, id: string) {
    const build = builds.find(b => b.id === id)
    const route = build?.dataSource === 'legacy' ? 'legacy' : 'builder'
    const url = `${window.location.origin}/${route}/#${hash}`
    try { await navigator.clipboard.writeText(url) } catch {
      const inp = document.createElement('input')
      inp.value = url; document.body.appendChild(inp); inp.select()
      document.execCommand('copy'); document.body.removeChild(inp)
    }
    setCopiedId(id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  // ── Filtered data ──────────────────────────────────────────────────────────

  const q = query.toLowerCase()

  const filteredBuilds = useMemo(() => {
    let result = builds
    if (filterClass !== 'all') result = result.filter(b => b.classType === filterClass)
    if (filterTags.size > 0) result = result.filter(b => (b.tags ?? []).some(t => filterTags.has(t)))
    if (filterArchetypes.size > 0) result = result.filter(b => {
      const effectiveArchs = b.archetypes ?? buildAutoArchetypes.get(b.id) ?? []
      return effectiveArchs.some(a => filterArchetypes.has(a))
    })
    if (q) result = result.filter(b => {
      const wName = buildWeaponNames.get(b.id) ?? ''
      return b.name.toLowerCase().includes(q) || wName.toLowerCase().includes(q)
    })
    return result.slice().sort((a, b) => (b.savedAt ?? 0) - (a.savedAt ?? 0))
  }, [builds, filterClass, filterTags, filterArchetypes, q, buildWeaponNames, buildAutoArchetypes])

  const filteredItems   = items.filter((i) => (i.displayName ?? i.name).toLowerCase().includes(q))
  const filteredRecipes = recipes.filter(
    (r) => r.name.toLowerCase().includes(q) || (SKILL_LABELS[r.skill] ?? r.skill).toLowerCase().includes(q),
  )

  const tabs: { key: Tab; label: string; count: number }[] = [
    { key: 'builds',  label: 'Builds',  count: builds.length },
    { key: 'items',   label: 'Items',   count: items.length },
    { key: 'recipes', label: 'Recipes', count: recipes.length },
  ]

  const selCount = selectedIds.size
  const hasActiveFilters = filterClass !== 'all' || filterTags.size > 0 || filterArchetypes.size > 0
  const isLibraryEmpty = builds.length === 0 && items.length === 0 && recipes.length === 0

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">

      {/* Header */}
      <motion.div
        className="mb-6 flex items-start justify-between gap-4 flex-wrap"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: 'easeOut' }}
      >
        <div>
          <h1 className="text-2xl font-bold text-text-primary mb-1">Library</h1>
          <p className="text-sm text-text-muted">
            Your saved builds, items, and crafting recipes
            <span className={`ml-2 ${builds.length >= 200 ? 'text-error' : 'text-text-muted/60'}`}>
              ({builds.length}/200 builds)
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap shrink-0">
          <input ref={fileInputRef} type="file" accept=".json" className="hidden" onChange={handleImportFile} />

          {/* Browse Builds (primary) */}
          <button
            onClick={() => navigate('/browse')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-glow-purple/15 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/25 transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
          >
            <GlobeIcon /> Browse Builds
          </button>

          {/* Import dropdown (consolidates bulk / single / library file / clipboard) */}
          <div ref={importDropdownRef} className="relative">
            <button
              onClick={() => { setImportError(null); setShowImportDropdown(v => !v); setShowExportMenu(false); setShowImportBuild(false) }}
              aria-haspopup="menu"
              aria-expanded={showImportDropdown}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
            >
              <DownloadIcon /> Import
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${showImportDropdown ? 'rotate-180' : ''}`}>
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
            {showImportDropdown && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1 bg-bg-deep border border-border rounded-lg overflow-hidden shadow-lg w-[min(300px,calc(100vw-2rem))]"
                style={{ zIndex: 'var(--z-dropdown)' }}
              >
                <button
                  role="menuitem"
                  onClick={() => { setShowImportDropdown(false); setShowBulkImport(true); setBulkImportText(''); setBulkImportResult(null) }}
                  className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0"><DownloadIcon /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium">Import build(s) from links…</span>
                    <span className="block text-[11px] text-text-muted">Paste one or many WynnBuilder / crafter URLs</span>
                  </span>
                </button>
                <button
                  role="menuitem"
                  onClick={() => { setShowImportDropdown(false); setShowImportBuild(true); setImportBuildStatus('idle') }}
                  className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0"><WrenchIcon /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium">Import single build…</span>
                    <span className="block text-[11px] text-text-muted">Add one build, crafter link, or shared folder</span>
                  </span>
                </button>
                <div className="h-px bg-border" />
                <button
                  role="menuitem"
                  onClick={() => { setImportError(null); setShowImportDropdown(false); fileInputRef.current?.click() }}
                  className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0"><UploadIcon /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium">Import library file…</span>
                    <span className="block text-[11px] text-text-muted">Restore an exported .json library</span>
                  </span>
                </button>
                <button
                  role="menuitem"
                  onClick={handleImportClipboard}
                  className="w-full flex items-start gap-2.5 px-3 py-2.5 text-left text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <span className="mt-0.5 shrink-0"><ClipboardIcon /></span>
                  <span className="min-w-0">
                    <span className="block text-xs font-medium">Paste library from clipboard…</span>
                    <span className="block text-[11px] text-text-muted">Restore a library copied to your clipboard</span>
                  </span>
                </button>
              </div>
            )}

            {/* Single-build import popover (opened from the dropdown) */}
            {showImportBuild && (
              <div ref={importBuildRef} className="absolute right-0 top-full mt-1 bg-bg-deep border border-border rounded-lg shadow-lg p-2.5 w-[min(272px,calc(100vw-2rem))]" style={{ zIndex: 'var(--z-dropdown)' }}>
                <p className="text-xs text-text-muted mb-1.5 px-0.5">Paste a WynnBuilder URL, crafter URL, or shared folder</p>
                <div className="flex gap-1.5">
                  <input
                    autoFocus
                    type="text"
                    value={importBuildUrl}
                    onChange={e => { setImportBuildUrl(e.target.value); setImportBuildStatus('idle') }}
                    onKeyDown={e => { if (e.key === 'Enter') handleImportBuild(); if (e.key === 'Escape') setShowImportBuild(false) }}
                    placeholder="https://wynnbuilder.github.io/..."
                    className="flex-1 rounded-lg text-xs text-text-primary bg-bg-base border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 focus:ring-2 focus:ring-glow-purple/50 px-2 py-1.5"
                  />
                  <button
                    onClick={handleImportBuild}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 transition-all cursor-pointer"
                  >
                    Save
                  </button>
                </div>
                {importBuildStatus === 'success' && <p className="text-xs text-success mt-1.5 px-0.5">Saved!</p>}
                {importBuildStatus === 'error' && <p className="text-xs text-error mt-1.5 px-0.5">Invalid URL. Try a WynnBuilder or crafter link.</p>}
              </div>
            )}
          </div>

          {/* Export Library dropdown */}
          <div ref={exportMenuRef} className="relative">
            <button
              onClick={() => { if (isLibraryEmpty) return; setShowExportMenu(v => !v); setShowImportDropdown(false) }}
              disabled={isLibraryEmpty}
              title={isLibraryEmpty ? 'Your library is empty — nothing to export yet.' : undefined}
              aria-haspopup="menu"
              aria-expanded={showExportMenu}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:text-text-secondary disabled:hover:bg-surface"
            >
              <UploadIcon /> Export Library
            </button>
            {showExportMenu && !isLibraryEmpty && (
              <div
                role="menu"
                className="absolute right-0 top-full mt-1 bg-bg-deep border border-border rounded-lg overflow-hidden shadow-lg min-w-[170px]"
                style={{ zIndex: 'var(--z-dropdown)' }}
              >
                <button
                  role="menuitem"
                  onClick={() => { exportBuilds(); setShowExportMenu(false) }}
                  className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                >
                  <UploadIcon /> Export JSON File
                </button>
                <button
                  role="menuitem"
                  onClick={() => exportToClipboard()}
                  className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors cursor-pointer ${exportCopied ? 'text-success' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}
                >
                  <ClipboardIcon /> {exportCopied ? 'Copied!' : 'Copy to Clipboard'}
                </button>
              </div>
            )}
          </div>
        </div>
      </motion.div>

      {importError && (
        <div className="mb-4 px-3 py-2 rounded-lg bg-error/10 border border-error/20 text-error text-xs">
          {importError}
        </div>
      )}

      {/* Tabs */}
      <motion.div
        className="flex flex-wrap gap-1 bg-surface border border-border rounded-lg p-1 w-fit mb-4"
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
      >
        {tabs.map(({ key, label, count }) => (
          <button
            key={key}
            onClick={() => switchTab(key)}
            className={`flex items-center gap-1.5 px-4 py-1.5 rounded-md text-sm font-medium transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 ${
              tab === key ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-muted hover:text-text-primary'
            }`}
          >
            {label}
            <span className={`text-xs px-1.5 py-0.5 rounded ${tab === key ? 'bg-glow-purple/25 text-glow-purple' : 'bg-surface-hover text-text-muted'}`}>
              {count}
            </span>
          </button>
        ))}
      </motion.div>

      {/* Build Filters (builds tab only) */}
      <AnimatePresence>
        {tab === 'builds' && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden mb-3"
          >
            <div className="flex flex-wrap gap-1.5 items-center pb-1">
              {/* Class chips */}
              {(['all', 'warrior', 'archer', 'mage', 'assassin', 'shaman'] as const).map(c => (
                <button
                  key={c}
                  onClick={() => { setFilterClass(c); setFilterArchetypes(new Set()) }}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border transition-all cursor-pointer ${
                    filterClass === c
                      ? 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple'
                      : 'bg-surface border-border text-text-muted hover:text-text-secondary hover:border-border/80'
                  }`}
                >
                  {c !== 'all' && <ClassIcon classType={c} size={13} />}
                  {c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}
                </button>
              ))}

              <div className="w-px h-4 bg-border/60 mx-0.5" />

              {/* Tag filter chips */}
              {PREDEFINED_TAGS.map(tag => (
                <button
                  key={tag}
                  onClick={() => toggleFilterTag(tag)}
                  className="px-2 py-0.5 rounded-md text-[11px] font-bold border transition-all cursor-pointer"
                  style={
                    filterTags.has(tag)
                      ? { backgroundColor: TAG_COLORS[tag], borderColor: TAG_COLORS[tag], color: 'white', boxShadow: `0 0 8px ${TAG_COLORS[tag]}55` }
                      : { borderColor: `${TAG_COLORS[tag]}55`, color: TAG_COLORS[tag], background: `${TAG_COLORS[tag]}12` }
                  }
                >
                  {tag}
                </button>
              ))}

              {/* Archetype chips (only when class is selected) */}
              {filterClass !== 'all' && CLASS_ARCHETYPES[filterClass] && (
                <>
                  <div className="w-px h-4 bg-border/60 mx-0.5" />
                  {CLASS_ARCHETYPES[filterClass].map(arch => {
                    const color = ARCHETYPE_COLORS[arch]
                    const active = filterArchetypes.has(arch)
                    return (
                      <button
                        key={arch}
                        onClick={() => toggleFilterArchetype(arch)}
                        className="px-2.5 py-0.5 rounded-md text-xs border transition-all cursor-pointer"
                        style={active
                          ? { backgroundColor: `${color}33`, borderColor: `${color}77`, color }
                          : { borderColor: `${color}33`, color: `${color}99`, background: 'transparent' }
                        }
                      >
                        {arch}
                      </button>
                    )
                  })}
                </>
              )}

              {/* Reset */}
              {hasActiveFilters && (
                <button
                  onClick={resetFilters}
                  className="px-2 py-0.5 rounded-md text-[11px] text-text-muted border border-border/50 hover:border-border hover:text-text-primary cursor-pointer transition-all"
                >
                  × Clear
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter + Selection bar */}
      <motion.div
        className="mb-5 space-y-2"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.18, ease: 'easeOut' }}
      >
        <div className="flex gap-2">
          <div className="relative flex-1">
            <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
            </svg>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === 'builds' ? 'Filter by name or weapon…' : `Filter ${tab}…`}
              className="w-full bg-surface border border-border rounded-lg pl-9 pr-4 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 focus:ring-2 focus:ring-glow-purple/50 transition-colors"
            />
          </div>
          <button
            onClick={() => { setSelectMode(v => !v); if (selectMode) clearSelection() }}
            className={`px-3 py-2 rounded-lg text-xs font-medium border transition-all cursor-pointer shrink-0 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 ${selectMode ? 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple' : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}
          >
            Select
          </button>
        </div>

        <AnimatePresence>
          {selCount > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="flex flex-wrap items-center gap-2 px-3 py-2 rounded-lg bg-glow-purple/10 border border-glow-purple/20"
            >
              <span className="text-xs text-glow-purple font-medium flex-1">{selCount} selected</span>
              {tab === 'builds' && (
                <div ref={selExportMenuRef} className="relative">
                  <button
                    onClick={() => { setShowSelExportMenu(v => !v); setShowExportMenu(false) }}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
                  >
                    <UploadIcon /> Export
                  </button>
                  {showSelExportMenu && (
                    <div className="absolute left-0 top-full mt-1 bg-bg-deep border border-border rounded-lg overflow-hidden shadow-lg min-w-[170px]" style={{ zIndex: 'var(--z-dropdown)' }}>
                      <button
                        onClick={() => { exportBuilds(selectedIds); setShowSelExportMenu(false) }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-colors cursor-pointer"
                      >
                        <UploadIcon /> Export JSON File
                      </button>
                      <button
                        onClick={() => exportToClipboard(selectedIds)}
                        className={`w-full flex items-center gap-2 px-3 py-2 text-xs transition-colors cursor-pointer ${exportCopied ? 'text-success' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}
                      >
                        <ClipboardIcon /> {exportCopied ? 'Copied!' : 'Copy to Clipboard'}
                      </button>
                    </div>
                  )}
                </div>
              )}
              {confirmDeleteKey === 'bulk' ? (
                <span className="flex items-center gap-1">
                  <span className="text-xs text-error font-medium">Delete {selectedIds.size}?</span>
                  <button
                    onClick={() => { deleteSelected(); setConfirmDeleteKey(null) }}
                    className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer"
                  >Confirm</button>
                  <button
                    onClick={() => setConfirmDeleteKey(null)}
                    className="px-2 py-1 rounded-lg text-xs font-medium text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                  >Cancel</button>
                </span>
              ) : (
                <button
                  onClick={() => setConfirmDeleteKey('bulk')}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-medium bg-error/10 border border-error/20 text-error hover:bg-error/20 transition-all cursor-pointer"
                >
                  <TrashIcon /> Delete
                </button>
              )}
              <button
                onClick={clearSelection}
                className="px-3 py-1 rounded-lg text-xs font-medium text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              >
                Clear
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* ── Builds ── */}
      {tab === 'builds' && (() => {
        const renderBuild = (build: (typeof filteredBuilds)[0], i: number) => {
          const cc = CLASS_COLORS[build.classType]
          const copied = copiedId === build.id
          const isRenaming = renamingId === build.id
          const isSelected = selectedIds.has(build.id)
          const weaponName = buildWeaponNames.get(build.id)
          const isEditingTags = editingTagsBuildId === build.id
          return (
            <motion.div
              key={build.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.03, ease: 'easeOut' }}
              style={dragBuildId === build.id ? { opacity: 0.45 } : undefined}
            >
              <div
                draggable
                onDragStart={() => setDragBuildId(build.id)}
                onDragEnd={() => { setDragBuildId(null); setDragOverFolderId(null) }}
              >
              <GlassCard padding="sm" hoverable style={isSelected ? { borderColor: 'color-mix(in srgb, var(--color-glow-magenta) 70%, transparent)' } : undefined}>
                <div
                  className="flex items-center gap-3 cursor-pointer rounded-lg transition-colors select-none"
                  onMouseDown={e => { if (selectMode && e.button === 0) { e.preventDefault(); startDragSelect(build.id) } }}
                  onMouseEnter={() => continueDragSelect(build.id)}
                  onClick={() => { if (!selectMode && !isRenaming) navigate(`/${build.dataSource === 'legacy' ? 'legacy' : 'builder'}#${build.hash}`) }}
                >
                  {selectMode && (
                    <button onClick={e => { e.stopPropagation(); toggleSelect(build.id) }} className="cursor-pointer shrink-0" title="Select">
                      <CheckCircleIcon checked={isSelected} />
                    </button>
                  )}
                  <div className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${cc}18`, color: cc, border: `1px solid ${cc}33` }}>
                    <ClassIcon classType={build.classType} size={38} />
                  </div>
                  <div className="flex-1 min-w-0">
                    {isRenaming ? (
                      <RenameInput value={renameValue} onChange={setRenameValue} onCommit={() => commitRename((name) => renameBuild(build.id, name, userId))} onCancel={() => setRenamingId(null)} />
                    ) : (
                      <div className="text-sm font-semibold text-text-primary truncate flex items-center gap-1.5">
                        {build.name}
                        {build.dataSource === 'legacy' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-warning/15 text-warning border border-warning/20 shrink-0">Legacy</span>
                        )}
                      </div>
                    )}
                    <div className="text-xs text-text-muted mt-0.5 truncate">
                      Lv.&nbsp;{build.level}{' · '}{build.classType[0].toUpperCase() + build.classType.slice(1)}
                      {weaponName && <>{' · '}<span className="text-text-secondary">{weaponName}</span></>}
                      {' · '}{timeAgo(build.savedAt)}
                    </div>
                    <TagChips tags={build.tags} archetypes={build.archetypes ?? buildAutoArchetypes.get(build.id) ?? []} classType={build.classType} />
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                    <button onClick={() => handleShare(build.hash, build.id)} className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 ${copied ? 'bg-success/15 text-success border-success/25' : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`} title="Copy share link" aria-label="Copy share link">
                      {copied ? <><svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg><span className="hidden sm:inline">Copied</span></> : <><ShareIcon /><span className="hidden sm:inline">Share</span></>}
                    </button>
                    <button onClick={() => setEditingTagsBuildId(isEditingTags ? null : build.id)} className={`p-1.5 transition-colors cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 ${isEditingTags ? 'text-glow-purple bg-glow-purple/10' : 'text-text-muted hover:text-glow-purple hover:bg-glow-purple/10'}`} title="Edit tags, archetype & folder" aria-label="Edit tags, archetype and folder">
                      <TagIcon />
                    </button>
                    <button onClick={() => startRename(build.id, build.name)} className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60" title="Rename" aria-label="Rename build">
                      <PencilIcon />
                    </button>
                    {build.publishedId ? (
                      confirmDelistId === build.id ? (
                        <span className="flex items-center gap-1">
                          <button onClick={() => { handleDelist({ id: build.id, publishedId: build.publishedId! }); setConfirmDelistId(null) }} className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer">Confirm</button>
                          <button onClick={() => setConfirmDelistId(null)} className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer">Cancel</button>
                        </span>
                      ) : (
                        <button onClick={() => setConfirmDelistId(build.id)} className="px-2 py-1 text-xs font-medium text-error hover:text-error/80 hover:bg-error/10 transition-colors cursor-pointer rounded-lg" title="Delist from community">
                          Delist
                        </button>
                      )
                    ) : (
                      <button onClick={() => openPublish(build)} className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60" title="Publish build" aria-label="Publish build">
                        <GlobeIcon />
                      </button>
                    )}
                    {confirmDeleteKey === `build:${build.id}` ? (
                      <span className="flex items-center gap-1">
                        <button
                          onClick={() => { removeBuild(build.id, userId); deselect(build.id); setConfirmDeleteKey(null) }}
                          className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer"
                        >Confirm</button>
                        <button
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                        >Cancel</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmDeleteKey(`build:${build.id}`)} className="p-1.5 text-text-muted hover:text-error transition-colors cursor-pointer rounded-lg hover:bg-error/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60" title="Delete build" aria-label="Delete build">
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                </div>

                {/* Expanded panel: tags, archetypes, folders */}
                {isEditingTags && (
                  <div className="mt-2 pt-2 border-t border-border/50 space-y-2.5" onClick={e => e.stopPropagation()}>
                    <div className="space-y-2.5">
                        <div>
                          <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1.5">Tags</span>
                          <div className="flex flex-wrap gap-1.5">
                            {PREDEFINED_TAGS.map(tag => {
                              const active = build.tags?.includes(tag)
                              return (
                                <button key={tag} onClick={() => { const curr = build.tags ?? []; updateBuildMeta(build.id, { tags: active ? curr.filter(t => t !== tag) : [...curr, tag] }, userId) }} className="px-2 py-0.5 rounded-md text-[11px] font-bold border cursor-pointer transition-all" style={active ? { backgroundColor: TAG_COLORS[tag], borderColor: TAG_COLORS[tag], color: 'white' } : { borderColor: `${TAG_COLORS[tag]}55`, color: TAG_COLORS[tag], background: `${TAG_COLORS[tag]}12` }}>
                                  {tag}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                        {CLASS_ARCHETYPES[build.classType]?.length > 0 && (() => {
                          const autoArchs = buildAutoArchetypes.get(build.id) ?? []
                          const hasExplicit = (build.archetypes?.length ?? 0) > 0
                          const effectiveArchs = hasExplicit ? (build.archetypes ?? []) : autoArchs
                          return (
                            <div>
                              <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1.5">
                                Archetypes
                                {autoArchs.length > 0 && !hasExplicit && <span className="ml-1 text-glow-purple/50 normal-case font-normal">(auto-detected)</span>}
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {CLASS_ARCHETYPES[build.classType].map(arch => {
                                  const isActive = effectiveArchs.includes(arch)
                                  const isAutoOnly = !hasExplicit && autoArchs.includes(arch)
                                  const color = ARCHETYPE_COLORS[arch] ?? '#C77DFF'
                                  return (
                                    <button key={arch} onClick={() => { const base = hasExplicit ? (build.archetypes ?? []) : [...autoArchs]; updateBuildMeta(build.id, { archetypes: isActive ? base.filter(a => a !== arch) : [...base, arch] }, userId) }} className="px-2.5 py-0.5 rounded-md text-xs border cursor-pointer transition-all" style={isActive ? { backgroundColor: `${color}22`, borderColor: `${color}55`, color, borderStyle: isAutoOnly ? 'dashed' : 'solid' } : { borderColor: 'color-mix(in srgb, var(--color-text-muted) 40%, transparent)', color: 'var(--color-text-muted)', background: 'transparent', borderStyle: 'solid' }}>
                                      {arch}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>
                          )
                        })()}
                        {/* Folder assignment — multi-select, builds can belong to many folders */}
                        {folders.length > 0 && (
                          <div>
                            <span className="text-[10px] text-text-muted uppercase tracking-wider block mb-1.5">Folders <span className="normal-case font-normal text-text-muted/70">(click to toggle)</span></span>
                            <div className="flex flex-wrap gap-1.5">
                              {folders.map(f => {
                                const inFolder = getBuildFolderIds(build).includes(f.id)
                                return (
                                  <button key={f.id} onClick={() => toggleBuildFolder(build.id, f.id)} className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg text-xs border cursor-pointer transition-all" style={inFolder ? { backgroundColor: 'color-mix(in srgb, var(--color-glow-purple) 15%, transparent)', borderColor: 'color-mix(in srgb, var(--color-glow-purple) 40%, transparent)', color: 'var(--color-glow-purple)' } : { borderColor: 'color-mix(in srgb, var(--color-text-muted) 40%, transparent)', color: 'var(--color-text-muted)', background: 'transparent' }}>
                                    {inFolder ? <FolderOpenIcon size={11} /> : <FolderClosedIcon size={11} />} {f.name}
                                  </button>
                                )
                              })}
                            </div>
                          </div>
                        )}
                    </div>
                  </div>
                )}
              </GlassCard>
              </div>
            </motion.div>
          )
        }

        // New Folder row
        const newFolderRow = (
          <div className="flex items-center gap-2 mb-3">
            {showNewFolder ? (
              <div className="flex items-center gap-1.5">
                <input autoFocus value={newFolderName} onChange={e => setNewFolderName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleCreateFolder(); if (e.key === 'Escape') { setShowNewFolder(false); setNewFolderName('') } }} placeholder="Folder name…" className="text-xs rounded-md border border-glow-purple/40 bg-surface px-2.5 py-1.5 text-text-primary outline-none focus:border-glow-purple/70 focus:ring-2 focus:ring-glow-purple/50 w-36" />
                <button onClick={handleCreateFolder} className="text-xs px-2.5 py-1.5 rounded-lg bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 transition-all cursor-pointer">Create</button>
                <button onClick={() => { setShowNewFolder(false); setNewFolderName('') }} className="text-xs text-text-muted hover:text-text-primary cursor-pointer transition-colors">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setShowNewFolder(true)} className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer">
                <FolderPlusIcon /> New Folder
              </button>
            )}
          </div>
        )

        // Flat list when no folders exist
        if (folders.length === 0) {
          return (
            <div className="space-y-2">
              {newFolderRow}
              {filteredBuilds.length === 0 && <EmptyState empty={builds.length === 0} emptyMsg="No saved builds yet. Click the star in the builder to save a build." filteredMsg="No builds match your filter." tab="builds" />}
              {filteredBuilds.map((build, i) => renderBuild(build, i))}
            </div>
          )
        }

        // Folder accordion view
        return (
          <motion.div
            className="space-y-1"
            initial="hidden"
            animate="visible"
            variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.04 } } }}
          >
            <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }} transition={{ duration: 0.25, ease: 'easeOut' }}>
              {newFolderRow}
            </motion.div>
            {filteredBuilds.length === 0 && builds.length === 0 && <EmptyState empty emptyMsg="No saved builds yet. Click the star in the builder to save a build." filteredMsg="" tab="builds" />}
            <AnimatePresence>
            {folders.map((folder) => {
              const folderBuilds = filteredBuilds.filter(b => getBuildFolderIds(b).includes(folder.id))
              const isCollapsed = !expandedFolders.has(folder.id)
              const isRenamingThisFolder = renamingFolderId === folder.id
              const isDragOver = dragOverFolderId === folder.id
              return (
                <motion.div
                  key={folder.id}
                  variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="mb-3"
                  onDragOver={(e) => { e.preventDefault(); setDragOverFolderId(folder.id) }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverFolderId(null) }}
                  onDrop={(e) => { e.preventDefault(); if (dragBuildId) { const build = builds.find(b => b.id === dragBuildId); if (build && !getBuildFolderIds(build).includes(folder.id)) toggleBuildFolder(dragBuildId, folder.id) } setDragOverFolderId(null) }}
                >
                  <div className={`group flex items-center gap-2 px-2 py-1.5 mb-1 rounded-lg transition-all ${isDragOver ? 'bg-glow-purple/15 ring-1 ring-glow-purple/40' : 'hover:bg-surface/50'}`}>
                    {/* Chevron + folder icon */}
                    <button onClick={() => toggleFolderCollapse(folder.id)} className="flex items-center gap-1 text-glow-purple/70 hover:text-glow-purple transition-colors cursor-pointer shrink-0">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${isCollapsed ? '' : 'rotate-90'}`}>
                        <polyline points="9 18 15 12 9 6"/>
                      </svg>
                      {isCollapsed ? <FolderClosedIcon size={15} /> : <FolderOpenIcon size={15} />}
                    </button>
                    {isRenamingThisFolder ? (
                      <input autoFocus value={renameFolderValue} onChange={e => setRenameFolderValue(e.target.value)} onBlur={commitFolderRename} onKeyDown={e => { if (e.key === 'Enter') commitFolderRename(); if (e.key === 'Escape') setRenamingFolderId(null) }} className="text-sm font-medium text-text-primary bg-surface border border-glow-purple/50 rounded-md px-2 py-1 outline-none focus:ring-2 focus:ring-glow-purple/50 flex-1" />
                    ) : (
                      <span className="text-sm font-medium text-text-secondary hover:text-text-primary cursor-pointer transition-colors flex-1 truncate select-none" onClick={() => toggleFolderCollapse(folder.id)}>
                        {folder.name}
                      </span>
                    )}
                    <span className="text-xs text-text-muted shrink-0">{folderBuilds.length}</span>
                    {isDragOver && <span className="text-[10px] text-glow-purple/70 shrink-0">Drop to add</span>}
                    <button onClick={() => startRenameFolder(folder.id, folder.name)} className="opacity-60 hover:opacity-100 p-1 text-text-muted hover:text-glow-purple transition-all cursor-pointer rounded" title="Rename folder" aria-label="Rename folder">
                      <PencilIcon />
                    </button>
                    <button
                      onClick={() => shareFolder(folder, folderBuilds)}
                      className={`opacity-60 hover:opacity-100 p-1 transition-all cursor-pointer rounded ${copiedFolderId === folder.id ? 'text-success opacity-100' : 'text-text-muted hover:text-glow-purple'}`}
                      title="Copy folder to clipboard"
                      aria-label="Copy folder to clipboard"
                    >
                      {copiedFolderId === folder.id ? <ClipboardIcon /> : <ShareIcon />}
                    </button>
                    {confirmDeleteKey === `folder:${folder.id}` ? (
                      <span className="flex items-center gap-1">
                        <span className="text-[10px] text-text-muted mr-0.5 hidden sm:inline">(builds stay in your library)</span>
                        <button
                          onClick={() => { deleteFolder(folder.id, userId); setConfirmDeleteKey(null) }}
                          className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer"
                        >Confirm</button>
                        <button
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                        >Cancel</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmDeleteKey(`folder:${folder.id}`)} className="opacity-60 hover:opacity-100 p-1 text-text-muted hover:text-error transition-all cursor-pointer rounded" title="Delete folder" aria-label="Delete folder">
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {!isCollapsed && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: 'easeInOut' }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-2 pl-5 border-l border-border/30 ml-2.5">
                          {folderBuilds.length === 0 ? (
                            <p className="text-xs text-text-muted py-2 pl-1">
                              {dragBuildId ? 'Drop here to add build' : 'Empty — drag a build here or use the ⊞ tag panel.'}
                            </p>
                          ) : folderBuilds.map((b, i) => renderBuild(b, i))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
            </AnimatePresence>
            {/* Unfiled section */}
            {(() => {
              const unfiledBuilds = filteredBuilds.filter(b => {
                const ids = getBuildFolderIds(b)
                return ids.length === 0 || !ids.some(id => folders.find(f => f.id === id))
              })
              return (
                <motion.div
                  className="mb-3"
                  variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                >
                  <div className="flex items-center gap-2 px-2 py-1.5 mb-1">
                    <span className="text-xs text-text-muted uppercase tracking-wider font-medium">Unfiled</span>
                    <span className="text-xs text-text-muted">{unfiledBuilds.length}</span>
                  </div>
                  <div className="space-y-2">
                    {unfiledBuilds.length === 0
                      ? <p className="text-xs text-text-muted py-1 pl-1">No unfiled builds.</p>
                      : unfiledBuilds.map((b, i) => renderBuild(b, i))}
                  </div>
                </motion.div>
              )
            })()}
          </motion.div>
        )
      })()}

      {/* ── Items ── */}
      {tab === 'items' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {filteredItems.length === 0 && (
            <div className="col-span-2">
              <EmptyState
                empty={items.length === 0}
                emptyMsg="No saved items yet. Click the star on an equipped item to save it."
                filteredMsg="No items match your filter."
                tab="items"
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
                transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.03, ease: 'easeOut' }}
              >
                <GlassCard padding="sm" style={isSelected ? { borderColor: 'color-mix(in srgb, var(--color-glow-magenta) 70%, transparent)' } : undefined}>
                  <div
                    className="flex items-center gap-3 rounded-lg transition-colors select-none"
                    onMouseDown={e => { if (selectMode && e.button === 0) { e.preventDefault(); startDragSelect(item.name) } }}
                    onMouseEnter={() => continueDragSelect(item.name)}
                  >
                    {selectMode && (
                      <button onClick={e => { e.stopPropagation(); toggleSelect(item.name) }} className="cursor-pointer shrink-0" title="Select">
                        <CheckCircleIcon checked={isSelected} />
                      </button>
                    )}
                    <div className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0" style={{ background: `${color}18`, border: `1px solid ${color}33` }}>
                      <ItemIcon itemType={item.type as ItemType} className="w-8 h-8" alt={item.displayName ?? item.name} />
                    </div>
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
                      <div className="text-xs text-text-muted capitalize mt-0.5 truncate">
                        <span className="font-medium" style={{ color }}>{item.rarity}</span>
                        {' · '}{item.type.replace(/_/g, ' ')} · Lv.&nbsp;{item.level} · {timeAgo(item.savedAt)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={e => e.stopPropagation()}>
                      {item.crHash && (
                        <button
                          onClick={() => navigate(`/crafter?import=${encodeURIComponent(item.crHash!)}`)}
                          className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
                          title="Show recipe"
                          aria-label="Show recipe"
                        >
                          <WrenchIcon />
                        </button>
                      )}
                      <button
                        onClick={() => startRename(item.name, item.displayName ?? item.name)}
                        className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
                        title="Rename"
                        aria-label="Rename item"
                      >
                        <PencilIcon />
                      </button>
                      {confirmDeleteKey === `item:${item.name}` ? (
                        <span className="flex items-center gap-1">
                          <button
                            onClick={() => { removeItem(item.name, userId); deselect(item.name); setConfirmDeleteKey(null) }}
                            className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer"
                          >Confirm</button>
                          <button
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                          >Cancel</button>
                        </span>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteKey(`item:${item.name}`)}
                          className="p-1.5 text-text-muted hover:text-error transition-colors cursor-pointer rounded-lg hover:bg-error/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
                          title="Delete item"
                          aria-label="Delete item"
                        >
                          <TrashIcon />
                        </button>
                      )}
                    </div>
                  </div>
                </GlassCard>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* ── Recipes ── */}
      {recipeFolderMenuCrHash && (
        <div className="fixed inset-0" style={{ zIndex: 'var(--z-dropdown)' }} onClick={() => setRecipeFolderMenuCrHash(null)} />
      )}
      {tab === 'recipes' && (() => {
        const renderRecipe = (recipe: (typeof filteredRecipes)[0], i: number) => {
          const key = recipe.crHash ?? String(recipe.recipeId)
          const isRenaming = renamingId === key
          const isSelected = selectedIds.has(key)
          const isMenuOpen = recipeFolderMenuCrHash === key
          return (
            <motion.div
              key={key}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i, 8) * 0.03, ease: 'easeOut' }}
              style={dragRecipeCrHash === key ? { opacity: 0.45 } : undefined}
            >
              <div
                draggable
                onDragStart={() => setDragRecipeCrHash(key)}
                onDragEnd={() => { setDragRecipeCrHash(null); setDragOverRecipeFolderId(null) }}
              >
              <GlassCard padding="sm" hoverable style={isSelected ? { borderColor: 'color-mix(in srgb, var(--color-glow-magenta) 70%, transparent)' } : undefined}>
                <div
                  className="flex items-center gap-4 cursor-pointer rounded-lg transition-colors select-none"
                  onMouseDown={e => { if (selectMode && e.button === 0) { e.preventDefault(); startDragSelect(key) } }}
                  onMouseEnter={() => continueDragSelect(key)}
                  onClick={() => {
                    if (!selectMode && !isRenaming && recipe.crHash) navigate(`/crafter?import=${encodeURIComponent(recipe.crHash)}`)
                  }}
                >
                  {selectMode && (
                    <button onClick={e => { e.stopPropagation(); toggleSelect(key) }} className="cursor-pointer shrink-0" title="Select">
                      <CheckCircleIcon checked={isSelected} />
                    </button>
                  )}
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
                          <span className="ml-2 text-xs px-1.5 py-0.5 rounded-md bg-surface-hover text-text-muted font-normal">
                            {SKILL_LABELS[recipe.skill] ?? recipe.skill}
                          </span>
                        )}
                      </div>
                    )}
                    <div className="text-xs text-text-muted mt-0.5">{timeAgo(recipe.savedAt)}</div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                    {recipeFolders.length > 0 && (
                      <div className="relative" style={{ zIndex: 'var(--z-dropdown)' }}>
                        <button
                          onClick={() => setRecipeFolderMenuCrHash(isMenuOpen ? null : key)}
                          className={`p-1.5 transition-colors cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 ${recipe.folderId ? 'text-glow-purple bg-glow-purple/10' : 'text-text-muted hover:text-glow-purple hover:bg-glow-purple/10'}`}
                          title="Move to folder"
                          aria-label="Move recipe to folder"
                        >
                          <FolderClosedIcon size={13} />
                        </button>
                        {isMenuOpen && (
                          <div className="absolute right-0 top-full mt-1 bg-bg-deep border border-border rounded-lg overflow-hidden shadow-lg min-w-[140px]" style={{ zIndex: 'var(--z-dropdown)' }}>
                            {recipeFolders.map(f => (
                              <button
                                key={f.id}
                                onClick={() => { setRecipeFolder(recipe.crHash, recipe.folderId === f.id ? undefined : f.id, userId); setRecipeFolderMenuCrHash(null) }}
                                className={`w-full flex items-center gap-2 px-3 py-2 text-xs text-left transition-colors cursor-pointer ${recipe.folderId === f.id ? 'text-glow-purple bg-glow-purple/10' : 'text-text-secondary hover:text-text-primary hover:bg-surface-hover'}`}
                              >
                                {recipe.folderId === f.id ? <FolderOpenIcon size={11} /> : <FolderClosedIcon size={11} />}
                                {f.name}
                              </button>
                            ))}
                            {recipe.folderId && (
                              <button
                                onClick={() => { setRecipeFolder(recipe.crHash, undefined, userId); setRecipeFolderMenuCrHash(null) }}
                                className="w-full flex items-center gap-2 px-3 py-2 text-xs text-text-muted hover:text-error hover:bg-error/10 transition-colors cursor-pointer border-t border-border"
                              >
                                Remove from folder
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      onClick={() => startRename(key, recipe.name)}
                      className="p-1.5 text-text-muted hover:text-glow-purple transition-colors cursor-pointer rounded-lg hover:bg-glow-purple/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
                      title="Rename"
                      aria-label="Rename recipe"
                    >
                      <PencilIcon />
                    </button>
                    {confirmDeleteKey === `recipe:${key}` ? (
                      <span className="flex items-center gap-1">
                        <button
                          onClick={() => { toggleRecipe(recipe, userId); deselect(key); setConfirmDeleteKey(null) }}
                          className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer"
                        >Confirm</button>
                        <button
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
                        >Cancel</button>
                      </span>
                    ) : (
                      <button
                        onClick={() => setConfirmDeleteKey(`recipe:${key}`)}
                        className="p-1.5 text-text-muted hover:text-error transition-colors cursor-pointer rounded-lg hover:bg-error/10 outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60"
                        title="Delete recipe"
                        aria-label="Delete recipe"
                      >
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                </div>
              </GlassCard>
              </div>
            </motion.div>
          )
        }

        const newFolderRow = (
          <div className="flex items-center gap-2 mb-3">
            {showNewRecipeFolder ? (
              <div className="flex items-center gap-1.5">
                <input autoFocus value={newRecipeFolderName} onChange={e => setNewRecipeFolderName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') handleCreateRecipeFolder(); if (e.key === 'Escape') { setShowNewRecipeFolder(false); setNewRecipeFolderName('') } }} placeholder="Folder name…" className="text-xs rounded-md border border-glow-purple/40 bg-surface px-2.5 py-1.5 text-text-primary outline-none focus:border-glow-purple/70 focus:ring-2 focus:ring-glow-purple/50 w-36" />
                <button onClick={handleCreateRecipeFolder} className="text-xs px-2.5 py-1.5 rounded-lg bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 transition-all cursor-pointer">Create</button>
                <button onClick={() => { setShowNewRecipeFolder(false); setNewRecipeFolderName('') }} className="text-xs text-text-muted hover:text-text-primary cursor-pointer transition-colors">Cancel</button>
              </div>
            ) : (
              <button onClick={() => setShowNewRecipeFolder(true)} className="flex items-center gap-1.5 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer">
                <FolderPlusIcon /> New Folder
              </button>
            )}
          </div>
        )

        if (recipeFolders.length === 0) {
          return (
            <div className="space-y-2">
              {newFolderRow}
              {filteredRecipes.length === 0 && <EmptyState empty={recipes.length === 0} emptyMsg="No saved recipes yet. Star a crafted item in the builder or use the star in the crafter." filteredMsg="No recipes match your filter." tab="recipes" />}
              {filteredRecipes.map((r, i) => renderRecipe(r, i))}
            </div>
          )
        }

        return (
          <motion.div
            className="space-y-1"
            initial="hidden"
            animate="visible"
            variants={{ hidden: {}, visible: { transition: { staggerChildren: 0.04 } } }}
          >
            <motion.div variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }} transition={{ duration: 0.25, ease: 'easeOut' }}>
              {newFolderRow}
            </motion.div>
            {filteredRecipes.length === 0 && recipes.length === 0 && <EmptyState empty emptyMsg="No saved recipes yet. Star a crafted item in the builder or use the star in the crafter." filteredMsg="" tab="recipes" />}
            <AnimatePresence>
            {recipeFolders.map((folder) => {
              const folderRecipes = filteredRecipes.filter(r => r.folderId === folder.id)
              const isCollapsed = !recipeExpandedFolders.has(folder.id)
              const isRenamingThisFolder = renamingRecipeFolderId === folder.id
              const isDragOver = dragOverRecipeFolderId === folder.id
              return (
                <motion.div
                  key={folder.id}
                  variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                  className="mb-3"
                  onDragOver={(e) => { e.preventDefault(); setDragOverRecipeFolderId(folder.id) }}
                  onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragOverRecipeFolderId(null) }}
                  onDrop={(e) => { e.preventDefault(); if (dragRecipeCrHash) { setRecipeFolder(dragRecipeCrHash, folder.id, userId) } setDragOverRecipeFolderId(null) }}
                >
                  <div className={`group flex items-center gap-2 px-2 py-1.5 mb-1 rounded-lg transition-all ${isDragOver ? 'bg-glow-purple/15 ring-1 ring-glow-purple/40' : 'hover:bg-surface/50'}`}>
                    <button onClick={() => toggleRecipeFolderCollapse(folder.id)} className="flex items-center gap-1 text-glow-purple/70 hover:text-glow-purple transition-colors cursor-pointer shrink-0">
                      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className={`transition-transform ${isCollapsed ? '' : 'rotate-90'}`}>
                        <polyline points="9 18 15 12 9 6"/>
                      </svg>
                      {isCollapsed ? <FolderClosedIcon size={15} /> : <FolderOpenIcon size={15} />}
                    </button>
                    {isRenamingThisFolder ? (
                      <input autoFocus value={renamingRecipeFolderValue} onChange={e => setRenamingRecipeFolderValue(e.target.value)} onBlur={commitRecipeFolderRename} onKeyDown={e => { if (e.key === 'Enter') commitRecipeFolderRename(); if (e.key === 'Escape') setRenamingRecipeFolderId(null) }} className="text-sm font-medium text-text-primary bg-surface border border-glow-purple/50 rounded-md px-2 py-1 outline-none focus:ring-2 focus:ring-glow-purple/50 flex-1" />
                    ) : (
                      <span className="text-sm font-medium text-text-secondary hover:text-text-primary cursor-pointer transition-colors flex-1 truncate select-none" onClick={() => toggleRecipeFolderCollapse(folder.id)}>
                        {folder.name}
                      </span>
                    )}
                    <span className="text-xs text-text-muted shrink-0">{folderRecipes.length}</span>
                    <button onClick={() => { setRenamingRecipeFolderValue(folder.name); setRenamingRecipeFolderId(folder.id) }} className="opacity-60 hover:opacity-100 p-1 text-text-muted hover:text-glow-purple transition-all cursor-pointer rounded" title="Rename folder" aria-label="Rename folder">
                      <PencilIcon />
                    </button>
                    <button
                      onClick={() => shareRecipeFolder(folder, folderRecipes)}
                      className={`opacity-60 hover:opacity-100 p-1 transition-all cursor-pointer rounded ${copiedRecipeFolderId === folder.id ? 'text-success opacity-100' : 'text-text-muted hover:text-glow-purple'}`}
                      title="Copy folder to clipboard"
                      aria-label="Copy folder to clipboard"
                    >
                      {copiedRecipeFolderId === folder.id ? <ClipboardIcon /> : <ShareIcon />}
                    </button>
                    {confirmDeleteKey === `rfolder:${folder.id}` ? (
                      <span className="flex items-center gap-1">
                        <button onClick={() => { deleteRecipeFolder(folder.id, userId); setConfirmDeleteKey(null) }} className="px-2 py-1 rounded-lg text-xs font-medium bg-error/20 border border-error/40 text-error hover:bg-error/30 transition-all cursor-pointer">Confirm</button>
                        <button onClick={() => setConfirmDeleteKey(null)} className="px-2 py-1 rounded-lg text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer">Cancel</button>
                      </span>
                    ) : (
                      <button onClick={() => setConfirmDeleteKey(`rfolder:${folder.id}`)} className="opacity-60 hover:opacity-100 p-1 text-text-muted hover:text-error transition-all cursor-pointer rounded" title="Delete folder" aria-label="Delete folder">
                        <TrashIcon />
                      </button>
                    )}
                  </div>
                  <AnimatePresence initial={false}>
                    {!isCollapsed && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: 'easeInOut' }}
                        className="overflow-hidden"
                      >
                        <div className="space-y-2 pl-5 border-l border-border/30 ml-2.5">
                          {folderRecipes.length === 0 ? (
                            <p className="text-xs text-text-muted py-2 pl-1">{dragRecipeCrHash ? 'Drop here to add recipe' : 'Empty — drag a recipe here or use the folder icon.'}</p>
                          ) : folderRecipes.map((r, i) => renderRecipe(r, i))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )
            })}
            </AnimatePresence>
            {(() => {
              const unfiled = filteredRecipes.filter(r => !r.folderId || !recipeFolders.find(f => f.id === r.folderId))
              return (
                <motion.div
                  className="mb-3"
                  variants={{ hidden: { opacity: 0, y: 10 }, visible: { opacity: 1, y: 0 } }}
                  transition={{ duration: 0.25, ease: 'easeOut' }}
                >
                  <div className="flex items-center gap-2 px-2 py-1.5 mb-1">
                    <span className="text-xs text-text-muted uppercase tracking-wider font-medium">Unfiled</span>
                    <span className="text-xs text-text-muted">{unfiled.length}</span>
                  </div>
                  <div className="space-y-2">
                    {unfiled.length === 0
                      ? <p className="text-xs text-text-muted py-1 pl-1">No unfiled recipes.</p>
                      : unfiled.map((r, i) => renderRecipe(r, i))}
                  </div>
                </motion.div>
              )
            })()}
          </motion.div>
        )
      })()}

      {/* ── Bulk Import Modal ── */}
      <Modal
        isOpen={showBulkImport}
        onClose={() => setShowBulkImport(false)}
        title="Bulk Import"
        size="md"
      >
        <p className="text-xs text-text-muted mb-3">
          Paste any text containing WynnBuilder URLs. Builder links are saved as builds named "Class - Archetype"; crafter links are saved as recipes named by their top IDs.
        </p>
        <textarea
          autoFocus
          value={bulkImportText}
          onChange={e => { setBulkImportText(e.target.value); setBulkImportResult(null) }}
          placeholder={"spell dmg food\nhttps://wynnbuilder.github.io/crafter/#4aMaMaMaMaMaMac00\n\nFallen warrior\nhttps://wynnbuilder.github.io/builder/#..."}
          className="w-full h-48 rounded-lg text-xs text-text-primary bg-bg-base border border-border placeholder-text-muted outline-none focus:border-glow-purple/50 focus:ring-2 focus:ring-glow-purple/50 px-3 py-2 resize-none font-mono"
        />
        <div className="flex items-center gap-2 mt-3">
          <button
            onClick={processBulkImport}
            disabled={!bulkImportText.trim() || !isDataLoaded}
            className="px-4 py-2 rounded-lg text-sm font-medium bg-glow-purple/20 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Import
          </button>
          {bulkImportResult && (
            <span className="text-xs text-text-muted">
              {bulkImportResult.buildsAdded > 0 && <span className="text-success">{bulkImportResult.buildsAdded} build{bulkImportResult.buildsAdded !== 1 ? 's' : ''} added</span>}
              {bulkImportResult.buildsAdded > 0 && bulkImportResult.recipesAdded > 0 && <span className="text-text-muted"> · </span>}
              {bulkImportResult.recipesAdded > 0 && <span className="text-success">{bulkImportResult.recipesAdded} recipe{bulkImportResult.recipesAdded !== 1 ? 's' : ''} added</span>}
              {bulkImportResult.buildsAdded === 0 && bulkImportResult.recipesAdded === 0 && bulkImportResult.errors.length === 0 && <span className="text-text-muted">Nothing new found</span>}
            </span>
          )}
        </div>
        {bulkImportResult?.errors.length ? (
          <div className="mt-2 space-y-0.5">
            {bulkImportResult.errors.map((e, i) => (
              <p key={i} className="text-xs text-error">{e}</p>
            ))}
          </div>
        ) : null}
      </Modal>

      {/* ── Publish Modal ── */}
      <Modal
        isOpen={publishBuildId !== null}
        onClose={() => setPublishBuildId(null)}
        title="Publish Build"
        size="md"
      >
        <div className="space-y-4">
          {/* Name */}
          <div>
            <label className="text-xs text-text-muted block mb-1">Name</label>
            <input
              value={publishName}
              onChange={e => setPublishName(e.target.value)}
              className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text-primary outline-none focus:border-glow-purple/50 focus:ring-2 focus:ring-glow-purple/50 transition-colors"
            />
          </div>

          {/* Tags */}
          <div>
            <label className="text-xs text-text-muted block mb-1.5">Tags</label>
            <div className="flex flex-wrap gap-1.5">
              {PREDEFINED_TAGS.map(tag => {
                const active = publishTags.includes(tag)
                return (
                  <button
                    key={tag}
                    onClick={() => setPublishTags(prev => active ? prev.filter(t => t !== tag) : [...prev, tag])}
                    className="px-2.5 py-1 rounded-md text-xs font-bold border cursor-pointer transition-all"
                    style={
                      active
                        ? { backgroundColor: TAG_COLORS[tag], borderColor: TAG_COLORS[tag], color: 'white', boxShadow: `0 0 8px ${TAG_COLORS[tag]}44` }
                        : { borderColor: `${TAG_COLORS[tag]}55`, color: TAG_COLORS[tag], background: `${TAG_COLORS[tag]}12` }
                    }
                  >
                    {tag}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Archetypes */}
          {(() => {
            const build = builds.find(b => b.id === publishBuildId)
            const archs = build ? (CLASS_ARCHETYPES[build.classType] ?? []) : []
            if (!archs.length) return null
            return (
              <div>
                <label className="text-xs text-text-muted block mb-1.5">Archetypes</label>
                <div className="flex flex-wrap gap-1.5">
                  {archs.map(arch => {
                    const active = publishArchetypes.includes(arch)
                    const color = ARCHETYPE_COLORS[arch] ?? '#C77DFF'
                    return (
                      <button
                        key={arch}
                        onClick={() => setPublishArchetypes(prev => active ? prev.filter(a => a !== arch) : [...prev, arch])}
                        className="px-2.5 py-1 rounded-md text-xs border cursor-pointer transition-all"
                        style={active
                          ? { backgroundColor: `${color}22`, borderColor: `${color}55`, color }
                          : { borderColor: 'color-mix(in srgb, var(--color-text-muted) 40%, transparent)', color: 'var(--color-text-muted)', background: 'transparent' }
                        }
                      >
                        {arch}
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })()}

          {/* Description */}
          <div>
            <label className="text-xs text-text-muted block mb-1">Description</label>
            <textarea
              value={publishDesc}
              onChange={e => setPublishDesc(e.target.value)}
              rows={3}
              placeholder="Describe your build — playstyle, gear choices, tips..."
              className="w-full bg-surface border border-border rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 focus:ring-2 focus:ring-glow-purple/50 transition-colors resize-none"
            />
          </div>

          {publishError && <p className="text-xs text-error">{publishError}</p>}

          <div className="flex gap-2 justify-end pt-1">
            <button
              onClick={() => setPublishBuildId(null)}
              className="px-4 py-2 rounded-lg text-sm text-text-muted hover:text-text-primary transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              onClick={handlePublish}
              disabled={publishing || publishDone}
              className={`px-5 py-2 rounded-lg text-sm font-medium border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 disabled:opacity-60 disabled:cursor-not-allowed ${
                publishDone
                  ? 'bg-success/20 text-success border-success/30'
                  : 'bg-glow-purple/20 border-glow-purple/30 text-glow-purple hover:bg-glow-purple/30'
              }`}
            >
              {publishDone ? '✓ Published!' : publishing ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </div>
      </Modal>

    </div>
  )
}

const EMPTY_CTA: Record<Tab, { to: string; label: string }[]> = {
  builds: [
    { to: '/builder', label: 'Open Builder →' },
    { to: '/browse', label: 'Browse public builds' },
  ],
  items: [{ to: '/atlas', label: 'Open the Atlas →' }],
  recipes: [{ to: '/crafter', label: 'Open Crafter →' }],
}

function EmptyState({ empty, emptyMsg, filteredMsg, tab }: { empty: boolean; emptyMsg: string; filteredMsg: string; tab: Tab }) {
  const ctas = EMPTY_CTA[tab]
  return (
    <div className="text-center py-16 text-text-muted text-sm">
      <div className="flex justify-center mb-3"><EmptyFolderIcon /></div>
      <p className="mb-5">{empty ? emptyMsg : filteredMsg}</p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        {ctas.map((cta, idx) => (
          <Link
            key={cta.to}
            to={cta.to}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium border transition-all cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-glow-purple/60 ${
              idx === 0
                ? 'bg-glow-purple/15 border-glow-purple/30 text-glow-purple hover:bg-glow-purple/25'
                : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
            }`}
          >
            {cta.label}
          </Link>
        ))}
      </div>
    </div>
  )
}
