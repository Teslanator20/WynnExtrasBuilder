// PurpleUI Color Palette
export const colors = {
  // Backgrounds
  bg: {
    base: '#0A0A0F',
    deep: '#12081F',
    surface: 'rgba(255, 255, 255, 0.05)',
    surfaceLight: 'rgba(255, 255, 255, 0.08)',
    surfaceHover: 'rgba(255, 255, 255, 0.10)',
  },

  // Purple glow system
  glow: {
    purple: '#B026FF',
    magenta: '#FF00FF',
    pink: '#FFA8FD',
    purpleRgb: '176, 38, 255',
    magentaRgb: '255, 0, 255',
  },

  // Text
  text: {
    primary: '#FFFFFF',
    secondary: '#AAAAAA',
    muted: '#888888',
    dim: '#555555',
  },

  // Borders
  border: {
    subtle: 'rgba(255, 255, 255, 0.08)',
    light: 'rgba(255, 255, 255, 0.15)',
    glow: 'rgba(176, 38, 255, 0.4)',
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

/** Build a box-shadow string in a rarity color at sm/md/lg intensity */
export function rarityGlow(hex: string, intensity: 'sm' | 'md' | 'lg'): string {
  const rgb = hexToRgb(hex)
  switch (intensity) {
    case 'sm': return `0 0 30px rgba(${rgb}, 0.1)`
    case 'md': return `0 0 40px rgba(${rgb}, 0.2), 0 0 80px rgba(${rgb}, 0.1)`
    case 'lg': return `0 0 60px rgba(${rgb}, 0.3), 0 0 120px rgba(${rgb}, 0.1)`
  }
}
