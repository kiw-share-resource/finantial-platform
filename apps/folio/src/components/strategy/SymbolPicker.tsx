'use client'

export interface SymbolPickerProps {
  symbols: string[]
  current: string
  onChange: (symbol: string) => void
}

export function SymbolPicker({ symbols, current, onChange }: SymbolPickerProps) {
  return (
    <select
      value={current}
      onChange={(e) => onChange(e.target.value)}
      style={{
        border: 'none',
        borderRadius: 4,
        padding: '4px 10px',
        cursor: 'pointer',
        fontSize: 12,
        fontWeight: 600,
        background: 'var(--accent, #26a69a)',
        color: '#fff',
        appearance: 'none',
        WebkitAppearance: 'none',
        MozAppearance: 'none',
      }}
    >
      {symbols.map((s) => (
        <option key={s} value={s}>
          {s}
        </option>
      ))}
    </select>
  )
}
