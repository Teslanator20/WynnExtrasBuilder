import { useMemo } from 'react'
import { useBuildStore } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { mergeEquipmentStats, getTomeSkillBonuses } from '../../calc/stats'
import { GlassCard } from '../ui/GlassCard'

export function BuildSummary() {
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const sets = useDataStore((s) => s.sets) || []
  const allTomes = useDataStore((s) => s.tomes)

  const weapon = equipment.weapon
  const weaponType = weapon?.type

  const baseStats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, weaponType, undefined, sets),
    [equipment, powders, level, weaponType, sets],
  )

  const tomeBonusSP = useMemo(() => getTomeSkillBonuses(tomes, allTomes), [tomes, allTomes])
  const effectiveSP = useMemo(
    () => ({
      strength: skillPoints.strength + baseStats.skillBonuses.strength + guildTomeSP.strength + tomeBonusSP.strength,
      dexterity: skillPoints.dexterity + baseStats.skillBonuses.dexterity + guildTomeSP.dexterity + tomeBonusSP.dexterity,
      intelligence: skillPoints.intelligence + baseStats.skillBonuses.intelligence + guildTomeSP.intelligence + tomeBonusSP.intelligence,
      defense: skillPoints.defense + baseStats.skillBonuses.defense + guildTomeSP.defense + tomeBonusSP.defense,
      agility: skillPoints.agility + baseStats.skillBonuses.agility + guildTomeSP.agility + tomeBonusSP.agility,
    }),
    [skillPoints, baseStats.skillBonuses, guildTomeSP, tomeBonusSP],
  )

  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, effectiveSP, weaponType, undefined, sets),
    [equipment, powders, level, effectiveSP, weaponType, sets],
  )

  const minEhp = useMemo(
    () => Math.min(stats.ehpEarth, stats.ehpThunder, stats.ehpWater, stats.ehpFire, stats.ehpAir),
    [stats.ehpEarth, stats.ehpThunder, stats.ehpWater, stats.ehpFire, stats.ehpAir],
  )

  const hasAnyEquipment = Object.values(equipment).some(Boolean)
  if (!hasAnyEquipment) return null

  const hpr = stats.hpr
  const walkSpeed = stats.identifications?.walkSpeed ?? 0

  return (
    <GlassCard padding="sm">
      <h2 className="text-xs text-text-muted uppercase tracking-wider mb-2">Summary</h2>
      <div className="flex flex-col gap-1.5">
        {/* HP + EHP */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 16 16" fill="#FF5555">
              <path d="M8 14s-5.5-3.5-5.5-7.5C2.5 4 4.5 2.5 6 2.5c1 0 1.7.5 2 1 .3-.5 1-1 2-1 1.5 0 3.5 1.5 3.5 4C13.5 10.5 8 14 8 14z" />
            </svg>
            <span className="text-sm font-bold text-green-400">{stats.health.toLocaleString()}</span>
            <span className="text-[10px] text-text-muted">HP</span>
          </div>
          <div className="flex items-center gap-3">
            <div>
              <span className="text-[10px] text-text-muted mr-1">EHP</span>
              <span className="text-xs font-mono font-semibold text-blue-400">{stats.ehp.toLocaleString()}</span>
            </div>
            <div>
              <span className="text-[10px] text-text-muted mr-1">min</span>
              <span className="text-xs font-mono font-semibold text-blue-400">{minEhp.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Utility row — only non-zero values */}
        {(hpr !== 0 || walkSpeed !== 0) && (
          <div className="flex items-center gap-3 pt-1 border-t border-white/[0.06]">
            {hpr !== 0 && (
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-text-muted">HPR</span>
                <span
                  className="text-[10px] font-mono"
                  style={{ color: hpr > 0 ? '#55FF55' : '#FF5555' }}
                >
                  {hpr > 0 ? '+' : ''}{hpr}/s
                </span>
              </div>
            )}
            {walkSpeed !== 0 && (
              <div className="flex items-center gap-1">
                <span className="text-[10px] text-text-muted">Walk</span>
                <span
                  className="text-[10px] font-mono"
                  style={{ color: walkSpeed > 0 ? '#55FF55' : '#FF5555' }}
                >
                  {walkSpeed > 0 ? '+' : ''}{walkSpeed}%
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </GlassCard>
  )
}
