import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { ClassIcon } from '../ui/ClassIcon'
import { fetchPublishedBuilds, incrementBuildSaves, decrementBuildSaves, unpublishBuild, type PublishedBuild } from '../../lib/supabase'
import { PREDEFINED_TAGS, TAG_COLORS, CLASS_ARCHETYPES, ARCHETYPE_COLORS } from './constants'
import { useFavoritesStore } from '../../store/favoritesStore'
import { useProfileStore } from '../../store/profileStore'
import { detectHashDataSource } from '../../calc/encoding'
import type { ClassType } from '../../data/items'

const CLASS_COLORS: Record<ClassType, string> = {
  warrior:  '#FF5555',
  archer:   '#55FF55',
  mage:     '#55FFFF',
  assassin: '#FFFF55',
  shaman:   '#FF55FF',
}

function timeAgo(ts: number): string {
  const d = Date.now() - ts
  if (d < 60_000) return 'just now'
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`
  return `${Math.floor(d / 86_400_000)}d ago`
}

const ArrowLeftIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <line x1="19" y1="12" x2="5" y2="12"/>
    <polyline points="12 19 5 12 12 5"/>
  </svg>
)

const ShareIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>
    <polyline points="16 6 12 2 8 6"/>
    <line x1="12" y1="2" x2="12" y2="15"/>
  </svg>
)

const RefreshIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <polyline points="23 4 23 10 17 10"/>
    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/>
  </svg>
)

const BookmarkIcon = ({ filled }: { filled?: boolean }) => (
  <svg width="13" height="13" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>
  </svg>
)

export function BrowsePage() {
  const [builds, setBuilds] = useState<PublishedBuild[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [filterClass, setFilterClass] = useState<ClassType | 'all'>('all')
  const [filterTags, setFilterTags] = useState<Set<string>>(new Set())
  const [filterArchetypes, setFilterArchetypes] = useState<Set<string>>(new Set())
  const [sort, setSort] = useState<'newest' | 'popular'>('popular')
  const [filterSaved, setFilterSaved] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [expandedBuilds, setExpandedBuilds] = useState<Set<string>>(new Set())
  const navigate = useNavigate()

  function toggleExpand(id: string) {
    setExpandedBuilds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const hasBuild = useFavoritesStore((s) => s.hasBuild)
  const addBuild = useFavoritesStore((s) => s.addBuild)
  const removeBuild = useFavoritesStore((s) => s.removeBuild)
  const localBuilds = useFavoritesStore((s) => s.builds)
  const userId = useProfileStore((s) => s.userId)

  async function load() {
    setLoading(true)
    setError(null)
    try {
      const data = await fetchPublishedBuilds()
      setBuilds(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load builds. The published_builds table may not exist yet.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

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
    setFilterClass('all'); setFilterTags(new Set()); setFilterArchetypes(new Set()); setFilterSaved(false)
  }

  async function handleShare(build: PublishedBuild) {
    const url = `${window.location.origin}/builder#${build.hash}`
    try { await navigator.clipboard.writeText(url) } catch {
      const inp = document.createElement('input')
      inp.value = url; document.body.appendChild(inp); inp.select()
      document.execCommand('copy'); document.body.removeChild(inp)
    }
    setCopiedId(build.id)
    setTimeout(() => setCopiedId(null), 2000)
  }

  const q = query.toLowerCase()
  const hasActiveFilters = filterClass !== 'all' || filterTags.size > 0 || filterArchetypes.size > 0 || filterSaved

  const filtered = useMemo(() => {
    let result = builds
    if (filterClass !== 'all') result = result.filter(b => b.classType === filterClass)
    if (filterTags.size > 0) result = result.filter(b => b.tags.some(t => filterTags.has(t)))
    if (filterArchetypes.size > 0) result = result.filter(b => (b.archetypes ?? []).some(a => filterArchetypes.has(a)))
    if (filterSaved) result = result.filter(b => hasBuild(b.hash))
    if (q) result = result.filter(b =>
      b.name.toLowerCase().includes(q) ||
      b.description.toLowerCase().includes(q) ||
      b.authorName.toLowerCase().includes(q) ||
      (b.weaponName ?? '').toLowerCase().includes(q)
    )
    if (sort === 'popular') return [...result].sort((a, b) => b.saves - a.saves)
    return result
  }, [builds, filterClass, filterTags, filterArchetypes, filterSaved, hasBuild, q, sort])

  async function handleUnsave(hash: string) {
    const found = localBuilds.find(b => b.hash === hash)
    if (found) removeBuild(found.id, userId)
    const published = builds.find(b => b.hash === hash)
    if (published) {
      try {
        await decrementBuildSaves(published.id)
        setBuilds(prev => prev.map(b => b.id === published.id ? { ...b, saves: Math.max(0, b.saves - 1) } : b))
      } catch {
        // Local unsave already succeeded; server decrement failed silently
      }
    }
  }

  async function handleDelist(build: PublishedBuild) {
    if (!userId) return
    try {
      await unpublishBuild(userId, build.id)
      setBuilds(prev => prev.filter(b => b.id !== build.id))
    } catch { /* supabase helper handles error logging */ }
  }

  const atLimit = localBuilds.length >= 200

  async function handleSave(build: PublishedBuild) {
    if (atLimit) return
    addBuild({
      hash: build.hash,
      name: build.name,
      classType: build.classType,
      level: build.level,
      tags: build.tags,
      archetypes: build.archetypes,
      description: build.description,
      weaponName: build.weaponName,
      dataSource: detectHashDataSource(build.hash),
    }, userId)
    try {
      await incrementBuildSaves(build.id)
      // Optimistically update local count
      setBuilds(prev => prev.map(b => b.id === build.id ? { ...b, saves: b.saves + 1 } : b))
    } catch { /* local save still succeeds even if server increment fails */ }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">

      {/* Header */}
      <motion.div
        className="mb-6 flex items-start justify-between gap-4 flex-wrap"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: 'easeOut' }}
      >
        <div>
          <h1 className="text-2xl font-bold text-text-primary mb-1">Browse Builds</h1>
          <p className="text-sm text-text-muted">Community builds shared by WynnExtras users</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={load}
            disabled={loading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer disabled:opacity-50"
          >
            <RefreshIcon /> Refresh
          </button>
          <button
            onClick={() => navigate('/library')}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-surface border border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover transition-all cursor-pointer"
          >
            <ArrowLeftIcon /> My Library
          </button>
        </div>
      </motion.div>

      {/* Sort + Filter bar */}
      <motion.div
        className="mb-4 space-y-2"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.1 }}
      >
        {/* Sort tabs */}
        <div className="flex items-center gap-3">
          <div className="flex gap-1 bg-surface border border-border rounded-full p-1">
            {(['newest', 'popular'] as const).map(s => (
              <button
                key={s}
                onClick={() => setSort(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer ${
                  sort === s ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-muted hover:text-text-primary'
                }`}
              >
                {s === 'newest' ? 'Newest' : 'Most Popular'}
              </button>
            ))}
          </div>
          <span className="text-xs text-text-dim">{filtered.length} builds</span>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-1.5 items-center">
          {(['all', 'warrior', 'archer', 'mage', 'assassin', 'shaman'] as const).map(c => (
            <button
              key={c}
              onClick={() => { setFilterClass(filterClass === c ? 'all' : c); setFilterArchetypes(new Set()) }}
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

          {PREDEFINED_TAGS.map(tag => (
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

          {userId && (
            <>
              <div className="w-px h-4 bg-border/60 mx-0.5" />
              <button
                onClick={() => setFilterSaved(s => !s)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                  filterSaved
                    ? 'bg-green-500/15 border-green-500/30 text-green-400'
                    : 'bg-surface border-border text-text-muted hover:text-text-secondary'
                }`}
              >
                <BookmarkIcon filled={filterSaved} />
                Saved
              </button>
            </>
          )}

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
                    className="px-2.5 py-0.5 rounded-full text-xs border transition-all cursor-pointer"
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

          {hasActiveFilters && (
            <button
              onClick={resetFilters}
              className="px-2 py-0.5 rounded-full text-[11px] text-text-dim border border-border/50 hover:border-border hover:text-text-muted cursor-pointer transition-all"
            >
              × Clear
            </button>
          )}
        </div>

        {/* Search */}
        <div className="relative">
          <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-text-muted pointer-events-none" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
          </svg>
          <input
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search by name, weapon, author, or description…"
            className="w-full bg-surface border border-border rounded-xl pl-9 pr-4 py-2 text-sm text-text-primary placeholder-text-muted outline-none focus:border-glow-purple/50 transition-colors"
          />
        </div>
      </motion.div>

      {/* Content */}
      {loading && (
        <div className="flex items-center justify-center py-20 text-text-muted text-sm gap-2">
          <svg className="animate-spin w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <path d="M21 12a9 9 0 1 1-6.219-8.56"/>
          </svg>
          Loading builds…
        </div>
      )}

      {error && (
        <div className="py-12 text-center">
          <p className="text-red-400 text-sm mb-2">{error}</p>
          <p className="text-text-dim text-xs">Make sure the <code className="text-glow-purple">published_builds</code> Supabase table has been created.</p>
        </div>
      )}

      {!loading && !error && filtered.length === 0 && (
        <div className="text-center py-16 text-text-muted text-sm">
          {builds.length === 0 ? 'No builds published yet. Be the first!' : 'No builds match your filters.'}
        </div>
      )}

      {!loading && !error && filtered.length > 0 && (
        <div className="space-y-3">
          {filtered.map((build, i) => {
            const cc = CLASS_COLORS[build.classType] ?? '#AAAAAA'
            const copied = copiedId === build.id
            return (
              <motion.div
                key={build.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: i * 0.04 }}
              >
                <GlassCard padding="sm" hoverable>
                  <div className="flex items-start gap-3 cursor-pointer" onClick={() => toggleExpand(build.id)}>
                    {/* Class icon */}
                    <div
                      className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                      style={{ background: `${cc}18`, color: cc, border: `1px solid ${cc}33` }}
                    >
                      <ClassIcon classType={build.classType} size={38} />
                    </div>

                    {/* Main info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-sm font-semibold text-text-primary truncate">{build.name}</span>
                            {build.description && (
                              <svg
                                width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5"
                                strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24"
                                className={`shrink-0 text-text-dim transition-transform duration-200 ${expandedBuilds.has(build.id) ? 'rotate-180' : ''}`}
                              >
                                <polyline points="6 9 12 15 18 9"/>
                              </svg>
                            )}
                          </div>
                          <div className="text-xs text-text-muted mt-0.5">
                            Lv.&nbsp;{build.level}
                            {' · '}{build.classType[0].toUpperCase() + build.classType.slice(1)}
                            {build.weaponName && <>{' · '}<span className="text-text-secondary">{build.weaponName}</span></>}
                            {(build.archetypes ?? []).map(arch => {
                              const color = ARCHETYPE_COLORS[arch] ?? cc
                              return (
                                <span
                                  key={arch}
                                  className="ml-1.5 px-1.5 py-0.5 rounded-full text-[10px] font-medium border"
                                  style={{ color, borderColor: `${color}44`, background: `${color}12` }}
                                >
                                  {arch}
                                </span>
                              )
                            })}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                          {userId && build.authorId === userId && (
                            <button
                              onClick={() => handleDelist(build)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border border-red-500/25 text-red-400/70 hover:bg-red-500/10 hover:border-red-500/40 hover:text-red-400 transition-all cursor-pointer"
                            >
                              Delist
                            </button>
                          )}
                          <button
                            onClick={() => handleShare(build)}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer ${
                              copied
                                ? 'bg-green-500/15 text-green-400 border-green-500/25'
                                : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover'
                            }`}
                          >
                            {copied
                              ? <><svg width="12" height="12" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg>Copied</>
                              : <><ShareIcon />Share</>}
                          </button>
                          {userId && (hasBuild(build.hash) ? (
                            <button
                              onClick={() => handleUnsave(build.hash)}
                              className="group flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all cursor-pointer bg-green-500/10 border-green-500/20 text-green-400 hover:bg-red-500/10 hover:border-red-500/20 hover:text-red-400"
                            >
                              <span className="group-hover:hidden flex items-center gap-1"><BookmarkIcon filled /> Saved</span>
                              <span className="hidden group-hover:flex items-center gap-1"><BookmarkIcon /> Unsave</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleSave(build)}
                              disabled={atLimit}
                              title={atLimit ? 'Build limit reached (200/200)' : 'Save to library'}
                              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all ${
                                atLimit
                                  ? 'bg-surface/50 border-border/50 text-text-muted/50 cursor-not-allowed'
                                  : 'bg-surface border-border text-text-secondary hover:text-text-primary hover:bg-surface-hover cursor-pointer'
                              }`}
                            >
                              <BookmarkIcon /> {atLimit ? 'Limit' : 'Save'}
                            </button>
                          ))}
                          <button
                            onClick={() => { const ds = detectHashDataSource(build.hash); navigate(`/${ds === 'beta' ? 'beta' : ds === 'legacy' ? 'legacy' : 'builder'}#${build.hash}`, { state: { linkName: build.name } }) }}
                            className="px-3 py-1.5 rounded-full text-xs font-medium bg-glow-purple/15 border border-glow-purple/30 text-glow-purple hover:bg-glow-purple/25 transition-all cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>

                      {/* Tags */}
                      {build.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-1.5">
                          {build.tags.map(tag => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.5 rounded-full text-[10px] font-bold"
                              style={{ backgroundColor: `${TAG_COLORS[tag] ?? '#666'}22`, color: TAG_COLORS[tag] ?? '#AAA', border: `1px solid ${TAG_COLORS[tag] ?? '#666'}44` }}
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Description — visible only when expanded */}
                      {build.description && expandedBuilds.has(build.id) && (
                        <p className="text-xs text-text-secondary mt-1.5 leading-relaxed">{build.description}</p>
                      )}

                      {/* Footer */}
                      <div className="flex items-center gap-3 mt-2 text-[11px] text-text-dim">
                        <span>by <span className="text-text-muted">{build.authorName}</span></span>
                        <span>{timeAgo(build.publishedAt)}</span>
                        <span className="flex items-center gap-1 text-text-dim">
                          <BookmarkIcon />
                          {build.saves} {build.saves === 1 ? 'save' : 'saves'}
                        </span>
                      </div>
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
