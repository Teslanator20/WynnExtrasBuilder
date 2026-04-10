import { useState, useEffect, useMemo, useCallback } from 'react'
import { GlassCard } from '../ui/GlassCard'
import { PillButton } from '../ui/PillButton'
import { GlowInput } from '../ui/GlowInput'

interface PlayerEntry {
  name: string
  guild: string
  NASrPlayers: number
  unknownRaids?: number
  totalRaids?: number
}

interface CheckResponse {
  results: PlayerEntry[]
  checked?: number
  total?: number
  elapsed?: number
  errors?: { name: string; code: number; detail: string }[]
}

const STORAGE_KEY = 'twpsr_data'
const STORAGE_TS_KEY = 'twpsr_timestamp'

type Tab = 'players' | 'guilds'

async function checkBatch(names: string[]): Promise<CheckResponse> {
  const resp = await fetch('/api/twp/check', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ names }),
  })
  return resp.json()
}

export function TwpPage() {
  const [allData, setAllData] = useState<PlayerEntry[]>([])
  const [timestamp, setTimestamp] = useState('Loading...')
  const [tab, setTab] = useState<Tab>('players')
  const [search, setSearch] = useState('')
  const [activeGuild, setActiveGuild] = useState<string | null>(null)
  const [expandedGuilds, setExpandedGuilds] = useState<Set<string>>(new Set())

  const [isRunning, setIsRunning] = useState(false)
  const [progress, setProgress] = useState({ pct: 0, msg: '' })
  const [showStatus, setShowStatus] = useState(false)
  const [statusBorderColor, setStatusBorderColor] = useState('#d97706')

  const [playerInput, setPlayerInput] = useState('')

  // ─── Load ───
  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveToStorage = useCallback((data: PlayerEntry[], ts: string) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      localStorage.setItem(STORAGE_TS_KEY, ts)
    } catch { /* ignore */ }
  }, [])

  async function loadData() {
    let serverData: PlayerEntry[] = []
    let serverTs = ''
    try {
      const resp = await fetch('/data/twp_sr_results.json?t=' + Date.now())
      const data = await resp.json()
      serverData = data.results || []
      serverTs = data.timestamp || 'never'
    } catch { /* ignore */ }

    // Merge in any localStorage-only entries
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const localData = JSON.parse(stored) as PlayerEntry[]
        const serverNames = new Set(serverData.map(r => r.name))
        for (const r of localData) {
          if (!serverNames.has(r.name)) serverData.push(r)
        }
      }
    } catch { /* ignore */ }

    const sorted = [...serverData].sort((a, b) => a.NASrPlayers - b.NASrPlayers)
    const tsText = 'Last updated: ' + (serverTs || 'never')
    setAllData(sorted)
    setTimestamp(tsText)
    saveToStorage(sorted, tsText)
  }

  // ─── Filtering ───
  const filtered = useMemo(() => {
    const q = search.toLowerCase()
    return allData.filter(r => {
      if (q && !r.name.toLowerCase().includes(q) && !r.guild.toLowerCase().includes(q)) return false
      if (activeGuild && r.guild !== activeGuild) return false
      return true
    })
  }, [allData, search, activeGuild])

  const guildCounts = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const r of allData) counts[r.guild] = (counts[r.guild] || 0) + 1
    return Object.entries(counts).sort((a, b) => b[1] - a[1])
  }, [allData])

  const guildLeaderboard = useMemo(() => {
    const guilds: Record<string, { guild: string; unknownRaids: number; members: PlayerEntry[] }> = {}
    for (const r of allData) {
      if (!guilds[r.guild]) guilds[r.guild] = { guild: r.guild, unknownRaids: 0, members: [] }
      guilds[r.guild].unknownRaids += r.unknownRaids ?? 0
      guilds[r.guild].members.push(r)
    }
    return Object.values(guilds).sort((a, b) => b.unknownRaids - a.unknownRaids)
  }, [allData])

  // ─── Scan/Refresh helpers ───
  function setStatus(msg: string, pct: number, borderColor = '#d97706') {
    setProgress({ pct, msg })
    setStatusBorderColor(borderColor)
    setShowStatus(true)
  }

  function finishRunning() {
    setIsRunning(false)
    setTimeout(() => setShowStatus(false), 3000)
  }

  async function scanPlayer() {
    const name = playerInput.trim()
    if (!name || isRunning) return
    setIsRunning(true)
    setShowStatus(true)
    setStatus(`Looking up ${name}...`, 0)

    try {
      const data = await checkBatch([name])
      if (data.results.length > 0) {
        const r = data.results[0]
        setStatus(`${r.name} (${r.guild}) — TWP SR: #${r.NASrPlayers}`, 100, '#059669')
        const next = [...allData]
        const idx = next.findIndex(x => x.name === r.name)
        if (idx >= 0) next[idx] = r
        else next.push(r)
        next.sort((a, b) => a.NASrPlayers - b.NASrPlayers)
        const ts = 'Last updated: ' + new Date().toLocaleString()
        setAllData(next)
        setTimestamp(ts)
        saveToStorage(next, ts)
      } else if (data.errors && data.errors.length > 0) {
        setStatus(`Player "${name}" not found or error: ${data.errors[0].detail}`, 0, '#dc2626')
      } else {
        setStatus(`${name} — not ranked on TWP SR`, 0, '#6b7280')
      }
    } catch (e) {
      setStatus('Error: ' + String(e).slice(0, 100), 0, '#dc2626')
    }

    setPlayerInput('')
    finishRunning()
  }

  function toggleGuild(guild: string) {
    const next = new Set(expandedGuilds)
    if (next.has(guild)) next.delete(guild)
    else next.add(guild)
    setExpandedGuilds(next)
  }

  // ─── Render ───
  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <span
          className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tracking-wide"
          style={{
            background: 'rgba(176,38,255,0.15)',
            border: '1px solid rgba(176,38,255,0.35)',
            color: '#c084fc',
            textShadow: '0 0 20px rgba(176,38,255,0.4)',
          }}
        >
          TWP
        </span>
        <h1 className="text-2xl font-bold text-text-primary">Seasonal Ranking</h1>
      </div>
      <p className="text-xs text-text-muted mb-5">{timestamp}</p>

      {/* Tabs */}
      <div className="flex gap-2 mb-4">
        <PillButton
          variant={tab === 'players' ? 'primary' : 'ghost'}
          size="sm"
          onClick={() => setTab('players')}
        >
          Player SR
        </PillButton>
        <PillButton
          variant={tab === 'guilds' ? 'primary' : 'ghost'}
          size="sm"
          onClick={() => setTab('guilds')}
        >
          Guild SR
        </PillButton>
      </div>

      {tab === 'players' && (
        <>
          {/* Scan controls */}
          <GlassCard padding="sm" className="mb-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                <GlowInput
                  value={playerInput}
                  onChange={(e) => setPlayerInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Enter') void scanPlayer() }}
                  placeholder="Scan a specific player..."
                  className="flex-1"
                  icon={
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  }
                />
                <PillButton
                  variant="secondary"
                  size="sm"
                  onClick={scanPlayer}
                  disabled={isRunning || !playerInput.trim()}
                >
                  Scan
                </PillButton>
              </div>
            </div>
          </GlassCard>

          {/* Filter + count */}
          <div className="flex items-center gap-2 mb-3">
            <div className="flex-1">
              <GlowInput
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter players or guilds..."
                icon={
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="8" />
                    <path d="m21 21-4.35-4.35" />
                  </svg>
                }
                onClear={search ? () => setSearch('') : undefined}
              />
            </div>
            <span className="text-xs text-text-muted tabular-nums shrink-0 px-3 py-2 rounded-full bg-surface border border-border">
              {filtered.length} {filtered.length === 1 ? 'player' : 'players'}
            </span>
          </div>

          {/* Progress bar */}
          {showStatus && (
            <div className="h-0.5 rounded-full bg-surface mb-2 overflow-hidden">
              <div
                className="h-full bg-glow-purple transition-all duration-300"
                style={{ width: `${progress.pct}%` }}
              />
            </div>
          )}

          {/* Status */}
          {showStatus && (
            <div
              className="text-xs text-text-muted font-mono bg-surface px-3 py-2 rounded-lg mb-3 whitespace-pre-wrap leading-relaxed"
              style={{ borderLeft: `3px solid ${statusBorderColor}` }}
            >
              {progress.msg}
            </div>
          )}

          {/* Guild filter tags */}
          {guildCounts.length > 0 && (
            <div className="flex flex-wrap gap-1 mb-3">
              {guildCounts.map(([g, c]) => (
                <button
                  key={g}
                  type="button"
                  onClick={() =>
                    setActiveGuild(activeGuild === g ? null : g)
                  }
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer border ${
                    activeGuild === g
                      ? 'bg-glow-purple/20 text-glow-purple border-glow-purple/40'
                      : 'bg-surface text-text-secondary border-border hover:border-glow-purple/40 hover:text-glow-purple'
                  }`}
                >
                  {g} ({c})
                </button>
              ))}
            </div>
          )}

          {/* Player table */}
          <GlassCard padding="sm">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wider text-text-muted border-b border-white/[0.08]">
                    <th className="py-2 px-3 w-10">#</th>
                    <th className="py-2 px-3">Rank</th>
                    <th className="py-2 px-3">Player</th>
                    <th className="py-2 px-3">Guild</th>
                    <th className="py-2 px-3 text-right">TWP Raids</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, i) => {
                    const rankColor =
                      r.NASrPlayers === 1 ? 'text-yellow-300'
                      : r.NASrPlayers === 2 ? 'text-gray-300'
                      : r.NASrPlayers === 3 ? 'text-amber-600'
                      : 'text-amber-500'
                    return (
                      <tr
                        key={r.name}
                        className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors"
                      >
                        <td className="py-1.5 px-3 text-xs text-text-dim tabular-nums">{i + 1}</td>
                        <td className={`py-1.5 px-3 text-sm font-semibold tabular-nums ${rankColor}`}>
                          #{r.NASrPlayers}
                        </td>
                        <td className="py-1.5 px-3 text-sm text-text-primary font-medium">{r.name}</td>
                        <td className="py-1.5 px-3 text-sm text-glow-purple font-medium">{r.guild}</td>
                        <td className="py-1.5 px-3 text-sm text-text-secondary text-right tabular-nums">
                          {r.unknownRaids ?? '—'}
                        </td>
                      </tr>
                    )
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-sm text-text-muted">
                        No players to display.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </GlassCard>
        </>
      )}

      {tab === 'guilds' && (
        <GlassCard padding="sm">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-[11px] uppercase tracking-wider text-text-muted border-b border-white/[0.08]">
                  <th className="py-2 px-3 w-10">#</th>
                  <th className="py-2 px-3">Guild</th>
                  <th className="py-2 px-3 text-right">TWP SR</th>
                  <th className="py-2 px-3 text-right">TWP Raids</th>
                  <th className="py-2 px-3 text-right">Members</th>
                </tr>
              </thead>
              <tbody>
                {guildLeaderboard.map((g, i) => {
                  const rank = i + 1
                  const sr = (g.unknownRaids * 110).toLocaleString()
                  const rankColor =
                    rank === 1 ? 'text-yellow-300'
                    : rank === 2 ? 'text-gray-300'
                    : rank === 3 ? 'text-amber-600'
                    : 'text-amber-500'
                  const expanded = expandedGuilds.has(g.guild)
                  return (
                    <>
                      <tr
                        key={g.guild}
                        className="border-b border-white/[0.04] hover:bg-white/[0.04] cursor-pointer transition-colors"
                        onClick={() => toggleGuild(g.guild)}
                      >
                        <td className={`py-2 px-3 text-sm font-semibold tabular-nums ${rankColor}`}>
                          {rank}
                        </td>
                        <td className="py-2 px-3 text-sm text-glow-purple font-medium">
                          <span className="mr-1">{expanded ? '▾' : '▸'}</span>
                          {g.guild}
                        </td>
                        <td className="py-2 px-3 text-sm text-amber-400 font-semibold text-right tabular-nums">
                          {sr}
                        </td>
                        <td className="py-2 px-3 text-sm text-text-secondary text-right tabular-nums">
                          {g.unknownRaids.toLocaleString()}
                        </td>
                        <td className="py-2 px-3 text-sm text-text-muted text-right tabular-nums">
                          {g.members.length}
                        </td>
                      </tr>
                      {expanded &&
                        g.members
                          .slice()
                          .sort((a, b) => (b.unknownRaids ?? 0) - (a.unknownRaids ?? 0))
                          .map(m => (
                            <tr
                              key={`${g.guild}-${m.name}`}
                              className="bg-white/[0.02] border-b border-white/[0.03]"
                            >
                              <td />
                              <td className="py-1 px-3 text-xs text-text-secondary">{m.name}</td>
                              <td className="py-1 px-3 text-xs text-amber-400 text-right tabular-nums">
                                {((m.unknownRaids ?? 0) * 110).toLocaleString()}
                              </td>
                              <td className="py-1 px-3 text-xs text-text-muted text-right tabular-nums">
                                {(m.unknownRaids ?? 0).toLocaleString()}
                              </td>
                              <td />
                            </tr>
                          ))}
                    </>
                  )
                })}
                {guildLeaderboard.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-text-muted">
                      No guilds to display.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}
    </div>
  )
}
