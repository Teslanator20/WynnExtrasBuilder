import type { WynnPlayer } from '../../../api/wynnApi'

function medalFor(rank: number) {
  if (rank === 1) return { emoji: '🥇', color: '#FFD700' }
  if (rank === 2) return { emoji: '🥈', color: '#C0C0C0' }
  if (rank === 3) return { emoji: '🥉', color: '#CD7F32' }
  if (rank <= 100) return { emoji: '🏅', color: '#FFAA00' }
  return null
}

const RANKING_GROUPS: { heading: string; rows: { label: string; key: string }[] }[] = [
  {
    heading: 'Combat',
    rows: [
      { label: 'Overall', key: 'COMBAT_GLOBAL' },
      { label: 'Solo', key: 'COMBAT_SOLO' },
      { label: 'Wars', key: 'WARS' },
      { label: 'Content', key: 'CONTENT' },
    ],
  },
  {
    heading: 'Raids',
    rows: [
      { label: 'Overall', key: 'RAID_GLOBAL' },
      { label: 'TCC', key: 'RAID_TCC' },
      { label: 'NOTG', key: 'RAID_NOTG' },
      { label: 'NOL', key: 'RAID_NOL' },
      { label: 'TNA', key: 'RAID_TNA' },
    ],
  },
  {
    heading: 'Professions',
    rows: [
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

interface Props { player: WynnPlayer }

export function RankingsTab({ player }: Props) {
  const ranking = player.ranking as Record<string, number>
  const hasAny = RANKING_GROUPS.some(g => g.rows.some(r => ranking[r.key] != null))

  if (!hasAny) {
    return <p className="text-text-muted text-sm text-center py-6">No rankings available.</p>
  }

  return (
    <div className="space-y-5">
      {RANKING_GROUPS.map(group => {
        const visible = group.rows.filter(r => ranking[r.key] != null)
        if (visible.length === 0) return null
        return (
          <div key={group.heading}>
            <p className="text-xs text-text-dim uppercase tracking-wider font-medium mb-2">
              {group.heading}
            </p>
            <div className="space-y-1.5">
              {visible.map(r => {
                const rank = ranking[r.key]
                const medal = medalFor(rank)
                return (
                  <div
                    key={r.key}
                    className="glass rounded-lg px-4 py-2.5 flex items-center justify-between"
                    style={medal ? { borderLeft: `2px solid ${medal.color}55` } : undefined}
                  >
                    <span className="text-text-secondary text-sm">{r.label}</span>
                    <div className="flex items-center gap-2">
                      {medal && <span className="text-base leading-none">{medal.emoji}</span>}
                      <span
                        className="font-bold text-sm tabular-nums"
                        style={{ color: medal ? medal.color : '#FFFFFF' }}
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
    </div>
  )
}
