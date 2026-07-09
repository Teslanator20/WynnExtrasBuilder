import { useEffect, useMemo, useState, memo } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts'
import { Modal } from '../ui/Modal'
import { PillButton } from '../ui/PillButton'
import { loadTwpHistory, loadTwpPresenceHistory, TWP_PRESENCE_MAX_GAP_MIN, type TwpHistoryRow, type TwpPresenceRow } from '../../lib/supabase'

interface TwpHistoryChartProps {
  usernames: string[]
  currentRaids: Map<string, number>
  onClose: () => void
}

/** Drop usernames whose max raid count (current + history) is 0 — flat-zero lines clutter the graph. */
function filterNonZero(usernames: string[], rows: TwpHistoryRow[], currentRaids: Map<string, number>): string[] {
  const maxByName = new Map<string, number>()
  for (const name of usernames) maxByName.set(name, currentRaids.get(name) ?? 0)
  for (const r of rows) {
    const prev = maxByName.get(r.name) ?? 0
    if (r.unknown_raids > prev) maxByName.set(r.name, r.unknown_raids)
  }
  return usernames.filter(n => (maxByName.get(n) ?? 0) > 0)
}

const PALETTE = [
  '#C77DFF', '#FF5555', '#FFAA00', '#55FF55', '#55AAFF',
  '#FF55AA', '#AAFFEE', '#FFEE55', '#AA55FF', '#55FFAA',
  '#FF8844', '#88CCFF',
]

const TIME_RANGES = [
  { label: 'All', hours: 0 },
  { label: '1d', hours: 24 },
  { label: '7d', hours: 168 },
  { label: '30d', hours: 720 },
] as const

type ChartMode = 'totals' | 'since' | 'online'

interface ChartPoint {
  time: number
  [username: string]: number | null
}

