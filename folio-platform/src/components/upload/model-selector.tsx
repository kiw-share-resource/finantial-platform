'use client'

interface ModelSelectorProps {
  models: string[]
  selected: string
  onSelect: (model: string) => void
}

export function ModelSelector({ models, selected, onSelect }: ModelSelectorProps) {
  return (
    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
      {models.map((model) => (
        <button
          key={model}
          onClick={() => onSelect(model)}
          className={`pill ${selected === model ? 'pill-active' : 'pill-inactive'}`}
          style={{ cursor: 'pointer', border: 'none' }}
        >
          {model}
        </button>
      ))}
    </div>
  )
}
