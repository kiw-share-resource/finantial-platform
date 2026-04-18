'use client'

import { useTheme } from '@/shared/theme/theme-provider'

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme()
  const isDark = resolvedTheme === 'dark'

  return (
    <button
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      aria-label={`Switch to ${isDark ? 'light' : 'dark'} mode`}
      style={{
        position: 'relative',
        width: 36,
        height: 20,
        borderRadius: 9999,
        border: 'none',
        cursor: 'pointer',
        backgroundColor: isDark ? 'var(--text-subtle)' : 'var(--border)',
        transition: 'background-color 0.2s ease',
        padding: 0,
        display: 'flex',
        alignItems: 'center',
      }}
    >
      {/* Sliding knob */}
      <span
        style={{
          position: 'absolute',
          top: 2,
          left: isDark ? 18 : 2,
          width: 16,
          height: 16,
          borderRadius: '50%',
          backgroundColor: 'var(--card)',
          transition: 'left 0.2s ease',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 9,
        }}
      >
        {isDark ? '🌙' : '☀️'}
      </span>
    </button>
  )
}
