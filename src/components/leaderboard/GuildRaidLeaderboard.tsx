import { useState, useEffect, useMemo, useCallback, useRef, lazy, Suspense } from 'react'
import { motion } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { PillButton } from '../ui/PillButton'
import { GlowInput } from '../ui/GlowInput'

const PlayerHistoryChart = lazy(() => import('./PlayerHistoryChart').then(m => ({ default: m.PlayerHistoryChart })))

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

interface SnapshotData {
  [username: string]: {
    t: number
    r: [number, number, number, number]
    g: string
    gn: string
  }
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
  snapshots?: string[]
  guild_totals: GuildEntry[]
}

type Tab = 'ALL' | 'TCC' | 'NOL' | 'NOTG' | 'TNA' | 'GUILDS'
type SortKey = 'total' | 'TCC' | 'NOL' | 'NOTG' | 'TNA'

const QUICK_PERIODS = [
  { label: 'All Time', hours: 0 },
  { label: '2h', hours: 2 },
  { label: '6h', hours: 6 },
  { label: '1d', hours: 24 },
  { label: '7d', hours: 168 },
  { label: '30d', hours: 720 },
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

/** Parse a snapshot filename like "2026-03-14_06" to a Date (UTC). */
function parseSnapshotDate(name: string): Date {
  // Format: YYYY-MM-DD_HH or legacy YYYY-MM-DD
  if (name.length === 13 && name[10] === '_') {
    const [datePart, hourPart] = name.split('_')
    return new Date(`${datePart}T${hourPart.padStart(2, '0')}:00:00Z`)
  }
  return new Date(`${name}T00:00:00Z`)
}

/** Parse user input like "12h", "7d", "365d" to hours. Returns 0 for invalid input. */
function parseTimeframeToHours(input: string): number {
  const trimmed = input.trim().toLowerCase()
  const match = trimmed.match(/^(\d+)\s*(h|d)$/)
  if (!match) return 0
  const value = parseInt(match[1], 10)
  if (isNaN(value) || value <= 0) return 0
  return match[2] === 'd' ? value * 24 : value
}

/** Find the closest snapshot that is at least `hours` old from the snapshots list. */
function findClosestSnapshot(snapshots: string[], hours: number): string | null {
  if (!snapshots.length || hours <= 0) return null
  const targetTime = Date.now() - hours * 3_600_000
  // Find the snapshot closest to (but not after) the target time
  let best: string | null = null
  let bestDiff = Infinity
  for (const name of snapshots) {
    const snapTime = parseSnapshotDate(name).getTime()
    if (snapTime <= targetTime) {
      const diff = targetTime - snapTime
      if (diff < bestDiff) {
        bestDiff = diff
        best = name
      }
    }
  }
  return best
}

/** Compute delta entries from current data vs a historical snapshot. */
function computeDeltas(currentEntries: AllEntry[], snapshot: SnapshotData): AllEntry[] {
  const deltas: AllEntry[] = []
  for (const entry of currentEntries) {
    const old = snapshot[entry.username]
    if (!old) {
      // Player not in old snapshot — skip (we can't tell if they're new or just not tracked)
      continue
    }
    const dt = entry.total - old.t
    const dTCC = entry.TCC - old.r[0]
    const dNOL = entry.NOL - old.r[1]
    const dNOTG = entry.NOTG - old.r[2]
    const dTNA = entry.TNA - old.r[3]
    if (dt > 0) {
      deltas.push({
        username: entry.username,
        guild: entry.guild,
        guild_prefix: entry.guild_prefix,
        total: dt,
        TCC: dTCC,
        NOL: dNOL,
        NOTG: dNOTG,
        TNA: dTNA,
      })
    }
  }
  deltas.sort((a, b) => b.total - a.total)
  return deltas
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
      onClick={(e) => { e.stopPropagation(); onClick?.() }}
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
  onPlayerClick?: (username: string) => void
}

function AllTable({ entries, search, sortBy, onSort, onFilterGuild, refreshingUsers, onRefresh, onPlayerClick }: AllTableProps) {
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
                  className="border-b border-white/5 hover:bg-white/[0.03] transition-colors cursor-pointer"
                  style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
                  onClick={() => onPlayerClick?.(e.username)}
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
              className="glass rounded-lg px-3 py-2.5 cursor-pointer"
              style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
              onClick={() => onPlayerClick?.(e.username)}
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
                  <div key={key} className="text-center cursor-pointer" onClick={(ev) => { ev.stopPropagation(); onSort(key) }}>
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
  onPlayerClick?: (username: string) => void
}

function RaidTable({ entries, raid, search, onFilterGuild, refreshingUsers, onRefreshRaid, onPlayerClick }: RaidTableProps) {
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
                  className="border-b border-white/5 hover:bg-white/[0.03] transition-colors cursor-pointer"
                  style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
                  onClick={() => onPlayerClick?.(e.username)}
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
              className="glass rounded-lg px-3 py-2.5 flex items-center justify-between cursor-pointer"
              style={medal && e.rank <= 3 ? { borderLeft: `2px solid ${medal.color}44` } : undefined}
              onClick={() => onPlayerClick?.(e.username)}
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
  const [selectedHours, setSelectedHours] = useState(0) // 0 = all time
  const [customInput, setCustomInput] = useState('')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortKey>('total')
  const [refreshing, setRefreshing] = useState<Set<string>>(new Set())
  const [graphPlayer, setGraphPlayer] = useState<string | null>(null)

  // Snapshot cache: filename -> data
  const snapshotCache = useRef<Map<string, SnapshotData>>(new Map())
  const [activeSnapshot, setActiveSnapshot] = useState<SnapshotData | null>(null)
  const [snapshotLoading, setSnapshotLoading] = useState(false)
  const [snapshotLabel, setSnapshotLabel] = useState<string | null>(null)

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

  // Fetch a snapshot when selectedHours changes
  const loadSnapshot = useCallback(async (hours: number) => {
    if (hours === 0 || !data?.snapshots?.length) {
      setActiveSnapshot(null)
      setSnapshotLabel(null)
      return
    }

    const snapshotName = findClosestSnapshot(data.snapshots, hours)
    if (!snapshotName) {
      setActiveSnapshot(null)
      setSnapshotLabel('no data')
      return
    }

    // Check cache
    const cached = snapshotCache.current.get(snapshotName)
    if (cached) {
      setActiveSnapshot(cached)
      setSnapshotLabel(snapshotName)
      return
    }

    setSnapshotLoading(true)
    try {
      const res = await fetch(`/data/leaderboard_history/${snapshotName}.json`)
      if (!res.ok) {
        setActiveSnapshot(null)
        setSnapshotLabel('fetch error')
        return
      }
      const snapData: SnapshotData = await res.json()
      snapshotCache.current.set(snapshotName, snapData)
      setActiveSnapshot(snapData)
      setSnapshotLabel(snapshotName)
    } catch {
      setActiveSnapshot(null)
      setSnapshotLabel('fetch error')
    } finally {
      setSnapshotLoading(false)
    }
  }, [data?.snapshots])

  useEffect(() => {
    loadSnapshot(selectedHours)
  }, [selectedHours, loadSnapshot])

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
    if (selectedHours === 0) return data.leaderboards.ALL
    if (!activeSnapshot) return [] // no snapshot old enough — show empty
    return computeDeltas(data.leaderboards.ALL, activeSnapshot)
  }, [data, selectedHours, activeSnapshot])

  // Get effective per-raid entries from delta data
  const effectiveRaidEntries = useCallback((raid: 'TCC' | 'NOL' | 'NOTG' | 'TNA'): RaidEntry[] => {
    if (!data) return []
    if (selectedHours === 0) return data.leaderboards[raid]
    if (!activeSnapshot) return [] // no snapshot old enough
    const deltaEntries = computeDeltas(data.leaderboards.ALL, activeSnapshot)
    return deltaEntries
      .filter(e => e[raid] > 0)
      .sort((a, b) => b[raid] - a[raid])
      .map(e => ({ username: e.username, guild_prefix: e.guild_prefix, count: e[raid] }))
  }, [data, selectedHours, activeSnapshot])

  const hasSnapshots = (data?.snapshots?.length ?? 0) > 0

  function handleFilterGuild(prefix: string) {
    setSearch(prev => prev === prefix ? '' : prefix)
  }

  function handleSort(key: SortKey) {
    setSortBy(key === sortBy ? 'total' : key)
  }

  function handleQuickPeriod(hours: number) {
    setSelectedHours(hours)
    setCustomInput('')
  }

  function handleCustomSubmit() {
    const hours = parseTimeframeToHours(customInput)
    if (hours > 0) {
      setSelectedHours(hours)
    }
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
          {hasSnapshots && tab !== 'GUILDS' && (
            <div className="flex items-center gap-1.5 flex-wrap">
              {QUICK_PERIODS.map((tp) => (
                <button
                  key={tp.hours}
                  type="button"
                  onClick={() => handleQuickPeriod(tp.hours)}
                  className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                    selectedHours === tp.hours && !customInput
                      ? 'bg-glow-purple/20 text-glow-purple border border-glow-purple/40'
                      : 'text-text-muted hover:text-text-secondary border border-white/8 hover:border-white/15'
                  }`}
                >
                  {tp.label}
                </button>
              ))}
              <form
                onSubmit={(e) => { e.preventDefault(); handleCustomSubmit() }}
                className="flex items-center gap-1"
              >
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder="e.g. 12h, 5d"
                  className={`w-24 px-2 py-1 text-xs rounded-md bg-white/5 border transition-colors outline-none ${
                    customInput && selectedHours > 0 && !QUICK_PERIODS.some(p => p.hours === selectedHours)
                      ? 'border-glow-purple/40 text-glow-purple'
                      : 'border-white/8 text-text-secondary focus:border-white/20'
                  }`}
                />
              </form>
              {snapshotLoading && (
                <div className="w-4 h-4 rounded-full border-2 border-glow-purple border-t-transparent animate-spin" />
              )}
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

        {/* Snapshot info */}
        {selectedHours > 0 && tab !== 'GUILDS' && snapshotLabel && snapshotLabel !== 'no data' && snapshotLabel !== 'fetch error' && (
          <p className="text-xs text-text-muted mb-3">
            Comparing against snapshot from {snapshotLabel.replace('_', ' at ')}:00 UTC
          </p>
        )}

        {/* No data message for delta periods */}
        {selectedHours > 0 && tab !== 'GUILDS' && (snapshotLabel === 'no data' || snapshotLabel === 'fetch error') && (
          <p className="text-center py-4 text-sm text-text-muted mb-4">
            {snapshotLabel === 'no data'
              ? 'No snapshot available for this time period yet. Data will accumulate over time.'
              : 'Failed to load snapshot data.'}
          </p>
        )}

        {selectedHours > 0 && tab !== 'GUILDS' && activeSnapshot && effectiveAllEntries.length === 0 && (
          <p className="text-center py-4 text-sm text-text-muted mb-4">
            No activity detected in this time period.
          </p>
        )}

        {/* Content */}
        <GlassCard padding="sm">
          {tab === 'ALL' && <AllTable entries={effectiveAllEntries} search={search} sortBy={sortBy} onSort={handleSort} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefresh={handleRefreshAll} onPlayerClick={setGraphPlayer} />}
          {tab === 'TCC' && <RaidTable entries={effectiveRaidEntries('TCC')} raid="TCC" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} onPlayerClick={setGraphPlayer} />}
          {tab === 'NOL' && <RaidTable entries={effectiveRaidEntries('NOL')} raid="NOL" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} onPlayerClick={setGraphPlayer} />}
          {tab === 'NOTG' && <RaidTable entries={effectiveRaidEntries('NOTG')} raid="NOTG" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} onPlayerClick={setGraphPlayer} />}
          {tab === 'TNA' && <RaidTable entries={effectiveRaidEntries('TNA')} raid="TNA" search={search} onFilterGuild={handleFilterGuild} refreshingUsers={refreshing} onRefreshRaid={handleRefreshRaid} onPlayerClick={setGraphPlayer} />}
          {tab === 'GUILDS' && <GuildsTable entries={data.guild_totals} search={search} onFilterGuild={handleFilterGuild} />}
        </GlassCard>
      </motion.div>

      {/* Player history chart modal */}
      {graphPlayer && data.snapshots && data.snapshots.length > 0 && (
        <Suspense fallback={null}>
          <PlayerHistoryChart
            username={graphPlayer}
            snapshots={data.snapshots}
            snapshotCache={snapshotCache}
            currentData={data.leaderboards.ALL.find(e => e.username === graphPlayer)}
            onClose={() => setGraphPlayer(null)}
          />
        </Suspense>
      )}
    </div>
  )
}
