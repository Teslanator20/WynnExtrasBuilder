import type { ClassType } from '../../data/items'

interface ClassIconProps {
  classType: ClassType
  size?: number
  className?: string
}

// SVG weapon/class icons matching Wynncraft's five classes
export function ClassIcon({ classType, size = 20, className = '' }: ClassIconProps) {
  const s = size
  switch (classType) {
    case 'warrior':
      // Spear: vertical shaft with diamond tip
      return (
        <svg width={s} height={s} viewBox="0 0 20 20" fill="none" className={className}>
          <line x1="10" y1="16" x2="10" y2="7" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <polygon points="10,2 7.5,7 10,5.5 12.5,7" fill="currentColor"/>
          <line x1="7" y1="14" x2="13" y2="14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
        </svg>
      )
    case 'archer':
      // Bow with arrow
      return (
        <svg width={s} height={s} viewBox="0 0 20 20" fill="none" className={className}>
          <path d="M5 3 Q4 10 5 17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" fill="none"/>
          <line x1="5" y1="3" x2="5" y2="17" stroke="currentColor" strokeWidth="1" strokeDasharray="1 2" strokeLinecap="round"/>
          <line x1="5" y1="10" x2="15" y2="10" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
          <polygon points="15,10 12,8.5 12.5,10 12,11.5" fill="currentColor"/>
        </svg>
      )
    case 'mage':
      // Wand with star tip
      return (
        <svg width={s} height={s} viewBox="0 0 20 20" fill="none" className={className}>
          <line x1="13" y1="7" x2="4" y2="16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <circle cx="13" cy="7" r="1.5" fill="currentColor"/>
          {/* sparkle */}
          <line x1="13" y1="2" x2="13" y2="4.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
          <line x1="13" y1="9.5" x2="13" y2="12" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5"/>
          <line x1="8" y1="7" x2="10.5" y2="7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5"/>
          <line x1="15.5" y1="7" x2="18" y2="7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
          <line x1="9.5" y1="3.5" x2="11.3" y2="5.3" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5"/>
          <line x1="14.7" y1="8.7" x2="16.5" y2="10.5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" opacity="0.5"/>
        </svg>
      )
    case 'assassin':
      // Dagger: angled blade
      return (
        <svg width={s} height={s} viewBox="0 0 20 20" fill="none" className={className}>
          <line x1="14" y1="4" x2="6" y2="16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <line x1="10" y1="14" x2="6" y2="16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
          <line x1="8" y1="13" x2="6" y2="16" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"/>
          <polygon points="14,4 12,5.5 13,7 15.5,6" fill="currentColor"/>
          <line x1="8" y1="9" x2="11" y2="7" stroke="currentColor" strokeWidth="1" strokeLinecap="round" opacity="0.6"/>
        </svg>
      )
    case 'shaman':
      // Relik / Totem: circle on a staff with rune marks
      return (
        <svg width={s} height={s} viewBox="0 0 20 20" fill="none" className={className}>
          <line x1="10" y1="9" x2="10" y2="17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"/>
          <circle cx="10" cy="5.5" r="3.5" stroke="currentColor" strokeWidth="1.6" fill="none"/>
          <line x1="7" y1="13" x2="13" y2="13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round"/>
          <circle cx="10" cy="5.5" r="1" fill="currentColor"/>
        </svg>
      )
  }
}
