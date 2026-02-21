import { ProgressBar } from '../../ui/ProgressBar'
import type { WynnPlayer, WynnCharacter, WynnProfession } from '../../../api/wynnApi'

const GATHERING = ['fishing', 'woodcutting', 'mining', 'farming'] as const
const CRAFTING = ['scribing', 'jeweling', 'alchemism', 'cooking', 'weaponsmithing', 'tailoring', 'woodworking', 'armouring'] as const
const MAX_LEVEL = 132

const PROF_COLORS: Record<string, string> = {
  fishing: '#55AAFF',
  woodcutting: '#55FF55',
  mining: '#FFAA00',
  farming: '#00AA00',
  scribing: '#FF55FF',
  jeweling: '#FFFF55',
  alchemism: '#AA00AA',
  cooking: '#FF5555',
  weaponsmithing: '#FFAA00',
  tailoring: '#FF55FF',
  woodworking: '#55FF55',
  armouring: '#AAAAAA',
}

function ProfRow({ name, prof }: { name: string; prof: WynnProfession | undefined }) {
  const level = prof?.level ?? 0
  const xp = prof?.xpPercent ?? 0
  const isMaxed = level >= MAX_LEVEL
  const color = PROF_COLORS[name] ?? '#B026FF'

  return (
    <div className="glass rounded-lg px-4 py-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="text-text-secondary text-sm capitalize">{name}</span>
          {isMaxed && (
            <span
              className="text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ color: '#FFFF55', background: '#FFFF5512', border: '1px solid #FFFF5540' }}
            >
              MAX
            </span>
          )}
        </div>
        <span className="text-text-primary font-bold text-sm tabular-nums">{level}</span>
      </div>
      <ProgressBar
        value={isMaxed ? MAX_LEVEL : xp}
        max={isMaxed ? MAX_LEVEL : 100}
        color={isMaxed ? '#FFFF55' : color}
        size="sm"
      />
    </div>
  )
}

function getBestChar(player: WynnPlayer): WynnCharacter | null {
  const chars = Object.values(player.characters)
  if (!chars.length) return null
  return chars.reduce((best, c) => {
    const bTotal = Object.values(best.professions ?? {}).reduce((s, p) => s + p.level, 0)
    const cTotal = Object.values(c.professions ?? {}).reduce((s, p) => s + p.level, 0)
    return cTotal > bTotal ? c : best
  })
}

interface Props { player: WynnPlayer }

export function ProfsTab({ player }: Props) {
  const char = getBestChar(player)
  const profs = char?.professions ?? {}

  return (
    <div className="space-y-5">
      <p className="text-text-dim text-xs">Best character's professions. MAX = level {MAX_LEVEL}+</p>

      <div>
        <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">Gathering</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {GATHERING.map(name => <ProfRow key={name} name={name} prof={profs[name]} />)}
        </div>
      </div>

      <div>
        <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">Crafting</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {CRAFTING.map(name => <ProfRow key={name} name={name} prof={profs[name]} />)}
        </div>
      </div>
    </div>
  )
}
