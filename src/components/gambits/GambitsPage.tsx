import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { fetchGambits } from '../../api/wynnExtrasApi'
import { getNextDailyResetMs, formatCountdown } from '../../calc/aspectScoring'
import type { Gambit } from '../../api/wynnExtrasApi'

function useCountdown(getMs: () => number) {
  const [ms, setMs] = useState(getMs)
  useEffect(() => {
    const id = setInterval(() => setMs(getMs()), 1000)
    return () => clearInterval(id)
  }, [getMs])
  return ms
}

function SkeletonCard() {
  return (
    <div className="glass rounded-xl p-5 animate-pulse">
      <div className="flex items-start gap-4">
        <div className="w-8 h-8 rounded-lg bg-white/8 shrink-0" />
        <div className="flex-1 space-y-2.5">
          <div className="h-4 bg-white/10 rounded-md w-2/5" />
          <div className="h-3 bg-white/6 rounded w-full" />
          <div className="h-3 bg-white/6 rounded w-3/4" />
        </div>
      </div>
    </div>
  )
}

export function GambitsPage() {
  const [gambits, setGambits] = useState<Gambit[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const countdown = useCountdown(getNextDailyResetMs)

  useEffect(() => {
    fetchGambits()
      .then(setGambits)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      {/* Page header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mb-8"
      >
        <h1 className="text-3xl font-bold text-text-primary mb-3">Daily Gambits</h1>

        {/* Countdown card */}
        <div
          className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl border border-white/10"
          style={{ background: 'rgba(176,38,255,0.08)' }}
        >
          <span className="w-2 h-2 rounded-full bg-yellow-400 animate-pulse shrink-0" />
          <span className="text-text-muted text-sm">Resets in</span>
          <span className="text-text-primary font-bold tabular-nums">{formatCountdown(countdown)}</span>
          <span className="text-text-dim text-xs">19:00 CET</span>
        </div>
      </motion.div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
          >
            <GlassCard className="mb-6 border border-red-500/20">
              <div className="flex items-start gap-3">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-red-400 shrink-0 mt-0.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                <div>
                  <p className="text-red-400 text-sm font-medium">{error}</p>
                  <p className="text-text-muted text-xs mt-1">
                    WynnExtras API requires CORS headers — see server configuration.
                  </p>
                </div>
              </div>
            </GlassCard>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Skeleton loading */}
      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 5 }).map((_, i) => <SkeletonCard key={i} />)}
        </div>
      )}

      {/* Empty */}
      {!loading && !error && gambits.length === 0 && (
        <GlassCard>
          <p className="text-text-muted text-sm text-center py-4">No gambits available right now.</p>
        </GlassCard>
      )}

      {/* Gambits list */}
      {!loading && !error && gambits.length > 0 && (
        <div className="space-y-3">
          {gambits.map((gambit, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -12 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.35, delay: i * 0.06 }}
            >
              <GlassCard hoverable padding="md">
                <div className="flex items-start gap-4">
                  {/* Number badge */}
                  <div
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-sm font-bold shrink-0"
                    style={{
                      background: 'rgba(176,38,255,0.15)',
                      color: '#B026FF',
                      border: '1px solid rgba(176,38,255,0.3)',
                    }}
                  >
                    {i + 1}
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-text-primary font-semibold text-sm mb-1.5">{gambit.name}</p>
                    <p className="text-text-muted text-sm leading-relaxed">{gambit.description}</p>
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  )
}
