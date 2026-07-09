import { useState, useEffect, useMemo, useCallback, memo } from 'react'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts'
import { Modal } from '../ui/Modal'
import { PillButton } from '../ui/PillButton'

// ─── Types ───────────────────────────────────────────────────────────

interface SnapshotData {
  [username: string]: {
    t: number
    r: [number, number, number, number]
    g: string
    gn: string
  }
}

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

interface ChartPoint {
  time: number
  label: string
  Total: number | null
  TCC: number | null
  NOL: number | null
  NOTG: number | null
  TNA: number | null
}

interface PlayerHistoryChartProps {
  username: string
  snapshots: string[]
  snapshotCache: React.MutableRefObject<Map<string, SnapshotData>>
  currentData: AllEntry | undefined
  onClose: () => void
}

// ─── Constants ───────────────────────────────────────────────────────

const RAID_LINES = [
  { key: 'Total', color: '#C77DFF' },
  { key: 'TCC', color: '#FF5555' },
  { key: 'NOL', color: '#FFAA00' },
  { key: 'NOTG', color: '#55FF55' },
  { key: 'TNA', color: '#55AAFF' },
] as const

type RaidKey = (typeof RAID_LINES)[number]['key']

const TIME_RANGES = [
  { label: 'All', hours: 0 },
  { label: '2h', hours: 2 },
  { label: '6h', hours: 6 },
  { label: '1d', hours: 24 },
  { label: '7d', hours: 168 },
  { label: '30d', hours: 720 },
]

/** Parse a snapshot filename like "2026-03-14_06" to a Date (UTC). */
function parseSnapshotDate(name: string): Date {
  if (name.length === 13 && name[10] === '_') {
    const [datePart, hourPart] = name.split('_')
    return new Date(`${datePart}T${hourPart.padStart(2, '0')}:00:00Z`)
  }
  return new Date(`${name}T00:00:00Z`)
}

// ─── Component ───────────────────────────────────────────────────────

