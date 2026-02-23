import { useState, useEffect, useMemo } from 'react'
import { motion } from 'framer-motion'
import { GlassCard } from '../../ui/GlassCard'
import { Tooltip } from '../../ui/Tooltip'
import { fetchPlayerAspects } from '../../../api/wynnExtrasApi'
import { getTierInfo } from '../../../calc/aspectScoring'
import { useDataStore } from '../../../store/dataStore'
import type { WynnPlayer } from '../../../api/wynnApi'
import type { PlayerAspect } from '../../../api/wynnExtrasApi'

const RARITY_COLORS: Record<string, string> = {
  mythic: '#AA00AA',
  fabled: '#FF5555',
  legendary: '#55FFFF',
}

interface Props {
  player: WynnPlayer
}

function AspectTooltipContent({ name, storeAspects }: {
  name: string
  storeAspects: Map<string, { rarity: string; tiers: { threshold: number; description: string }[] }>
}) {
  const info = storeAspects.get(name)
  if (!info || info.tiers.length === 0) return null
  const color = RARITY_COLORS[info.rarity] ?? '#AAAAAA'
  const rarityLabel = info.rarity.charAt(0).toUpperCase() + info.rarity.slice(1)
  return (
    <div className="max-w-xs space-y-2">
      <div className="flex items-center gap-2 pb-1.5 border-b border-white/10">
        <span className="font-bold text-white text-sm">{name}</span>
        <span className="text-xs font-bold" style={{ color }}>{rarityLabel}</span>
      </div>
      {info.tiers.map((tier, i) => (
        <div key={i}>
          <div className="text-[10px] font-bold mb-0.5" style={{ color: '#AAAAAA' }}>
            Tier {i + 1} <span style={{ color: '#555555' }}>(lv{tier.threshold}+)</span>
          </div>
          <div className="text-xs text-white leading-snug">{tier.description}</div>
        </div>
      ))}
    </div>
  )
}

export function AspectsTab({ player }: Props) {
  const [aspects, setAspects] = useState<PlayerAspect[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loadedUuid, setLoadedUuid] = useState<string | null>(null)

  const allAspects = useDataStore(s => s.aspects)
  const storeAspects = useMemo(() => {
    const map = new Map<string, { rarity: string; tiers: { threshold: number; description: string }[] }>()
    for (const a of allAspects) {
      map.set(a.name, { rarity: a.rarity, tiers: a.tiers })
    }
    return map
  }, [allAspects])

  useEffect(() => {
    if (loadedUuid === player.uuid) return
    setLoadedUuid(player.uuid)
    setAspects([])
    setError(null)
    setLoading(true)
    fetchPlayerAspects(player.uuid)
      .then(data => setAspects(data.aspects ?? []))
      .catch(e => setError(e instanceof Error ? e.message : 'Unknown error'))
      .finally(() => setLoading(false))
  }, [player.uuid])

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
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          <div>
            <p className="text-red-400 text-sm font-medium">{error}</p>
            <p className="text-text-muted text-xs mt-1">
              WynnExtras API may not be reachable — CORS configuration required.
            </p>
          </div>
        </div>
      </GlassCard>
    )
  }

  if (aspects.length === 0) {
    return <p className="text-center py-6 text-sm" style={{ color: '#AAAAAA' }}>No aspect data for this player.</p>
  }

  const isMaxed = (a: PlayerAspect) => {
    const info = storeAspects.get(a.name)
    const rarity = info ? info.rarity.charAt(0).toUpperCase() + info.rarity.slice(1) : ''
    return getTierInfo(rarity, a.amount).maxed
  }

  const maxed = aspects.filter(a => isMaxed(a))
  const inProgress = aspects.filter(a => !isMaxed(a)).sort((a, b) => b.amount - a.amount)

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="flex items-center gap-6">
        <div
          className="flex-1 text-center py-3 rounded-xl"
          style={{ background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.2)' }}
        >
          <div className="text-2xl font-bold text-green-400">{maxed.length}</div>
          <div className="text-xs mt-0.5" style={{ color: '#AAAAAA' }}>Maxed</div>
        </div>
        <div
          className="flex-1 text-center py-3 rounded-xl"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
        >
          <div className="text-2xl font-bold text-white">{aspects.length}</div>
          <div className="text-xs mt-0.5" style={{ color: '#AAAAAA' }}>Total</div>
        </div>
      </div>

      {/* Maxed */}
      {maxed.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-medium mb-2" style={{ color: '#AAAAAA' }}>
            Maxed ✓
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {maxed.map((a, i) => {
              const tooltipContent = <AspectTooltipContent name={a.name} storeAspects={storeAspects} />
              return (
                <motion.div
                  key={a.name}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, delay: i * 0.03 }}
                  className="glass rounded-lg px-3 py-2 flex items-center justify-between"
                  style={{ borderLeft: '2px solid rgba(74,222,128,0.5)' }}
                >
                  <Tooltip content={tooltipContent} position="top">
                    <span className="text-sm truncate cursor-default" style={{ color: '#CCCCCC' }}>{a.name}</span>
                  </Tooltip>
                  <span className="text-xs font-bold ml-2 shrink-0 text-green-400">{a.amount}</span>
                </motion.div>
              )
            })}
          </div>
        </div>
      )}

      {/* In progress */}
      {inProgress.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-medium mb-2" style={{ color: '#AAAAAA' }}>
            In Progress
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {inProgress.map((a, i) => {
              const tooltipContent = <AspectTooltipContent name={a.name} storeAspects={storeAspects} />
              return (
                <motion.div
                  key={a.name}
                  initial={{ opacity: 0, scale: 0.97 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: 0.2, delay: i * 0.025 }}
                  className="glass rounded-lg px-3 py-2 flex items-center justify-between"
                >
                  <Tooltip content={tooltipContent} position="top">
                    <span className="text-sm truncate cursor-default" style={{ color: '#CCCCCC' }}>{a.name}</span>
                  </Tooltip>
                  <span className="text-xs tabular-nums ml-2 shrink-0" style={{ color: '#AAAAAA' }}>{a.amount}</span>
                </motion.div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
