'use client'

export interface SegmentOption<T extends string> {
  value: T
  label: string
}

export interface SegmentedControlProps<T extends string> {
  options: SegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  ariaLabel?: string
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentedControlProps<T>) {
  return (
    <>
      <style>{`
        .seg-ctrl { display: inline-flex; gap: 2px; background: var(--section-bg); padding: 2px; border-radius: 6px; border: 1px solid var(--border); }
        .seg-btn { border: none; border-radius: 4px; padding: 5px 12px; min-height: 28px; min-width: 40px; cursor: pointer; font-size: 12px; font-weight: 400; line-height: 1; background: transparent; color: var(--text-muted); transition: background 0.1s, color 0.1s; }
        .seg-btn:hover:not([aria-checked="true"]) { background: color-mix(in srgb, var(--text) 6%, transparent); color: var(--text); }
        .seg-btn:focus-visible { outline: 2px solid var(--positive); outline-offset: 1px; }
        .seg-btn[aria-checked="true"] { background: var(--card); color: var(--text); font-weight: 500; cursor: default; border: 1px solid var(--border); }
        .seg-btn:active:not([aria-checked="true"]) { background: color-mix(in srgb, var(--text) 10%, transparent); }
      `}</style>
      <div role="radiogroup" aria-label={ariaLabel} className="seg-ctrl">
        {options.map((opt) => {
          const active = opt.value === value
          return (
            <button
              key={opt.value}
              role="radio"
              aria-checked={active}
              onClick={() => onChange(opt.value)}
              className="seg-btn"
            >
              {opt.label}
            </button>
          )
        })}
      </div>
    </>
  )
}
