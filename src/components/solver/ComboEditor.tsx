// Combo editor — spell/melee rotation builder

import { useMemo } from 'react'
import { useSolverStore } from '../../store/solverStore'
import type { ComboRow } from '../../calc/solverEngine'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'

let nextId = Date.now()

export function ComboEditor() {
  const combo = useSolverStore(s => s.combo)
  const spells = useSolverStore(s => s.spells)
  const setCombo = useSolverStore(s => s.setCombo)
  const addComboRow = useSolverStore(s => s.addComboRow)
  const removeComboRow = useSolverStore(s => s.removeComboRow)

  // Build available spell options
  const spellOptions = useMemo(() => {
    const opts = [{ value: '0', label: 'Melee' }]
    for (const spell of spells) {
      opts.push({ value: String(spell.base_spell), label: spell.name })
    }
    return opts
  }, [spells])

  function handleAdd() {
    const defaultSpell = spellOptions[0]
    const row: ComboRow = {
      id: `combo_${nextId++}`,
      spellIndex: Number(defaultSpell.value),
      spellName: defaultSpell.label,
    }
    addComboRow(row)
  }

  function handleChange(id: string, value: string) {
    const opt = spellOptions.find(o => o.value === value)
    if (!opt) return
    setCombo(combo.map(r =>
      r.id === id ? { ...r, spellIndex: Number(value), spellName: opt.label } : r,
    ))
  }

  function handleMoveUp(index: number) {
    if (index === 0) return
    const newCombo = [...combo]
    ;[newCombo[index - 1], newCombo[index]] = [newCombo[index], newCombo[index - 1]]
    setCombo(newCombo)
  }

  function handleMoveDown(index: number) {
    if (index >= combo.length - 1) return
    const newCombo = [...combo]
    ;[newCombo[index], newCombo[index + 1]] = [newCombo[index + 1], newCombo[index]]
    setCombo(newCombo)
  }

  return (
    <GlassCard padding="sm">
      <h3 className="text-xs text-text-muted uppercase tracking-wider mb-3">Combo Rotation</h3>

      <div className="flex flex-col gap-1.5">
        {combo.map((row, i) => (
          <div key={row.id} className="flex items-center gap-1.5">
            <span className="text-[10px] text-text-dim w-4 text-right shrink-0">{i + 1}.</span>
            <div className="flex-1">
              <DarkSelect
                value={String(row.spellIndex)}
                onChange={v => handleChange(row.id, v)}
                options={spellOptions}
              />
            </div>
            <div className="flex gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => handleMoveUp(i)}
                className="text-[10px] text-text-dim hover:text-text-primary px-1 cursor-pointer"
                title="Move up"
              >
                ▲
              </button>
              <button
                type="button"
                onClick={() => handleMoveDown(i)}
                className="text-[10px] text-text-dim hover:text-text-primary px-1 cursor-pointer"
                title="Move down"
              >
                ▼
              </button>
              <button
                type="button"
                onClick={() => removeComboRow(row.id)}
                className="text-[10px] text-red-400/70 hover:text-red-400 px-1 cursor-pointer"
                title="Remove"
              >
                ×
              </button>
            </div>
          </div>
        ))}
      </div>

      <button
        type="button"
        onClick={handleAdd}
        className="mt-2 w-full text-center text-[11px] text-text-muted hover:text-glow-purple border border-dashed border-border hover:border-glow-purple/40 rounded-lg py-1.5 cursor-pointer transition-colors"
      >
        + Add Row
      </button>

      {combo.length === 0 && (
        <div className="text-[10px] text-text-dim mt-2 text-center">
          Add spells/melee to define your damage rotation
        </div>
      )}
    </GlassCard>
  )
}
