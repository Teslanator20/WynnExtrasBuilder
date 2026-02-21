import { useState, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { GlowInput } from '../ui/GlowInput'
import { PillButton } from '../ui/PillButton'
import { fetchPlayer } from '../../api/wynnApi'
import { useLinkedPlayer } from '../../hooks/useLinkedPlayer'
import { GeneralTab } from './tabs/GeneralTab'
import { RaidsTab } from './tabs/RaidsTab'
import { RankingsTab } from './tabs/RankingsTab'
import { DungeonsTab } from './tabs/DungeonsTab'
import { ProfsTab } from './tabs/ProfsTab'
import { AspectsTab } from './tabs/AspectsTab'
import { MiscTab } from './tabs/MiscTab'
import type { WynnPlayer } from '../../api/wynnApi'

type Tab = 'general' | 'raids' | 'rankings' | 'dungeons' | 'professions' | 'aspects' | 'misc'

const TABS: { id: Tab; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'raids', label: 'Raids' },
  { id: 'rankings', label: 'Rankings' },
  { id: 'dungeons', label: 'Dungeons' },
  { id: 'professions', label: 'Professions' },
  { id: 'aspects', label: 'Aspects' },
  { id: 'misc', label: 'Misc' },
]

const RANK_COLORS: Record<string, string> = {
  administrator: '#FF5555',
  moderator: '#FFAA00',
  champion: '#00AAAA',
  hero: '#AA00AA',
  vipplus: '#55FFFF',
  vip: '#55FF55',
}

function getRankColor(rank?: string) {
  return RANK_COLORS[rank?.toLowerCase() ?? ''] ?? '#AAAAAA'
}

export function ProfilePage() {
  const [query, setQuery] = useState('')
  const [player, setPlayer] = useState<WynnPlayer | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('general')
  const [aspectsLoaded, setAspectsLoaded] = useState(false)
  const { linked, link } = useLinkedPlayer()

  async function search(nameOrUuid: string) {
    const name = nameOrUuid.trim()
    if (!name) return
    setLoading(true)
    setError(null)
    setAspectsLoaded(false)
    try {
      const p = await fetchPlayer(name)
      setPlayer(p)
      setActiveTab('general')
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to fetch player')
      setPlayer(null)
    } finally {
      setLoading(false)
    }
  }

  const handleAspectsLoad = useCallback(() => { setAspectsLoaded(true) }, [])

  const rankKey = player?.supportRank ?? player?.rank
  const rankColor = getRankColor(rankKey)

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Page header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mb-8"
      >
        <h1 className="text-3xl font-bold text-text-primary mb-1">Player Profile</h1>
        <p className="text-text-muted text-sm">
          Search any Wynncraft player by username or UUID.
        </p>
      </motion.div>

      {/* Search */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <GlassCard className="mb-6">
          <div className="flex gap-3">
            <GlowInput
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Username or UUID..."
              className="flex-1"
              icon={
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
              }
            />
            <PillButton
              variant="primary"
              size="md"
              onClick={() => search(query)}
              disabled={loading || !query.trim()}
            >
              {loading ? '...' : 'Search'}
            </PillButton>
          </div>

          {/* Quick link shortcut */}
          {linked && !loading && (
            <div className="mt-3 flex items-center gap-2 text-xs text-text-dim">
              <span>Linked:</span>
              <button
                className="text-text-muted hover:text-text-primary transition-colors cursor-pointer font-medium"
                onClick={() => { setQuery(linked); search(linked) }}
              >
                {linked}
              </button>
            </div>
          )}
        </GlassCard>
      </motion.div>

      {/* Loading skeleton */}
      {loading && (
        <GlassCard className="animate-pulse">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-32 h-6 bg-white/10 rounded-md" />
              <div className="w-12 h-5 bg-white/8 rounded-full" />
            </div>
            <div className="w-48 h-4 bg-white/6 rounded" />
            <div className="grid grid-cols-2 gap-2 mt-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="h-12 bg-white/5 rounded-lg" />
              ))}
            </div>
          </div>
        </GlassCard>
      )}

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            <GlassCard className="mb-6 border border-red-500/20">
              <div className="flex items-center gap-3">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                <p className="text-red-400 text-sm">{error}</p>
              </div>
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Player profile */}
      <AnimatePresence>
        {player && !loading && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
          >
            {/* Player banner */}
            <div
              className="rounded-xl px-5 py-4 mb-4 flex items-center justify-between gap-4 flex-wrap"
              style={{
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.10)',
                borderLeft: `3px solid ${rankColor}66`,
              }}
            >
              <div className="flex items-center gap-3">
                <div
                  className="w-9 h-9 rounded-lg flex items-center justify-center font-bold text-sm"
                  style={{ background: rankColor + '22', color: rankColor, border: `1px solid ${rankColor}44` }}
                >
                  {player.username.charAt(0).toUpperCase()}
                </div>
                <div>
                  <span className="text-text-primary font-bold">{player.username}</span>
                  <div className="flex items-center gap-1.5 mt-0.5">
                    <span
                      className="w-1.5 h-1.5 rounded-full"
                      style={{ background: player.online ? '#4ADE80' : '#555' }}
                    />
                    <span className="text-text-dim text-xs">
                      {player.online ? (player.server ?? 'Online') : 'Offline'}
                    </span>
                    {player.guild && (
                      <span className="text-text-dim text-xs ml-1">· [{player.guild.prefix}] {player.guild.name}</span>
                    )}
                  </div>
                </div>
              </div>

              {linked !== player.username && (
                <button
                  onClick={() => link(player.username)}
                  className="text-xs text-text-dim hover:text-text-secondary transition-colors cursor-pointer border border-white/8 rounded-lg px-3 py-1.5 hover:border-white/15 shrink-0"
                >
                  Link as mine
                </button>
              )}
            </div>

            {/* Tab bar */}
            <div className="flex flex-wrap gap-1 mb-4">
              {TABS.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={[
                    'flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-sm font-medium transition-all cursor-pointer',
                    activeTab === tab.id
                      ? 'text-white'
                      : 'text-text-muted hover:text-text-secondary',
                  ].join(' ')}
                  style={activeTab === tab.id ? {
                    background: 'rgba(176,38,255,0.2)',
                    border: '1px solid rgba(176,38,255,0.45)',
                    boxShadow: '0 0 16px rgba(176,38,255,0.15)',
                  } : {
                    background: 'rgba(255,255,255,0.04)',
                    border: '1px solid rgba(255,255,255,0.08)',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab content */}
            <GlassCard>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                >
                  {activeTab === 'general' && <GeneralTab player={player} />}
                  {activeTab === 'raids' && <RaidsTab player={player} />}
                  {activeTab === 'rankings' && <RankingsTab player={player} />}
                  {activeTab === 'dungeons' && <DungeonsTab player={player} />}
                  {activeTab === 'professions' && <ProfsTab player={player} />}
                  {activeTab === 'aspects' && (
                    <AspectsTab player={player} loaded={aspectsLoaded} onLoad={handleAspectsLoad} />
                  )}
                  {activeTab === 'misc' && <MiscTab player={player} />}
                </motion.div>
              </AnimatePresence>
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
