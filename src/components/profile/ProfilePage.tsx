import { useState, useEffect, useRef, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useParams, useNavigate } from 'react-router-dom'
import { fetchPlayer } from '../../api/wynnApi'
import { useLinkedPlayer } from '../../hooks/useLinkedPlayer'
import { useProfileStore } from '../../store/profileStore'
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
  champion: '#FFFF55',
  hero: '#FFAA00',
  vipplus: '#55FFFF',
  vip: '#55FF55',
}

// Guild rank → star count, like the in-game "★★★ STRATEGIST of ★★★" line
const GUILD_STARS: Record<string, number> = {
  owner: 5,
  chief: 4,
  strategist: 3,
  captain: 2,
  recruiter: 1,
  recruit: 0,
}

function getRankColor(rank?: string) {
  return RANK_COLORS[rank?.toLowerCase() ?? ''] ?? '#AAAAAA'
}

function formatRank(rank?: string) {
  if (!rank) return ''
  const lower = rank.toLowerCase()
  if (lower === 'vipplus') return 'VIP+'
  if (lower === 'administrator') return 'ADMIN'
  if (lower === 'moderator') return 'MOD'
  return rank.toUpperCase()
}

function formatJoinDate(iso: string) {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}.${mm}.${d.getFullYear()}`
}

export function ProfilePage() {
  const { username: paramUsername } = useParams<{ username: string }>()
  const navigate = useNavigate()

  const [query, setQuery] = useState('')
  const [player, setPlayer] = useState<WynnPlayer | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<Tab>('general')
  const [skinSrc, setSkinSrc] = useState<'crafatar' | 'mcheads' | 'letter'>('crafatar')
  const { linked, link } = useLinkedPlayer()
  const minecraftUsername = useProfileStore((s) => s.minecraftUsername)

  const searchingRef = useRef<string | null>(null)
  const didAutoLoad = useRef(false)

  const search = useCallback(async (nameOrUuid: string) => {
    const name = nameOrUuid.trim()
    if (!name) return
    // Prevent duplicate/concurrent searches for the same name
    if (searchingRef.current === name.toLowerCase()) return
    searchingRef.current = name.toLowerCase()
    setLoading(true)
    setError(null)
    setQuery(name)
    try {
      const p = await fetchPlayer(name)
      setPlayer(p)
      setActiveTab('general')
      setSkinSrc('crafatar')
      searchingRef.current = p.username.toLowerCase()
      navigate(`/profile/${p.username}`, { replace: true })
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : 'Failed to fetch player')
      setPlayer(null)
      searchingRef.current = null
    } finally {
      setLoading(false)
    }
  }, [navigate])

  // Auto-load from URL param, linked player, or Minecraft account on mount
  useEffect(() => {
    if (didAutoLoad.current) return
    didAutoLoad.current = true
    if (paramUsername) {
      search(paramUsername)
    } else if (linked) {
      search(linked)
    } else if (minecraftUsername) {
      search(minecraftUsername)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Re-search when URL param changes (e.g. navigating from /profile/A to /profile/B)
  useEffect(() => {
    if (!paramUsername) return
    if (searchingRef.current === paramUsername.toLowerCase()) return
    search(paramUsername)
  }, [paramUsername, search])

  const rankKey = player?.supportRank ?? player?.rank
  const rankColor = getRankColor(rankKey)
  const rankLabel = rankKey ? formatRank(rankKey) : null

  const guildStars = player?.guild?.rank
    ? '★'.repeat(GUILD_STARS[player.guild.rank.toLowerCase()] ?? 0)
    : ''

  return (
    <div className="pv-ingame pv-scene min-h-[calc(100vh-4rem)]">
      <div className="max-w-6xl mx-auto px-4 py-5">
        {/* Tab bar — like the in-game top tab row */}
        <div className="flex flex-wrap gap-2.5 mb-3">
          {TABS.map(tab => (
            <button
              key={tab.id}
              onClick={() => player && setActiveTab(tab.id)}
              disabled={!player}
              className={`pv-tab ${player && activeTab === tab.id ? 'pv-tab-active' : ''}`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col md:flex-row gap-4 items-stretch">
          {/* Left sidebar — player identity, skin, guild, stats */}
          <div className="w-full md:w-[290px] shrink-0 flex flex-col">
            {/* Name panel */}
            <div className="pv-panel px-3 py-2 flex items-center gap-2 min-h-[46px]">
              {rankLabel && (
                <span
                  className="pv-rank"
                  style={{
                    color: rankColor,
                    borderColor: rankColor,
                    background: `color-mix(in srgb, ${rankColor} 20%, #141414)`,
                  }}
                >
                  {rankLabel}
                </span>
              )}
              <span className="text-xl truncate">{player?.username ?? '...'}</span>
            </div>

            {/* Server / online */}
            <div className="flex items-center gap-2.5 px-1 mt-3 mb-2">
              <span
                className="w-4 h-4 rounded-full border-2 border-black/70 shrink-0"
                style={{ background: player?.online ? '#55FF55' : '#555555' }}
              />
              <span className="text-xl">
                {player ? (player.online ? (player.server ?? 'Online') : 'Offline') : '—'}
              </span>
            </div>

            {/* Skin render */}
            <div className="pv-panel-dark flex-1 min-h-[360px] flex items-center justify-center overflow-hidden py-4">
              {player && skinSrc !== 'letter' ? (
                <img
                  key={`${player.uuid}-${skinSrc}`}
                  src={
                    skinSrc === 'crafatar'
                      ? `https://crafatar.com/renders/body/${player.uuid}?scale=10&overlay=true`
                      : `https://mc-heads.net/body/${player.uuid}/right`
                  }
                  alt={player.username}
                  className="item-icon-pixel max-h-full object-contain"
                  style={{ maxHeight: '380px' }}
                  onError={() => setSkinSrc(s => (s === 'crafatar' ? 'mcheads' : 'letter'))}
                />
              ) : player ? (
                <span className="text-7xl" style={{ color: rankColor }}>
                  {player.username.charAt(0).toUpperCase()}
                </span>
              ) : (
                <span className="text-lg text-[#7E7E7E]">No player loaded</span>
              )}
            </div>

            {/* Guild + account stats */}
            <div className="text-center mt-3 space-y-0.5 text-[17px] leading-6">
              {player?.guild && (
                <>
                  <div style={{ color: '#55FFFF' }}>
                    {guildStars && <span>{guildStars} </span>}
                    {(player.guild.rank ?? 'Member').toUpperCase()} of
                    {guildStars && <span> {guildStars}</span>}
                  </div>
                  <div style={{ color: '#55FFFF' }}>
                    [{player.guild.prefix}] {player.guild.name}
                  </div>
                </>
              )}
              {player && (
                <>
                  <div>First Joined: {formatJoinDate(player.firstJoin)}</div>
                  <div>Total Playtime: {Math.round(player.playtime)}h</div>
                  <div>
                    Total Level: <span style={{ color: '#FFFF55' }}>{player.globalData.totalLevel}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Main content area — cards sit directly on the backdrop, like in-game */}
          <div className="flex-1 min-w-0 md:max-h-[calc(100vh-14rem)] md:overflow-y-auto pr-1">
            {loading && (
              <div className="animate-pulse text-center py-20 text-lg text-[#C6C6C6]">
                Loading player data...
              </div>
            )}

            {error && !loading && (
              <div className="text-center py-20 text-lg" style={{ color: '#FF5555' }}>
                {error}
              </div>
            )}

            {!player && !loading && !error && (
              <div className="text-center py-20 text-lg text-[#A0A0A0]">
                Enter a player name below to view their profile.
              </div>
            )}

            {player && !loading && (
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
                  {activeTab === 'aspects' && <AspectsTab player={player} />}
                  {activeTab === 'misc' && <MiscTab player={player} />}
                </motion.div>
              </AnimatePresence>
            )}
          </div>
        </div>

        {/* Bottom bar — like the in-game name field row */}
        <div className="flex flex-wrap items-center gap-2.5 mt-3">
          {player?.publicProfile && (
            <button className="pv-btn" onClick={() => setActiveTab('aspects')}>
              Show Tree
            </button>
          )}
          {player && linked !== player.username && (
            <button className="pv-btn" onClick={() => link(player.username)}>
              Link as mine
            </button>
          )}
          <input
            className="pv-input px-3 py-2 w-64 text-lg"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && search(query)}
            placeholder="Player name or UUID..."
            spellCheck={false}
          />
          <button
            className="pv-btn"
            onClick={() => search(query)}
            disabled={loading || !query.trim()}
          >
            {loading ? '...' : 'Search'}
          </button>
          {linked && !loading && linked !== player?.username && (
            <button className="pv-btn" onClick={() => search(linked)}>
              Linked: {linked}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
