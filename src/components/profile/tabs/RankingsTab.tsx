import type { WynnPlayer } from '../../../api/wynnApi'

// Flatten { A: { B: 123 } } → { A_B: 123 } and keep flat numbers as-is
function flattenRanking(raw: Record<string, number | Record<string, number>> | null | undefined): Record<string, number> {
  if (!raw) return {}
  const result: Record<string, number> = {}
  for (const [key, value] of Object.entries(raw)) {
    if (typeof value === 'number') {
      result[key] = value
    } else if (value && typeof value === 'object') {
      for (const [sub, v] of Object.entries(value)) {
        if (typeof v === 'number') result[`${key}_${sub}`] = v
      }
    }
  }
  return result
}

function medalFor(rank: number) {
  if (rank === 1) return { emoji: '🥇', color: '#FFD700' }
  if (rank === 2) return { emoji: '🥈', color: '#C0C0C0' }
  if (rank === 3) return { emoji: '🥉', color: '#CD7F32' }
  if (rank <= 100) return { emoji: '🏅', color: '#FFAA00' }
  return null
}

// All known ranking keys (flat or nested-flattened)
const RANKING_GROUPS: { heading: string; keys: { label: string; key: string }[] }[] = [
  {
    heading: 'Combat',
    keys: [
      { label: 'Overall', key: 'COMBAT_GLOBAL' },
      { label: 'Solo', key: 'COMBAT_SOLO' },
      { label: 'Wars', key: 'WARS' },
      { label: 'Content', key: 'CONTENT' },
    ],
  },
  {
    heading: 'Raids',
    keys: [
      { label: 'Overall', key: 'RAID_GLOBAL' },
      { label: 'TCC', key: 'RAID_TCC' },
      { label: 'NOTG', key: 'RAID_NOTG' },
      { label: 'NOL', key: 'RAID_NOL' },
      { label: 'TNA', key: 'RAID_TNA' },
    ],
  },
  {
    heading: 'Professions',
    keys: [
      { label: 'Overall', key: 'PROFESSION_GLOBAL' },
      { label: 'Mining', key: 'PROFESSION_MINING' },
      { label: 'Woodcutting', key: 'PROFESSION_WOODCUTTING' },
      { label: 'Farming', key: 'PROFESSION_FARMING' },
      { label: 'Fishing', key: 'PROFESSION_FISHING' },
      { label: 'Scribing', key: 'PROFESSION_SCRIBING' },
      { label: 'Jeweling', key: 'PROFESSION_JEWELING' },
      { label: 'Alchemism', key: 'PROFESSION_ALCHEMISM' },
      { label: 'Cooking', key: 'PROFESSION_COOKING' },
      { label: 'Weaponsmithing', key: 'PROFESSION_WEAPONSMITHING' },
      { label: 'Tailoring', key: 'PROFESSION_TAILORING' },
      { label: 'Woodworking', key: 'PROFESSION_WOODWORKING' },
      { label: 'Armouring', key: 'PROFESSION_ARMOURING' },
    ],
  },
]

const ALL_KNOWN_KEYS = new Set(RANKING_GROUPS.flatMap(g => g.keys.map(r => r.key)))

interface Props { player: WynnPlayer }

export function RankingsTab({ player }: Props) {
  const flat = flattenRanking(player.ranking as Record<string, number | Record<string, number>> | null | undefined)

  const hasAny = Object.keys(flat).length > 0

  if (!hasAny) {
    return <p className="text-center py-6 text-sm text-text-secondary">No rankings available.</p>
  }

  // Unknown keys not in our predefined groups
  const unknownEntries = Object.entries(flat)
    .filter(([k]) => !ALL_KNOWN_KEYS.has(k))
    .sort((a, b) => a[1] - b[1])

  return (
    <div className="space-y-5">
      {RANKING_GROUPS.map(group => {
        const visible = group.keys
          .filter(r => flat[r.key] != null)
          .sort((a, b) => flat[a.key] - flat[b.key])
        if (visible.length === 0) return null
        return (
          <div key={group.heading}>
            <p className="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">
              {group.heading}
            </p>
            <div className="space-y-1.5">
              {visible.map(r => {
                const rank = flat[r.key]
                const medal = medalFor(rank)
                return (
                  <div
                    key={r.key}
                    className="panel rounded-lg px-4 py-2.5 flex items-center justify-between"
                    style={medal ? { borderLeft: `2px solid ${medal.color}55` } : undefined}
                  >
                    <span className="text-sm text-text-primary">{r.label}</span>
                    <div className="flex items-center gap-2">
                      {medal && <span className="text-base leading-none">{medal.emoji}</span>}
                      <span
                        className={`font-bold text-sm tabular-nums ${medal ? '' : 'text-text-primary'}`}
                        style={medal ? { color: medal.color } : undefined}
                      >
                        #{rank.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })}

      {/* Unknown keys not in our groups */}
      {unknownEntries.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wider font-medium mb-2 text-text-secondary">
            Other
          </p>
          <div className="space-y-1.5">
            {unknownEntries.map(([key, rank]) => {
              const medal = medalFor(rank)
              const label = key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
              return (
                <div
                  key={key}
                  className="panel rounded-lg px-4 py-2.5 flex items-center justify-between"
                  style={medal ? { borderLeft: `2px solid ${medal.color}55` } : undefined}
                >
                  <span className="text-sm text-text-primary">{label}</span>
                  <div className="flex items-center gap-2">
                    {medal && <span className="text-base leading-none">{medal.emoji}</span>}
                    <span
                      className={`font-bold text-sm tabular-nums ${medal ? '' : 'text-text-primary'}`}
                      style={medal ? { color: medal.color } : undefined}
                    >
                      #{rank.toLocaleString()}
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
