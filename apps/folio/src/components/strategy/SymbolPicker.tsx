'use client'

export interface SymbolPickerProps {
  symbols: string[]
  current: string
  onChange: (symbol: string) => void
}

export function SymbolPicker({ symbols, current, onChange }: SymbolPickerProps) {
  return (
    <>
      <style>{`
        .symbol-picker {
          appearance: none; -webkit-appearance: none;
          border: 1px solid var(--border);
          border-radius: 6px;
          padding: 5px 28px 5px 10px;
          min-height: 28px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 600;
          background: var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath d='M0 0l5 6 5-6z' fill='%23888'/%3E%3C/svg%3E") no-repeat right 9px center;
          color: var(--text);
          outline: none;
          transition: border-color 0.12s;
        }
        .symbol-picker:hover { border-color: var(--text-subtle); }
        .symbol-picker:focus-visible { border-color: var(--positive); outline: 2px solid var(--positive); outline-offset: 1px; }
      `}</style>
      <select
        value={current}
        onChange={(e) => onChange(e.target.value)}
        aria-label="Select symbol"
        className="symbol-picker"
      >
        {symbols.map((s) => (
          <option key={s} value={s}>{s}</option>
        ))}
      </select>
    </>
  )
}
