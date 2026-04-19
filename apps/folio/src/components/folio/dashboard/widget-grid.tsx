'use client'

import { useEffect, useRef, useState } from 'react'
import type { WidgetConfig } from '@/types'

interface UndoEntry {
  id: string
  timer: ReturnType<typeof setTimeout>
}

interface WidgetGridProps {
  configs: WidgetConfig[]
  onConfigChange: (configs: WidgetConfig[]) => void
  children: (helpers: {
    isEnabled: (id: string) => boolean
    onHide: (id: string) => void
  }) => React.ReactNode
}

export function WidgetGrid({ configs, onConfigChange, children }: WidgetGridProps) {
  const [undoEntry, setUndoEntry] = useState<{ id: string } | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function isEnabled(id: string): boolean {
    const cfg = configs.find((c) => c.id === id)
    return cfg ? cfg.enabled : false
  }

  function onHide(id: string) {
    const updated = configs.map((c) => (c.id === id ? { ...c, enabled: false } : c))
    onConfigChange(updated)

    if (timerRef.current) clearTimeout(timerRef.current)

    setUndoEntry({ id })

    timerRef.current = setTimeout(() => {
      setUndoEntry(null)
      timerRef.current = null
    }, 5000)
  }

  function handleUndo() {
    if (!undoEntry) return
    if (timerRef.current) clearTimeout(timerRef.current)
    const updated = configs.map((c) => (c.id === undoEntry.id ? { ...c, enabled: true } : c))
    onConfigChange(updated)
    setUndoEntry(null)
  }

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return (
    <div className="relative">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
        {children({ isEnabled, onHide })}
      </div>

      {undoEntry && (
        <div
          style={{
            position: 'fixed',
            bottom: 24,
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 50,
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '10px 16px',
            borderRadius: 6,
            fontSize: 14,
            background: 'var(--card)',
            color: 'var(--text)',
            border: '1px solid var(--border)',
            boxShadow: '0 4px 20px color-mix(in srgb, var(--text) 15%, transparent)',
          }}
        >
          <span>Widget hidden</span>
          <button
            onClick={handleUndo}
            className="font-medium underline underline-offset-2"
            style={{ color: 'var(--warning)' }}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
