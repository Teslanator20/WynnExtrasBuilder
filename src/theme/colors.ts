// „Aether" Color Palette — deep violet-night, one violet accent (see DESIGN.md)
export const colors = {
  // Backgrounds
  bg: {
    base: '#0D0A12',
    deep: '#161020',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceLight: 'rgba(255, 255, 255, 0.08)',
    surfaceHover: 'rgba(255, 255, 255, 0.10)',
  },

  // Aether accent system (token names kept for compatibility)
  glow: {
    purple: '#C77DFF',   // primary — aether violet
    magenta: '#A44DF0',  // secondary — deeper violet
    pink: '#E3C1FF',     // highlight — pale violet
    purpleRgb: '199, 125, 255',
    magentaRgb: '164, 77, 240',
  },

  // Text
  text: {
    primary: '#F2EFF6',
    secondary: '#B3ABC2',
    muted: '#948CA3',
    dim: '#6B6478',
  },

  // Borders
  border: {
    subtle: 'rgba(255, 255, 255, 0.08)',
    light: 'rgba(255, 255, 255, 0.15)',
    glow: 'rgba(199, 125, 255, 0.4)',
  },

  // Element colors (Wynncraft skill points)
  element: {
    earth: '#00AA00',
    thunder: '#FFAA00',
    water: '#55AAFF',
    fire: '#FF5555',
    air: '#EEEEEE',
  },

  // Item rarity colors - Minecraft/Wynncraft standard color codes
  rarity: {
    mythic: '#AA00AA',     // §5 dark purple
    fabled: '#FF5555',     // §c red
    legendary: '#55FFFF',  // §b aqua/light blue
    rare: '#FF55FF',       // §d light purple/pink
    unique: '#FFFF55',     // §e yellow
    setItem: '#55FF55',    // §a green
    normal: '#AAAAAA',     // §7 gray
    crafted: '#00AAAA',    // §3 dark aqua
  },

  // Status
  status: {
    success: '#4ADE80',
    warning: '#FFAA00',
    error: '#FF5555',
  },
} as const

// Centralized rarity color map - use this everywhere
import type { Rarity } from '../data/items'
export const RARITY_COLORS: Record<Rarity, string> = {
  mythic: '#AA00AA',
  fabled: '#FF5555',
  legendary: '#55FFFF',
  rare: '#FF55FF',
  unique: '#FFFF55',
  set: '#55FF55',
  normal: '#AAAAAA',
  crafted: '#00AAAA',
}

/** Convert "#AA00AA" → "170, 0, 170" for use in rgba() */
export function hexToRgb(hex: string): string {
  const h = hex.replace('#', '')
  return [h.slice(0, 2), h.slice(2, 4), h.slice(4, 6)]
    .map(c => parseInt(c, 16))
    .join(', ')
}

/** Build a subtle box-shadow in a rarity color */
export function rarityGlow(hex: string, intensity: 'sm' | 'md' | 'lg'): string {
  const rgb = hexToRgb(hex)
  switch (intensity) {
    case 'sm': return `0 0 20px rgba(${rgb}, 0.06)`
    case 'md': return `0 0 24px rgba(${rgb}, 0.10)`
    case 'lg': return `0 0 30px rgba(${rgb}, 0.14), 0 0 60px rgba(${rgb}, 0.05)`
  }
}
