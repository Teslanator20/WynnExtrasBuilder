// Solver constraints — thresholds, blacklist, optimization target

import { useState, useMemo } from 'react'
import { useSolverStore, type OptimizationTarget } from '../../store/solverStore'
import { useDataStore } from '../../store/dataStore'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'
import { GlowInput } from '../ui/GlowInput'
import { CONSTRAINABLE_STATS, ROLL_GROUP_DEFAULTS, type RollGroup } from '../../calc/solverEngine'

const TARGET_OPTIONS = [
  { value: 'combo_damage', label: 'Combo Damage' },
  { value: 'ehp', label: 'EHP' },
  { value: 'ehp_no_agi', label: 'EHP (No Agility)' },
  { value: 'total_hp', label: 'Total HP' },
  { value: 'hpr', label: 'Health Regen' },
  { value: 'ehpr', label: 'Effective HPR' },
  { value: 'spd', label: 'Walk Speed' },
  { value: 'poison', label: 'Poison' },
  { value: 'lb', label: 'Loot Bonus' },
  { value: 'xpb', label: 'XP Bonus' },
]

const STAT_OPTIONS = CONSTRAINABLE_STATS.map(s => ({ value: s.value, label: s.label }))
const OP_OPTIONS = [
  { value: 'ge', label: '>=' },
  { value: 'le', label: '<=' },
]

