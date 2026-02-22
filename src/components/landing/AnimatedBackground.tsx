export function AnimatedBackground() {
  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        backgroundImage:
          'linear-gradient(135deg, #0c0c12 0%, #0f0c1e 30%, #0a0e1a 60%, #0c0c12 100%)',
        backgroundSize: '200% 200%',
        animation: 'gradient-drift 18s ease infinite',
        pointerEvents: 'none',
        zIndex: 0,
      }}
    />
  )
}
