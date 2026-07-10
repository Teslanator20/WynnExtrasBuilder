import type { WynnPlayer } from '../../../api/wynnApi'

const RAID_META: Record<string, { short: string; color: string }> = {
  'Nest of the Grootslangs': { short: 'NOTG', color: '#00AA00' },
  "Orphion's Nexus of Light": { short: 'NOL', color: '#55FFFF' },
  'The Canyon Colossus': { short: 'TCC', color: '#AAAAAA' },
  'The Nameless Anomaly': { short: 'TNA', color: '#AA00AA' },
}

interface Props { player: WynnPlayer }

export function RaidsTab({ player }: Props) {
  const raidsGlobal = player.globalData.raids
  const list = raidsGlobal?.list ?? {}

  return (
    <div className="space-y-4">
      {/* Total */}
      <div
        className="flex items-center justify-between p-4 rounded-xl"
        style={{ background: 'rgba(199, 125, 255,0.08)', border: '1px solid rgba(199, 125, 255,0.2)' }}
      >
        <span className="font-medium text-text-secondary">Total Raids</span>
        <span
          className="text-3xl font-bold tabular-nums"
          style={{ color: '#C77DFF', textShadow: '0 0 20px rgba(199, 125, 255,0.5)' }}
        >
          {raidsGlobal?.total ?? 0}
        </span>
      </div>

      {/* Raid grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {Object.entries(RAID_META).map(([name, meta]) => {
          const count = list[name] ?? 0
          return (
            <div
              key={name}
              className="panel rounded-xl px-4 py-4"
              style={{ border: `1px solid ${meta.color}${count > 0 ? '55' : '22'}` }}
            >
              <div className="flex items-center justify-between mb-2">
                <span
                  className="text-xs font-bold px-2 py-0.5 rounded"
                  style={{
                    color: meta.color,
                    background: meta.color + '18',
                    border: `1px solid ${meta.color}44`,
                  }}
                >
                  {meta.short}
                </span>
                <span
                  className={`text-2xl font-bold tabular-nums ${count > 0 ? '' : 'text-text-dim'}`}
                  style={count > 0 ? { color: meta.color } : undefined}
                >
                  {count}
                </span>
              </div>
              <p className="text-xs text-text-secondary">{name}</p>
            </div>
          )
        })}
      </div>
    </div>
  )
}