export function SolverConstraints() {
  const minEHP = useSolverStore(s => s.minEHP)
  const minWalkSpeed = useSolverStore(s => s.minWalkSpeed)
  const thresholds = useSolverStore(s => s.thresholds)
  const blacklist = useSolverStore(s => s.blacklist)
  const target = useSolverStore(s => s.target)
  const setMinEHP = useSolverStore(s => s.setMinEHP)
  const setMinWalkSpeed = useSolverStore(s => s.setMinWalkSpeed)
  const addBlacklistItem = useSolverStore(s => s.addBlacklistItem)
  const removeBlacklistItem = useSolverStore(s => s.removeBlacklistItem)
  const setTarget = useSolverStore(s => s.setTarget)
  const addThreshold = useSolverStore(s => s.addThreshold)
  const removeThreshold = useSolverStore(s => s.removeThreshold)
  const updateThreshold = useSolverStore(s => s.updateThreshold)
  const rollGroups = useSolverStore(s => s.rollGroups)
  const setRollGroup = useSolverStore(s => s.setRollGroup)

  const [blacklistQuery, setBlacklistQuery] = useState('')
  const items = useDataStore(s => s.items)

  const blacklistResults = useMemo(() => {
    if (!blacklistQuery.trim()) return []
    const q = blacklistQuery.toLowerCase()
    return items
      .filter(i => i.name.toLowerCase().includes(q) && !blacklist.includes(i.name))
      .slice(0, 10)
  }, [blacklistQuery, items, blacklist])

  return (
    <GlassCard padding="sm">
      <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">Constraints</h3>

      {/* Optimization target */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Optimize For</div>
        <DarkSelect
          value={target}
          onChange={v => setTarget(v as OptimizationTarget)}
          options={TARGET_OPTIONS}
        />
      </div>

      {/* Roll Modes */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Roll Modes (%)</div>
        <div className="grid grid-cols-2 gap-1">
          {(['damage', 'mana', 'healing', 'misc'] as RollGroup[]).map(group => (
            <div key={group} className="flex items-center gap-1">
              <span className="text-[10px] text-text-muted w-12 capitalize">{group}</span>
              <input
                type="number"
                value={rollGroups[group]}
                onChange={e => setRollGroup(group, Number(e.target.value) || 0)}
                min={0}
                max={100}
                className="w-14 bg-surface border border-border rounded-lg px-1.5 py-0.5 text-[10px] text-text-primary outline-none focus:border-glow-purple/60 text-center"
              />
            </div>
          ))}
        </div>
        {(rollGroups.damage !== ROLL_GROUP_DEFAULTS.damage || rollGroups.mana !== ROLL_GROUP_DEFAULTS.mana ||
          rollGroups.healing !== ROLL_GROUP_DEFAULTS.healing || rollGroups.misc !== ROLL_GROUP_DEFAULTS.misc) && (
          <button
            type="button"
            onClick={() => {
              setRollGroup('damage', ROLL_GROUP_DEFAULTS.damage)
              setRollGroup('mana', ROLL_GROUP_DEFAULTS.mana)
              setRollGroup('healing', ROLL_GROUP_DEFAULTS.healing)
              setRollGroup('misc', ROLL_GROUP_DEFAULTS.misc)
            }}
            className="text-[10px] text-glow-purple/70 hover:text-glow-purple cursor-pointer mt-1"
          >
            Reset to defaults
          </button>
        )}
      </div>

      {/* Min EHP */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Min EHP</div>
        <input
          type="number"
          value={minEHP || ''}
          onChange={e => setMinEHP(Number(e.target.value) || 0)}
          placeholder="No minimum"
          min={0}
          className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none focus:border-glow-purple/60 transition-colors placeholder:text-text-dim"
        />
      </div>

      {/* Min Walk Speed */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Min Walk Speed %</div>
        <input
          type="number"
          value={minWalkSpeed || ''}
          onChange={e => setMinWalkSpeed(Number(e.target.value) || 0)}
          placeholder="No minimum"
          min={0}
          className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none focus:border-glow-purple/60 transition-colors placeholder:text-text-dim"
        />
      </div>

      {/* Stat Thresholds */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Stat Thresholds</div>
        {thresholds.map((t, i) => (
          <div key={i} className="flex gap-1 mb-1 items-center">
            <select
              value={t.stat}
              onChange={e => updateThreshold(i, { ...t, stat: e.target.value })}
              className="flex-1 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-glow-purple/60"
            >
              {STAT_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <select
              value={t.op}
              onChange={e => updateThreshold(i, { ...t, op: e.target.value as 'ge' | 'le' })}
              className="w-12 bg-surface border border-border rounded-lg px-1 py-1 text-[10px] text-text-primary outline-none focus:border-glow-purple/60 text-center"
            >
              {OP_OPTIONS.map(o => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
            <input
              type="number"
              value={t.value || ''}
              onChange={e => updateThreshold(i, { ...t, value: Number(e.target.value) || 0 })}
              className="w-20 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-glow-purple/60"
            />
            <button
              type="button"
              onClick={() => removeThreshold(i)}
              className="text-red-400/60 hover:text-red-400 text-xs px-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        ))}
        {thresholds.length < 15 && (
          <button
            type="button"
            onClick={() => addThreshold({ stat: 'ehp', op: 'ge', value: 0 })}
            className="text-[10px] text-glow-purple/70 hover:text-glow-purple cursor-pointer"
          >
            + Add threshold
          </button>
        )}
      </div>

      {/* Blacklist */}
      <div>
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Blacklisted Items</div>
        <div className="relative mb-2">
          <GlowInput
            value={blacklistQuery}
            onChange={e => setBlacklistQuery(e.target.value)}
            placeholder="Search items to exclude..."
            onClear={() => setBlacklistQuery('')}
          />
          {blacklistResults.length > 0 && (
            <div className="absolute z-50 left-0 right-0 top-full mt-1 rounded-lg border border-border overflow-hidden max-h-36 overflow-y-auto"
              style={{ background: 'var(--dropdown-bg)' }}
            >
              {blacklistResults.map(item => (
                <button
                  key={item.name}
                  type="button"
                  onClick={() => { addBlacklistItem(item.name); setBlacklistQuery('') }}
                  className="w-full text-left px-3 py-1.5 text-xs hover:bg-white/5 cursor-pointer text-text-secondary"
                >
                  {item.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {blacklist.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {blacklist.map(name => (
              <span
                key={name}
                className="inline-flex items-center gap-1 bg-surface border border-border rounded-full px-2 py-0.5 text-[10px] text-text-muted"
              >
                {name}
                <button
                  type="button"
                  onClick={() => removeBlacklistItem(name)}
                  className="text-red-400/60 hover:text-red-400 cursor-pointer"
                >
                  ×
                </button>
              </span>
            ))}
          </div>
        )}
      </div>
    </GlassCard>
  )
}
