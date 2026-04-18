'use client'

interface Props {
  data: number[]
  trend: 'up' | 'down'
}

export function HoldingSparkline({ data, trend }: Props) {
  if (data.length < 2) return null

  const width = 80
  const height = 32
  const padding = 2

  const min = Math.min(...data)
  const max = Math.max(...data)
  const range = max - min || 1

  const xs = data.map((_, i) => padding + (i / (data.length - 1)) * (width - padding * 2))
  const ys = data.map(v => height - padding - ((v - min) / range) * (height - padding * 2))

  const points = xs.map((x, i) => `${x},${ys[i]}`).join(' ')

  const color = trend === 'up' ? '#7A9B76' : '#C4786A'

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={{ display: 'block', overflow: 'visible' }}
      aria-hidden="true"
    >
      <polyline
        points={points}
        fill="none"
        stroke={color}
        strokeWidth={1.5}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </svg>
  )
}
