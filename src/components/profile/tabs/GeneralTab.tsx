import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { WynnPlayer, WynnCharacter } from '../../../api/wynnApi'

const RANK_COLORS: Record<string, string> = {
  administrator: '#FF5555',
  moderator: '#FFAA00',
  champion: '#FFFF55',
  hero: '#FFAA00',
  vipplus: '#55FFFF',
  vip: '#55FF55',
}

const CLASS_IMAGES: Record<string, string> = {
  WARRIOR:  '/media/classes/class_warrior.png',
  ARCHER:   '/media/classes/class_archer.png',
  MAGE:     '/media/classes/class_mage.png',
  ASSASSIN: '/media/classes/class_assassin.png',
  SHAMAN:   '/media/classes/class_shaman.png',
}

const CLASS_COLORS: Record<string, string> = {
  WARRIOR: '#FF5555',
  ARCHER: '#55FF55',
  MAGE: '#5599FF',
  ASSASSIN: '#FFFF55',
  SHAMAN: '#FF55FF',
}

const SP_LABELS: Record<string, string> = {
  strength: 'STR',
  dexterity: 'DEX',
  intelligence: 'INT',
  defence: 'DEF',
  agility: 'AGI',
}

function getRankColor(rank?: string) {
  return RANK_COLORS[rank?.toLowerCase() ?? ''] ?? '#AAAAAA'
}

function formatRank(rank?: string) {
  if (!rank) return ''
  const lower = rank.toLowerCase()
  if (lower === 'vipplus') return 'VIP+'
  if (lower === 'administrator') return 'ADMIN'
  if (lower === 'moderator') return 'MOD'
  return rank.toUpperCase()
}

function ClassImg({ type, size = 44 }: { type: string; size?: number }) {
  const src = CLASS_IMAGES[type.toUpperCase()]
  if (!src) {
    return (
      <span className="text-xs font-bold" style={{ color: CLASS_COLORS[type.toUpperCase()] ?? '#AAAAAA' }}>
        {type.slice(0, 3)}
      </span>
    )
  }
  const imgH = Math.round(size * 1.28)
  return (
    <div style={{ width: size, height: size, display: 'flex', alignItems: 'flex-end', flexShrink: 0, overflow: 'visible' }}>
      <img
        src={src}
        alt={type}
        width={size}
        height={imgH}
        style={{ imageRendering: 'pixelated', objectFit: 'contain', objectPosition: 'bottom', flexShrink: 0 }}
      />
    </div>
  )
}

const GATHERING_PROFS = new Set(['fishing', 'woodcutting', 'mining', 'farming'])

