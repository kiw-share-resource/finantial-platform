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

  return (
    <div
      className="card"
      style={{
        position: 'relative',
        gridColumn: expanded || size === 'full' ? 'span 2' : 'span 1',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {hovered && (
        <div
          style={{
            position: 'absolute',
            top: 8,
            right: 8,
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            zIndex: 10,
          }}
        >
          <button
            style={{ padding: '2px 6px', borderRadius: 4, fontSize: 12, cursor: 'grab', color: 'var(--text-muted)', background: 'var(--bg)', border: '1px solid var(--border)' }}
            title="Drag to reorder"
          >
            ⠿
          </button>
          <button
            style={{ padding: '2px 6px', borderRadius: 4, fontSize: 12, cursor: 'pointer', color: 'var(--text-muted)', background: 'var(--bg)', border: '1px solid var(--border)' }}
            onClick={() => setExpanded((prev) => !prev)}
            title={expanded ? 'Collapse' : 'Expand'}
          >
            ⤢
          </button>
          {!alwaysOn && (
            <button
              style={{ padding: '2px 6px', borderRadius: 4, fontSize: 12, cursor: 'pointer', color: 'var(--negative)', background: 'var(--bg)', border: '1px solid var(--border)' }}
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
