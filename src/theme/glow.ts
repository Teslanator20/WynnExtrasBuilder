// Purple glow shadow utilities
export const glowShadows = {
  // Subtle glow for cards/containers
  subtle: '0 0 30px rgba(199, 125, 255, 0.1)',

  // Medium glow for hover states and active elements
  medium: '0 0 40px rgba(199, 125, 255, 0.2), 0 0 80px rgba(199, 125, 255, 0.1)',

  // Strong glow for focal elements (weapon slot, hero elements)
  strong: '0 0 60px rgba(199, 125, 255, 0.3), 0 0 120px rgba(199, 125, 255, 0.1)',

  // Inner glow for backgrounds
  inner: 'inset 0 0 60px rgba(199, 125, 255, 0.05)',

  // Focus ring glow
  focus: '0 0 0 2px rgba(199, 125, 255, 0.5), 0 0 20px rgba(199, 125, 255, 0.3)',

  // Neon arc glow (for background decorative elements)
  neonArc: [
    'inset 0 0 34px rgba(255, 255, 255, 0.45)',
    'inset 0 0 94px rgba(156, 245, 220, 1)',
    'inset 0 0 250px rgba(164, 77, 240, 1)',
  ].join(', '),
} as const

// CSS class strings for common glow effects
export const glowClasses = {
  cardHover: 'hover:shadow-[0_0_40px_rgba(199, 125, 255,0.2),0_0_80px_rgba(199, 125, 255,0.1)]',
  focusRing: 'focus:shadow-[0_0_0_2px_rgba(199, 125, 255,0.5),0_0_20px_rgba(199, 125, 255,0.3)]',
  activeGlow: 'shadow-[0_0_60px_rgba(199, 125, 255,0.3),0_0_120px_rgba(199, 125, 255,0.1)]',
} as const
