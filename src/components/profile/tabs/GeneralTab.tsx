import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import type { WynnPlayer, WynnCharacter } from '../../../api/wynnApi'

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

function ClassImg({ type, size = 36 }: { type: string; size?: number }) {
  const src = CLASS_IMAGES[type.toUpperCase()]
  if (!src) {
    return (
      <span className="text-xs font-bold" style={{ color: CLASS_COLORS[type.toUpperCase()] ?? '#AAAAAA' }}>
        {type.slice(0, 3)}
      </span>
    )
  }
  return (
    <img
      src={src}
      alt={type}
      width={size}
      height={size}
      style={{ imageRendering: 'pixelated', objectFit: 'contain', flexShrink: 0 }}
    />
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
    <div className="mt-3 pt-3 border-t-2 border-white/15 space-y-3 text-sm">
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
            <span className="text-white tabular-nums">{val}</span>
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
                <div className="text-text-secondary">{abbr}</div>
                <div className="text-white tabular-nums">{val}</div>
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

  // Three independent columns (like the in-game 3-wide card grid) so
  // expanding one card never shifts the neighbouring columns.
  const columns = [0, 1, 2].map(c =>
    chars.map((ch, i) => [ch, i] as const).filter(([, i]) => i % 3 === c),
  )

  return (
    <div className="flex gap-3 items-start">
      {columns.map((col, colIdx) => (
        <div key={colIdx} className="flex-1 flex flex-col gap-3 min-w-0">
          {col.map(([char, i]) => {
            const color = CLASS_COLORS[char.type.toUpperCase()] ?? '#AAAAAA'
            const isMaxed = char.level >= 106
            const isExpanded = expandedIdx === i

            const className = char.type.charAt(0) + char.type.slice(1).toLowerCase()
            const charTotalLevel = char.level +
              Object.values(char.professions ?? {}).reduce((s, p) => s + p.level, 0)

            return (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: i * 0.03 }}
                className="pv-panel px-3 py-2.5 cursor-pointer select-none"
                onClick={() => setExpandedIdx(isExpanded ? null : i)}
              >
                <div className="flex items-center gap-3">
                  {/* Gold hexagon class icon */}
                  <div className="pv-hex">
                    <div className="pv-hex-inner">
                      <ClassImg type={char.type} size={34} />
                    </div>
                  </div>

                  <div className="flex-1 min-w-0 text-[15px] leading-[1.4]">
                    <div
                      className={`truncate ${char.nickname ? 'italic' : ''}`}
                      style={{ color: char.nickname ? color : '#FFFFFF' }}
                    >
                      {char.nickname ? `*${char.nickname}` : className}
                    </div>
                    <div>
                      Level <span style={isMaxed ? { color: '#FFFF55' } : undefined}>{char.level}</span>
                    </div>
                    <div>Total Level {charTotalLevel}</div>
                    <div className="text-[#C6C6C6]">XP: {char.xpPercent}%</div>
                  </div>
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
  )
}
