'use client'

import type { DedupStatus } from '@/types'

interface DedupIndicatorProps {
  status: DedupStatus
}

const CONFIG: Record<DedupStatus, { label: string; bg: string; color: string }> = {
  new: {
    label: 'new',
    bg: 'rgba(122,155,118,0.15)',
    color: 'var(--positive)',
  },
  similar: {
    label: 'similar',
    bg: 'var(--warning-bg)',
    color: 'var(--warning)',
  },
  duplicate: {
    label: 'dup',
    bg: 'var(--section-bg)',
    color: 'var(--text-muted)',
  },
}

export function DedupIndicator({ status }: DedupIndicatorProps) {
  const { label, bg, color } = CONFIG[status]

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '2px 8px',
        borderRadius: '9999px',
        fontSize: '11px',
        fontWeight: 600,
        letterSpacing: '0.3px',
        backgroundColor: bg,
        color,
        textTransform: 'uppercase',
        flexShrink: 0,
      }}
    >
      {label}
    </span>
  )
}
