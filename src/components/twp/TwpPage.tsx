import { useState, useEffect, useMemo, useRef } from 'react'
import { GlassCard } from '../ui/GlassCard'
import { PillButton } from '../ui/PillButton'
import { GlowInput } from '../ui/GlowInput'
import { loadTwpPlayers, saveTwpPlayers, recordTwpHistory, loadTwpBaselineSince, loadTwpPresenceSince, type TwpPlayerRow, type TwpPresenceSnapshot } from '../../lib/supabase'
import { TwpHistoryChart } from './TwpHistoryChart'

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
  const [refreshCount, setRefreshCount] = useState('50')

  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [chartOpen, setChartOpen] = useState(false)
  const [anchorIndex, setAnchorIndex] = useState<number | null>(null)
  const draggingRef = useRef<false | 'add' | 'remove'>(false)

  const [gainsHoursInput, setGainsHoursInput] = useState('24')
  const [gainsHours, setGainsHours] = useState(24)
  const [baselineMap, setBaselineMap] = useState<Map<string, number>>(new Map())
  const [loadingGains, setLoadingGains] = useState(false)
  const [sortBy, setSortBy] = useState<'rank' | 'gains'>('rank')

  const [presenceMap, setPresenceMap] = useState<Map<string, TwpPresenceSnapshot>>(new Map())

  // ─── Load ───
  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function rowToEntry(row: TwpPlayerRow): PlayerEntry {
    return { name: row.name, guild: row.guild, NASrPlayers: row.na_sr_players, unknownRaids: row.unknown_raids, totalRaids: row.total_raids }
  }

  function entryToRow(e: PlayerEntry): TwpPlayerRow {
    return { name: e.name, guild: e.guild, na_sr_players: e.NASrPlayers, unknown_raids: e.unknownRaids ?? 0, total_raids: e.totalRaids ?? 0 }
  }

  async function loadData() {
    // Load both sources and merge — Supabase entries take priority for duplicates
    const byName = new Map<string, PlayerEntry>()
    let staticTs = ''

    // Static JSON baseline (always loaded so data is never lost if Supabase is empty)
    try {
      const resp = await fetch('/data/twp_sr_results.json?t=' + Date.now())
      const data = await resp.json()
      staticTs = data.timestamp || 'never'
      for (const r of (data.results || []) as PlayerEntry[]) {
        byName.set(r.name, r)
      }
    } catch { /* ignore */ }

    // Supabase overlay — overwrites static entries with fresher data
    try {
      const rows = await loadTwpPlayers()
      for (const row of rows) {
        byName.set(row.name, rowToEntry(row))
      }
    } catch { /* ignore */ }

    const sorted = [...byName.values()].sort((a, b) => a.NASrPlayers - b.NASrPlayers)
    setAllData(sorted)
    setTimestamp(staticTs ? 'Last updated: ' + staticTs : '')
  }

  // ─── Gains (raids gained in last N hours) ───
  useEffect(() => {
    if (gainsHours <= 0) { setBaselineMap(new Map()); return }
    let cancelled = false
    setLoadingGains(true)
    const cutoff = new Date(Date.now() - gainsHours * 3_600_000).toISOString()
    loadTwpBaselineSince(cutoff).then(m => {
      if (!cancelled) {
        setBaselineMap(m)
        setLoadingGains(false)
      }
    })
    return () => { cancelled = true }
  }, [gainsHours])

  // ─── Presence (online-now dot + "min online in last 24h") ───
  useEffect(() => {
    if (allData.length === 0) return
    const cutoff = new Date(Date.now() - 24 * 3_600_000).toISOString()
    let cancelled = false
    loadTwpPresenceSince(cutoff).then(m => { if (!cancelled) setPresenceMap(m) })
    return () => { cancelled = true }
  }, [allData.length])

  const gainsByName = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of allData) {
      const base = baselineMap.get(r.name)
      const current = r.unknownRaids ?? 0
      if (base == null) m.set(r.name, 0)
      else m.set(r.name, Math.max(0, current - base))
    }
    return m
  }, [allData, baselineMap])

  function applyGainsHours() {
    const n = parseInt(gainsHoursInput, 10)
    if (!Number.isFinite(n) || n <= 0) return
    if (n !== gainsHours) setGainsHours(n)
  }

  // ─── Filtering ───
  const filteredRaw = useMemo(() => {
    const q = search.toLowerCase()
    return allData.filter(r => {
      if (q && !r.name.toLowerCase().includes(q) && !r.guild.toLowerCase().includes(q)) return false
      if (activeGuild && r.guild !== activeGuild) return false
      return true
    })
  }, [allData, search, activeGuild])

  const filtered = useMemo(() => {
    if (sortBy === 'rank') return filteredRaw
    // Sort by gains desc, tie-break by current rank asc
    return [...filteredRaw].sort((a, b) => {
      const ga = gainsByName.get(a.name) ?? 0
      const gb = gainsByName.get(b.name) ?? 0
      if (gb !== ga) return gb - ga
      return a.NASrPlayers - b.NASrPlayers
    })
  }, [filteredRaw, sortBy, gainsByName])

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
        setAllData(next)
        setTimestamp('')
        void saveTwpPlayers([entryToRow(r)])
        void recordTwpHistory([{ name: r.name, unknown_raids: r.unknownRaids ?? 0 }])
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

  async function refreshTopN() {
    const n = parseInt(refreshCount, 10)
    if (!Number.isFinite(n) || n <= 0 || isRunning) return

    const sorted = [...allData].sort((a, b) => a.NASrPlayers - b.NASrPlayers)
    const targets = sorted.slice(0, n).map(r => r.name)
    if (targets.length === 0) return

    setIsRunning(true)
    setShowStatus(true)
    setStatus(`Refreshing top ${targets.length}...`, 0)

    const BATCH_SIZE = 10
    const updated: PlayerEntry[] = []
    const erroredNames = new Set<string>()

    let index = 0
    while (index < targets.length) {
      const batch = targets.slice(index, index + BATCH_SIZE)
      try {
        const data = await checkBatch(batch)
        updated.push(...data.results)
        if (data.errors) for (const e of data.errors) erroredNames.add(e.name)
        const processed = data.checked ?? batch.length
        if (processed <= 0) {
          for (const n of batch) erroredNames.add(n)
          index += batch.length
        } else {
          index += processed
        }
      } catch (e) {
        for (const n of batch) erroredNames.add(n)
        index += batch.length
        setStatus(`Network error: ${String(e).slice(0, 80)}`, Math.round((index / targets.length) * 100), '#dc2626')
        continue
      }
      const done = Math.min(index, targets.length)
      const pct = Math.round((done / targets.length) * 100)
      setStatus(`Refreshed ${done}/${targets.length} (${updated.length} still ranked)`, pct)
    }

    // Merge updated players back — never remove, only update
    const updatedMap = new Map(updated.map(r => [r.name, r]))
    const targetSet = new Set(targets)
    const next: PlayerEntry[] = []
    for (const r of allData) {
      if (!targetSet.has(r.name)) { next.push(r); continue }
      const u = updatedMap.get(r.name)
      next.push(u ?? r) // keep existing entry if not in results
    }
    next.sort((a, b) => a.NASrPlayers - b.NASrPlayers)

    setAllData(next)
    setTimestamp('')

    // Persist updates to Supabase — never delete
    void saveTwpPlayers(updated.map(entryToRow))
    void recordTwpHistory(updated.map(r => ({ name: r.name, unknown_raids: r.unknownRaids ?? 0 })))

    const dropped = targets.length - updated.length - erroredNames.size
    const color = erroredNames.size > 0 ? '#d97706' : '#059669'
    setStatus(
      `Done: ${updated.length} updated, ${dropped} dropped, ${erroredNames.size} errors`,
      100,
      color,
    )
    finishRunning()
  }

  function toggleGuild(guild: string) {
    const next = new Set(expandedGuilds)
    if (next.has(guild)) next.delete(guild)
    else next.add(guild)
    setExpandedGuilds(next)
  }

  function toggleSelected(name: string) {
    const next = new Set(selected)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    setSelected(next)
  }

  function applyRange(fromIdx: number, toIdx: number, mode: 'add' | 'remove') {
    const [lo, hi] = fromIdx <= toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx]
    setSelected(prev => {
      const next = new Set(prev)
      for (let i = lo; i <= hi && i < filtered.length; i++) {
        if (mode === 'add') next.add(filtered[i].name)
        else next.delete(filtered[i].name)
      }
      return next
    })
  }

  function handleRowMouseDown(e: React.MouseEvent, index: number) {
    if (!e.shiftKey) return
    e.preventDefault() // avoid text selection while dragging
    const startName = filtered[index].name
    const mode: 'add' | 'remove' = selected.has(startName) ? 'remove' : 'add'
    draggingRef.current = mode
    if (anchorIndex != null) applyRange(anchorIndex, index, mode)
    else {
      setSelected(prev => {
        const next = new Set(prev)
        if (mode === 'add') next.add(startName)
        else next.delete(startName)
        return next
      })
      setAnchorIndex(index)
    }
  }

  function handleRowMouseEnter(index: number) {
    if (!draggingRef.current || anchorIndex == null) return
    applyRange(anchorIndex, index, draggingRef.current)
  }

  useEffect(() => {
    const onUp = () => { draggingRef.current = false }
    window.addEventListener('mouseup', onUp)
    return () => window.removeEventListener('mouseup', onUp)
  }, [])

  const currentRaidsMap = useMemo(() => {
    const m = new Map<string, number>()
    for (const r of allData) m.set(r.name, r.unknownRaids ?? 0)
    return m
  }, [allData])

  // ─── Render ───
  return (
    <div className="max-w-3xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-6 flex items-center gap-3">
        <span
          className="inline-flex items-center px-3 py-1 rounded-full text-xs font-bold tracking-wide"
          style={{
            background: 'rgba(199, 125, 255,0.15)',
            border: '1px solid rgba(199, 125, 255,0.35)',
            color: '#c084fc',
            textShadow: '0 0 20px rgba(199, 125, 255,0.4)',
          }}
        >
          TWP
        </span>
        <h1 className="text-2xl font-bold text-text-primary">Seasonal Rating</h1>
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
              <div className="flex items-center gap-2">
                <span className="text-xs text-text-muted">Refresh top</span>
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={refreshCount}
                  onChange={(e) => setRefreshCount(e.target.value.replace(/[^0-9]/g, ''))}
                  onKeyDown={(e) => { if (e.key === 'Enter') void refreshTopN() }}
                  className="w-16 px-2 py-1.5 text-sm rounded-md bg-surface border border-border text-text-primary tabular-nums focus:outline-none focus:border-glow-purple/60"
                />
                <PillButton
                  variant="secondary"
                  size="sm"
                  onClick={refreshTopN}
                  disabled={isRunning || allData.length === 0}
                >
                  Refresh
                </PillButton>
              </div>
            </div>
          </GlassCard>

          {/* Filter + gains window + count */}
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
            <div className="flex items-center gap-1 shrink-0 px-2 py-1 rounded-full bg-surface border border-border">
              <span className="text-[11px] text-text-muted">Gains</span>
              <input
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                value={gainsHoursInput}
                onChange={(e) => setGainsHoursInput(e.target.value.replace(/[^0-9]/g, ''))}
                onKeyDown={(e) => { if (e.key === 'Enter') applyGainsHours() }}
                onBlur={applyGainsHours}
                className="w-10 px-1 py-0.5 text-xs text-center rounded bg-transparent text-text-primary tabular-nums focus:outline-none"
                title="Window in hours for the Gains column"
              />
              <span className="text-[11px] text-text-muted pr-1">h</span>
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
              style={{ border: `1px solid ${statusBorderColor}` }}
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
                    <th className="py-2 px-3">
                      <button
                        type="button"
                        onClick={() => setSortBy('rank')}
                        className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer transition-colors ${sortBy === 'rank' ? 'text-glow-purple' : 'hover:text-text-primary'}`}
                        title="Sort by SR rank"
                      >
                        Rank {sortBy === 'rank' && <span aria-hidden>↑</span>}
                      </button>
                    </th>
                    <th className="py-2 px-3">Player</th>
                    <th className="py-2 px-3">Guild</th>
                    <th className="py-2 px-3 text-right">TWP Raids</th>
                    <th className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => setSortBy('gains')}
                        className={`inline-flex items-center gap-1 uppercase tracking-wider cursor-pointer transition-colors ${sortBy === 'gains' ? 'text-glow-purple' : 'hover:text-text-primary'}`}
                        title={`Raids gained in the last ${gainsHours}h. Click to sort.`}
                      >
                        Gains {loadingGains ? '…' : `${gainsHours}h`} {sortBy === 'gains' && <span aria-hidden>↓</span>}
                      </button>
                    </th>
                    <th className="py-2 px-3 w-10" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((r, i) => {
                    const rankColor =
                      r.NASrPlayers === 1 ? 'text-yellow-300'
                      : r.NASrPlayers === 2 ? 'text-gray-300'
                      : r.NASrPlayers === 3 ? 'text-amber-600'
                      : 'text-amber-500'
                    const isSelected = selected.has(r.name)
                    const snap = presenceMap.get(r.name)
                    const tooltip = snap
                      ? `${snap.minutesOnline} min online in last 24h` +
                        (snap.currentlyOnline && snap.server ? ` • ${snap.server}` : '')
                      : 'No presence data yet'
                    return (
                      <tr
                        key={r.name}
                        onMouseDown={(e) => handleRowMouseDown(e, i)}
                        onMouseEnter={() => handleRowMouseEnter(i)}
                        className="border-b border-white/[0.04] hover:bg-white/[0.03] transition-colors select-none"
                      >
                        <td className="py-1.5 px-3 text-xs text-text-dim tabular-nums">{i + 1}</td>
                        <td className={`py-1.5 px-3 text-sm font-semibold tabular-nums ${rankColor}`}>
                          #{r.NASrPlayers}
                        </td>
                        <td className="py-1.5 px-3 text-sm text-text-primary font-medium">
                          <span
                            className={`inline-block w-2 h-2 rounded-full mr-1.5 align-middle ${
                              snap?.currentlyOnline
                                ? 'bg-emerald-400 shadow-[0_0_6px_#34d399]'
                                : 'border border-white/20'
                            }`}
                            title={tooltip}
                          />
                          {r.name}
                        </td>
                        <td className="py-1.5 px-3 text-sm text-glow-purple font-medium">{r.guild}</td>
                        <td className="py-1.5 px-3 text-sm text-text-secondary text-right tabular-nums">
                          {r.unknownRaids ?? '—'}
                        </td>
                        <td className="py-1.5 px-3 text-sm text-right tabular-nums">
                          {(() => {
                            const base = baselineMap.get(r.name)
                            if (base == null) return <span className="text-text-dim">—</span>
                            const g = gainsByName.get(r.name) ?? 0
                            if (g <= 0) return <span className="text-text-dim">0</span>
                            return <span className="text-green-400 font-semibold">+{g}</span>
                          })()}
                        </td>
                        <td className="py-1.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              if (e.shiftKey && anchorIndex != null) {
                                const mode: 'add' | 'remove' = isSelected ? 'remove' : 'add'
                                applyRange(anchorIndex, i, mode)
                              } else {
                                toggleSelected(r.name)
                                setAnchorIndex(i)
                              }
                            }}
                            title={isSelected ? 'Remove from chart (shift+click for range)' : 'Add to chart (shift+click for range)'}
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-md border transition-colors cursor-pointer ${
                              isSelected
                                ? 'bg-glow-purple/20 border-glow-purple/50 text-glow-purple'
                                : 'border-white/10 text-text-muted hover:border-glow-purple/40 hover:text-glow-purple'
                            }`}
                          >
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M3 3v18h18" />
                              <path d="m7 14 4-4 4 4 5-6" />
                            </svg>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                  {filtered.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-sm text-text-muted">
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

      {/* Floating compare bar */}
      {selected.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40">
          <GlassCard
            padding="sm"
            className="flex items-center gap-2 shadow-lg"
            style={{ background: 'var(--tooltip-bg)' }}
          >
            <span className="text-xs text-text-secondary px-2">
              {selected.size} selected
            </span>
            <PillButton variant="primary" size="sm" onClick={() => setChartOpen(true)}>
              Graph
            </PillButton>
            <PillButton variant="ghost" size="sm" onClick={() => setSelected(new Set())}>
              Clear
            </PillButton>
          </GlassCard>
        </div>
      )}

      {chartOpen && selected.size > 0 && (
        <TwpHistoryChart
          usernames={[...selected]}
          currentRaids={currentRaidsMap}
          onClose={() => setChartOpen(false)}
        />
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
