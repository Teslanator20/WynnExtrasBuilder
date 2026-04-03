// Combo editor — spell/melee rotation builder

import { useMemo, useState } from 'react'
import { useSolverStore } from '../../store/solverStore'
import type { ComboRow } from '../../calc/solverEngine'
import { GlassCard } from '../ui/GlassCard'
import { DarkSelect } from '../ui/DarkSelect'

/** Serialize combo rows to WynnBuilder pipe-delimited text format. */
function comboToText(combo: ComboRow[]): string {
  return combo.map(r => {
    const qty = r.qty ?? 1
    let line = `${qty} | ${r.spellName} |`
    const manaExcl = r.manaExcl ? '1' : '0'
    const dmgExcl = r.dmgExcl ? '1' : '0'
    const hasExtras = r.manaExcl || r.dmgExcl || r.dpsHitsOverride !== undefined || r.castTime !== undefined
    if (hasExtras) {
      line += ` | ${manaExcl} | ${dmgExcl}`
      if (r.dpsHitsOverride !== undefined || r.castTime !== undefined) {
        line += ` | ${r.dpsHitsOverride ?? ''}`
      }
      if (r.castTime !== undefined || r.delay !== undefined) {
        line += ` | ${r.castTime ?? ''} | ${r.delay ?? ''}`
      }
    }
    return line
  }).join('\n')
}

/** Parse WynnBuilder pipe-delimited text to combo rows. */
function textToCombo(text: string, spellOptions: { value: string; label: string }[]): ComboRow[] {
  const result: ComboRow[] = []
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const parts = line.split('|')
    const qty = parseFloat(parts[0]?.trim()) || 1
    const spellName = (parts[1] ?? '').trim()
    if (!spellName) continue
    const manaExcl = (parts[3] ?? '').trim() === '1'
    const dmgExcl = (parts[4] ?? '').trim() === '1'
    const hitsStr = (parts[5] ?? '').trim()
    const hits = hitsStr ? parseFloat(hitsStr) : undefined
    const ctStr = (parts[6] ?? '').trim()
    const dlStr = (parts[7] ?? '').trim()
    const castTime = ctStr ? parseFloat(ctStr) : undefined
    const delay = dlStr ? parseFloat(dlStr) : undefined

    // Match spell by name
    const opt = spellOptions.find(o => o.label.toLowerCase() === spellName.toLowerCase())
    if (opt) {
      result.push({
        id: `text_${Date.now()}_${result.length}`,
        spellIndex: Number(opt.value),
        spellName: opt.label,
        qty,
        manaExcl: manaExcl || undefined,
        dmgExcl: dmgExcl || undefined,
        dpsHitsOverride: (hits != null && !isNaN(hits)) ? hits : undefined,
        castTime: (castTime != null && !isNaN(castTime)) ? castTime : undefined,
        delay: (delay != null && !isNaN(delay)) ? delay : undefined,
      })
    }
  }
  return result
}

let nextId = Date.now()

export function ComboEditor() {
  const combo = useSolverStore(s => s.combo)
  const spells = useSolverStore(s => s.spells)
  const setCombo = useSolverStore(s => s.setCombo)
  const addComboRow = useSolverStore(s => s.addComboRow)
  const removeComboRow = useSolverStore(s => s.removeComboRow)
  const [pasteInput, setPasteInput] = useState('')
  const [copied, setCopied] = useState(false)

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
      qty: 1,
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

  function handleQtyChange(id: string, value: string) {
    const num = parseFloat(value)
    if (isNaN(num) || num < 0) return
    setCombo(combo.map(r =>
      r.id === id ? { ...r, qty: num } : r,
    ))
  }

  function handlePasteCombo() {
    if (!pasteInput.trim()) return
    // Try pipe-delimited format first (WynnBuilder format: "qty | spell_name | ...")
    if (pasteInput.includes('|')) {
      const parsed = textToCombo(pasteInput, spellOptions)
      if (parsed.length > 0) {
        setCombo(parsed)
        setPasteInput('')
        return
      }
    }
    // Parse "War Scream, Uppercut x3, Melee x2" format
    const parts = pasteInput.split(/[,\n]+/).map(s => s.trim()).filter(Boolean)
    const newCombo: ComboRow[] = []
    for (const part of parts) {
      // Check for "x3" or "×3" qty suffix
      const qtyMatch = part.match(/^(.+?)\s*[x×]\s*(\d+\.?\d*)\s*$/i)
      const name = qtyMatch ? qtyMatch[1].trim() : part
      const qty = qtyMatch ? parseFloat(qtyMatch[2]) : 1

      // Find matching spell
      const opt = spellOptions.find(o =>
        o.label.toLowerCase() === name.toLowerCase(),
      )
      if (opt) {
        newCombo.push({
          id: `paste_${nextId++}`,
          spellIndex: Number(opt.value),
          spellName: opt.label,
          qty,
        })
      }
    }
    if (newCombo.length > 0) {
      setCombo(newCombo)
      setPasteInput('')
    }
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
            <input
              type="number"
              min="0"
              step="1"
              value={row.qty ?? 1}
              onChange={e => handleQtyChange(row.id, e.target.value)}
              className="w-10 text-center text-[11px] bg-bg-secondary border border-border rounded px-1 py-0.5 text-text-primary focus:border-glow-purple/40 focus:outline-none"
              title="Cast count"
            />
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

      <div className="flex gap-1.5 mt-2">
        <button
          type="button"
          onClick={handleAdd}
          className="flex-1 text-center text-[11px] text-text-muted hover:text-glow-purple border border-dashed border-border hover:border-glow-purple/40 rounded-lg py-1.5 cursor-pointer transition-colors"
        >
          + Add Row
        </button>
        {combo.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const text = combo.map(r => {
                const qty = r.qty ?? 1
                return qty !== 1 ? `${r.spellName} x${qty}` : r.spellName
              }).join(', ')
              navigator.clipboard.writeText(text)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
            className="text-[10px] text-text-dim hover:text-text-muted px-2 py-1 border border-border rounded-lg cursor-pointer transition-colors"
            title="Copy combo to clipboard"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>

      {/* Paste combo input */}
      <div className="mt-1.5">
        <div className="flex gap-1">
          <input
            type="text"
            value={pasteInput}
            onChange={e => setPasteInput(e.target.value)}
            onKeyDown={e => {
              if (e.key === 'Enter') {
                handlePasteCombo()
              }
            }}
            placeholder="Paste: War Scream, Uppercut x3, Melee..."
            className="flex-1 text-[10px] bg-bg-secondary border border-border rounded px-2 py-1 text-text-primary placeholder-text-dim/50 focus:border-glow-purple/40 focus:outline-none"
          />
          <button
            type="button"
            onClick={handlePasteCombo}
            disabled={!pasteInput.trim()}
            className="text-[10px] text-text-dim hover:text-text-muted px-2 py-1 border border-border rounded cursor-pointer transition-colors disabled:opacity-30"
          >
            Load
          </button>
        </div>
      </div>

      {/* Pipe-format export (WynnBuilder compatible) */}
      {combo.length > 0 && (
        <div className="mt-1.5">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(comboToText(combo))
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
            className="text-[10px] text-text-dim hover:text-text-muted cursor-pointer"
          >
            Copy as pipe format (WB compatible)
          </button>
        </div>
      )}

      {combo.length === 0 && (
        <div className="text-[10px] text-text-dim mt-2 text-center">
          Add spells/melee to define your damage rotation
        </div>
      )}
    </GlassCard>
  )
}
