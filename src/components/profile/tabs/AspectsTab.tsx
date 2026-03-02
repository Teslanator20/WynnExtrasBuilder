import { useState, useEffect, useMemo, useCallback } from 'react'
import { motion } from 'framer-motion'
import { GlassCard } from '../../ui/GlassCard'
import { Tooltip } from '../../ui/Tooltip'
import { fetchPlayerAspects } from '../../../api/wynnExtrasApi'
import { getTierInfo } from '../../../calc/aspectScoring'
import { useDataStore } from '../../../store/dataStore'
import { sanitizeGameHtml } from '../../../utils/sanitize'
import { getAspectIconPath } from '../../../utils/aspectIcons'
import type { WynnPlayer } from '../../../api/wynnApi'
import type { PlayerAspect } from '../../../api/wynnExtrasApi'

// Aspect descriptions contain HTML (</br>, <span class='eDam'>, etc.) from WynnBuilder data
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

const RARITY_COLORS: Record<string, string> = {
  mythic: '#AA00AA',
  fabled: '#FF5555',
  legendary: '#55FFFF',
}

const RARITY_ORDER: Record<string, number> = { mythic: 0, fabled: 1, legendary: 2 }

interface Props {
  player: WynnPlayer
}

type StoreAspectsMap = Map<string, { className: string; rarity: string; tiers: { threshold: number; description: string }[] }>

