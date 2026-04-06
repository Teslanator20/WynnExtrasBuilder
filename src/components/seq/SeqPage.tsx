import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import { useSeqStore } from '../../store/seqStore'
import type { SeqThread } from '../../store/seqStore'
import { useProfileStore } from '../../store/profileStore'
import { useFavoritesStore } from '../../store/favoritesStore'
import { detectHashDataSource, decodeWynnBuilderHash, decodeWPBHash } from '../../calc/encoding'
import { useDataStore } from '../../store/dataStore'
import { GlassCard } from '../ui/GlassCard'
import { ClassIcon } from '../ui/ClassIcon'
import { ThreadEditor } from './ThreadEditor'
import { PREDEFINED_TAGS, TAG_COLORS } from '../library/constants'
import type { ClassType } from '../../data/items'

function timeAgo(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`
  return `${Math.floor(d / 86_400_000)}d ago`
}

function parseBuildLink(raw: string): { label: string; url: string; hash: string } {
  const sepIdx = raw.indexOf('<') !== -1 ? raw.indexOf('<') : raw.indexOf('|')
  if (sepIdx !== -1) {
    const label = raw.slice(0, sepIdx).trim()
    const url = raw.slice(sepIdx + 1).trim()
    const hash = url.includes('#') ? url.slice(url.indexOf('#') + 1) : url
    return { label, url, hash }
  }
  const hash = raw.includes('#') ? raw.slice(raw.indexOf('#') + 1) : raw
  const shortHash = hash.length > 24 ? hash.slice(0, 24) + '...' : hash
  return { label: shortHash, url: raw, hash }
}

function BuildLinkPill({ label, hash }: { label: string; hash: string }) {
  const userId = useProfileStore((s) => s.userId)
  const savedBuild = useFavoritesStore((s) => s.builds.find((b) => b.hash === hash))
  const addBuild = useFavoritesStore((s) => s.addBuild)
  const removeBuild = useFavoritesStore((s) => s.removeBuild)
  const getItemById = useDataStore((s) => s.getItemById)

  function handleToggle(e: React.MouseEvent) {
    e.preventDefault()
    e.stopPropagation()
    if (!userId) return
    if (savedBuild) {
      removeBuild(savedBuild.id, userId)
    } else {
      let classType: ClassType = 'warrior'
      let level = 121
      try {
        if (hash.startsWith('WPB1:')) {
          const wpb = decodeWPBHash(hash)
          if (wpb) { classType = wpb.classType; level = wpb.level }
        } else {
          const wb = decodeWynnBuilderHash(hash)
          if (wb) {
            level = wb.level
            if (wb.detectedClassType) {
              classType = wb.detectedClassType
            } else {
              // Weapon is slot index 4 in our order (WB slot 8 mapped to our 4)
              const weaponId = wb.itemIds[4]
              if (weaponId != null) {
                const weapon = getItemById(weaponId)
                if (weapon?.classReq) classType = weapon.classReq
              }
            }
          }
        }
      } catch { /* use defaults */ }
      addBuild({
        name: label,
        hash,
        classType,
        level,
        dataSource: detectHashDataSource(hash),
      }, userId)
    }
  }

  return (
    <span className="inline-flex items-center rounded-md text-xs font-medium bg-glow-purple/10 border border-glow-purple/20 text-glow-purple">
      <Link
        to={`/builder#${hash}`}
        state={{ linkName: label }}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-glow-purple hover:bg-glow-purple/20 transition-colors no-underline rounded-l-md"
      >
        <svg width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
        </svg>
        {label}
      </Link>
      {userId && (
        <button
          type="button"
          onClick={handleToggle}
          title={savedBuild ? 'Remove from library' : 'Save to library'}
          className="relative z-10 flex items-center justify-center w-7 h-7 border-l border-glow-purple/20 hover:bg-glow-purple/20 transition-colors cursor-pointer rounded-r-md"
        >
          <svg width="12" height="12" viewBox="0 0 24 24" fill={savedBuild ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
            <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
          </svg>
        </button>
      )}
    </span>
  )
}

const StarIcon = ({ filled }: { filled?: boolean }) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5">
    <polygon points="12,2 15.09,8.26 22,9.27 17,14.14 18.18,21.02 12,17.77 5.82,21.02 7,14.14 2,9.27 8.91,8.26" />
  </svg>
)

const PlusIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" viewBox="0 0 24 24">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
)

const EditIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
    <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
  </svg>
)

const TrashIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
    <polyline points="3 6 5 6 21 6"/>
    <path d="m19 6-.867 14.142A2 2 0 0 1 16.138 22H7.862a2 2 0 0 1-1.995-1.858L5 6m5 0V4h4v2"/>
  </svg>
)

const BackIcon = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <polyline points="15 18 9 12 15 6" />
  </svg>
)

// ── Thread Detail View ──
function ThreadDetail({ thread, onBack, canEdit, onEdit, onDelete, onFavorite, isFavorited }: {
  thread: SeqThread
  onBack: () => void
  canEdit: boolean
  onEdit: () => void
  onDelete: () => void
  onFavorite: () => void
  isFavorited: boolean
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <motion.div
      initial={{ opacity: 0, x: 40 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 40 }}
      transition={{ duration: 0.2 }}
    >
      {/* Back + actions bar */}
      <div className="flex items-center gap-2 mb-4">
        <button
          onClick={onBack}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors cursor-pointer"
        >
          <BackIcon /> Back
        </button>
        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={onFavorite}
            className={`p-1.5 rounded-md transition-all cursor-pointer ${
              isFavorited ? 'text-yellow-400 hover:text-yellow-300' : 'text-text-muted hover:text-yellow-400'
            }`}
          >
            <StarIcon filled={isFavorited} />
          </button>
          {canEdit && (
            <>
              <button onClick={onEdit} title="Edit" className="p-1.5 rounded-md text-text-muted hover:text-text-primary transition-colors cursor-pointer">
                <EditIcon />
              </button>
              {confirmDelete ? (
                <div className="flex items-center gap-1">
                  <button onClick={onDelete} className="px-2.5 py-1 rounded text-[11px] font-medium bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors cursor-pointer">
                    Confirm
                  </button>
                  <button onClick={() => setConfirmDelete(false)} className="px-2.5 py-1 rounded text-[11px] font-medium bg-surface text-text-muted hover:bg-surface-hover transition-colors cursor-pointer">
                    Cancel
                  </button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)} title="Delete" className="p-1.5 rounded-md text-text-muted hover:text-red-400 transition-colors cursor-pointer">
                  <TrashIcon />
                </button>
              )}
            </>
          )}
        </div>
      </div>

      <GlassCard padding="lg">
        {/* Title row */}
        <div className="flex items-center gap-2 mb-2">
          {thread.classType && <ClassIcon classType={thread.classType as ClassType} size={18} />}
          <h2 className="text-lg font-bold text-text-primary">{thread.title}</h2>
        </div>

        {/* Meta row */}
        <div className="flex items-center gap-2 text-xs text-text-muted mb-4 flex-wrap">
          <span>by {thread.authorName}</span>
          <span>·</span>
          <span>{timeAgo(thread.createdAt)}</span>
          {thread.updatedAt > thread.createdAt + 60_000 && (
            <>
              <span>·</span>
              <span className="text-text-muted/60">edited {timeAgo(thread.updatedAt)}</span>
            </>
          )}
          {thread.tags.map((tag) => (
            <span
              key={tag}
              className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
              style={{ backgroundColor: `${TAG_COLORS[tag] ?? '#888'}22`, color: TAG_COLORS[tag] ?? '#888', border: `1px solid ${TAG_COLORS[tag] ?? '#888'}44` }}
            >
              {tag}
            </span>
          ))}
        </div>

        {/* Build links */}
        {thread.buildLinks.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-4">
            {thread.buildLinks.map((raw, i) => {
              const { label, hash } = parseBuildLink(raw)
              return <BuildLinkPill key={i} label={label} hash={hash} />
            })}
          </div>
        )}

        {/* Content */}
        {thread.content && (
          <p className="text-sm text-text-secondary whitespace-pre-wrap leading-relaxed">{thread.content}</p>
        )}

        {/* Edit log */}
        {thread.editLog.length > 0 && (
          <div className="mt-4 pt-3 border-t border-white/5">
            <p className="text-[10px] font-medium text-text-muted mb-1.5">Edit history</p>
            <div className="flex flex-col gap-0.5">
              {thread.editLog.map((entry, i) => (
                <span key={i} className="text-[10px] text-text-muted/60">
                  {entry.editorName} — {new Date(entry.editedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} {new Date(entry.editedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}
                </span>
              ))}
            </div>
          </div>
        )}
      </GlassCard>
    </motion.div>
  )
}

