import { useState, useMemo, useCallback, useEffect, useRef } from 'react'
import { useBuildStore, getTotalSkillReqs } from '../../store/buildStore'
import { useDataStore } from '../../store/dataStore'
import { useDataSource } from '../../store/DataSourceContext'
import { getTotalAssignedPoints, getMaxSkillPoints, mergeEquipmentStats, getTomeSkillBonuses } from '../../calc/stats'
import {
  optimizeSkillPoints,
  computeEquipOrder,
  validateSkillPoints,
  solveSkillPoints,
  MAX_SUPPORTED_MANUAL_SP,
} from '../../calc/skillpoints'
import { PillButton } from '../ui/PillButton'
import { ELEMENT_COLORS } from '../../theme/elements'
import type { Item, SkillPoints } from '../../data/items'
import type { EquipmentSlot } from '../../store/buildStore'

interface SkillConfig {
  key: keyof SkillPoints
  label: string
  short: string
  color: string
}

const SKILLS: SkillConfig[] = [
  { key: 'strength', label: 'Strength', short: 'STR', color: ELEMENT_COLORS.earth },
  { key: 'dexterity', label: 'Dexterity', short: 'DEX', color: ELEMENT_COLORS.thunder },
  { key: 'intelligence', label: 'Intelligence', short: 'INT', color: ELEMENT_COLORS.water },
  { key: 'defense', label: 'Defense', short: 'DEF', color: ELEMENT_COLORS.fire },
  { key: 'agility', label: 'Agility', short: 'AGI', color: ELEMENT_COLORS.air },
]

