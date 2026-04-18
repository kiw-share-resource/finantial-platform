'use client'

import { useCallback, useRef, useState } from 'react'

interface DropZoneProps {
  onFiles: (files: File[]) => void
  accept?: string
  platformType?: 'investment' | 'bank' | 'credit'
}

export function DropZone({ onFiles, accept, platformType }: DropZoneProps) {
  const [isDragging, setIsDragging] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  const isInvestment = platformType === 'investment'
  const hint = isInvestment ? 'Drop screenshots here' : 'Drop PDF statement here'
  const formatHint = isInvestment
    ? 'JPG, PNG — multiple photos supported'
    : 'PDF only'

  const handleFiles = useCallback(
    (files: FileList | null) => {
      if (!files || files.length === 0) return
      onFiles(Array.from(files))
    },
    [onFiles]
  )

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(true)
  }

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    handleFiles(e.dataTransfer.files)
  }

  const handleClick = () => {
    inputRef.current?.click()
  }

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    handleFiles(e.target.files)
    // Reset so same file can be re-selected
    e.target.value = ''
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label="Drop zone for file upload"
      onClick={handleClick}
      onKeyDown={(e) => e.key === 'Enter' && handleClick()}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      style={{
        border: `2px dashed ${isDragging ? 'var(--text-subtle)' : 'var(--border)'}`,
        borderRadius: '12px',
        padding: '48px 24px',
        textAlign: 'center',
        cursor: 'pointer',
        backgroundColor: isDragging ? 'var(--section-bg)' : 'transparent',
        transition: 'all 0.15s ease',
        userSelect: 'none',
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={isInvestment}
        onChange={handleInputChange}
        style={{ display: 'none' }}
      />

      <div style={{ marginBottom: '12px' }}>
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="var(--text-muted)"
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ margin: '0 auto' }}
        >
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
      </div>

      <p style={{ color: 'var(--text)', fontSize: '14px', fontWeight: 500, margin: '0 0 6px' }}>
        {hint}
      </p>
      <p style={{ color: 'var(--text-muted)', fontSize: '12px', margin: 0 }}>
        {formatHint}
      </p>
      <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginTop: '4px' }}>
        or click to browse
      </p>
    </div>
  )
}