function AspectTooltipContent({ name, storeAspects }: { name: string; storeAspects: StoreAspectsMap }) {
  const info = storeAspects.get(name) ?? storeAspects.get(name.toLowerCase())
  if (!info || info.tiers.length === 0) return null
  const iconPath = getAspectIconPath({ className: info.className })
  const color = RARITY_COLORS[info.rarity] ?? '#AAAAAA'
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

function AspectCard({
  aspect,
  storeAspects,
  index,
  isMaxed,
}: {
  aspect: PlayerAspect
  storeAspects: StoreAspectsMap
  index: number
  isMaxed: boolean
}) {
  const info = storeAspects.get(aspect.name) ?? storeAspects.get(aspect.name.toLowerCase())
  // Fall back to API-provided rarity if store lookup fails (name format mismatch)
  const rarity = info?.rarity ?? aspect.rarity?.toLowerCase() ?? ''
  const iconPath = getAspectIconPath({ className: info?.className })
  const color = RARITY_COLORS[rarity] ?? '#AAAAAA'
  const rarityLabel = rarity ? rarity.charAt(0).toUpperCase() + rarity.slice(1) : ''
  const totalTiers = info?.tiers.length ?? 0
  const tierData = rarityLabel && totalTiers > 0 ? getTierInfo(rarityLabel, aspect.amount) : null
  const hasTooltip = info && info.tiers.length > 0

  const card = (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 1, boxShadow: '0 0 0px rgba(0,0,0,0)' }}
      animate={{
        opacity: 1,
        y: 0,
        scale: 1,
        boxShadow: isMaxed ? '0 0 18px rgba(74,222,128,0.05)' : '0 0 0px rgba(0,0,0,0)',
      }}
      whileHover={{
        scale: 1.018,
        boxShadow: isMaxed
          ? '0 0 24px rgba(74,222,128,0.13), 0 2px 10px rgba(0,0,0,0.35)'
          : `0 2px 10px rgba(0,0,0,0.35), 0 0 0 1px ${color}28`,
      }}
      transition={{
        opacity: { duration: 0.2, delay: index * 0.022 },
        y: { duration: 0.2, delay: index * 0.022 },
        scale: { duration: 0.13, ease: 'easeOut' },
        boxShadow: { duration: 0.15, ease: 'easeOut' },
      }}
      className="relative rounded-xl px-3.5 py-3 flex flex-col gap-2 cursor-help h-full"
      style={{
        background: isMaxed
          ? 'linear-gradient(135deg, rgba(74,222,128,0.06) 0%, rgba(255,255,255,0.02) 100%)'
          : 'rgba(255,255,255,0.03)',
        border: '1px solid rgba(255,255,255,0.07)',
        borderLeft: `3px solid ${color}`,
      }}
    >
      {/* Name + badges */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {iconPath && <img src={iconPath} alt="" className="w-5 h-5 rounded-sm shrink-0 aspect-icon-pixel" loading="lazy" />}
          <span className="text-sm font-medium leading-snug truncate" style={{ color: '#E0E0E0' }}>
            {aspect.name}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {rarityLabel && (
            <span
              className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
              style={{ color, background: `${color}18`, border: `1px solid ${color}30` }}
            >
              {rarityLabel}
            </span>
          )}
          {isMaxed && (
            <span
              className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded"
              style={{ color: '#4ade80', background: 'rgba(74,222,128,0.15)', border: '1px solid rgba(74,222,128,0.3)' }}
            >
              Maxed
            </span>
          )}
        </div>
      </div>

      {/* Tier pips + progress bar */}
      {tierData && totalTiers > 0 && (
        <div className="flex items-center gap-2">
          {/* Pip dots — one per tier threshold crossed */}
          <div className="flex items-center gap-1 shrink-0">
            {Array.from({ length: totalTiers }, (_, i) => {
              const filled = i < tierData.tier - 1
              const isCurrent = i === tierData.tier - 1 && !tierData.maxed
              return (
                <div
                  key={i}
                  className="w-2 h-2 rounded-full"
                  style={{
                    background: filled ? color : isCurrent ? `${color}44` : 'rgba(255,255,255,0.10)',
                    boxShadow: filled ? `0 0 5px ${color}55` : 'none',
                  }}
                />
              )
            })}
          </div>

          {/* Progress bar within current tier */}
          {!tierData.maxed && tierData.tierEnd != null && (
            <div className="flex-1 h-1 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.07)' }}>
              <div
                className="h-full rounded-full"
                style={{
                  width: `${Math.min(((aspect.amount - tierData.tierStart) / (tierData.tierEnd - tierData.tierStart)) * 100, 100)}%`,
                  background: `linear-gradient(90deg, ${color}88, ${color})`,
                }}
              />
            </div>
          )}

          {/* Amount label */}
          <span
            className="text-[10px] tabular-nums shrink-0"
            style={{ color: isMaxed ? '#4ade80' : '#707070' }}
          >
            {tierData.maxed
              ? aspect.amount
              : `${aspect.amount} / ${tierData.tierEnd}`}
          </span>
        </div>
      )}
    </motion.div>
  )

  return hasTooltip ? (
    <Tooltip
      content={<AspectTooltipContent name={aspect.name} storeAspects={storeAspects} />}
      position="top"
      wrapperClassName="block h-full"
    >
      {card}
    </Tooltip>
  ) : card
}