export function TwpHistoryChart({ usernames: rawUsernames, currentRaids, onClose }: TwpHistoryChartProps) {
  const [rangeHours, setRangeHours] = useState(0)
  const [chartMode, setChartMode] = useState<ChartMode>('since')
  const [rows, setRows] = useState<TwpHistoryRow[]>([])
  const [presenceRows, setPresenceRows] = useState<TwpPresenceRow[]>([])
  const [loading, setLoading] = useState(true)
  const [hiddenLines, setHiddenLines] = useState<Set<string>>(new Set())
  const [customVal, setCustomVal] = useState('')
  const [customUnit, setCustomUnit] = useState<'h' | 'd'>('d')

  useEffect(() => {
    if (chartMode === 'online') return
    let cancelled = false
    setLoading(true)
    loadTwpHistory(rawUsernames).then(r => {
      if (!cancelled) {
        setRows(r)
        setLoading(false)
      }
    })
    return () => { cancelled = true }
  }, [rawUsernames, chartMode])

  useEffect(() => {
    if (chartMode !== 'online') return
    let cancelled = false
    setLoading(true)
    // "All" falls back to 7 days for the online view — presence is 10-min-resolution, 30 days = lots of points.
    const windowHours = rangeHours > 0 ? rangeHours : 24 * 7
    const cutoff = new Date(Date.now() - windowHours * 3_600_000).toISOString()
    loadTwpPresenceHistory(rawUsernames, cutoff).then(r => {
      if (!cancelled) {
        setPresenceRows(r)
        setLoading(false)
      }
    })
    return () => { cancelled = true }
  }, [rawUsernames, chartMode, rangeHours])

  const usernames = useMemo(
    () => chartMode === 'online' ? rawUsernames : filterNonZero(rawUsernames, rows, currentRaids),
    [rawUsernames, rows, currentRaids, chartMode],
  )
  const skippedCount = rawUsernames.length - usernames.length

  const colorByName = useMemo(() => {
    const map = new Map<string, string>()
    usernames.forEach((n, i) => map.set(n, PALETTE[i % PALETTE.length]))
    return map
  }, [usernames])

  // Build raw time series per player, plus append current value as "Now"
  const rawData = useMemo<ChartPoint[]>(() => {
    // Group all unique timestamps
    const byTime = new Map<number, ChartPoint>()
    for (const r of rows) {
      const t = new Date(r.recorded_at).getTime()
      let p = byTime.get(t)
      if (!p) { p = { time: t }; byTime.set(t, p) }
      p[r.name] = r.unknown_raids
    }
    const sorted = [...byTime.values()].sort((a, b) => a.time - b.time)

    // Append current snapshot
    if (currentRaids.size > 0) {
      const lastTime = sorted.length > 0 ? sorted[sorted.length - 1].time : Date.now() - 1
      const nowTime = Math.max(Date.now(), lastTime + 1)
      const nowPoint: ChartPoint = { time: nowTime }
      for (const name of usernames) {
        const v = currentRaids.get(name)
        if (v != null) nowPoint[name] = v
      }
      sorted.push(nowPoint)
    }

    return sorted
  }, [rows, currentRaids, usernames])

  const filtered = useMemo(() => {
    if (rangeHours === 0 || rawData.length === 0) return rawData
    const cutoff = rawData[rawData.length - 1].time - rangeHours * 3_600_000
    return rawData.filter(p => p.time >= cutoff)
  }, [rawData, rangeHours])

  // "Since": rebase each series to 0 at first non-null point
  const sinceData = useMemo<ChartPoint[]>(() => {
    if (filtered.length < 2) return filtered
    const base = new Map<string, number>()
    for (const name of usernames) {
      for (const p of filtered) {
        const v = p[name]
        if (typeof v === 'number') { base.set(name, v); break }
      }
    }
    return filtered.map(p => {
      const out: ChartPoint = { time: p.time }
      for (const name of usernames) {
        const v = p[name]
        const b = base.get(name)
        out[name] = typeof v === 'number' && typeof b === 'number' ? v - b : null
      }
      return out
    })
  }, [filtered, usernames])

  // Online mode: cumulative minutes-online per UTC day, resetting at each UTC midnight.
  // Uses gap-between-samples math so mixed cron cadences (top 20 every 20 min, 21-100
  // every 60 min) don't over- or under-count. Each consecutive online->online pair
  // contributes its actual elapsed gap, capped at TWP_PRESENCE_MAX_GAP_MIN.
  const onlineData = useMemo<ChartPoint[]>(() => {
    if (presenceRows.length === 0) return []
    const byName = new Map<string, TwpPresenceRow[]>()
    for (const r of presenceRows) {
      const arr = byName.get(r.name) ?? []
      arr.push(r)
      byName.set(r.name, arr)
    }

    const allTimes = new Set<number>()
    // name -> time -> running minutes at that sample
    const series = new Map<string, Map<number, number>>()

    for (const [name, rows] of byName) {
      rows.sort((a, b) => Date.parse(a.recorded_at) - Date.parse(b.recorded_at))
      const perTime = new Map<number, number>()
      let running = 0
      let prevDay: number | null = null
      for (let i = 0; i < rows.length; i++) {
        const t = Date.parse(rows[i].recorded_at)
        const utcDay = Math.floor(t / 86_400_000)
        if (prevDay !== null && utcDay !== prevDay) running = 0
        if (i > 0) {
          const prev = rows[i - 1]
          if (prev.online && rows[i].online) {
            const gap = (t - Date.parse(prev.recorded_at)) / 60_000
            if (gap > 0 && gap <= TWP_PRESENCE_MAX_GAP_MIN) running += gap
          }
        }
        perTime.set(t, Math.round(running))
        allTimes.add(t)
        prevDay = utcDay
      }
      series.set(name, perTime)
    }

    const sortedTimes = [...allTimes].sort((a, b) => a - b)
    return sortedTimes.map(t => {
      const point: ChartPoint = { time: t }
      for (const [name, perTime] of series) {
        const v = perTime.get(t)
        if (v != null) point[name] = v
      }
      return point
    })
  }, [presenceRows])

  const displayData = chartMode === 'online' ? onlineData : chartMode === 'since' ? sinceData : filtered

  function toggleLine(name: string) {
    setHiddenLines(prev => {
      const next = new Set(prev)
      if (next.has(name)) next.delete(name)
      else next.add(name)
      return next
    })
  }

  const hasData = displayData.length >= 2
  const customActive = customVal !== '' && Number.isFinite(parseInt(customVal, 10)) && parseInt(customVal, 10) > 0

  return (
    <Modal isOpen onClose={onClose} title={`${chartMode === 'online' ? 'Online Time' : 'Raid History'} — ${usernames.length} ${usernames.length === 1 ? 'player' : 'players'}${chartMode !== 'online' && skippedCount > 0 ? ` (${skippedCount} skipped, 0 raids)` : ''}`} size="xl">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <div className="flex items-center gap-1">
          {TIME_RANGES.map(tr => {
            const active = rangeHours === tr.hours && !customActive
            return (
              <button
                key={tr.hours}
                type="button"
                onClick={() => { setRangeHours(tr.hours); setCustomVal('') }}
                className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                  active
                    ? 'bg-glow-purple/20 text-glow-purple border border-glow-purple/40'
                    : 'text-text-muted hover:text-text-secondary border border-white/8 hover:border-white/15'
                }`}
              >
                {tr.label}
              </button>
            )
          })}

          {/* Custom range: number input + unit select */}
          <div
            className={`flex items-center gap-1 ml-1 pl-2 border-l border-white/10 ${
              customActive ? 'text-glow-purple' : 'text-text-muted'
            }`}
          >
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              value={customVal}
              onChange={(e) => {
                const v = e.target.value.replace(/[^0-9]/g, '')
                setCustomVal(v)
                const n = parseInt(v, 10)
                if (Number.isFinite(n) && n > 0) setRangeHours(n * (customUnit === 'd' ? 24 : 1))
              }}
              placeholder="5"
              className={`w-12 px-1.5 py-0.5 text-xs rounded-md bg-surface border tabular-nums focus:outline-none ${
                customActive ? 'border-glow-purple/40 text-glow-purple' : 'border-white/10 text-text-secondary focus:border-glow-purple/60'
              }`}
            />
            <select
              value={customUnit}
              onChange={(e) => {
                const unit = e.target.value as 'h' | 'd'
                setCustomUnit(unit)
                const n = parseInt(customVal, 10)
                if (Number.isFinite(n) && n > 0) setRangeHours(n * (unit === 'd' ? 24 : 1))
              }}
              className="px-1.5 py-0.5 text-xs rounded-md bg-surface border border-white/10 text-text-secondary focus:outline-none focus:border-glow-purple/60 cursor-pointer"
            >
              <option value="h">hours</option>
              <option value="d">days</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1 ml-auto">
          <PillButton variant={chartMode === 'totals' ? 'primary' : 'ghost'} size="sm" onClick={() => setChartMode('totals')}>
            Totals
          </PillButton>
          <PillButton variant={chartMode === 'since' ? 'primary' : 'ghost'} size="sm" onClick={() => setChartMode('since')}>
            Since
          </PillButton>
          <PillButton variant={chartMode === 'online' ? 'primary' : 'ghost'} size="sm" onClick={() => setChartMode('online')}>
            Online
          </PillButton>
        </div>
      </div>

      {/* Player line toggles */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {usernames.map(name => {
          const hidden = hiddenLines.has(name)
          const color = colorByName.get(name) ?? '#888'
          return (
            <button
              key={name}
              type="button"
              onClick={() => toggleLine(name)}
              className={`flex items-center gap-1.5 px-2 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
                hidden ? 'border-white/8 text-text-muted opacity-40' : 'border-white/15 text-text-primary'
              }`}
            >
              <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: hidden ? '#555' : color }} />
              {name}
            </button>
          )
        })}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-text-muted py-8 justify-center">
          <div className="w-4 h-4 rounded-full border-2 border-glow-purple border-t-transparent animate-spin" />
          Loading history...
        </div>
      )}

      {!loading && !hasData && (
        <p className="text-center py-12 text-sm text-text-muted">
          Not enough data points yet. History is recorded each time you scan or refresh players — come back after a few refreshes.
        </p>
      )}

      {!loading && hasData && (
        <div className="h-[350px] sm:h-[400px]">
          <ResponsiveContainer width="100%" height="100%" debounce={100}>
            <LineChart data={displayData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }} throttleDelay={150}>
              <XAxis
                dataKey="time"
                type="number"
                domain={['dataMin', 'dataMax']}
                tickFormatter={formatTickLabel}
                stroke="#666"
                fontSize={11}
                tickCount={6}
              />
              <YAxis
                stroke="#666"
                fontSize={11}
                tickFormatter={chartMode === 'online' ? formatMinutes : formatNumber}
                width={50}
              />
              <Tooltip
                cursor={CURSOR_STYLE}
                isAnimationActive={false}
                content={<MemoTooltip hiddenLines={hiddenLines} showDelta={chartMode === 'since'} valueSuffix={chartMode === 'online' ? 'm' : ''} colorByName={colorByName} />}
              />
              {usernames.map(name =>
                hiddenLines.has(name) ? null : (
                  <Line
                    key={name}
                    type="monotone"
                    dataKey={name}
                    stroke={colorByName.get(name) ?? '#888'}
                    strokeWidth={2}
                    dot={false}
                    activeDot={ACTIVE_DOT}
                    connectNulls
                    isAnimationActive={false}
                  />
                ),
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </Modal>
  )
}

const ACTIVE_DOT = { r: 4, strokeWidth: 0 } as const
const CURSOR_STYLE = { stroke: '#444', strokeWidth: 1 } as const

interface TooltipPayloadEntry {
  dataKey: string
  value: number | null
  color: string
}

const MemoTooltip = memo(function CustomTooltip({
  active,
  payload,
  label,
  hiddenLines,
  showDelta,
  valueSuffix,
  colorByName,
}: {
  active?: boolean
  payload?: TooltipPayloadEntry[]
  label?: number
  hiddenLines: Set<string>
  showDelta: boolean
  valueSuffix?: string
  colorByName: Map<string, string>
}) {
  if (!active || !payload?.length || label == null) return null
  return (
    <div
      className="rounded-lg px-3 py-2 text-xs border border-white/10 shadow-lg"
      style={{ background: 'var(--tooltip-bg)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <p className="text-text-muted mb-1.5 font-medium">{formatTimestamp(label)}</p>
      {payload
        .filter(p => !hiddenLines.has(p.dataKey) && p.value !== null)
        .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))
        .map(p => (
          <div key={p.dataKey} className="flex items-center gap-2 py-0.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: colorByName.get(p.dataKey) ?? p.color }} />
            <span className="text-text-secondary">{p.dataKey}:</span>
            <span className="font-bold text-text-primary tabular-nums">
              {showDelta && p.value !== null && p.value > 0 ? '+' : ''}
              {p.value?.toLocaleString() ?? '—'}{valueSuffix ?? ''}
            </span>
          </div>
        ))}
    </div>
  )
})

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleDateString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'UTC',
  }) + ' UTC'
}

function formatTickLabel(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}

function formatNumber(n: number): string {
  if (Math.abs(n) >= 1000) return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

function formatMinutes(n: number): string {
  if (n >= 60) {
    const h = Math.floor(n / 60)
    const m = n % 60
    return m === 0 ? `${h}h` : `${h}h${m}m`
  }
  return `${n}m`
}
