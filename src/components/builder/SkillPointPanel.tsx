import { useMemo, useCallback } from 'react'
import { useBuildStore, getTotalSkillReqs } from '../../store/buildStore'
import { getTotalAssignedPoints, getMaxSkillPoints } from '../../calc/stats'
import { optimizeSkillPoints } from '../../calc/skillpoints'
import { PillButton } from '../ui/PillButton'
import type { SkillPoints } from '../../data/items'

interface SkillConfig {
  key: keyof SkillPoints
  label: string
  short: string
  color: string
}

const SKILLS: SkillConfig[] = [
  { key: 'strength', label: 'Strength', short: 'STR', color: '#00AA00' },
  { key: 'dexterity', label: 'Dexterity', short: 'DEX', color: '#FFAA00' },
  { key: 'intelligence', label: 'Intelligence', short: 'INT', color: '#55AAFF' },
  { key: 'defense', label: 'Defense', short: 'DEF', color: '#FF5555' },
  { key: 'agility', label: 'Agility', short: 'AGI', color: '#EEEEEE' },
]

export function SkillPointPanel() {
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const setSkillPoint = useBuildStore((s) => s.setSkillPoint)
  const setSkillPoints = useBuildStore((s) => s.setSkillPoints)
  const resetSkillPoints = useBuildStore((s) => s.resetSkillPoints)
  const equipment = useBuildStore((s) => s.equipment)
  const level = useBuildStore((s) => s.level)

  const totalUsed = getTotalAssignedPoints(skillPoints)
  const maxSP = getMaxSkillPoints(level)

  const skillReqs = useMemo(() => {
    return getTotalSkillReqs(useBuildStore.getState())
  }, [equipment])

  function handleAutoAssign() {
    const result = optimizeSkillPoints(equipment, maxSP)
    if (result) {
      setSkillPoints(result)
    }
  }

  const handleSliderClick = useCallback((skill: keyof SkillPoints, e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const x = e.clientX - rect.left
    const pct = x / rect.width
    const newVal = Math.round(pct * 150)
    setSkillPoint(skill, Math.max(0, Math.min(150, newVal)))
  }, [setSkillPoint])

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs text-text-muted uppercase tracking-wider">Skill Points</h2>
        <span className="text-xs font-mono text-text-secondary">
          {totalUsed}<span className="text-text-dim">/{maxSP}</span>
        </span>
      </div>

      <div className="flex flex-col gap-2">
        {SKILLS.map((skill) => {
          const value = skillPoints[skill.key]
          const req = skillReqs[skill.key]

          return (
            <div key={skill.key} className="glass-light rounded-lg p-3">
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                    style={{ color: skill.color, backgroundColor: `${skill.color}20` }}
                  >
                    {skill.short}
                  </span>
                  <span className="text-xs text-text-secondary">{skill.label}</span>
                  {req > 0 && (
                    <span className="text-[10px] text-text-muted">(req: {req})</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setSkillPoint(skill.key, Math.max(0, value - 1))}
                    disabled={value <= 0}
                    className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    -
                  </button>
                  <input
                    type="number"
                    min={0}
                    max={150}
                    value={value}
                    onChange={(e) => {
                      const v = parseInt(e.target.value)
                      if (!isNaN(v)) {
                        setSkillPoint(skill.key, Math.max(0, Math.min(150, v)))
                      }
                    }}
                    className="w-12 text-center text-xs font-mono text-text-primary bg-surface border border-border rounded px-1 py-0.5 outline-none focus:border-glow-purple/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSkillPoint(skill.key, Math.min(150, value + 1))}
                    disabled={value >= 150 || totalUsed >= maxSP}
                    className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Clickable slider bar */}
              <div
                className="w-full h-2 bg-surface rounded-full overflow-hidden cursor-pointer relative"
                onClick={(e) => handleSliderClick(skill.key, e)}
              >
                <div
                  className="h-full rounded-full transition-[width] duration-150"
                  style={{
                    width: `${(value / 150) * 100}%`,
                    backgroundColor: skill.color,
                    boxShadow: `0 0 8px ${skill.color}66`,
                  }}
                />
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center gap-2 mt-4">
        <PillButton size="sm" variant="secondary" onClick={handleAutoAssign}>
          Auto-assign
        </PillButton>
        <PillButton size="sm" variant="ghost" onClick={resetSkillPoints}>
          Reset
        </PillButton>
      </div>
    </div>
  )
}
