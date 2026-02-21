import { ProgressBar } from '../../ui/ProgressBar'
import type { WynnPlayer } from '../../../api/wynnApi'

const VALID_DUNGEONS = new Set([
  'Decrepit Sewers', 'Eldritch Outlook', 'Fallen Factory', "Galleon's Graveyard",
  'Ice Barrows', 'Infested Pit', 'Lost Sanctuary', 'Sand-Swept Tomb',
  'Timelost Sanctum', 'Undergrowth Ruins', 'Underworld Crypt',
  'Corrupted Decrepit Sewers', "Corrupted Galleon's Graveyard",
  'Corrupted Ice Barrows', 'Corrupted Infested Pit', 'Corrupted Lost Sanctuary',
  'Corrupted Sand-Swept Tomb', 'Corrupted Undergrowth Ruins', 'Corrupted Underworld Crypt',
])

interface Props { player: WynnPlayer }

function DungeonList({
  entries,
  max,
  color,
}: {
  entries: [string, number][]
  max: number
  color: string
}) {
  return (
    <div className="space-y-2">
      {entries.map(([name, count]) => (
        <div key={name} className="glass rounded-lg px-4 py-3">
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-text-secondary text-sm">{name}</span>
            <span className="text-text-primary font-bold text-sm tabular-nums">{count}×</span>
          </div>
          <ProgressBar value={count} max={max} color={color} size="sm" />
        </div>
      ))}
    </div>
  )
}

export function DungeonsTab({ player }: Props) {
  const dungeonList = player.globalData.dungeons?.list ?? {}

  const entries = Object.entries(dungeonList)
    .filter(([name]) => VALID_DUNGEONS.has(name))
    .sort((a, b) => b[1] - a[1])

  const normal = entries.filter(([name]) => !name.startsWith('Corrupted'))
  const corrupted = entries.filter(([name]) => name.startsWith('Corrupted'))
  const total = entries.reduce((s, [, v]) => s + v, 0)
  const max = Math.max(1, ...entries.map(([, v]) => v))

  return (
    <div className="space-y-5">
      {/* Total */}
      <div
        className="flex items-center justify-between p-4 rounded-xl"
        style={{ background: 'rgba(85,255,255,0.06)', border: '1px solid rgba(85,255,255,0.2)' }}
      >
        <span className="text-text-secondary font-medium">Total Completions</span>
        <span className="text-3xl font-bold" style={{ color: '#55FFFF', textShadow: '0 0 20px rgba(85,255,255,0.4)' }}>
          {total}
        </span>
      </div>

      {entries.length === 0 && (
        <p className="text-text-muted text-sm text-center py-4">No dungeon completions recorded.</p>
      )}

      {normal.length > 0 && (
        <div>
          <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">Normal</p>
          <DungeonList entries={normal} max={max} color="#55FFFF" />
        </div>
      )}

      {corrupted.length > 0 && (
        <div>
          <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">Corrupted</p>
          <DungeonList entries={corrupted} max={max} color="#FF5555" />
        </div>
      )}
    </div>
  )
}
