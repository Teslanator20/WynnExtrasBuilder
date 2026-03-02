import { useState, useCallback, useEffect } from 'react'
import { flushSync } from 'react-dom'

type Theme = 'dark' | 'light'

function getStoredTheme(): Theme {
  try {
    const stored = localStorage.getItem('theme')
    if (stored === 'light' || stored === 'dark') return stored
  } catch {
    // Ignore storage access issues (e.g. privacy mode).
  }
  return 'dark'
}

function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme
  try {
    localStorage.setItem('theme', theme)
  } catch {
    // Ignore storage access issues (e.g. privacy mode).
  }
}

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(getStoredTheme)

  useEffect(() => {
    applyTheme(theme)
  }, [theme])

  const toggle = useCallback(() => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'

    if (!('startViewTransition' in document)) {
      applyTheme(next)
      setTheme(next)
      return
    }

    ;(document as unknown as { startViewTransition: (cb: () => void) => void })
      .startViewTransition(() => {
        flushSync(() => {
          applyTheme(next)
          setTheme(next)
        })
      })
  }, [theme])

  return { theme, toggle } as const
}
