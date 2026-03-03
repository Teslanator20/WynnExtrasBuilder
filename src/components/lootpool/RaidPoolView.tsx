import { useState, useEffect, useMemo, useCallback } from 'react'
import { GlassCard } from '../ui/GlassCard'
import { Badge } from '../ui/Badge'
import { ProgressBar } from '../ui/ProgressBar'
import { Tooltip } from '../ui/Tooltip'
import { fetchRaidPool } from '../../api/wynnExtrasApi'
import { calculatePoolScore, calculateAspectScore, getTierInfo } from '../../calc/aspectScoring'
import { useDataStore } from '../../store/dataStore'
import { sanitizeGameHtml } from '../../utils/sanitize'
import { getAspectIconPath } from '../../utils/aspectIcons'
import { ClassIcon } from '../ui/ClassIcon'
import type { RaidType, RaidAspect, PlayerAspect } from '../../api/wynnExtrasApi'
import type { ClassType } from '../../data/items'

function sanitizeAspectHtml(html: string): string {
  const styled = html
    .replace(/<\/br>/gi, '<br/>')
    .replace(/class='mc-white'/g, 'style="color:#ffffff"')
    .replace(/class='nDam'/g,    'style="color:#ffffff"')
    .replace(/class='eDam'/g,    'style="color:#00AA00"')
    .replace(/class='tDam'/g,    'style="color:#FFAA00"')
    .replace(/class='fDam'/g,    'style="color:#FF5555"')
    .replace(/class='aDam'/g,    'style="color:#EEEEEE"')
    .replace(/class='wDam'/g,    'style="color:#55AAFF"')
  return sanitizeGameHtml(styled)
}

const RARITY_TOOLTIP_COLORS: Record<string, string> = {
  mythic: '#AA00AA',
  fabled: '#FF5555',
  legendary: '#55FFFF',
}

function AspectTooltipContent({ name, storeAspects }: {
  name: string
  storeAspects: Map<string, { className: string; rarity: string; tiers: { threshold: number; description: string }[] }>
}) {
  const info = storeAspects.get(name) ?? storeAspects.get(name.toLowerCase())
  if (!info || info.tiers.length === 0) return null
  const iconPath = getAspectIconPath({ className: info.className })
  const color = RARITY_TOOLTIP_COLORS[info.rarity] ?? '#AAAAAA'
  const rarityLabel = info.rarity.charAt(0).toUpperCase() + info.rarity.slice(1)
  return (
    <div className="max-w-xs space-y-2">
      <div className="flex items-center gap-2 pb-1.5 border-b border-white/10">
        {iconPath && <img src={iconPath} alt="" className="w-4 h-4 rounded-sm shrink-0 aspect-icon-pixel" loading="lazy" />}
        <span className="font-bold text-white text-sm">{name}</span>
        <span className="text-xs font-bold" style={{ color }}>{rarityLabel}</span>
      </div>
      {info.tiers.map((tier, i) => (
        <div key={i}>
          <div className="text-[10px] font-bold mb-0.5" style={{ color: '#AAAAAA' }}>
            Tier {i + 1}
          </div>
          <div className="text-xs text-white leading-snug" dangerouslySetInnerHTML={{ __html: sanitizeAspectHtml(tier.description) }} />
        </div>
      ))}
    </div>
  )
}

const RAIDS: { id: RaidType; label: string; short: string }[] = [
  { id: 'NOTG', label: 'Nest of the Grootslangs', short: 'NOTG' },
  { id: 'NOL', label: "Orphion's Nexus of Light", short: 'NOL' },
  { id: 'TCC', label: 'The Canyon Colossus', short: 'TCC' },
  { id: 'TNA', label: 'The Nameless Anomaly', short: 'TNA' },
]

const RARITY_ORDER = ['Mythic', 'Fabled', 'Legendary']
const RARITY_COLORS: Record<string, string> = {
  Mythic: '#AA00AA',
  Fabled: '#FF5555',
  Legendary: '#55FFFF',
}

type AspectFilter = 'all' | 'nonMaxed' | 'maxed'

const CLASS_TYPES: ClassType[] = ['warrior', 'archer', 'mage', 'assassin', 'shaman']

