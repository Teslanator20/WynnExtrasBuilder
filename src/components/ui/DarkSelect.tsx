import { useState, useRef, useEffect } from 'react'

export interface DarkSelectOption {
  value: string
  label: string
}

interface DarkSelectProps {
  value: string
  onChange: (v: string) => void
  /** Options — do NOT include the empty/all entry; pass that as `placeholder` */
  options: DarkSelectOption[]
  /** Label for the empty/"all" option */
  placeholder: string
  className?: string
}

export function DarkSelect({ value, onChange, options, placeholder, className = '' }: DarkSelectProps) {
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const selected = options.find(o => o.value === value)

  useEffect(() => {
    if (!open) return
    function handle(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handle)
    return () => document.removeEventListener('mousedown', handle)
  }, [open])

  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        className={`flex items-center gap-2 bg-surface border rounded-lg px-3 py-1.5 text-xs outline-none transition-all cursor-pointer whitespace-nowrap ${
          open ? 'border-glow-purple/60 text-text-primary' : 'border-border hover:border-glow-purple/40 text-text-primary'
        }`}
      >
        <span className={selected ? 'text-text-primary' : 'text-text-muted'}>
          {selected?.label ?? placeholder}
        </span>
        <svg
          width="10" height="6" viewBox="0 0 10 6" fill="none"
          className={`ml-0.5 text-text-muted transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
        >
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      {open && (
        <div
          className="absolute top-full left-0 mt-1 rounded-lg border border-border overflow-hidden z-50 min-w-full max-h-60 overflow-y-auto shadow-xl"
          style={{ background: 'rgb(10,4,20)' }}
        >
          <button
            type="button"
            onClick={() => { onChange(''); setOpen(false) }}
            className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
              !value ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-muted hover:bg-white/5 hover:text-text-primary'
            }`}
          >
            {placeholder}
          </button>
          {options.map(o => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onChange(o.value); setOpen(false) }}
              className={`w-full text-left px-3 py-1.5 text-xs transition-colors cursor-pointer ${
                value === o.value ? 'bg-glow-purple/20 text-glow-purple' : 'text-text-secondary hover:bg-white/5 hover:text-text-primary'
              }`}
            >
              {o.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
