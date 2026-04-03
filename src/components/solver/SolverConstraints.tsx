// Solver constraints — thresholds, blacklist, optimization target

import { useState, useMemo } from 'react'
import { useSolverStore, type OptimizationTarget } from '../../store/solverStore'
import { useDataStore } from '../../store/dataStore'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'
import { GlowInput } from '../ui/GlowInput'
import { CONSTRAINABLE_STATS, ROLL_GROUP_DEFAULTS, type RollGroup, type BuildDirections } from '../../calc/solverEngine'
import { useDataSource } from '../../store/DataSourceContext'
import { getGameConstants } from '../../data/powders'

const SP_DIRS: { key: keyof BuildDirections; label: string; color: string }[] = [
  { key: 'strength', label: 'STR', color: '#00AA00' },
  { key: 'dexterity', label: 'DEX', color: '#FFFF55' },
  { key: 'intelligence', label: 'INT', color: '#55FFFF' },
  { key: 'defense', label: 'DEF', color: '#FF5555' },
  { key: 'agility', label: 'AGI', color: '#FFFFFF' },
]

/** Parse a numeric string that may end with 'k' (x1000) or 'm' (x1000000). */
function parseSuffixedNumber(raw: string): number {
  const s = raw.trim().toLowerCase()
  if (!s) return NaN
  if (s.endsWith('m')) return parseFloat(s.slice(0, -1)) * 1_000_000
  if (s.endsWith('k')) return parseFloat(s.slice(0, -1)) * 1_000
  return parseFloat(s)
}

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
  { value: 'total_healing', label: 'Total Healing' },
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
  const buildDirections = useSolverStore(s => s.buildDirections)
  const toggleBuildDirection = useSolverStore(s => s.toggleBuildDirection)
  const levelMin = useSolverStore(s => s.levelMin)
  const levelMax = useSolverStore(s => s.levelMax)
  const setLevelMin = useSolverStore(s => s.setLevelMin)
  const setLevelMax = useSolverStore(s => s.setLevelMax)
  const noMajorIds = useSolverStore(s => s.noMajorIds)
  const setNoMajorIds = useSolverStore(s => s.setNoMajorIds)
  const manaEnabled = useSolverStore(s => s.manaEnabled)
  const setManaEnabled = useSolverStore(s => s.setManaEnabled)
  const allowDowntime = useSolverStore(s => s.allowDowntime)
  const setAllowDowntime = useSolverStore(s => s.setAllowDowntime)

  const source = useDataSource()
  const maxLevel = getGameConstants(source).maxLevel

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
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1" title="How good item ID rolls are assumed to be. 100% = perfect max rolls, 85% = typical good rolls. Same as WynnBuilder's Roll Mode setting.">Roll Modes (%) <span className="text-text-dim/50 normal-case">- assumed ID roll quality</span></div>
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

      {/* Build Directions */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1" title="Which skill point types to include. Disabled types exclude items requiring those skill points.">Build Directions</div>
        <div className="flex gap-1">
          {SP_DIRS.map(d => (
            <button
              key={d.key}
              type="button"
              onClick={() => toggleBuildDirection(d.key)}
              className="flex-1 rounded-lg py-1 text-[10px] font-bold border transition-all cursor-pointer"
              style={{
                background: buildDirections[d.key] ? `${d.color}20` : 'transparent',
                borderColor: buildDirections[d.key] ? `${d.color}60` : 'var(--border)',
                color: buildDirections[d.key] ? d.color : 'var(--text-dim)',
                opacity: buildDirections[d.key] ? 1 : 0.5,
              }}
            >
              {d.label}
            </button>
          ))}
        </div>
      </div>

      {/* Level Range */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Item Level Range</div>
        <div className="flex gap-2 items-center">
          <input
            type="number"
            value={levelMin}
            onChange={e => setLevelMin(Number(e.target.value) || 1)}
            min={1}
            max={maxLevel}
            className="w-16 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-glow-purple/60 text-center"
          />
          <span className="text-[10px] text-text-dim">to</span>
          <input
            type="number"
            value={levelMax}
            onChange={e => setLevelMax(Number(e.target.value) || maxLevel)}
            min={1}
            max={maxLevel}
            className="w-16 bg-surface border border-border rounded-lg px-1.5 py-1 text-[10px] text-text-primary outline-none focus:border-glow-purple/60 text-center"
          />
        </div>
      </div>

      {/* Toggles: No Major IDs, Mana Constraint, Allow Downtime */}
      <div className="mb-3 space-y-1.5">
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={noMajorIds}
            onChange={e => setNoMajorIds(e.target.checked)}
            className="accent-glow-purple"
          />
          <span className="text-[10px] text-text-muted">No Major IDs</span>
        </label>
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={manaEnabled}
            onChange={e => setManaEnabled(e.target.checked)}
            className="accent-glow-purple"
          />
          <span className="text-[10px] text-text-muted">Mana Constraint</span>
        </label>
        {manaEnabled && (
          <label className="flex items-center gap-2 cursor-pointer ml-4">
            <input
              type="checkbox"
              checked={allowDowntime}
              onChange={e => setAllowDowntime(e.target.checked)}
              className="accent-glow-purple"
            />
            <span className="text-[10px] text-text-muted">Allow Downtime</span>
          </label>
        )}
      </div>

      {/* Min EHP */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Min EHP</div>
        <input
          type="text"
          value={minEHP || ''}
          onChange={e => {
            const v = parseSuffixedNumber(e.target.value)
            if (!isNaN(v)) setMinEHP(v)
            else if (e.target.value === '') setMinEHP(0)
          }}
          onBlur={e => {
            const v = parseSuffixedNumber(e.target.value)
            if (!isNaN(v)) { setMinEHP(v); e.target.value = String(v) }
          }}
          placeholder="No minimum (supports k/m)"
          className="w-full bg-surface border border-border rounded-lg px-2 py-1.5 text-xs text-text-primary outline-none focus:border-glow-purple/60 transition-colors placeholder:text-text-dim"
        />
      </div>

      {/* Min Walk Speed */}
      <div className="mb-3">
        <div className="text-[10px] uppercase tracking-wider text-text-dim mb-1">Min Walk Speed %</div>
        <input
          type="text"
          value={minWalkSpeed || ''}
          onChange={e => {
            const v = parseSuffixedNumber(e.target.value)
            if (!isNaN(v)) setMinWalkSpeed(v)
            else if (e.target.value === '') setMinWalkSpeed(0)
          }}
          onBlur={e => {
            const v = parseSuffixedNumber(e.target.value)
            if (!isNaN(v)) { setMinWalkSpeed(v); e.target.value = String(v) }
          }}
          placeholder="No minimum"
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
              type="text"
              value={t.value || ''}
              onChange={e => {
                const v = parseSuffixedNumber(e.target.value)
                if (!isNaN(v)) updateThreshold(i, { ...t, value: v })
                else if (e.target.value === '') updateThreshold(i, { ...t, value: 0 })
              }}
              onBlur={e => {
                const v = parseSuffixedNumber(e.target.value)
                if (!isNaN(v)) { updateThreshold(i, { ...t, value: v }); e.target.value = String(v) }
              }}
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
