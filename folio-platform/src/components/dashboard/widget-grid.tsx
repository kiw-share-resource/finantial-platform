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
      <div className="grid grid-cols-2 gap-2.5">
        {children({ isEnabled, onHide })}
      </div>

      {undoEntry && (
        <div
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm"
          style={{
            background: '#2A2520',
            color: '#FAF8F5',
            boxShadow: '0 4px 20px rgba(0,0,0,0.35)',
          }}
        >
          <span>Widget hidden</span>
          <button
            onClick={handleUndo}
            className="font-medium underline underline-offset-2"
            style={{ color: '#C4A55A' }}
          >
            Undo
          </button>
        </div>
      )}
    </div>
  )
}