// ── Main Page ──
export function SeqPage() {
  const userId = useProfileStore((s) => s.userId)
  const isLoggedIn = useProfileStore((s) => s.isLoggedIn)
  const username = useProfileStore((s) => s.username)
  const providers = useProfileStore((s) => s.providers)
  const hasDiscord = providers.includes('discord')
  const canView = useProfileStore((s) => s.seqCanView)
  const canEdit = useProfileStore((s) => s.seqCanEdit)

  const {
    threads, threadsLoading, favoritedThreadIds,
    fetchThreads, createThread, updateThread, removeThread,
    toggleFavorite, fetchFavorites,
  } = useSeqStore()

  const [editorOpen, setEditorOpen] = useState(false)
  const [editingThread, setEditingThread] = useState<SeqThread | null>(null)
  const [filterFavs, setFilterFavs] = useState(false)
  const [filterClass, setFilterClass] = useState<ClassType | 'all'>('all')
  const [filterTags, setFilterTags] = useState<Set<string>>(new Set())
  const [viewingThread, setViewingThread] = useState<string | null>(null)

  useEffect(() => {
    if (canView) {
      fetchThreads()
      if (userId) fetchFavorites(userId)
    }
  }, [canView, userId, fetchThreads, fetchFavorites])

  async function handleSaveThread(title: string, content: string, buildLinks: string[], tags: string[], classType: string | null) {
    if (!userId) return
    try {
      if (editingThread) {
        await updateThread(editingThread.id, { title, content, buildLinks, tags, classType }, userId, username ?? 'Anonymous')
      } else {
        await createThread(title, content, buildLinks, tags, classType, userId, username ?? 'Anonymous')
      }
      setEditingThread(null)
    } catch { /* store handles error state */ }
  }

  async function handleDelete(threadId: string) {
    if (!userId) return
    try {
      await removeThread(threadId, userId)
      setViewingThread(null)
    } catch { /* store handles error state */ }
  }

  function toggleFilterTag(tag: string) {
    setFilterTags((prev) => {
      const next = new Set(prev)
      if (next.has(tag)) next.delete(tag)
      else next.add(tag)
      return next
    })
  }

  const displayedThreads = useMemo(() => {
    let result = threads
    if (filterFavs) result = result.filter((t) => favoritedThreadIds.has(t.id))
    if (filterClass !== 'all') result = result.filter((t) => t.classType === filterClass)
    if (filterTags.size > 0) result = result.filter((t) => t.tags.some((tag) => filterTags.has(tag)))
    return result
  }, [threads, filterFavs, filterClass, filterTags, favoritedThreadIds])

  const activeThread = viewingThread ? threads.find((t) => t.id === viewingThread) : null

  // ── Not logged in / no Discord ──
  if (!isLoggedIn || !hasDiscord) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
          <h1 className="text-2xl font-bold text-text-primary mb-3">Sequoia Builds</h1>
          <p className="text-sm text-text-muted mb-6">
            {!isLoggedIn
              ? 'Sign in with Discord and join the Sequoia guild to access build discussions.'
              : 'Link your Discord account in Settings to access this section.'}
          </p>
          <Link
            to="/login"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full text-sm font-medium bg-[#5865F2]/15 border border-[#5865F2]/30 text-[#5865F2] hover:bg-[#5865F2]/25 transition-all no-underline"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057c.002.022.015.043.03.056a19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
            </svg>
            {!isLoggedIn ? 'Sign in with Discord' : 'Go to Settings'}
          </Link>
        </motion.div>
      </div>
    )
  }

  if (!canView) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
          <h1 className="text-2xl font-bold text-text-primary mb-3">Sequoia Builds</h1>
          <p className="text-sm text-text-muted">
            You need the Sequoia role to view build discussions.
          </p>
        </motion.div>
      </div>
    )
  }

  // ── Authorized view ──
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <AnimatePresence mode="wait">
        {activeThread ? (
          <ThreadDetail
            key={activeThread.id}
            thread={activeThread}
            onBack={() => setViewingThread(null)}
            canEdit={canEdit}
            onEdit={() => { setEditingThread(activeThread); setEditorOpen(true) }}
            onDelete={() => handleDelete(activeThread.id)}
            onFavorite={() => userId && toggleFavorite(activeThread.id, userId)}
            isFavorited={favoritedThreadIds.has(activeThread.id)}
          />
        ) : (
          <motion.div
            key="list"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.2 }}
          >
            {/* Header */}
            <div className="flex items-start justify-between mb-4">
              <div>
                <h1 className="text-2xl font-bold text-text-primary mb-1">Sequoia Builds</h1>
                <p className="text-sm text-text-muted">Guild build discussions and shared builds</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFilterFavs((v) => !v)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    filterFavs
                      ? 'bg-yellow-400/15 border-yellow-400/30 text-yellow-400'
                      : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                  }`}
                >
                  <StarIcon filled={filterFavs} /> Favorites
                </button>
                {canEdit && (
                  <button
                    onClick={() => { setEditingThread(null); setEditorOpen(true) }}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-glow-purple/15 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/25 transition-all cursor-pointer"
                  >
                    <PlusIcon /> New Thread
                  </button>
                )}
              </div>
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-1.5 items-center mb-5">
              {(['all', 'warrior', 'archer', 'mage', 'assassin', 'shaman'] as const).map((c) => (
                <button
                  key={c}
                  onClick={() => setFilterClass(filterClass === c ? 'all' : c)}
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                    filterClass === c
                      ? 'bg-glow-purple/20 border-glow-purple/40 text-glow-purple'
                      : 'bg-surface border-border text-text-muted hover:text-text-secondary'
                  }`}
                >
                  {c !== 'all' && <ClassIcon classType={c} size={13} />}
                  {c === 'all' ? 'All' : c[0].toUpperCase() + c.slice(1)}
                </button>
              ))}

              <div className="w-px h-4 bg-border/60 mx-0.5" />

              {PREDEFINED_TAGS.map((tag) => (
                <button
                  key={tag}
                  onClick={() => toggleFilterTag(tag)}
                  className="px-2 py-0.5 rounded-full text-[11px] font-bold border transition-all cursor-pointer"
                  style={
                    filterTags.has(tag)
                      ? { backgroundColor: TAG_COLORS[tag], borderColor: TAG_COLORS[tag], color: 'white', boxShadow: `0 0 8px ${TAG_COLORS[tag]}55` }
                      : { borderColor: `${TAG_COLORS[tag]}55`, color: TAG_COLORS[tag], background: `${TAG_COLORS[tag]}12` }
                  }
                >
                  {tag}
                </button>
              ))}
            </div>

            {/* Thread list */}
            {threadsLoading ? (
              <div className="text-sm text-text-muted text-center py-12 animate-pulse">Loading threads...</div>
            ) : displayedThreads.length === 0 ? (
              <div className="text-sm text-text-muted text-center py-12">
                {filterFavs || filterClass !== 'all' || filterTags.size > 0 ? 'No threads match your filters.' : 'No threads yet.'}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {displayedThreads.map((thread) => (
                  <GlassCard key={thread.id} padding="sm" hoverable>
                    <div
                      className="cursor-pointer px-1 py-1"
                      onClick={() => setViewingThread(thread.id)}
                    >
                      {/* Row 1: title + author */}
                      <div className="flex items-center gap-2">
                        {thread.classType && <ClassIcon classType={thread.classType as ClassType} size={38} />}
                        <span className="text-sm font-semibold text-text-primary truncate">{thread.title}</span>
                        <span className="text-xs text-text-muted ml-auto shrink-0">by {thread.authorName}</span>
                      </div>
                      {/* Row 2: date, edited, tags */}
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        <span className="text-[11px] text-text-muted/50">{timeAgo(thread.createdAt)}</span>
                        {thread.updatedAt > thread.createdAt + 60_000 && (
                          <>
                            <span className="text-[11px] text-text-muted/30">·</span>
                            <span className="text-[11px] text-text-muted/40">edited {timeAgo(thread.updatedAt)}</span>
                          </>
                        )}
                        {thread.tags.length > 0 && thread.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                            style={{ backgroundColor: `${TAG_COLORS[tag] ?? '#888'}22`, color: TAG_COLORS[tag] ?? '#888', border: `1px solid ${TAG_COLORS[tag] ?? '#888'}44` }}
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </GlassCard>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <ThreadEditor
        isOpen={editorOpen}
        onClose={() => { setEditorOpen(false); setEditingThread(null) }}
        onSave={handleSaveThread}
        thread={editingThread}
      />
    </div>
  )
}
