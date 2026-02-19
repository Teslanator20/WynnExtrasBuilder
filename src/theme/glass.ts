// Glassmorphism utility classes
export const glass = {
  // Standard glass panel
  panel: [
    'bg-white/5',
    'backdrop-blur-xl',
    'border',
    'border-white/[0.08]',
    'rounded-xl',
  ].join(' '),

  // Lighter glass for nested elements
  light: [
    'bg-white/[0.03]',
    'backdrop-blur-lg',
    'border',
    'border-white/[0.06]',
    'rounded-lg',
  ].join(' '),

  // Strong glass for modals/overlays
  strong: [
    'bg-white/[0.08]',
    'backdrop-blur-2xl',
    'border',
    'border-white/[0.12]',
    'rounded-2xl',
  ].join(' '),

  // Nav bar glass
  nav: [
    'bg-white/[0.03]',
    'backdrop-blur-xl',
    'border-b',
    'border-white/[0.08]',
  ].join(' '),
} as const