export function PlayerHistoryChart({
  username,
  snapshots,
  snapshotCache,
  currentData,
  onClose,
}: PlayerHistoryChartProps) {
  const [rangeHours, setRangeHours] = useState(0) // 0 = all
  const [chartMode, setChartMode] = useState<'totals' | 'since' | 'gains'>('totals')
  const [hiddenLines, setHiddenLines] = useState<Set<RaidKey>>(new Set())
  const [loadedData, setLoadedData] = useState<Map<string, SnapshotData>>(new Map())
  const [loadProgress, setLoadProgress] = useState({ done: 0, total: 0 })
  const [loading, setLoading] = useState(true)

  // Filter snapshots by time range (relative to latest snapshot, not wall clock)
  const latestSnapshotTime = useMemo(() => (
    snapshots.reduce((max, s) => Math.max(max, parseSnapshotDate(s).getTime()), 0)
  ), [snapshots])

  const filteredSnapshots = useMemo(() => {
    if (rangeHours === 0) return snapshots
    const cutoff = latestSnapshotTime - rangeHours * 3_600_000
    return snapshots.filter((s) => parseSnapshotDate(s).getTime() >= cutoff)
  }, [snapshots, rangeHours, latestSnapshotTime])

  // Fetch all needed snapshots
  const fetchSnapshots = useCallback(async () => {
    const toFetch = filteredSnapshots.filter((s) => !snapshotCache.current.has(s))
    const alreadyCached = new Map<string, SnapshotData>()
    for (const s of filteredSnapshots) {
      const cached = snapshotCache.current.get(s)
      if (cached) alreadyCached.set(s, cached)
    }

    if (toFetch.length === 0) {
      setLoadedData(new Map([...alreadyCached, ...Array.from(snapshotCache.current.entries()).filter(([k]) => filteredSnapshots.includes(k))]))
      setLoading(false)
      return
    }

    setLoading(true)
    setLoadProgress({ done: 0, total: toFetch.length })

    const BATCH_SIZE = 6
    const results = new Map(alreadyCached)

    for (let i = 0; i < toFetch.length; i += BATCH_SIZE) {
      const batch = toFetch.slice(i, i + BATCH_SIZE)
      const fetched = await Promise.all(
        batch.map(async (name) => {
          try {
            const res = await fetch(`/data/leaderboard_history/${name}.json`)
            if (!res.ok) return { name, data: null }
            const data: SnapshotData = await res.json()
            snapshotCache.current.set(name, data)
            return { name, data }
          } catch {
            return { name, data: null }
          }
        }),
      )
      for (const { name, data } of fetched) {
        if (data) results.set(name, data)
      }
      setLoadProgress({ done: Math.min(i + BATCH_SIZE, toFetch.length), total: toFetch.length })
    }

    setLoadedData(results)
    setLoading(false)
  }, [filteredSnapshots, snapshotCache])

  useEffect(() => {
    fetchSnapshots()
  }, [fetchSnapshots])

  // Build chart data
  const chartData = useMemo(() => {
    const points: ChartPoint[] = []
    const sortedNames = filteredSnapshots
      .filter((s) => loadedData.has(s))
      .sort((a, b) => parseSnapshotDate(a).getTime() - parseSnapshotDate(b).getTime())

    for (const name of sortedNames) {
      const snap = loadedData.get(name)
      if (!snap) continue
      const playerData = snap[username]
      if (!playerData) continue
      const time = parseSnapshotDate(name).getTime()
      points.push({
        time,
        label: formatTimestamp(time),
        Total: playerData.t,
        TCC: playerData.r[0],
        NOL: playerData.r[1],
        NOTG: playerData.r[2],
        TNA: playerData.r[3],
      })
    }

    // Add current data as the latest point
    if (currentData) {
      const nowTime = Math.max(latestSnapshotTime + 1, points.at(-1)?.time ?? 0)
      points.push({
        time: nowTime,
        label: 'Now',
        Total: currentData.total,
        TCC: currentData.TCC,
        NOL: currentData.NOL,
        NOTG: currentData.NOTG,
        TNA: currentData.TNA,
      })
    }

    return points
  }, [filteredSnapshots, loadedData, username, currentData, latestSnapshotTime])

  // Compute "since" data — rebase to start from 0 (cumulative gains since first point)
  const sinceData = useMemo(() => {
    if (chartData.length < 2) return chartData
    const base = chartData[0]
    return chartData.map((point) => ({
      ...point,
      Total: point.Total !== null && base.Total !== null ? point.Total - base.Total : null,
      TCC: point.TCC !== null && base.TCC !== null ? point.TCC - base.TCC : null,
      NOL: point.NOL !== null && base.NOL !== null ? point.NOL - base.NOL : null,
      NOTG: point.NOTG !== null && base.NOTG !== null ? point.NOTG - base.NOTG : null,
      TNA: point.TNA !== null && base.TNA !== null ? point.TNA - base.TNA : null,
    }))
  }, [chartData])

  // Compute gains (deltas between consecutive points)
  const gainsData = useMemo(() => {
    if (chartData.length < 2) return []
    return chartData.slice(1).map((point, i) => {
      const prev = chartData[i]
      return {
        time: point.time,
        label: point.label,
        Total: point.Total !== null && prev.Total !== null ? point.Total - prev.Total : null,
        TCC: point.TCC !== null && prev.TCC !== null ? point.TCC - prev.TCC : null,
        NOL: point.NOL !== null && prev.NOL !== null ? point.NOL - prev.NOL : null,
        NOTG: point.NOTG !== null && prev.NOTG !== null ? point.NOTG - prev.NOTG : null,
        TNA: point.TNA !== null && prev.TNA !== null ? point.TNA - prev.TNA : null,
      }
    })
  }, [chartData])

  const displayData = chartMode === 'gains' ? gainsData : chartMode === 'since' ? sinceData : chartData

  function toggleLine(key: RaidKey) {
    setHiddenLines((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const hasData = displayData.length >= 2

  return (
    <Modal isOpen onClose={onClose} title={`${username} — Raid History`} size="xl">
      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {/* Time range */}
        <div className="flex items-center gap-1">
          {TIME_RANGES.map((tr) => (
            <button
              key={tr.hours}
              type="button"
              onClick={() => setRangeHours(tr.hours)}
              className={`px-2.5 py-1 text-xs rounded-md transition-colors cursor-pointer ${
                rangeHours === tr.hours
                  ? 'bg-glow-purple/20 text-glow-purple border border-glow-purple/40'
                  : 'text-text-muted hover:text-text-secondary border border-white/8 hover:border-white/15'
              }`}
            >
              {tr.label}
            </button>
          ))}
        </div>

        {/* Mode toggle */}
        <div className="flex items-center gap-1 ml-auto">
          <PillButton
            variant={chartMode === 'totals' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setChartMode('totals')}
          >
            Totals
          </PillButton>
          <PillButton
            variant={chartMode === 'since' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setChartMode('since')}
          >
            Since
          </PillButton>
          <PillButton
            variant={chartMode === 'gains' ? 'primary' : 'ghost'}
            size="sm"
            onClick={() => setChartMode('gains')}
          >
            Gains
          </PillButton>
        </div>
      </div>

      {/* Raid line toggles */}
      <div className="flex flex-wrap items-center gap-2 mb-4">
        {RAID_LINES.map(({ key, color }) => (
          <button
            key={key}
            type="button"
            onClick={() => toggleLine(key)}
            className={`flex items-center gap-1.5 px-2 py-1 text-xs rounded-md border transition-colors cursor-pointer ${
              hiddenLines.has(key)
                ? 'border-white/8 text-text-muted opacity-40'
                : 'border-white/15 text-text-primary'
            }`}
          >
            <span
              className="w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: hiddenLines.has(key) ? '#555' : color }}
            />
            {key}
          </button>
        ))}
      </div>

      {/* Loading */}
      {loading && (
        <div className="mb-4">
          <div className="flex items-center gap-2 text-sm text-text-muted mb-1">
            <div className="w-4 h-4 rounded-full border-2 border-glow-purple border-t-transparent animate-spin" />
            Loading snapshots... {loadProgress.done}/{loadProgress.total}
          </div>
          <div className="w-full bg-white/5 rounded-full h-1.5">
            <div
              className="bg-glow-purple h-1.5 rounded-full transition-all"
              style={{ width: loadProgress.total ? `${(loadProgress.done / loadProgress.total) * 100}%` : '0%' }}
            />
          </div>
        </div>
      )}

      {/* Chart */}
      {!loading && !hasData && (
        <p className="text-center py-12 text-sm text-text-muted">
          Not enough data points to display a chart.{' '}
          {chartMode === 'gains' ? 'Need at least 3 snapshots for gains view.' : 'Need at least 2 snapshots.'}
        </p>
      )}

      {!loading && hasData && (
        <div className="h-[350px] sm:h-[400px]">
          <ResponsiveContainer width="100%" height="100%" debounce={100}>
            <LineChart data={displayData} margin={{ top: 5, right: 10, left: 0, bottom: 5 }} throttleDelay={50}>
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
                tickFormatter={formatNumber}
                width={50}
              />
              <Tooltip content={<MemoTooltip hiddenLines={hiddenLines} showDelta={chartMode !== 'totals'} />} />
              <Legend content={emptyLegend} />
              {RAID_LINES.map(({ key, color }) =>
                hiddenLines.has(key) ? null : (
                  <Line
                    key={key}
                    type="monotone"
                    dataKey={key}
                    stroke={color}
                    strokeWidth={key === 'Total' ? 2.5 : 1.5}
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

// ─── Stable references (avoid re-creating on every render) ──────────

const ACTIVE_DOT = { r: 4, strokeWidth: 0 } as const
const emptyLegend = () => null

// ─── Custom Tooltip ──────────────────────────────────────────────────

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
}: {
  active?: boolean
  payload?: TooltipPayloadEntry[]
  label?: number
  hiddenLines: Set<RaidKey>
  showDelta: boolean
}) {
  if (!active || !payload?.length || label == null) return null

  return (
    <div
      className="rounded-lg px-3 py-2 text-xs border border-white/10 shadow-lg"
      style={{ background: 'var(--tooltip-bg)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
    >
      <p className="text-text-muted mb-1.5 font-medium">{formatTimestamp(label)}</p>
      {payload
        .filter((p) => !hiddenLines.has(p.dataKey as RaidKey) && p.value !== null)
        .map((p) => (
          <div key={p.dataKey} className="flex items-center gap-2 py-0.5">
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: p.color }} />
            <span className="text-text-secondary">{p.dataKey}:</span>
            <span className="font-bold text-text-primary tabular-nums">
              {showDelta && p.value !== null && p.value > 0 ? '+' : ''}
              {p.value?.toLocaleString() ?? '—'}
            </span>
          </div>
        ))}
    </div>
  )
})

// ─── Formatters ──────────────────────────────────────────────────────

function formatTimestamp(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'UTC',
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
