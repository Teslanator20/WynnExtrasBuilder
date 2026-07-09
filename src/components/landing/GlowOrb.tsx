interface GlowOrbProps {
  x: string
  y: string
  size?: number
  color?: string
  opacity?: number
}

export function GlowOrb({ x, y, size = 600, color = 'rgba(123, 47, 191,0.12)', opacity = 1 }: GlowOrbProps) {
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: size,
        height: size,
        borderRadius: '50%',
        background: `radial-gradient(circle, ${color} 0%, transparent 70%)`,
        filter: 'blur(80px)',
        opacity,
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  )
}
