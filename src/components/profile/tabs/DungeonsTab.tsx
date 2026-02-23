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

export function DungeonsTab({ player }: Props) {
  const dungeonList = player.globalData.dungeons?.list ?? {}

  const entries = Object.entries(dungeonList)
    .filter(([name]) => VALID_DUNGEONS.has(name))
    .sort((a, b) => b[1] - a[1])

  const normal = entries.filter(([name]) => !name.startsWith('Corrupted'))
  const corrupted = entries.filter(([name]) => name.startsWith('Corrupted'))
  const total = entries.reduce((s, [, v]) => s + v, 0)

  return (
    <div className="space-y-4">
      {/* Total */}
      <div
        className="flex items-center justify-between p-4 rounded-xl"
        style={{ background: 'rgba(85,255,255,0.06)', border: '1px solid rgba(85,255,255,0.2)' }}
      >
        <span className="font-medium" style={{ color: '#AAAAAA' }}>Total Completions</span>
        <span
          className="text-3xl font-bold tabular-nums"
          style={{ color: '#55FFFF', textShadow: '0 0 20px rgba(85,255,255,0.4)' }}
        >
          {total}
        </span>
      </div>

      {entries.length === 0 && (
        <p className="text-center py-4 text-sm" style={{ color: '#AAAAAA' }}>
          No dungeon completions recorded.
        </p>
      )}

      {normal.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-medium mb-2" style={{ color: '#AAAAAA' }}>
            Normal
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {normal.map(([name, count]) => (
              <div
                key={name}
                className="glass rounded-lg px-4 py-2.5 flex items-center justify-between"
                style={{ borderLeft: '2px solid rgba(85,255,255,0.3)' }}
              >
                <span className="text-sm" style={{ color: '#CCCCCC' }}>{name}</span>
                <span className="font-bold tabular-nums text-sm" style={{ color: '#55FFFF' }}>
                  {count}×
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {corrupted.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-medium mb-2" style={{ color: '#AAAAAA' }}>
            Corrupted
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {corrupted.map(([name, count]) => (
              <div
                key={name}
                className="glass rounded-lg px-4 py-2.5 flex items-center justify-between"
                style={{ borderLeft: '2px solid rgba(255,85,85,0.35)' }}
              >
                <span className="text-sm" style={{ color: '#CCCCCC' }}>
                  {name.replace('Corrupted ', '')}
                </span>
                <span className="font-bold tabular-nums text-sm" style={{ color: '#FF5555' }}>
                  {count}×
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
