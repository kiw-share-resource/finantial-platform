'use client'

import { useEffect, useState } from 'react'

interface ScanProgressProps {
  step?: number
  modelName: string
  fileName: string
  progress?: number // 0–100; if omitted, indeterminate
}

export function ScanProgress({ modelName, fileName, progress }: ScanProgressProps) {
  const [dots, setDots] = useState(1)

  useEffect(() => {
    const id = setInterval(() => {
      setDots((d) => (d % 3) + 1)
    }, 500)
    return () => clearInterval(id)
  }, [])

  const dotStr = '●'.repeat(dots) + '○'.repeat(3 - dots)

  return (
    <div style={{ padding: '24px 0' }}>
      {/* Three-dot indicator */}
      <div
        style={{
          fontSize: '18px',
          letterSpacing: '6px',
          color: 'var(--text-muted)',
          textAlign: 'center',
          marginBottom: '16px',
        }}
      >
        {dotStr}
      </div>

      {/* Model + file info */}
      <div style={{ textAlign: 'center', marginBottom: '16px' }}>
        <p style={{ color: 'var(--text)', fontSize: '13px', fontWeight: 500, margin: '0 0 4px' }}>
          {modelName}
        </p>
        <p
          style={{
            color: 'var(--text-muted)',
            fontSize: '12px',
            margin: 0,
            maxWidth: '280px',
            marginInline: 'auto',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {fileName}
        </p>
      </div>

      {/* Thin progress bar */}
      <div
        style={{
          height: '2px',
          backgroundColor: 'var(--border)',
          borderRadius: '1px',
          overflow: 'hidden',
          maxWidth: '320px',
          margin: '0 auto',
        }}
      >
        <div
          style={{
            height: '100%',
            borderRadius: '1px',
            backgroundColor: 'var(--text-subtle)',
            transition: 'width 0.3s ease',
            width: progress !== undefined ? `${progress}%` : '40%',
            ...(progress === undefined
              ? {
                  animation: 'scan-indeterminate 1.5s ease-in-out infinite',
                }
              : {}),
          }}
        />
      </div>

      <style>{`
        @keyframes scan-indeterminate {
          0%   { transform: translateX(-100%); width: 40%; }
          50%  { transform: translateX(150%); width: 40%; }
          100% { transform: translateX(150%); width: 40%; }
        }
      `}</style>
    </div>
  )
}