export function SkillPointPanel() {
  const source = useDataSource()
  const skillPoints = useBuildStore((s) => s.skillPoints)
  const setSkillPoint = useBuildStore((s) => s.setSkillPoint)
  const setSkillPoints = useBuildStore((s) => s.setSkillPoints)
  const resetSkillPoints = useBuildStore((s) => s.resetSkillPoints)
  const equipment = useBuildStore((s) => s.equipment)
  const powders = useBuildStore((s) => s.powders)
  const level = useBuildStore((s) => s.level)
  const guildTomeSP = useBuildStore((s) => s.guildTomeSkillPoints)
  const tomes = useBuildStore((s) => s.tomes)
  const allTomes = useDataStore((s) => s.tomes)

  const totalUsed = getTotalAssignedPoints(skillPoints)
  const maxSP = getMaxSkillPoints(level)
  const isOverBudget = totalUsed > maxSP

  const skillReqs = useMemo(() => {
    const state = useBuildStore.getState()
    return getTotalSkillReqs({ ...state, equipment })
  }, [equipment])

  // Effective SP = manual + item skill bonuses + guild tomes + weapon/armor tome bonuses
  const stats = useMemo(
    () => mergeEquipmentStats(equipment, powders, level, undefined, undefined, undefined, undefined, undefined, undefined, undefined, source),
    [equipment, powders, level, source]
  )
  const tomeBonusSP = useMemo(() => getTomeSkillBonuses(tomes, allTomes), [tomes, allTomes])
  const totalTomeSP = useMemo<SkillPoints>(() => ({
    strength: guildTomeSP.strength + tomeBonusSP.strength,
    dexterity: guildTomeSP.dexterity + tomeBonusSP.dexterity,
    intelligence: guildTomeSP.intelligence + tomeBonusSP.intelligence,
    defense: guildTomeSP.defense + tomeBonusSP.defense,
    agility: guildTomeSP.agility + tomeBonusSP.agility,
  }), [guildTomeSP, tomeBonusSP])
  const effectiveSP = useMemo<SkillPoints>(() => ({
    strength: skillPoints.strength + stats.skillBonuses.strength + totalTomeSP.strength,
    dexterity: skillPoints.dexterity + stats.skillBonuses.dexterity + totalTomeSP.dexterity,
    intelligence: skillPoints.intelligence + stats.skillBonuses.intelligence + totalTomeSP.intelligence,
    defense: skillPoints.defense + stats.skillBonuses.defense + totalTomeSP.defense,
    agility: skillPoints.agility + stats.skillBonuses.agility + totalTomeSP.agility,
  }), [skillPoints, stats.skillBonuses, totalTomeSP])

  // Solver result used for warnings and auto-assign recommendations.
  const solveResult = useMemo(
    () => solveSkillPoints(equipment, maxSP, totalTomeSP),
    [equipment, maxSP, totalTomeSP]
  )
  const idealSP = solveResult.boundedAssigned

  const solveWarnings = useMemo(() => {
    const warnings: string[] = []
    for (const skill of SKILLS) {
      if (solveResult.overSupportedCapBySkill[skill.key] > 0) {
        warnings.push(`Cannot assign ${solveResult.assigned[skill.key]} ${skill.label} manually.`)
        warnings.push(`Builder supports up to ${MAX_SUPPORTED_MANUAL_SP} manual ${skill.label}.`)
      }
    }
    if (solveResult.overBudgetBy > 0) {
      if (solveResult.overBudgetBy <= 4 && solveResult.withinManualCap) {
        warnings.push(`Needs Guild Tome (+${solveResult.overBudgetBy} SP over budget)`)
      } else {
        warnings.push('Too many skill points need to be assigned.')
        warnings.push(`Assigned ${solveResult.totalAssigned} SP; only ${maxSP} available at level ${level >= 101 ? '101+' : level}.`)
      }
    }
    return warnings
  }, [level, maxSP, solveResult])
  const showGuildTomeWarning = solveWarnings.length === 1 && solveResult.overBudgetBy > 0 && solveResult.overBudgetBy <= 4 && solveResult.withinManualCap

  // Equip-order-aware validity check: simulate the greedy equip order and find
  // per-skill shortfalls. Items equipped earlier contribute bonuses to later items,
  // and once equipped, later negative bonuses don't retroactively un-equip them.
  const skillUnmetGap = useMemo<SkillPoints>(() => {
    const { unmet } = validateSkillPoints(equipment, skillPoints, totalTomeSP)
    const gap = { strength: 0, dexterity: 0, intelligence: 0, defense: 0, agility: 0 }
    for (const u of unmet) {
      const sk = u.skill as keyof SkillPoints
      const g = u.required - u.current
      if (g > gap[sk]) gap[sk] = g
    }
    return gap
  }, [equipment, skillPoints, totalTomeSP])

  function handleAutoAssign() {
    const result = optimizeSkillPoints(equipment, maxSP, totalTomeSP)
    setSkillPoints(result)
  }

  // Auto-assign whenever equipment, level, or tomes change — but only if the
  // current SP don't meet the minimum requirements.  This preserves imported
  // or manually-edited skill points that already satisfy all item requirements.
  useEffect(() => {
    const result = optimizeSkillPoints(equipment, maxSP, totalTomeSP)
    const current = useBuildStore.getState().skillPoints
    const needsUpdate = SKILLS.some(s => current[s.key] < result[s.key])
    if (needsUpdate) {
      setSkillPoints(result)
    }
  }, [equipment, maxSP, totalTomeSP]) // eslint-disable-line react-hooks/exhaustive-deps

  // Track which skill input is being edited and its raw string value
  // so the user can temporarily empty the field while typing
  const [editingSkill, setEditingSkill] = useState<{ key: keyof SkillPoints; raw: string } | null>(null)

  const draggingRef = useRef<{ skill: keyof SkillPoints; el: HTMLDivElement } | null>(null)

  const calcSliderValue = useCallback((el: HTMLDivElement, clientX: number) => {
    const rect = el.getBoundingClientRect()
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
    return Math.round(pct * MAX_SUPPORTED_MANUAL_SP)
  }, [])

  const handleSliderDown = useCallback((skill: keyof SkillPoints, e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault()
    const el = e.currentTarget
    draggingRef.current = { skill, el }
    setSkillPoint(skill, calcSliderValue(el, e.clientX))
  }, [setSkillPoint, calcSliderValue])

  useEffect(() => {
    function onMove(e: MouseEvent) {
      const d = draggingRef.current
      if (!d) return
      e.preventDefault()
      setSkillPoint(d.skill, calcSliderValue(d.el, e.clientX))
    }
    function onUp() {
      draggingRef.current = null
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => {
      window.removeEventListener('mousemove', onMove)
      window.removeEventListener('mouseup', onUp)
    }
  }, [setSkillPoint, calcSliderValue])

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-xs text-text-muted uppercase tracking-wider">Skill Points</h2>
        <span className={`text-xs font-mono ${isOverBudget ? 'text-red-400' : 'text-text-secondary'}`}>
          {totalUsed}<span className="text-text-dim">/{maxSP}</span>
          {isOverBudget && <span className="ml-1 text-[10px]">!</span>}
        </span>
      </div>

      {solveWarnings.length > 0 && (
        <div
          className={`text-[10px] mb-2 px-2 py-1.5 rounded flex flex-col gap-1 ${
            showGuildTomeWarning ? 'bg-yellow-500/10 text-yellow-400' : 'bg-red-500/10 text-red-400'
          }`}
        >
          {solveWarnings.map((warning) => (
            <div key={warning}>{warning}</div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        {SKILLS.map((skill) => {
          const value = skillPoints[skill.key]
          const req = skillReqs[skill.key]
          const effective = effectiveSP[skill.key]
          // Bar marker: where on the slider the optimizer wants manual SP to be
          const needed = idealSP[skill.key]
          const neededMarker = Math.max(0, Math.min(100, (needed / MAX_SUPPORTED_MANUAL_SP) * 100))
          // isMet: direct check — every item's req must be <= (effectiveSP - item's own bonus).
          // Does NOT use the optimizer's scaled-down ideal, which can give false positives
          // when total SP budget is exceeded.
          const isMet = skillUnmetGap[skill.key] <= 0
          const barColor = isMet ? skill.color : '#FF5555'
          const needMore = !isMet ? Math.ceil(skillUnmetGap[skill.key]) : 0
          const hasBonus = stats.skillBonuses[skill.key] !== 0 || totalTomeSP[skill.key] !== 0

          return (
            <div
              key={skill.key}
              className={`glass-light rounded-lg p-3 transition-all duration-200 ${
                !isMet ? 'ring-1 ring-red-500/30' : ''
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <div className="flex items-center gap-2">
                  <span
                    className="text-[10px] font-bold px-1.5 py-0.5 rounded"
                    style={{
                      color: isMet ? skill.color : '#FF5555',
                      backgroundColor: `${isMet ? skill.color : '#FF5555'}20`,
                    }}
                  >
                    {skill.short}
                  </span>
                  <span className={`text-xs ${!isMet ? 'text-red-400' : 'text-text-secondary'}`}>
                    {skill.label}
                  </span>
                  {req > 0 && (
                    <span className={`text-[10px] font-medium ${!isMet ? 'text-red-400' : 'text-text-muted'}`}>
                      {!isMet ? `need ${needMore} more` : `(req: ${req})`}
                    </span>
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
                    max={MAX_SUPPORTED_MANUAL_SP}
                    value={editingSkill?.key === skill.key ? editingSkill.raw : value}
                    onFocus={() => setEditingSkill({ key: skill.key, raw: String(value) })}
                    onBlur={() => {
                      if (editingSkill?.key === skill.key) {
                        const v = parseInt(editingSkill.raw)
                        setSkillPoint(skill.key, isNaN(v) ? 0 : Math.max(0, Math.min(MAX_SUPPORTED_MANUAL_SP, v)))
                      }
                      setEditingSkill(null)
                    }}
                    onChange={(e) => {
                      const raw = e.target.value
                      setEditingSkill({ key: skill.key, raw })
                      const v = parseInt(raw)
                      if (!isNaN(v)) {
                        setSkillPoint(skill.key, Math.max(0, Math.min(MAX_SUPPORTED_MANUAL_SP, v)))
                      }
                    }}
                    className="w-12 text-center text-xs font-mono text-text-primary bg-surface border border-border rounded px-1 py-0.5 outline-none focus:border-glow-purple/50 transition-colors [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSkillPoint(skill.key, Math.min(MAX_SUPPORTED_MANUAL_SP, value + 1))}
                    disabled={value >= MAX_SUPPORTED_MANUAL_SP}
                    className="w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold bg-surface border border-border text-text-secondary hover:bg-surface-hover hover:text-text-primary disabled:opacity-30 disabled:cursor-not-allowed transition-all cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Draggable slider bar with req threshold marker */}
              <div
                className="w-full h-2 bg-surface rounded-full cursor-pointer relative select-none"
                onMouseDown={(e) => handleSliderDown(skill.key, e)}
              >
                <div
                  className="h-full rounded-full transition-colors duration-150"
                  style={{
                    width: `${Math.max(0, Math.min(100, (value / MAX_SUPPORTED_MANUAL_SP) * 100))}%`,
                    backgroundColor: barColor,
                    boxShadow: `0 0 8px ${barColor}66`,
                  }}
                />
                {/* Requirement threshold marker — at the manual SP you need to assign */}
                {req > 0 && needed > 0 && (
                  <div
                    className="absolute top-0 bottom-0 w-0.5 rounded-full pointer-events-none"
                    style={{
                      left: `${neededMarker}%`,
                      backgroundColor: isMet ? `${skill.color}90` : '#FF555590',
                    }}
                  />
                )}
              </div>

              {/* Bonus indicator — shown when items or guild tome provide bonus to this skill */}
              {hasBonus && (
                <div className="text-[9px] mt-1 text-text-dim">
                  {value} manual
                  {stats.skillBonuses[skill.key] !== 0 && (
                    <span
                      className="ml-1"
                      style={{ color: stats.skillBonuses[skill.key] > 0 ? '#55FF55' : '#FF5555' }}
                    >
                      {stats.skillBonuses[skill.key] > 0 ? '+' : ''}{stats.skillBonuses[skill.key]} items
                    </span>
                  )}
                  {totalTomeSP[skill.key] > 0 && (
                    <span className="ml-1" style={{ color: '#FFAA00' }}>
                      +{totalTomeSP[skill.key]} tomes
                    </span>
                  )}
                  <span className="ml-1">= {effective} effective</span>
                </div>
              )}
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

      {/* Equip order suggestion */}
      <EquipOrderDisplay equipment={equipment} skillPoints={skillPoints} guildTomeSP={totalTomeSP} />
    </div>
  )
}

const SLOT_LABELS: Record<EquipmentSlot, string> = {
  helmet: 'Helmet', chestplate: 'Chest', leggings: 'Legs', boots: 'Boots',
  weapon: 'Weapon', ring1: 'Ring 1', ring2: 'Ring 2', bracelet: 'Bracelet', necklace: 'Necklace',
}

function EquipOrderDisplay({ equipment, skillPoints, guildTomeSP }: {
  equipment: Record<EquipmentSlot, Item | null>
  skillPoints: SkillPoints
  guildTomeSP: SkillPoints
}) {
  const [expanded, setExpanded] = useState(false)
  const order = useMemo(
    () => computeEquipOrder(equipment, skillPoints, guildTomeSP),
    [equipment, skillPoints, guildTomeSP]
  )

  if (order.length < 2) return null

  return (
    <div className="mt-3 pt-3 border-t border-white/[0.06]">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        className="text-[10px] uppercase tracking-wider text-text-muted hover:text-text-secondary transition-colors cursor-pointer flex items-center gap-1"
      >
        <svg
          width="10" height="10" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className="transition-transform" style={{ transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)' }}
        >
          <polyline points="9 18 15 12 9 6" />
        </svg>
        Equip Order
      </button>
      {expanded && (
        <div className="mt-1.5 flex flex-col gap-0.5">
          {order.map(({ slot, item }, i) => (
            <div key={slot} className="flex items-center gap-1.5 text-[10px]">
              <span className="text-text-dim font-mono w-3 text-right">{i + 1}.</span>
              <span className="text-text-secondary truncate">{item.name}</span>
              <span className="text-text-dim ml-auto shrink-0">{SLOT_LABELS[slot]}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
