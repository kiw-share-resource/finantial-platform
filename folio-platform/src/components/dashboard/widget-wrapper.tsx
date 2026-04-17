'use client'

import { useState } from 'react'

interface WidgetWrapperProps {
  id: string
  title: string
  size: 'full' | 'half' | 'inline'
  alwaysOn?: boolean
  onHide: (id: string) => void
  children: React.ReactNode
}

export function WidgetWrapper({ id, title, size, alwaysOn, onHide, children }: WidgetWrapperProps) {
  const [hovered, setHovered] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const colSpan = expanded || size === 'full' ? 'col-span-2' : 'col-span-1'

  return (
    <div
      className={`card relative ${colSpan}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {hovered && (
        <div
          className="absolute top-2 right-2 flex items-center gap-1 z-10"
          style={{ opacity: hovered ? 1 : 0, transition: 'opacity 0.15s' }}
        >
          {/* Drag handle */}
          <button
            className="label cursor-grab px-1 py-0.5 rounded"
            style={{ color: 'var(--text-muted)', background: 'var(--bg)', border: '1px solid var(--border)' }}
            title="Drag to reorder"
          >
            ⠿
          </button>

          {/* Expand / collapse */}
          <button
            className="label px-1 py-0.5 rounded"
            style={{ color: 'var(--text-muted)', background: 'var(--bg)', border: '1px solid var(--border)' }}
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'Collapse' : 'Expand'}
          >
            ⤢
          </button>

          {/* Hide */}
          {!alwaysOn && (
            <button
              className="label px-1 py-0.5 rounded"
              style={{ color: 'var(--negative)', background: 'var(--bg)', border: '1px solid var(--border)' }}
              onClick={() => onHide(id)}
              title="Hide widget"
            >
              ✕
            </button>
          )}
        </div>
      )}

      {children}
    </div>
  )
}