export function AspectsTab({ player }: Props) {
  const [aspects, setAspects] = useState<PlayerAspect[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadedUuid, setLoadedUuid] = useState<string | null>(null)

  const allAspects = useDataStore(s => s.aspects)
  const storeAspects = useMemo(() => {
    const map: StoreAspectsMap = new Map()
    for (const a of allAspects) {
      const entry = { className: a.class, rarity: a.rarity, tiers: a.tiers }
      map.set(a.name, entry)
      // Also index by lowercase for case-insensitive fallback
      map.set(a.name.toLowerCase(), entry)
    }
    return map
  }, [allAspects])

  const loadAspectsForPlayer = useCallback((uuid: string) => {
    if (loadedUuid === uuid) return

    setLoadedUuid(uuid)
    setAspects([])
    setError(null)
    setLoading(true)
    fetchPlayerAspects(uuid)
      .then(data => setAspects(data.aspects ?? []))
      .catch(e => setError(e instanceof Error ? e.message : 'Unknown error'))
      .finally(() => setLoading(false))
  }, [loadedUuid])

  useEffect(() => {
    queueMicrotask(() => loadAspectsForPlayer(player.uuid))
  }, [player.uuid, loadAspectsForPlayer])

  if (loading) {
    return (
      <div className="space-y-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="glass rounded-lg p-3.5 animate-pulse flex gap-3">
            <div className="flex-1 h-3 bg-white/10 rounded" />
            <div className="w-10 h-3 bg-white/6 rounded" />
          </div>
        ))}
      </div>
    )
  }

  if (error) {
    return (
      <GlassCard className="border border-red-500/20">
        <div className="flex items-start gap-3">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
            <line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>
          </svg>
          <div>
            <p className="text-red-400 text-sm font-medium">{error}</p>
            <p className="text-text-muted text-xs mt-1">WynnExtras API may not be reachable — CORS configuration required.</p>
          </div>
        </div>
      </GlassCard>
    )
  }

  if (aspects.length === 0) {
    return <p className="text-center py-6 text-sm" style={{ color: '#AAAAAA' }}>No aspect data for this player.</p>
  }

  const lookupAspect = (name: string) => storeAspects.get(name) ?? storeAspects.get(name.toLowerCase())

  const checkMaxed = (a: PlayerAspect) => {
    const info = lookupAspect(a.name)
    // Use store rarity if available, fall back to API-provided rarity
    const rarityRaw = info?.rarity ?? a.rarity?.toLowerCase() ?? ''
    const rarity = rarityRaw ? rarityRaw.charAt(0).toUpperCase() + rarityRaw.slice(1) : ''
    return getTierInfo(rarity, a.amount).maxed
  }

  const sortByRarity = (a: PlayerAspect, b: PlayerAspect) => {
    const ra = lookupAspect(a.name)?.rarity ?? a.rarity?.toLowerCase() ?? 'legendary'
    const rb = lookupAspect(b.name)?.rarity ?? b.rarity?.toLowerCase() ?? 'legendary'
    return (RARITY_ORDER[ra] ?? 99) - (RARITY_ORDER[rb] ?? 99)
  }

  const maxed = aspects.filter(checkMaxed).sort(sortByRarity)
  const inProgress = aspects.filter(a => !checkMaxed(a)).sort((a, b) => {
    // Sort by rarity first, then by amount descending
    const rarityDiff = sortByRarity(a, b)
    return rarityDiff !== 0 ? rarityDiff : b.amount - a.amount
  })

  return (
    <div className="space-y-5">
      {/* Summary chips */}
      <div className="flex items-center gap-2 flex-wrap">
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
          style={{ background: 'rgba(74,222,128,0.10)', border: '1px solid rgba(74,222,128,0.25)' }}
        >
          <span className="text-sm font-bold text-green-400">{maxed.length}</span>
          <span className="text-xs" style={{ color: '#808080' }}>Maxed</span>
        </div>
        {inProgress.length > 0 && (
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
            style={{ background: 'rgba(176,38,255,0.08)', border: '1px solid rgba(176,38,255,0.22)' }}
          >
            <span className="text-sm font-bold" style={{ color: '#B026FF' }}>{inProgress.length}</span>
            <span className="text-xs" style={{ color: '#808080' }}>In Progress</span>
          </div>
        )}
        <div
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.09)' }}
        >
          <span className="text-sm font-bold text-white">{aspects.length}</span>
          <span className="text-xs" style={{ color: '#808080' }}>Total</span>
        </div>
      </div>

      {/* Maxed section */}
      {maxed.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-semibold mb-2.5 flex items-center gap-1.5" style={{ color: '#4ade80' }}>
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
              <path d="M1.5 5.5l2 2 5-5" stroke="#4ade80" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
            Maxed
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {maxed.map((a, i) => (
              <AspectCard key={a.name} aspect={a} storeAspects={storeAspects} index={i} isMaxed />
            ))}
          </div>
        </div>
      )}

      {/* In Progress section */}
      {inProgress.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-semibold mb-2.5" style={{ color: '#808080' }}>
            In Progress
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {inProgress.map((a, i) => (
              <AspectCard key={a.name} aspect={a} storeAspects={storeAspects} index={maxed.length + i} isMaxed={false} />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
