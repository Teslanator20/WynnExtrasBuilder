// Number formatting utilities

export function formatNumber(n: number): string {
  if (Math.abs(n) >= 1_000_000) {
    return (n / 1_000_000).toFixed(1) + 'M'
  }
  if (Math.abs(n) >= 1_000) {
    return (n / 1_000).toFixed(1) + 'K'
  }
  return n.toString()
}

export function formatStat(value: number, suffix = ''): string {
  const sign = value > 0 ? '+' : ''
  return `${sign}${value}${suffix}`
}

export function formatPercent(value: number): string {
  return formatStat(value, '%')
}

export function formatRange(min: number, max: number): string {
  return `${min}-${max}`
}

export function formatDamage(min: number, max: number): string {
  return `${formatNumber(min)}-${formatNumber(max)}`
}
