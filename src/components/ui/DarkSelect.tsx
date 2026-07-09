import { useState, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'

export interface DarkSelectOption {
  value: string
  label: string
  color?: string
}

export interface DarkSelectGroup {
  label: string
  options: DarkSelectOption[]
}

interface DarkSelectProps {
  value: string
  onChange: (v: string) => void
  /** Flat options list. Use `groups` instead for grouped options. */
  options?: DarkSelectOption[]
  /** Grouped options. Renders section headers between groups. */
  groups?: DarkSelectGroup[]
  /** Label for the empty/"all" option. If omitted, no empty option is shown. */
  placeholder?: string
  className?: string
  /** Additional style for the trigger button */
  triggerStyle?: React.CSSProperties
}

export function DarkSelect({ value, onChange, options, groups, placeholder, className = '', triggerStyle }: DarkSelectProps) {
  const [open, setOpen] = useState(false)
  const [dropdownStyle, setDropdownStyle] = useState<React.CSSProperties>({})
  const ref = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const dropdownRef = useRef<HTMLDivElement>(null)

  const allOptions: DarkSelectOption[] = options ?? (groups?.flatMap(g => g.options) ?? [])
  const selected = allOptions.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      const target = e.target as Node
      if (
        ref.current && !ref.current.contains(target) &&
        dropdownRef.current && !dropdownRef.current.contains(target)
      ) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  function handleOpen() {
    if (!open && buttonRef.current) {
      const rect = buttonRef.current.getBoundingClientRect()
      const maxRight = window.innerWidth - 8
      const left = Math.min(rect.left, maxRight - Math.max(rect.width, 180))
      setDropdownStyle({
        position: 'fixed',
        top: rect.bottom + 4,
        left,
        minWidth: rect.width,
        maxWidth: Math.min(320, maxRight - left),
        zIndex: 'var(--z-dropdown)',
      })
    }
    setOpen(v => !v)
  }

  function renderOptions() {
    if (groups) {
      return groups.map((group, gi) => (
        <div key={group.label}>
          {gi > 0 && <div className="border-t border-white/[0.06] my-0.5" />}
          <div className="px-3 py-1 text-[9px] uppercase tracking-wider text-text-dim">{group.label}</div>
          {group.options.map(o => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onChange(o.value); setOpen(false) }}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                value === o.value ? 'bg-glow-purple/20' : 'hover:bg-white/5'
              }`}
              style={{ color: value === o.value ? 'var(--color-glow-purple)' : (o.color ?? 'var(--color-text-secondary)') }}
            >
              {o.label}
            </button>
          ))}
        </div>
      ))
    }
    return (options ?? []).map(o => (
      <button
        key={o.value}
        type="button"
        onClick={() => { onChange(o.value); setOpen(false) }}
        className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
          value === o.value ? 'bg-glow-purple/20' : 'hover:bg-white/5'
        }`}
        style={{ color: value === o.value ? 'var(--color-glow-purple)' : (o.color ?? 'var(--color-text-secondary)') }}
      >
        {o.label}
      </button>
    ))
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={handleOpen}
        className={`flex items-center justify-between gap-2 w-full bg-surface border rounded-lg px-2 py-1.5 text-xs outline-none transition-all cursor-pointer ${
          open ? 'border-glow-purple/60' : 'border-border hover:border-glow-purple/40'
        }`}
        style={triggerStyle}
      >
        <span style={{ color: selected?.color ?? (selected ? 'var(--color-text-primary)' : 'var(--color-text-muted)') }}>
          {selected?.label ?? placeholder ?? ''}
        </span>
        <svg
          width="10" height="6" viewBox="0 0 10 6" fill="none"
          className={`shrink-0 text-text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && createPortal(
        <div
          ref={dropdownRef}
          className="rounded-lg border border-border overflow-hidden max-h-60 overflow-y-auto shadow-xl"
          style={{ ...dropdownStyle, background: 'var(--dropdown-bg)' }}
        >
          {placeholder !== undefined && (
            <button
              type="button"
              onClick={() => { onChange(''); setOpen(false) }}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                !value ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-muted hover:bg-white/5 hover:text-text-primary'
              }`}
            >
              {placeholder}
            </button>
          )}
          {renderOptions()}
        </div>,
        document.body
      )}
    </div>
  )
}
