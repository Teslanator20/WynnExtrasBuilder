import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { GlowInput } from '../ui/GlowInput'
import { PillButton } from '../ui/PillButton'
import { RaidPoolView } from './RaidPoolView'
import { LootrunPoolView } from './LootrunPoolView'
import { useLinkedPlayer } from '../../hooks/useLinkedPlayer'
import { fetchPlayer } from '../../api/wynnApi'
import { fetchPlayerAspects } from '../../api/wynnExtrasApi'
import { getNextWeeklyResetMs, formatCountdown } from '../../calc/aspectScoring'
import type { PlayerAspect } from '../../api/wynnExtrasApi'

type View = 'raids' | 'lootruns'

function useCountdown(getMs: () => number) {
  const [ms, setMs] = useState(getMs)
  useEffect(() => {
    const id = setInterval(() => setMs(getMs()), 1000)
    return () => clearInterval(id)
  }, [getMs])
  return ms
}

export function LootPoolPage() {
  const [view, setView] = useState<View>('raids')
  const { linked, link, unlink } = useLinkedPlayer()
  const [inputName, setInputName] = useState('')
  const [linkLoading, setLinkLoading] = useState(false)
  const [linkError, setLinkError] = useState<string | null>(null)
  const [playerAspects, setPlayerAspects] = useState<PlayerAspect[] | null>(null)
  const countdown = useCountdown(getNextWeeklyResetMs)

  useEffect(() => {
    if (!linked) { setPlayerAspects(null); return }
    let cancelled = false
    fetchPlayer(linked)
      .then(player => {
        if (cancelled) return
        return fetchPlayerAspects(player.uuid)
      })
      .then(data => { if (!cancelled && data) setPlayerAspects(data.aspects ?? []) })
      .catch(() => { if (!cancelled) setPlayerAspects([]) })
    return () => { cancelled = true }
  }, [linked])

  async function handleLink() {
    const name = inputName.trim()
    if (!name) return
    setLinkLoading(true)
    setLinkError(null)
    try {
      const player = await fetchPlayer(name)
      link(player.username)
      setInputName('')
    } catch (e: unknown) {
      setLinkError(e instanceof Error ? e.message : 'Player not found')
    } finally {
      setLinkLoading(false)
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45 }}
        className="mb-8"
      >
        <h1 className="text-3xl font-bold text-text-primary mb-3">Loot Pool</h1>
        <div
          className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5 rounded-xl border border-white/10 w-fit max-w-full"
          style={{ background: 'rgba(199, 125, 255,0.08)' }}
        >
          <span className="w-2 h-2 rounded-full bg-teal-400 animate-pulse shrink-0" />
          <span className="text-text-muted text-sm">Weekly reset in</span>
          <span className="text-text-primary font-bold tabular-nums">{formatCountdown(countdown)}</span>
          <span className="text-text-dim text-xs hidden sm:inline">Friday 19:00 CET</span>
        </div>
      </motion.div>

      {/* Linked player */}
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
      >
        <GlassCard className="mb-6">
          <div className="flex items-center gap-4 flex-wrap">
            {/* Label */}
            <div className="flex items-center gap-2 shrink-0">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-sm"
                style={{ background: 'rgba(199, 125, 255,0.15)', border: '1px solid rgba(199, 125, 255,0.3)' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              </div>
              <span className="text-text-secondary text-sm font-medium">Linked Player</span>
            </div>

            {linked ? (
              <>
                <span
                  className="font-bold text-text-primary flex-1"
                  style={{ textShadow: '0 0 20px rgba(199, 125, 255,0.4)' }}
                >
                  {linked}
                </span>
                <button
                  onClick={unlink}
                  className="text-xs text-text-dim hover:text-red-400 transition-colors cursor-pointer"
                >
                  Unlink
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 flex-1 min-w-0">
                <GlowInput
                  value={inputName}
                  onChange={e => setInputName(e.target.value)}
                  placeholder="Enter username..."
                  className="flex-1 min-w-0"
                />
                <PillButton
                  variant="primary"
                  size="sm"
                  onClick={handleLink}
                  disabled={linkLoading || !inputName.trim()}
                >
                  {linkLoading ? '...' : 'Link'}
                </PillButton>
              </div>
            )}
          </div>

          {linkError && (
            <p className="text-red-400 text-xs mt-3 ml-9">{linkError}</p>
          )}

          {linked && playerAspects === null && (
            <div className="mt-2 ml-9 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-teal-400 animate-pulse" />
              <span className="text-text-dim text-xs">Loading aspect data…</span>
            </div>
          )}
        </GlassCard>
      </motion.div>

      {/* View toggle */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.18 }}
        className="flex gap-2 mb-6"
      >
        {(['raids', 'lootruns'] as View[]).map(v => (
          <PillButton
            key={v}
            variant={view === v ? 'primary' : 'ghost'}
            size="md"
            onClick={() => setView(v)}
          >
            {v === 'raids' ? 'Raids' : 'Lootruns'}
          </PillButton>
        ))}
      </motion.div>

      {/* Content — both always mounted so state/data survives tab switches */}
      <GlassCard>
        <div style={{ display: view === 'raids' ? 'block' : 'none' }}>
          <RaidPoolView playerAspects={playerAspects} />
        </div>
        <div style={{ display: view === 'lootruns' ? 'block' : 'none' }}>
          <LootrunPoolView />
        </div>
      </GlassCard>
    </div>
  )
}
