import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { GlassCard } from '../ui/GlassCard'
import { Badge } from '../ui/Badge'
import { fetchLootrunPool } from '../../api/wynnExtrasApi'
import type { LootrunType, LootrunItem } from '../../api/wynnExtrasApi'

const LOOTRUNS: { id: LootrunType; label: string }[] = [
  { id: 'SE', label: 'Silent Expanse' },
  { id: 'SI', label: 'Sky Islands' },
  { id: 'MH', label: 'Molten Heights' },
  { id: 'CORK', label: 'Corkus' },
  { id: 'COTL', label: 'Catacombs' },
]

const RARITY_ORDER = ['Mythic', 'Fabled', 'Legendary', 'Rare', 'Unique', 'Set', 'Normal']

function normalizeRarity(r: string): string {
  const lower = r.toLowerCase()
  return RARITY_ORDER.find(k => k.toLowerCase() === lower) ?? r
}

const EXCLUDED = new Set(['Emerald Block', 'Liquid Emerald'])

export function LootrunPoolView() {
  const [activeRegion, setActiveRegion] = useState<LootrunType>('SE')
  const [items, setItems] = useState<LootrunItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    setError(null)
    fetchLootrunPool(activeRegion)
      .then(data => setItems(data.items ?? []))
      .catch(e => setError(e.message))
      .finally(() => setLoading(false))
  }, [activeRegion])

  const sorted = [...items]
    .filter(item => !EXCLUDED.has(item.name))
    .sort((a, b) => {
      const ra = normalizeRarity(a.rarity)
      const rb = normalizeRarity(b.rarity)
      return RARITY_ORDER.indexOf(ra) - RARITY_ORDER.indexOf(rb)
    })

  const activeLabel = LOOTRUNS.find(r => r.id === activeRegion)?.label

  return (
    <div>
      {/* Region selector */}
      <div className="flex gap-1.5 mb-5 flex-wrap">
        {LOOTRUNS.map(r => (
          <button
            key={r.id}
            onClick={() => setActiveRegion(r.id)}
            className={[
              'px-4 py-2 rounded-lg text-sm font-semibold transition-all duration-200 cursor-pointer',
              activeRegion === r.id ? 'text-white' : 'text-text-muted hover:text-text-secondary',
            ].join(' ')}
            style={activeRegion === r.id ? {
              background: 'rgba(176,38,255,0.2)',
              border: '1px solid rgba(176,38,255,0.5)',
              boxShadow: '0 0 16px rgba(176,38,255,0.15)',
            } : {
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.08)',
            }}
          >
            {r.id}
          </button>
        ))}
      </div>

      <p className="text-text-primary font-semibold text-sm mb-4">{activeLabel}</p>

      {loading && (
        <div className="space-y-2">
          {Array.from({ length: 6 }).map((_, i) => (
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

      {!loading && !error && (
        <AnimatePresence mode="popLayout">
          <div className="space-y-2">
            {sorted.length === 0 && (
              <p className="text-text-muted text-sm text-center py-6">No items in this pool.</p>
            )}
            {sorted.map((item, i) => {
              const rarity = normalizeRarity(item.rarity)
              const rarityKey = rarity.toLowerCase() as 'mythic' | 'fabled' | 'legendary' | 'rare' | 'unique' | 'set' | 'normal'
              return (
                <motion.div
                  key={`${activeRegion}-${item.name}-${i}`}
                  initial={{ opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2, delay: i * 0.025 }}
                  className="glass rounded-lg px-4 py-3 flex items-center gap-3"
                >
                  <span className="text-text-primary text-sm flex-1">{item.name}</span>
                  {item.shiny && <span className="text-sm" title="Shiny">✨</span>}
                  <Badge variant={rarityKey} size="sm">{rarity}</Badge>
                </motion.div>
              )
            })}
          </div>
        </AnimatePresence>
      )}
    </div>
  )
}
