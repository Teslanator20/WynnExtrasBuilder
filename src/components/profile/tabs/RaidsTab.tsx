import { ProgressBar } from '../../ui/ProgressBar'
import type { WynnPlayer } from '../../../api/wynnApi'

const RAID_META: Record<string, { short: string; color: string }> = {
  'The Canyon Colossus': { short: 'TCC', color: '#FFAA00' },
  'Nest of the Grootslangs': { short: 'NOTG', color: '#AA00AA' },
  "Orphion's Nexus of Light": { short: 'NOL', color: '#55FFFF' },
  'The Nameless Anomaly': { short: 'TNA', color: '#FF5555' },
}

interface Props { player: WynnPlayer }

export function RaidsTab({ player }: Props) {
  const raidsGlobal = player.globalData.raids
  const entries = Object.entries(raidsGlobal?.list ?? {}).sort((a, b) => b[1] - a[1])
  const maxCount = Math.max(1, ...entries.map(([, v]) => v))

  return (
    <div className="space-y-5">
      {/* Total */}
      <div
        className="flex items-center justify-between p-4 rounded-xl"
        style={{ background: 'rgba(176,38,255,0.08)', border: '1px solid rgba(176,38,255,0.2)' }}
      >
        <span className="text-text-secondary font-medium">Total Raids</span>
        <span
          className="text-3xl font-bold"
          style={{ color: '#B026FF', textShadow: '0 0 20px rgba(176,38,255,0.5)' }}
        >
          {raidsGlobal?.total ?? 0}
        </span>
      </div>

      {entries.length === 0 && (
        <p className="text-text-muted text-sm text-center py-4">No raid completions recorded.</p>
      )}

      <div className="space-y-3">
        {entries.map(([name, count]) => {
          const meta = RAID_META[name]
          return (
            <div key={name} className="glass rounded-xl px-4 py-3.5">
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-2">
                  {meta && (
                    <span
                      className="text-[10px] font-bold px-2 py-0.5 rounded"
                      style={{ color: meta.color, background: meta.color + '18', border: `1px solid ${meta.color}40` }}
                    >
                      {meta.short}
                    </span>
                  )}
                  <span className="text-text-secondary text-sm">{name}</span>
                </div>
                <span className="text-text-primary font-bold tabular-nums">{count}×</span>
              </div>
              <ProgressBar
                value={count}
                max={maxCount}
                color={meta?.color ?? '#B026FF'}
                size="sm"
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
