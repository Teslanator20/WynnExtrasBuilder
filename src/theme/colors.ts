// „Hearth" Color Palette — warm charcoal, one emerald accent (see DESIGN.md)
export const colors = {
  // Backgrounds
  bg: {
    base: '#131110',
    deep: '#181512',
    surface: 'rgba(237, 230, 220, 0.05)',
    surfaceLight: 'rgba(237, 230, 220, 0.08)',
    surfaceHover: 'rgba(237, 230, 220, 0.10)',
  },

  // Hearth accent system — emerald (Wynncraft's currency)
  accent: {
    primary: '#34D399',
    deep: '#059669',
    soft: '#6EE7B7',
    primaryRgb: '52, 211, 153',
    deepRgb: '5, 150, 105',
  },

  // Text
  text: {
    primary: '#EDEAE4',
    secondary: '#B3ACA1',
    muted: '#8E877B',
    dim: '#6B655C',
  },

  // Borders
  border: {
    subtle: 'rgba(237, 230, 220, 0.08)',
    light: 'rgba(237, 230, 220, 0.15)',
    focus: 'rgba(52, 211, 153, 0.4)',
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

  // Status — success shares the accent green
  status: {
    success: '#34D399',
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

/** Theme-aware rarity TEXT colors — resolve to CSS tokens so light mode
 *  swaps in darker readable variants (see index.css). Use for plain text;
 *  keep RARITY_COLORS for hex-alpha tints (`${hex}18`) and hexToRgb(). */
export const RARITY_TEXT_COLORS: Record<Rarity, string> = {
  mythic: 'var(--color-mythic)',
  fabled: 'var(--color-fabled)',
  legendary: 'var(--color-legendary)',
  rare: 'var(--color-rare)',
  unique: 'var(--color-unique)',
  set: 'var(--color-set-item)',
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
