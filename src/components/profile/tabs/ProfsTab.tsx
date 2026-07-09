import type { WynnPlayer, WynnCharacter, WynnProfession } from '../../../api/wynnApi'

const MAX_LEVEL = 132

const ALL_PROFS = [
  'fishing', 'woodcutting', 'mining', 'farming',
  'scribing', 'jeweling', 'alchemism', 'cooking',
  'weaponsmithing', 'tailoring', 'woodworking', 'armouring',
] as const

function getProfColor(level: number): string {
  if (level >= MAX_LEVEL) return '#FF55FF'
  if (level >= 110) return '#FFFF55'
  if (level >= 50) return '#FFFFFF'
  if (level > 0) return '#AAAAAA'
  return '#555555'
}

function ProfCell({ name, prof }: { name: string; prof: WynnProfession | undefined }) {
  const level = prof?.level ?? 0
  const color = getProfColor(level)
  const isMaxed = level >= MAX_LEVEL

  return (
    <div className="glass rounded-lg px-2 py-3 flex flex-col items-center gap-0.5">
      <span
        className="text-xl font-bold tabular-nums leading-none"
        style={{ color }}
      >
        {level}
      </span>
      <span className="text-[10px] capitalize text-center leading-tight mt-1 text-text-secondary">
        {name}
      </span>
      {isMaxed && (
        <span className="text-[9px] font-bold mt-0.5" style={{ color: '#FF55FF' }}>
          MAX
        </span>
      )}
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

  const totalProfLevel = ALL_PROFS.reduce((s, name) => s + (profs[name]?.level ?? 0), 0)
  const maxedCount = ALL_PROFS.filter(name => (profs[name]?.level ?? 0) >= MAX_LEVEL).length

  return (
    <div className="space-y-4">
      {/* Summary row */}
      <div className="flex items-center gap-4 text-sm flex-wrap">
        <div>
          <span className="text-text-secondary">Total Prof Level: </span>
          <span className="font-bold tabular-nums" style={{ color: '#FFFF55' }}>{totalProfLevel}</span>
        </div>
        {maxedCount > 0 && (
          <div>
            <span className="text-text-secondary">Maxed: </span>
            <span className="font-bold tabular-nums" style={{ color: '#FF55FF' }}>{maxedCount}/{ALL_PROFS.length}</span>
          </div>
        )}
        <div className="text-xs text-text-dim">
          best character · MAX = {MAX_LEVEL}
        </div>
      </div>

      {/* Prof grid */}
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {ALL_PROFS.map(name => (
          <ProfCell key={name} name={name} prof={profs[name]} />
        ))}
      </div>
    </div>
  )
}