function CharExpanded({ char }: { char: WynnCharacter }) {
  const profs = Object.entries(char.professions ?? {})
    .filter(([name]) => GATHERING_PROFS.has(name))
    .sort((a, b) => b[1].level - a[1].level)

  const sp = char.skillPoints
  const hasSkillPoints = sp && Object.values(sp).some(v => v > 0)

  return (
    <div className="mt-3 pt-3 border-t border-white/8 space-y-3 text-xs">
      {/* Core stats */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1">
        {[
          ['Playtime', `${Math.round(char.playtime)}h`],
          ['Mobs Killed', char.mobsKilled.toLocaleString()],
          ['Wars', char.wars.toLocaleString()],
          ['Chests Found', char.chestsFound.toLocaleString()],
          ['Dungeons', char.dungeons?.total ?? 0],
          ['Raids', char.raids?.total ?? 0],
        ].map(([label, val]) => (
          <div key={label as string} className="flex items-center justify-between gap-2">
            <span className="text-text-secondary">{label}</span>
            <span className="font-bold text-white tabular-nums">{val}</span>
          </div>
        ))}
      </div>

      {/* Skill points */}
      {hasSkillPoints && sp && (
        <div className="flex flex-wrap gap-2">
          {Object.entries(SP_LABELS).map(([key, abbr]) => {
            const val = sp[key as keyof typeof sp] ?? 0
            return (
              <div key={key} className="glass rounded px-2 py-1 text-center min-w-[40px]">
                <div className="font-bold text-text-secondary">{abbr}</div>
                <div className="font-bold text-white tabular-nums">{val}</div>
              </div>
            )
          })}
        </div>
      )}

      {/* Top professions */}
      {profs.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {profs.map(([name, p]) => (
            <div key={name} className="glass rounded px-2 py-1">
              <span className="capitalize text-text-secondary">{name} </span>
              <span
                className="font-bold"
                style={{ color: p.level >= 132 ? '#FF55FF' : p.level >= 110 ? '#FFFF55' : '#FFFFFF' }}
              >
                {p.level}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

interface Props { player: WynnPlayer }

export function GeneralTab({ player }: Props) {
  const [expandedIdx, setExpandedIdx] = useState<number | null>(null)

  const chars = Object.values(player.characters)
    .sort((a, b) => b.level - a.level)
    .slice(0, 15)

  const rankKey = player.supportRank ?? player.rank
  const rankColor = getRankColor(rankKey)
  const rankLabel = rankKey ? formatRank(rankKey) : null

  return (
    <div className="space-y-5">
      {/* Player header */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap mb-1.5">
            <span className="text-xl font-bold text-white">{player.username}</span>
            {rankLabel && (
              <span
                className="text-xs font-bold px-2 py-0.5 rounded"
                style={{ color: rankColor, background: rankColor + '22', border: `1px solid ${rankColor}55` }}
              >
                {rankLabel}
              </span>
            )}
            <div className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full"
                style={{
                  background: player.online ? '#55FF55' : '#555555',
                  boxShadow: player.online ? '0 0 6px #55FF5588' : 'none',
                }}
              />
              <span
                className={`text-sm ${player.online ? '' : 'text-text-secondary'}`}
                style={player.online ? { color: '#55FF55' } : undefined}
              >
                {player.online ? (player.server ?? 'Online') : 'Offline'}
              </span>
            </div>
          </div>

          {player.guild && (
            <div className="text-sm">
              <span style={{ color: '#55FFFF' }}>
                [{player.guild.prefix}] {player.guild.name}
              </span>
              {player.guild.rank && (
                <span className="text-xs ml-1.5 text-text-secondary">
                  ({player.guild.rank})
                </span>
              )}
            </div>
          )}
        </div>

        <div className="text-sm space-y-1 text-right shrink-0">
          <div>
            <span className="text-text-secondary">Total Level: </span>
            <span className="font-bold tabular-nums" style={{ color: '#FFFF55' }}>{player.globalData.totalLevel}</span>
          </div>
          <div>
            <span className="text-text-secondary">Playtime: </span>
            <span className="font-bold text-white tabular-nums">{Math.round(player.playtime)}h</span>
          </div>
          <div>
            <span className="text-text-secondary">Joined: </span>
            <span className="text-white tabular-nums">{new Date(player.firstJoin).toLocaleDateString()}</span>
          </div>
        </div>
      </div>

      {/* Characters */}
      <div>
        <p className="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">
          Characters ({chars.length}) — click to expand
        </p>
        {/* Two independent flex columns so expanding one never affects the other */}
        <div className="flex gap-2 items-start">
          {[chars.filter((_, i) => i % 2 === 0), chars.filter((_, i) => i % 2 === 1)].map((col, colIdx) => (
            <div key={colIdx} className="flex-1 flex flex-col gap-2 min-w-0">
              {col.map((char, colRow) => {
                const i = colIdx === 0 ? colRow * 2 : colRow * 2 + 1
                const color = CLASS_COLORS[char.type] ?? '#AAAAAA'
                const isMaxed = char.level >= 121
                const isExpanded = expandedIdx === i

                const displayName = char.nickname
                  ?? (char.type.charAt(0) + char.type.slice(1).toLowerCase())
                const charTotalLevel = char.level +
                  Object.values(char.professions ?? {}).reduce((s, p) => s + p.level, 0)

                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: i * 0.03 }}
                    className="glass rounded-lg py-2 pr-3 cursor-pointer select-none relative"
                    style={{
                      paddingLeft: '54px',
                      overflow: 'visible',
                      borderLeft: `2px solid ${color}${isExpanded ? '88' : '44'}`,
                      background: isExpanded ? `${color}08` : undefined,
                    }}
                    onClick={() => setExpandedIdx(isExpanded ? null : i)}
                  >
                    {/* Icon — absolutely positioned, overflows card top */}
                    <div className="absolute top-1/2 left-2" style={{ transform: 'translateY(-50%)', zIndex: 1 }}>
                      <ClassImg type={char.type} />
                    </div>

                    {/* Row */}
                    <div className="flex items-center gap-2">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-sm font-bold tabular-nums ${isMaxed ? '' : 'text-text-primary'}`}
                            style={isMaxed ? { color: '#FFFF55' } : undefined}
                          >
                            Lv {char.level}
                          </span>
                          <span className="text-[10px] tabular-nums text-text-dim">
                            — TL {charTotalLevel}
                          </span>
                          {!isMaxed && (
                            <span className="text-xs tabular-nums ml-auto shrink-0 text-text-secondary">
                              {char.xpPercent}%
                            </span>
                          )}
                        </div>
                        <span className="text-xs truncate block text-text-secondary">
                          {displayName}
                        </span>
                      </div>
                      <svg
                        width="10" height="10" viewBox="0 0 10 10" fill="none"
                        className="shrink-0 text-text-secondary"
                        style={{
                          transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                          transition: 'transform 0.2s',
                        }}
                      >
                        <path d="M2 3.5L5 6.5L8 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
                      </svg>
                    </div>

                    {/* Expanded stats */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.2 }}
                          style={{ overflow: 'hidden' }}
                        >
                          <CharExpanded char={char} />
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </motion.div>
                )
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
