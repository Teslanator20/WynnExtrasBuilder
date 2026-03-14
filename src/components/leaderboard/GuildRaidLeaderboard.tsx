import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { PillButton } from '../ui/PillButton'
import { GlowInput } from '../ui/GlowInput'

// ─── Types ───────────────────────────────────────────────────────────

interface AllEntry {
  username: string
  guild: string
  guild_prefix: string
  total: number
  TCC: number
  NOL: number
  NOTG: number
  TNA: number
}

interface RaidEntry {
  username: string
  guild_prefix: string
  count: number
}

interface GuildEntry {
  name: string
  prefix: string
  members: number
  total: number
}

interface LeaderboardData {
  generated_at: string
  guilds_scanned: number
  total_players: number
  active_players: number
  leaderboards: {
    ALL: AllEntry[]
    TCC: RaidEntry[]
    NOL: RaidEntry[]
    NOTG: RaidEntry[]
    TNA: RaidEntry[]
  }
  delta_leaderboards?: {
    '1d'?: AllEntry[]
    '7d'?: AllEntry[]
    '30d'?: AllEntry[]
  }
  guild_totals: GuildEntry[]
}

type TimePeriod = 'all' | '1d' | '7d' | '30d'
type Tab = 'ALL' | 'TCC' | 'NOL' | 'NOTG' | 'TNA' | 'GUILDS'
type SortKey = 'total' | 'TCC' | 'NOL' | 'NOTG' | 'TNA'

const TIME_PERIODS: { key: TimePeriod; label: string }[] = [
  { key: 'all', label: 'All Time' },
  { key: '1d', label: '1 Day' },
  { key: '7d', label: '7 Days' },
  { key: '30d', label: '30 Days' },
]

const WYNN_GUILD = import.meta.env.DEV ? '/wynncraft/v3/guild' : '/api/wynn-guild'

interface FreshRaidData {
  total: number
  TCC: number
  NOL: number
  NOTG: number
  TNA: number
}

async function fetchPlayerGuildRaids(guildName: string, username: string): Promise<FreshRaidData | null> {
  const res = await fetch(`${WYNN_GUILD}/${encodeURIComponent(guildName)}`, { signal: AbortSignal.timeout(10_000) })
  if (!res.ok) return null
  const data = await res.json()
  const members = data?.members ?? {}
  for (const role of ['owner', 'chief', 'strategist', 'captain', 'recruiter', 'recruit']) {
    const roleMembers = members[role]
    if (!roleMembers || typeof roleMembers !== 'object') continue
    for (const [name, info] of Object.entries(roleMembers)) {
      if (name.toLowerCase() !== username.toLowerCase()) continue
      const gr = (info as Record<string, unknown>)?.guildRaids as Record<string, unknown> | undefined
      if (!gr) return { total: 0, TCC: 0, NOL: 0, NOTG: 0, TNA: 0 }
      const raidList = (gr.list ?? {}) as Record<string, number>
      return {
        total: (gr.total as number) ?? 0,
        TCC: raidList['The Canyon Colossus'] ?? 0,
        NOL: raidList["Orphion's Nexus of Light"] ?? 0,
        NOTG: raidList['Nest of the Grootslangs'] ?? 0,
        TNA: raidList['The Nameless Anomaly'] ?? 0,
      }
    }
  }
  return null
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'ALL', label: 'All Raids' },
  { key: 'TCC', label: 'TCC' },
  { key: 'NOL', label: 'NOL' },
  { key: 'NOTG', label: 'NOTG' },
  { key: 'TNA', label: 'TNA' },
  { key: 'GUILDS', label: 'Guilds' },
]

const RAID_FULL_NAMES: Record<string, string> = {
  TCC: 'The Canyon Colossus',
  NOL: "Orphion's Nexus of Light",
  NOTG: 'Nest of the Grootslangs',
  TNA: 'The Nameless Anomaly',
}

// ─── Helpers ─────────────────────────────────────────────────────────

