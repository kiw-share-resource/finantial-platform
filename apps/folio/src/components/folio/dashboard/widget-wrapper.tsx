'use client'

import { useState, type CSSProperties, type HTMLAttributes } from 'react'

interface WidgetWrapperProps {
  id: string
  title: string
  size: 'full' | 'half' | 'inline'
  alwaysOn?: boolean
  onHide: (id: string) => void
  onResize?: (id: string) => void
  dragHandle?: {
    attributes?: HTMLAttributes<HTMLElement>
    listeners?: HTMLAttributes<HTMLElement>
    style?: CSSProperties
    setNodeRef?: (node: HTMLElement | null) => void
  }
  children: React.ReactNode
}

export function WidgetWrapper({
  id, title, size, alwaysOn, onHide, onResize, dragHandle, children,
}: WidgetWrapperProps) {
  const [hovered, setHovered] = useState(false)

  const rootStyle: CSSProperties = {
    position: 'relative',
    gridColumn: size === 'full' ? 'span 2' : 'span 1',
    ...(dragHandle?.style ?? {}),
  }

  return (
    <div
      ref={dragHandle?.setNodeRef}
      className="card"
      style={rootStyle}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {hovered && (
        <div
          style={{
            position: 'absolute', top: 8, right: 8,
            display: 'flex', alignItems: 'center', gap: 4, zIndex: 10,
          }}
        >
          <button
            {...(dragHandle?.attributes ?? {})}
            {...(dragHandle?.listeners ?? {})}
            style={{
              padding: '2px 6px', borderRadius: 4, fontSize: 12,
              cursor: 'grab', color: 'var(--text-muted)',
              background: 'var(--bg)', border: '1px solid var(--border)',
              touchAction: 'none',
            }}
            title="Drag to reorder"
          >
            ⠿
          </button>
          {onResize && (
            <button
              style={{
                padding: '2px 6px', borderRadius: 4, fontSize: 12,
                cursor: 'pointer', color: 'var(--text-muted)',
                background: 'var(--bg)', border: '1px solid var(--border)',
              }}
              onClick={() => onResize(id)}
              title={size === 'full' ? 'Shrink to half width' : 'Expand to full width'}
            >
              ⤢
            </button>
          )}
          {!alwaysOn && (
            <button
              style={{
                padding: '2px 6px', borderRadius: 4, fontSize: 12,
                cursor: 'pointer', color: 'var(--negative)',
                background: 'var(--bg)', border: '1px solid var(--border)',
              }}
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
