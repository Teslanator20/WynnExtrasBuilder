import { motion } from 'framer-motion'
import type { WynnPlayer } from '../../../api/wynnApi'

const RANK_COLORS: Record<string, string> = {
  administrator: '#FF5555',
  moderator: '#FFAA00',
  champion: '#00AAAA',
  hero: '#AA00AA',
  vipplus: '#55FFFF',
  vip: '#55FF55',
}

function getRankColor(rank?: string) {
  return RANK_COLORS[rank?.toLowerCase() ?? ''] ?? '#AAAAAA'
}

function formatRank(rank?: string) {
  if (!rank) return ''
  if (rank.toLowerCase() === 'vipplus') return 'VIP+'
  return rank.charAt(0).toUpperCase() + rank.slice(1).toLowerCase()
}

const CLASS_COLORS: Record<string, string> = {
  WARRIOR: '#FF5555',
  ARCHER: '#55FF55',
  MAGE: '#55AAFF',
  ASSASSIN: '#FFFF55',
  SHAMAN: '#FF55FF',
}

interface Props { player: WynnPlayer }

export function GeneralTab({ player }: Props) {
  const chars = Object.values(player.characters)
    .sort((a, b) => b.level - a.level)
    .slice(0, 15)

  const rankKey = player.supportRank ?? player.rank
  const rankColor = getRankColor(rankKey)
  const rankLabel = rankKey ? formatRank(rankKey) : null

  return (
    <div className="space-y-6">
      {/* Player header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap mb-2">
            <h2 className="text-2xl font-bold text-text-primary">{player.username}</h2>
            {rankLabel && (
              <span
                className="text-xs font-bold px-2.5 py-1 rounded-full"
                style={{
                  color: rankColor,
                  background: rankColor + '22',
                  border: `1px solid ${rankColor}55`,
                  boxShadow: `0 0 10px ${rankColor}22`,
                }}
              >
                {rankLabel}
              </span>
            )}
          </div>

          <div className="flex items-center gap-4 flex-wrap text-sm">
            {/* Online status */}
            <div className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  background: player.online ? '#4ADE80' : '#555555',
                  boxShadow: player.online ? '0 0 6px #4ADE8088' : 'none',
                }}
              />
              <span className="text-text-muted">
                {player.online ? (player.server ? `Online — ${player.server}` : 'Online') : 'Offline'}
              </span>
            </div>

            {/* Guild */}
            {player.guild && (
              <span className="text-text-muted">
                <span className="text-text-dim">[{player.guild.prefix}]</span>{' '}
                <span className="text-text-secondary">{player.guild.name}</span>
              </span>
            )}
          </div>
        </div>

        {/* Quick stats */}
        <div className="flex flex-col items-end gap-1 text-sm">
          <div className="text-text-muted">
            Playtime:{' '}
            <span className="text-text-primary font-semibold">{Math.round(player.playtime)}h</span>
          </div>
          <div className="text-text-muted">
            Joined:{' '}
            <span className="text-text-secondary">
              {new Date(player.firstJoin).toLocaleDateString()}
            </span>
          </div>
        </div>
      </div>

      {/* Characters grid */}
      <div>
        <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-3">
          Characters ({chars.length})
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {chars.map((char, i) => {
            const color = CLASS_COLORS[char.type] ?? '#AAAAAA'
            const className = char.type.charAt(0) + char.type.slice(1).toLowerCase()
            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: i * 0.04 }}
                className="glass rounded-lg px-3 py-2.5 flex items-center gap-3"
                style={{ borderLeft: `2px solid ${color}55` }}
              >
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded shrink-0"
                  style={{ color, background: color + '18', border: `1px solid ${color}40` }}
                >
                  {className}
                </span>
                <span className="text-text-primary text-sm font-semibold">Lv {char.level}</span>
                {char.nickname && (
                  <span className="text-text-muted text-xs truncate">{char.nickname}</span>
                )}
                <span className="text-text-dim text-xs ml-auto tabular-nums">{char.xpPercent}%</span>
              </motion.div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
