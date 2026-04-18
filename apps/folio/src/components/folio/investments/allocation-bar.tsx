'use client'

interface AllocationCategory {
  label: string
  value: number
  color: string
}

interface AllocationBarProps {
  categories: AllocationCategory[]
  total: number
}

export function AllocationBar({ categories, total }: AllocationBarProps) {
  if (total <= 0 || categories.length === 0) return null

  return (
    <div>
      {/* Horizontal bar */}
      <div
        style={{
          display: 'flex',
          height: 6,
          borderRadius: 3,
          overflow: 'hidden',
          gap: 2,
          marginBottom: 12,
        }}
      >
        {categories.map((cat) => {
          const pct = (cat.value / total) * 100
          if (pct <= 0) return null
          return (
            <div
              key={cat.label}
              style={{
                width: `${pct}%`,
                backgroundColor: cat.color,
                borderRadius: 3,
              }}
            />
          )
        })}
      </div>

      {/* Legend */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
        {categories.map((cat) => {
          const pct = (cat.value / total) * 100
          if (pct <= 0) return null
          return (
            <div
              key={cat.label}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              <div
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: '50%',
                  backgroundColor: cat.color,
                  flexShrink: 0,
                }}
              />
              <span style={{ fontSize: 12, color: 'var(--text-subtle)' }}>
                {cat.label}
              </span>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                {pct.toFixed(1)}%
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