function medalFor(rank: number) {
  if (rank === 1) return { emoji: '\u{1F947}', color: '#FFD700' }
  if (rank === 2) return { emoji: '\u{1F948}', color: '#C0C0C0' }
  if (rank === 3) return { emoji: '\u{1F949}', color: '#CD7F32' }
  if (rank <= 100) return { emoji: '\u{1F3C5}', color: '#FFAA00' }
  return null
}

function timeAgo(isoStr: string): string {
  const diff = Date.now() - new Date(isoStr).getTime()
  const hours = Math.floor(diff / 3_600_000)
  if (hours < 1) return 'less than an hour ago'
  if (hours === 1) return '1 hour ago'
  if (hours < 24) return `${hours} hours ago`
  const days = Math.floor(hours / 24)
  if (days === 1) return '1 day ago'
  return `${days} days ago`
}

// ─── Sub-components ──────────────────────────────────────────────────

function RankCell({ rank }: { rank: number }) {
  const medal = medalFor(rank)
  return (
    <div className="flex items-center gap-1.5 min-w-[3.5rem]">
      {medal && <span className="text-sm leading-none">{medal.emoji}</span>}
      <span
        className="font-bold text-sm tabular-nums"
        style={{ color: medal ? medal.color : '#888888' }}
      >
        #{rank}
      </span>
    </div>
  )
}

function GuildBadge({ prefix, onClick }: { prefix: string; onClick?: () => void }) {
  return (
    <span
      className={`text-xs px-1.5 py-0.5 rounded bg-white/5 border border-white/8 text-text-secondary font-mono ${onClick ? 'cursor-pointer hover:bg-white/10 hover:border-white/15 transition-colors' : ''}`}
      onClick={onClick}
    >
      {prefix}
    </span>
  )
}

function RefreshButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); onClick() }}
      disabled={loading}
      className="inline-flex items-center justify-center w-5 h-5 rounded text-text-muted hover:text-text-primary transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-default"
      title="Refresh live data"
    >
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={loading ? 'animate-spin' : ''}
      >
        <polyline points="23 4 23 10 17 10" />
        <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
      </svg>
    </button>
  )
}

function SortIndicator({ active }: { active: boolean }) {
  if (!active) return null
  return <span className="ml-0.5 text-glow-purple">▼</span>
}

// ─── ALL Tab ─────────────────────────────────────────────────────────

interface AllTableProps {
  entries: AllEntry[]
  search: string
  sortBy: SortKey
  onSort: (key: SortKey) => void
  onFilterGuild: (prefix: string) => void
  refreshingUsers: Set<string>
  onRefresh: (username: string, guild: string) => void
}

