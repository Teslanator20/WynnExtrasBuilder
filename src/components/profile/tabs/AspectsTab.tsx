import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { GlassCard } from '../../ui/GlassCard'
import { fetchPlayerAspects } from '../../../api/wynnExtrasApi'
import type { WynnPlayer } from '../../../api/wynnApi'
import type { PlayerAspect } from '../../../api/wynnExtrasApi'

// Assumed max thresholds (we don't know rarity here, just check all)
const IS_MAXED = (amount: number) => amount >= 15  // lowest max threshold (mythic)

interface Props {
  player: WynnPlayer
  loaded: boolean
  onLoad: () => void
}

export function AspectsTab({ player, loaded, onLoad }: Props) {
  const [aspects, setAspects] = useState<PlayerAspect[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (loaded) return
    onLoad()
    setLoading(true)
    fetchPlayerAspects(player.uuid)
      .then(data => setAspects(data.aspects ?? []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [player.uuid, loaded, onLoad])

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
    return <p className="text-text-muted text-sm text-center py-6">No aspect data for this player.</p>
  }

  const maxed = aspects.filter(a => IS_MAXED(a.amount))
  const inProgress = aspects.filter(a => !IS_MAXED(a.amount)).sort((a, b) => b.amount - a.amount)

  return (
    <div className="space-y-5">
      {/* Summary */}
      <div className="flex items-center gap-6">
        <div
          className="flex-1 text-center py-3 rounded-xl"
          style={{ background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.2)' }}
        >
          <div className="text-2xl font-bold text-green-400">{maxed.length}</div>
          <div className="text-text-muted text-xs mt-0.5">Maxed</div>
        </div>
        <div
          className="flex-1 text-center py-3 rounded-xl"
          style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}
        >
          <div className="text-2xl font-bold text-text-primary">{aspects.length}</div>
          <div className="text-text-muted text-xs mt-0.5">Total</div>
        </div>
      </div>

      {/* Maxed */}
      {maxed.length > 0 && (
        <div>
          <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">Maxed ✓</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {maxed.map((a, i) => (
              <motion.div
                key={a.name}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: i * 0.03 }}
                className="glass rounded-lg px-3 py-2 flex items-center justify-between"
                style={{ borderLeft: '2px solid rgba(74,222,128,0.5)' }}
              >
                <span className="text-text-secondary text-sm truncate">{a.name}</span>
                <span className="text-green-400 text-xs font-bold ml-2 shrink-0">{a.amount}</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* In progress */}
      {inProgress.length > 0 && (
        <div>
          <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">In Progress</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {inProgress.map((a, i) => (
              <motion.div
                key={a.name}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2, delay: i * 0.025 }}
                className="glass rounded-lg px-3 py-2 flex items-center justify-between"
              >
                <span className="text-text-secondary text-sm truncate">{a.name}</span>
                <span className="text-text-muted text-xs tabular-nums ml-2 shrink-0">{a.amount}</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
