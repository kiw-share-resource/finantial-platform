'use client'

interface Model {
  id: string
  name: string
}

interface ModelSelectorProps {
  models: Model[]
  selected: string
  onSelect: (id: string) => void
}

export function ModelSelector({ models, selected, onSelect }: ModelSelectorProps) {
  return (
    <div>
      <p className="label" style={{ marginBottom: 8 }}>AI Model</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {models.map((model) => (
          <button
            key={model.id}
            onClick={() => onSelect(model.id)}
            className={`pill ${selected === model.id ? 'pill-active' : 'pill-inactive'}`}
            style={{ cursor: 'pointer', border: 'none' }}
          >
            {model.name}
          </button>
        ))}
      </div>
    </div>
  )
}