function AllTable({ entries, search, sortBy, onSort, onFilterGuild, refreshingUsers, onRefresh }: AllTableProps) {
  const sorted = useMemo(() => {
    const ranked = [...entries].sort((a, b) => b[sortBy] - a[sortBy])
    return ranked.map((e, i) => ({ ...e, rank: i + 1 }))
  }, [entries, sortBy])

  const filtered = useMemo(() => {
    if (!search) return sorted
    const q = search.toLowerCase()
    return sorted.filter(
      (e) => e.username.toLowerCase().includes(q) || e.guild.toLowerCase().includes(q) || e.guild_prefix.toLowerCase().includes(q),
    )
  }, [sorted, search])

  if (filtered.length === 0) {
    return <p className="text-center py-8 text-sm text-text-muted">No players found.</p>
  }

  const thSort = (key: SortKey) => `px-3 py-2.5 w-16 text-right cursor-pointer hover:text-text-primary transition-colors select-none ${sortBy === key ? 'text-text-primary' : ''}`

  return (
    <>
      {/* Desktop table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-text-muted border-b border-white/8">
              <th className="px-3 py-2.5 w-16">#</th>
              <th className="px-3 py-2.5">Player</th>
              <th className="px-3 py-2.5 w-16">Guild</th>
              <th className={`px-3 py-2.5 w-20 text-right cursor-pointer hover:text-text-primary transition-colors select-none ${sortBy === 'total' ? 'text-text-primary' : ''}`} onClick={() => onSort('total')}>Total<SortIndicator active={sortBy === 'total'} /></th>
              <th className={thSort('TCC')} onClick={() => onSort('TCC')}>TCC<SortIndicator active={sortBy === 'TCC'} /></th>
              <th className={thSort('NOL')} onClick={() => onSort('NOL')}>NOL<SortIndicator active={sortBy === 'NOL'} /></th>
              <th className={thSort('NOTG')} onClick={() => onSort('NOTG')}>NOTG<SortIndicator active={sortBy === 'NOTG'} /></th>
              <th className={thSort('TNA')} onClick={() => onSort('TNA')}>TNA<SortIndicator active={sortBy === 'TNA'} /></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => {
              const medal = medalFor(e.rank)
              return (
                <tr
                  key={e.username}
                  className="border-b border-white/5 hover:bg-white/[0.03] transition-colors"
                  style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
                >
                  <td className="px-3 py-2"><RankCell rank={e.rank} /></td>
                  <td className="px-3 py-2 font-medium text-text-primary">
                    <span className="inline-flex items-center gap-1.5">
                      {e.username}
                      <RefreshButton loading={refreshingUsers.has(e.username)} onClick={() => onRefresh(e.username, e.guild)} />
                    </span>
                  </td>
                  <td className="px-3 py-2"><GuildBadge prefix={e.guild_prefix} onClick={() => onFilterGuild(e.guild_prefix)} /></td>
                  <td className={`px-3 py-2 text-right font-bold tabular-nums ${sortBy === 'total' ? 'text-text-primary' : 'text-text-secondary'}`}>{e.total.toLocaleString()}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${sortBy === 'TCC' ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>{e.TCC.toLocaleString()}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${sortBy === 'NOL' ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>{e.NOL.toLocaleString()}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${sortBy === 'NOTG' ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>{e.NOTG.toLocaleString()}</td>
                  <td className={`px-3 py-2 text-right tabular-nums ${sortBy === 'TNA' ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>{e.TNA.toLocaleString()}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile cards */}
      <div className="md:hidden space-y-2">
        {filtered.map((e) => {
          const medal = medalFor(e.rank)
          return (
            <div
              key={e.username}
              className="glass rounded-lg px-3 py-2.5"
              style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <RankCell rank={e.rank} />
                  <span className="font-medium text-sm text-text-primary">{e.username}</span>
                  <RefreshButton loading={refreshingUsers.has(e.username)} onClick={() => onRefresh(e.username, e.guild)} />
                </div>
                <GuildBadge prefix={e.guild_prefix} onClick={() => onFilterGuild(e.guild_prefix)} />
              </div>
              <div className="grid grid-cols-5 gap-1 text-xs">
                {([['total', 'Total'], ['TCC', 'TCC'], ['NOL', 'NOL'], ['NOTG', 'NOTG'], ['TNA', 'TNA']] as const).map(([key, label]) => (
                  <div key={key} className="text-center cursor-pointer" onClick={() => onSort(key)}>
                    <div className={`${sortBy === key ? 'text-text-primary' : 'text-text-muted'}`}>{label}</div>
                    <div className={`tabular-nums ${sortBy === key ? 'font-bold text-text-primary' : 'text-text-secondary'}`}>{e[key].toLocaleString()}</div>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ─── Per-Raid Tab ────────────────────────────────────────────────────

interface RaidTableProps {
  entries: RaidEntry[]
  raid: string
  search: string
  onFilterGuild: (prefix: string) => void
  refreshingUsers: Set<string>
  onRefreshRaid: (username: string, guildPrefix: string, raid: string) => void
}

function RaidTable({ entries, raid, search, onFilterGuild, refreshingUsers, onRefreshRaid }: RaidTableProps) {
  const filtered = useMemo(() => {
    if (!search) return entries.map((e, i) => ({ ...e, rank: i + 1 }))
    const q = search.toLowerCase()
    return entries
      .map((e, i) => ({ ...e, rank: i + 1 }))
      .filter(
        (e) => e.username.toLowerCase().includes(q) || e.guild_prefix.toLowerCase().includes(q),
      )
  }, [entries, search])

  if (filtered.length === 0) {
    return <p className="text-center py-8 text-sm text-text-muted">No players found.</p>
  }

  return (
    <>
      {/* Desktop */}
      <div className="hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-text-muted border-b border-white/8">
              <th className="px-3 py-2.5 w-16">#</th>
              <th className="px-3 py-2.5">Player</th>
              <th className="px-3 py-2.5 w-16">Guild</th>
              <th className="px-3 py-2.5 w-24 text-right">{raid} Raids</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => {
              const medal = medalFor(e.rank)
              return (
                <tr
                  key={e.username}
                  className="border-b border-white/5 hover:bg-white/[0.03] transition-colors"
                  style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
                >
                  <td className="px-3 py-2"><RankCell rank={e.rank} /></td>
                  <td className="px-3 py-2 font-medium text-text-primary">
                    <span className="inline-flex items-center gap-1.5">
                      {e.username}
                      <RefreshButton loading={refreshingUsers.has(e.username)} onClick={() => onRefreshRaid(e.username, e.guild_prefix, raid)} />
                    </span>
                  </td>
                  <td className="px-3 py-2"><GuildBadge prefix={e.guild_prefix} onClick={() => onFilterGuild(e.guild_prefix)} /></td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums text-text-primary">{e.count.toLocaleString()}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <div className="md:hidden space-y-2">
        {filtered.map((e) => {
          const medal = medalFor(e.rank)
          return (
            <div
              key={e.username}
              className="glass rounded-lg px-3 py-2.5 flex items-center justify-between"
              style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
            >
              <div className="flex items-center gap-2">
                <RankCell rank={e.rank} />
                <span className="font-medium text-sm text-text-primary">{e.username}</span>
                <RefreshButton loading={refreshingUsers.has(e.username)} onClick={() => onRefreshRaid(e.username, e.guild_prefix, raid)} />
                <GuildBadge prefix={e.guild_prefix} onClick={() => onFilterGuild(e.guild_prefix)} />
              </div>
              <span className="font-bold text-sm tabular-nums text-text-primary">{e.count.toLocaleString()}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ─── Guilds Tab ──────────────────────────────────────────────────────

interface GuildsTableProps {
  entries: GuildEntry[]
  search: string
  onFilterGuild: (prefix: string) => void
}

function GuildsTable({ entries, search, onFilterGuild }: GuildsTableProps) {
  const filtered = useMemo(() => {
    if (!search) return entries.map((e, i) => ({ ...e, rank: i + 1 }))
    const q = search.toLowerCase()
    return entries
      .map((e, i) => ({ ...e, rank: i + 1 }))
      .filter(
        (e) => e.name.toLowerCase().includes(q) || e.prefix.toLowerCase().includes(q),
      )
  }, [entries, search])

  if (filtered.length === 0) {
    return <p className="text-center py-8 text-sm text-text-muted">No guilds found.</p>
  }

  return (
    <>
      {/* Desktop */}
      <div className="hidden md:block">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wider text-text-muted border-b border-white/8">
              <th className="px-3 py-2.5 w-16">#</th>
              <th className="px-3 py-2.5">Guild</th>
              <th className="px-3 py-2.5 w-16">Tag</th>
              <th className="px-3 py-2.5 w-20 text-right">Members</th>
              <th className="px-3 py-2.5 w-24 text-right">Total Raids</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((e) => {
              const medal = medalFor(e.rank)
              return (
                <tr
                  key={e.name}
                  className="border-b border-white/5 hover:bg-white/[0.03] transition-colors"
                  style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
                >
                  <td className="px-3 py-2"><RankCell rank={e.rank} /></td>
                  <td className="px-3 py-2 font-medium text-text-primary">{e.name}</td>
                  <td className="px-3 py-2"><GuildBadge prefix={e.prefix} onClick={() => onFilterGuild(e.prefix)} /></td>
                  <td className="px-3 py-2 text-right tabular-nums text-text-secondary">{e.members.toLocaleString()}</td>
                  <td className="px-3 py-2 text-right font-bold tabular-nums text-text-primary">{e.total.toLocaleString()}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile */}
      <div className="md:hidden space-y-2">
        {filtered.map((e) => {
          const medal = medalFor(e.rank)
          return (
            <div
              key={e.name}
              className="glass rounded-lg px-3 py-2.5"
              style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
            >
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <RankCell rank={e.rank} />
                  <span className="font-medium text-sm text-text-primary">{e.name}</span>
                  <GuildBadge prefix={e.prefix} onClick={() => onFilterGuild(e.prefix)} />
                </div>
              </div>
              <div className="flex justify-end gap-4 text-xs">
                <span className="text-text-muted">{e.members} members</span>
                <span className="font-bold text-text-primary tabular-nums">{e.total.toLocaleString()} raids</span>
              </div>
            </div>
          )
        })}
      </div>
    </>
  )
}

// ─── Main Component ──────────────────────────────────────────────────

export function GuildRaidLeaderboard() {
  const [data, setData] = useState<LeaderboardData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<Tab>('ALL')
  const [period, setPeriod] = useState<TimePeriod>('all')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('total')
  const [refreshing, setRefreshing] = useState<Set<string>>(new Set())

  useEffect(() => {
    fetch('/data/guild_raid_leaderboard.json')
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`)
        return r.json()
      })
      .then((d) => setData(d as LeaderboardData))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  // Lookup: guild_prefix → guild name (from ALL entries)
  const guildNameByPrefix = useMemo(() => {
    if (!data) return new Map<string, string>()
    const map = new Map<string, string>()
    for (const e of data.leaderboards.ALL) {
      if (!map.has(e.guild_prefix)) map.set(e.guild_prefix, e.guild)
    }
    return map
  }, [data])

  const handleRefreshAll = useCallback(async (username: string, guildName: string) => {
    if (refreshing.has(username) || !data) return
    setRefreshing((s) => new Set(s).add(username))
    try {
      const fresh = await fetchPlayerGuildRaids(guildName, username)
      if (!fresh) return
      setData((prev) => {
        if (!prev) return prev
        const allEntries = prev.leaderboards.ALL.map((e) =>
          e.username.toLowerCase() === username.toLowerCase()
            ? { ...e, total: fresh.total, TCC: fresh.TCC, NOL: fresh.NOL, NOTG: fresh.NOTG, TNA: fresh.TNA }
            : e,
        )
        const updateRaid = (entries: RaidEntry[], raid: keyof FreshRaidData) =>
          entries.map((e) =>
            e.username.toLowerCase() === username.toLowerCase()
              ? { ...e, count: fresh[raid] as number }
              : e,
          )
        return {
          ...prev,
          leaderboards: {
            ALL: allEntries,
            TCC: updateRaid(prev.leaderboards.TCC, 'TCC'),
            NOL: updateRaid(prev.leaderboards.NOL, 'NOL'),
            NOTG: updateRaid(prev.leaderboards.NOTG, 'NOTG'),
            TNA: updateRaid(prev.leaderboards.TNA, 'TNA'),
          },
        }
      })
    } finally {
      setRefreshing((s) => { const n = new Set(s); n.delete(username); return n })
    }
  }, [refreshing, data])

  const handleRefreshRaid = useCallback(async (username: string, guildPrefix: string, _raid: string) => {
    const guildName = guildNameByPrefix.get(guildPrefix)
    if (!guildName) return
    handleRefreshAll(username, guildName)
  }, [guildNameByPrefix, handleRefreshAll])

  // Get effective ALL entries based on time period
  const effectiveAllEntries = useMemo(() => {
    if (!data) return []
    if (period === 'all') return data.leaderboards.ALL
    return data.delta_leaderboards?.[period] ?? []
  }, [data, period])

  // Get effective per-raid entries from delta data
  const effectiveRaidEntries = useCallback((raid: 'TCC' | 'NOL' | 'NOTG' | 'TNA'): RaidEntry[] => {
    if (!data) return []
    if (period === 'all') return data.leaderboards[raid]
    const deltaEntries = data.delta_leaderboards?.[period] ?? []
    return deltaEntries
      .filter(e => e[raid] > 0)
      .sort((a, b) => b[raid] - a[raid])
      .map(e => ({ username: e.username, guild_prefix: e.guild_prefix, count: e[raid] }))
  }, [data, period])

  const hasDeltaData = data?.delta_leaderboards && Object.keys(data.delta_leaderboards).length > 0

  function handleFilterGuild(prefix: string) {
    setSearch(prev => prev === prefix ? '' : prefix)
  }

  function handleSort(key: SortKey) {
    setSortBy(key === sortBy ? 'total' : key)
  }

  if (loading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="flex items-center justify-center gap-3 py-20">
          <div className="w-5 h-5 rounded-full border-2 border-glow-purple border-t-transparent animate-spin" />
          <span className="text-text-muted text-sm">Loading leaderboard...</span>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12">
        <GlassCard>
          <p className="text-center py-8 text-sm text-red-400">
            Failed to load leaderboard data. {error && `(${error})`}
          </p>
        </GlassCard>
      </div>
    )
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
      >
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-text-primary mb-1">Guild Raid Leaderboard</h1>
          <p className="text-sm text-text-muted">
            {data.active_players.toLocaleString()} active raiders &middot; Updated {timeAgo(data.generated_at)}
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap items-center gap-2 mb-4">
          {TABS.map((t) => (
            <PillButton
              key={t.key}
              variant={tab === t.key ? 'primary' : 'ghost'}
              size="sm"
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </PillButton>
          ))}
        </div>

        {/* Time Period + Search */}
        <div className="flex flex-wrap items-center gap-4 mb-4">
          {hasDeltaData && tab !== 'GUILDS' && (
            <div className="flex items-center gap-1.5">
              {TIME_PERIODS.map((tp) => (
                <button
                  key={tp.key}
                  type="button"
                  onClick={() => setPeriod(tp.key)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                    period === tp.key
                      ? 'bg-glow-purple/20 text-glow-purple border border-glow-purple/40'
                      : 'text-text-muted hover:text-text-secondary border border-white/8 hover:border-white/15'
                  }`}
                >
                  {tp.label}
                </button>
              ))}
            </div>
          )}
          <div className="max-w-xs flex-1">
            <GlowInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={tab === 'GUILDS' ? 'Search guilds...' : 'Search players...'}
            />
          </div>
        </div>

        {/* Subtitle for per-raid tabs */}
        {tab !== 'ALL' && tab !== 'GUILDS' && (
          <p className="text-xs text-text-muted mb-3">{RAID_FULL_NAMES[tab]}</p>
        )}

        {/* No data message for delta periods */}
        {period !== 'all' && tab !== 'GUILDS' && effectiveAllEntries.length === 0 && (
          <p className="text-center py-4 text-sm text-text-muted mb-4">
            No historical data yet for this period. Data will accumulate over time.
          </p>
        )}

        {/* Content */}
        <GlassCard padding="sm">
          {tab === 'ALL' && <AllTable entries={effectiveAllEntries} search={search} sortBy={sortBy} onSort={handleSort} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefresh={handleRefreshAll} />}
          {tab === 'TCC' && <RaidTable entries={effectiveRaidEntries('TCC')} raid="TCC" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} />}
          {tab === 'NOL' && <RaidTable entries={effectiveRaidEntries('NOL')} raid="NOL" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} />}
          {tab === 'NOTG' && <RaidTable entries={effectiveRaidEntries('NOTG')} raid="NOTG" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} />}
          {tab === 'TNA' && <RaidTable entries={effectiveRaidEntries('TNA')} raid="TNA" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} />}
          {tab === 'GUILDS' && <GuildsTable entries={data.guild_totals} search={search} onFilterGuild={handleFilterGuild} />}
        </GlassCard>
      </motion.div>
    </div>
  )
}
