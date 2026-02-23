import { motion } from 'framer-motion'
import type { WynnPlayer } from '../../../api/wynnApi'

function StatCard({ label, value, icon, color = '#B026FF' }: {
  label: string
  value: string | number
  icon: string
  color?: string
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass rounded-xl px-4 py-4"
      style={{ borderLeft: `2px solid ${color}44` }}
    >
      <div className="flex items-center gap-2 mb-1">
        <span className="text-base">{icon}</span>
        <span className="text-text-muted text-xs">{label}</span>
      </div>
      <p className="text-text-primary font-bold text-lg tabular-nums">
        {typeof value === 'number' ? value.toLocaleString() : value}
      </p>
    </motion.div>
  )
}

interface Props { player: WynnPlayer }

export function MiscTab({ player }: Props) {
  const g = player.globalData
  const pvp = g.pvp

  // globalData.killedMobs may be missing in some API responses — sum from characters as fallback
  const killedMobs = g.killedMobs ||
    Object.values(player.characters).reduce((s, c) => s + (c.mobsKilled ?? 0), 0)

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
      <StatCard icon="⚔" label="Wars" value={g.wars} color="#FF5555" />
      <StatCard icon="💀" label="Mobs Killed" value={killedMobs} color="#FF5555" />
      <StatCard icon="🎁" label="Chests Found" value={g.chestsFound} color="#FFAA00" />
      <StatCard icon="📜" label="Quests" value={g.completedQuests} color="#55FF55" />
      <StatCard icon="⏱" label="Playtime" value={`${Math.round(player.playtime)}h`} color="#55AAFF" />
      {pvp && (
        <>
          <StatCard icon="🗡" label="PvP Kills" value={pvp.kills} color="#FF55FF" />
          <StatCard icon="💔" label="PvP Deaths" value={pvp.deaths} color="#FF55FF" />
          {pvp.deaths > 0 && (
            <StatCard
              icon="📊"
              label="K/D Ratio"
              value={(pvp.kills / pvp.deaths).toFixed(2)}
              color="#FFFF55"
            />
          )}
        </>
      )}
    </div>
  )
}
