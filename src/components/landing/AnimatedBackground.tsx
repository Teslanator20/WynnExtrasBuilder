export function AnimatedBackground() {
  return (
    <div
      className="animated-bg"
      style={{
        position: 'absolute',
        inset: 0,
        backgroundSize: '200% 200%',
        animation: 'gradient-drift 18s ease infinite',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  )
}