interface Props {
  playerAspects: PlayerAspect[] | null
}

export function RaidPoolView({ playerAspects }: Props) {
  const [activeRaid, setActiveRaid] = useState<RaidType>('NOTG')
  const [aspects, setAspects] = useState<RaidAspect[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filter, setFilter] = useState<AspectFilter>('all')
  const [classFilter, setClassFilter] = useState('')

  const allAspects = useDataStore(s => s.aspects)
  const storeAspects = useMemo(() => {
    const map = new Map<string, { className: string; rarity: string; tiers: { threshold: number; description: string }[] }>()
    for (const a of allAspects) {
      const entry = { className: a.class, rarity: a.rarity, tiers: a.tiers }
      map.set(a.name, entry)
      map.set(a.name.toLowerCase(), entry)
    }
    return map
  }, [allAspects])

  const loadRaidPool = useCallback((raid: RaidType) => {
    setLoading(true)
    setError(null)
    fetchRaidPool(raid)
      .then(data => setAspects(data.aspects ?? []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    queueMicrotask(() => loadRaidPool(activeRaid))
  }, [activeRaid, loadRaidPool])

  const playerMap = new Map(playerAspects?.map(a => [a.name, a.amount]) ?? [])

  const sorted = [...aspects].sort(
    (a, b) => RARITY_ORDER.indexOf(a.rarity) - RARITY_ORDER.indexOf(b.rarity)
  )

  const filtered = sorted.filter(aspect => {
    if (classFilter) {
      const cls = storeAspects.get(aspect.name) ?? storeAspects.get(aspect.name.toLowerCase())
      if (!cls || cls.className.toLowerCase() !== classFilter) return false
    }
    if (filter === 'all' || !playerAspects) return true
    const amount = playerMap.get(aspect.name) ?? 0
    const tierInfo = getTierInfo(aspect.rarity, amount)
    return filter === 'maxed' ? tierInfo.maxed : !tierInfo.maxed
  })

  const poolScore = playerAspects ? calculatePoolScore(aspects, playerAspects) : null
  const activeRaidMeta = RAIDS.find(r => r.id === activeRaid)

  return (
    <div>
      {/* Raid selector tabs + class filter */}
      <div className="flex items-center justify-between gap-3 mb-5 flex-wrap">
        <div className="flex gap-1.5 flex-wrap">
          {RAIDS.map(r => (
            <button
              key={r.id}
              onClick={() => setActiveRaid(r.id)}
              className={[
                'px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer',
                activeRaid === r.id
                  ? 'text-white'
                  : 'text-text-muted hover:text-text-secondary',
              ].join(' ')}
              style={activeRaid === r.id ? {
                background: 'rgba(176,38,255,0.2)',
                border: '1px solid rgba(176,38,255,0.5)',
                boxShadow: '0 0 16px rgba(176,38,255,0.15)',
              } : {
                background: 'rgba(255,255,255,0.04)',
                border: '1px solid rgba(255,255,255,0.08)',
              }}
            >
              {r.short}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1">
          {CLASS_TYPES.map(cls => (
            <button
              key={cls}
              type="button"
              onClick={() => setClassFilter(classFilter === cls ? '' : cls)}
              className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer border ${
                classFilter === cls
                  ? 'bg-glow-purple/20 border-glow-purple/50'
                  : 'bg-white/[0.04] border-white/[0.08] hover:bg-white/[0.08] opacity-60 hover:opacity-100'
              }`}
              title={cls.charAt(0).toUpperCase() + cls.slice(1)}
            >
              <ClassIcon classType={cls} size={18} />
            </button>
          ))}
        </div>
      </div>

      {/* Active raid label + pool score row */}
      <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
        <div>
          <p className="text-text-primary font-semibold text-sm">{activeRaidMeta?.label}</p>
        </div>

        {poolScore !== null ? (
          <div
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(176,38,255,0.1)', border: '1px solid rgba(176,38,255,0.25)' }}
          >
            <span className="text-text-muted text-xs">Pool score</span>
            <span className="text-white font-bold">{poolScore}</span>
          </div>
        ) : (
          <span className="text-text-dim text-xs italic">Link a player to see score</span>
        )}
      </div>

      {/* Filter chips — only when player linked */}
      {playerAspects && (
        <div className="flex gap-1.5 mb-4">
          {(['all', 'nonMaxed', 'maxed'] as AspectFilter[]).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={[
                'px-3 py-1 rounded-full text-xs font-medium transition-all cursor-pointer',
                filter === f
                  ? 'text-white bg-white/15 border border-white/20'
                  : 'text-text-muted border border-white/8 hover:border-white/15 hover:text-text-secondary',
              ].join(' ')}
            >
              {f === 'all' ? 'All' : f === 'nonMaxed' ? 'Not Maxed' : 'Maxed'}
            </button>
          ))}
        </div>
      )}

      {/* Skeleton only on first load (no cached data yet) */}
      {loading && aspects.length === 0 && (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="glass rounded-lg p-3.5 animate-pulse flex gap-3">
              <div className="w-2 h-2 rounded-full bg-white/15 mt-1 shrink-0" />
              <div className="flex-1 h-3 bg-white/10 rounded" />
            </div>
          ))}
        </div>
      )}

      {error && (
        <GlassCard>
          <p className="text-red-400 text-sm">{error}</p>
        </GlassCard>
      )}

      {aspects.length > 0 && !error && (
        <div className="space-y-2" style={{ opacity: loading ? 0.5 : 1, transition: 'opacity 150ms' }}>
            {filtered.length === 0 && (
              <p className="text-text-muted text-sm text-center py-6">No aspects match this filter.</p>
            )}
            {filtered.map((aspect) => {
              const amount = playerMap.get(aspect.name) ?? 0
              const info = playerAspects ? getTierInfo(aspect.rarity, amount) : null
              const score = playerAspects ? calculateAspectScore(aspect.rarity, amount) : null
              const color = RARITY_COLORS[aspect.rarity] ?? '#AAAAAA'
              const rarityKey = aspect.rarity.toLowerCase() as 'mythic' | 'fabled' | 'legendary'
              const storeInfo = storeAspects.get(aspect.name) ?? storeAspects.get(aspect.name.toLowerCase())
              const iconPath = getAspectIconPath({ className: storeInfo?.className })

              return (
                <div
                  key={`${activeRaid}-${aspect.name}`}
                  className="glass rounded-xl px-4 py-3"
                  style={{
                    borderLeft: `3px solid ${color}66`,
                  }}
                >
                  <div className="flex items-center gap-3">
                    {/* Name + badge */}
                    <Tooltip content={<AspectTooltipContent name={aspect.name} storeAspects={storeAspects} />} position="top">
                      <div className="flex items-center gap-2 flex-1 min-w-0 cursor-default">
                        {iconPath && <img src={iconPath} alt="" className="w-4 h-4 rounded-sm shrink-0 aspect-icon-pixel" loading="lazy" />}
                        <span className="text-text-primary text-sm font-medium min-w-0 truncate">
                          {aspect.name}
                        </span>
                      </div>
                    </Tooltip>
                    <Badge variant={rarityKey} size="sm">{aspect.rarity}</Badge>

                    {/* Tier progress */}
                    {info && (
                      info.maxed ? (
                        <span className="text-green-400 text-xs font-semibold shrink-0">✓ Max</span>
                      ) : (
                        <span className="text-text-muted text-xs shrink-0 tabular-nums">
                          {amount}
                          {info.tierEnd != null && `/${info.tierEnd}`}
                        </span>
                      )
                    )}

                    {/* Score contribution */}
                    {score !== null && score > 0 && (
                      <span
                        className="text-xs font-bold shrink-0"
                        style={{ color: '#B026FF' }}
                      >
                        +{score}
                      </span>
                    )}
                  </div>

                  {/* Progress bar for non-maxed with player data */}
                  {info && !info.maxed && info.tierEnd != null && (
                    <div className="mt-2">
                      <ProgressBar
                        value={amount - info.tierStart}
                        max={info.tierEnd - info.tierStart}
                        color={color}
                        size="sm"
                      />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
      )}
    </div>
  )
}
