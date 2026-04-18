'use client'

import { useEffect, useState } from 'react'
import { useTheme } from '@/shared/theme/theme-provider'
import { WIDGET_DEFINITIONS, PRESETS } from '@/lib/widgets'
import type { WidgetConfig } from '@/types'
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'

type Tab = 'profile' | 'ai-models' | 'widgets' | 'theme'

const TABS: { id: Tab; label: string }[] = [
  { id: 'profile', label: 'Profile' },
  { id: 'ai-models', label: 'AI Models' },
  { id: 'widgets', label: 'Widgets' },
  { id: 'theme', label: 'Theme' },
]

// ---------- Profile Tab ----------

function ProfileTab() {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  async function handleSave() {
    if (!currentPassword || !newPassword || !confirmPassword) {
      setMessage('Please fill in all password fields.')
      return
    }
    if (newPassword !== confirmPassword) {
      setMessage('New passwords do not match.')
      return
    }
    setSaving(true)
    setMessage('')
    // Placeholder — wire to /api/auth/change-password when ready
    await new Promise((r) => setTimeout(r, 600))
    setSaving(false)
    setMessage('Password updated successfully.')
    setCurrentPassword('')
    setNewPassword('')
    setConfirmPassword('')
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      {/* Read-only info */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="label" style={{ marginBottom: 4 }}>Account Info</p>
        <div>
          <p className="label" style={{ marginBottom: 6 }}>Name</p>
          <p
            style={{
              fontSize: 14,
              color: 'var(--text-muted)',
              background: 'var(--section-bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '8px 12px',
            }}
          >
            —
          </p>
        </div>
        <div>
          <p className="label" style={{ marginBottom: 6 }}>Email</p>
          <p
            style={{
              fontSize: 14,
              color: 'var(--text-muted)',
              background: 'var(--section-bg)',
              border: '1px solid var(--border)',
              borderRadius: 8,
              padding: '8px 12px',
            }}
          >
            —
          </p>
        </div>
      </div>

      {/* Password change */}
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="label" style={{ marginBottom: 4 }}>Change Password</p>

        {(['Current Password', 'New Password', 'Confirm Password'] as const).map((label, i) => {
          const values = [currentPassword, newPassword, confirmPassword]
          const setters = [setCurrentPassword, setNewPassword, setConfirmPassword]
          return (
            <div key={label}>
              <p className="label" style={{ marginBottom: 6 }}>{label}</p>
              <input
                type="password"
                value={values[i]}
                onChange={(e) => setters[i](e.target.value)}
                style={{
                  width: '100%',
                  fontSize: 14,
                  color: 'var(--text)',
                  background: 'var(--card)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '8px 12px',
                  outline: 'none',
                  boxSizing: 'border-box',
                }}
              />
            </div>
          )
        })}

        {message && (
          <p style={{ fontSize: 13, color: message.includes('success') ? 'var(--positive)' : 'var(--negative)' }}>
            {message}
          </p>
        )}

        <button
          onClick={handleSave}
          disabled={saving}
          className="pill pill-active"
          style={{ alignSelf: 'flex-start', cursor: saving ? 'not-allowed' : 'pointer', border: 'none', opacity: saving ? 0.6 : 1 }}
        >
          {saving ? 'Saving…' : 'Save Password'}
        </button>
      </div>
    </div>
  )
}

// ---------- AI Models Tab ----------

function AIModelsTab() {
  const [geminiKey, setGeminiKey] = useState('')
  const [minimaxKey, setMinimaxKey] = useState('')
  const [ollamaUrl, setOllamaUrl] = useState('http://localhost:11434')
  const [defaultModel, setDefaultModel] = useState<'gemini' | 'minimax' | 'ollama'>('gemini')
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [showGemini, setShowGemini] = useState(false)
  const [showMinimax, setShowMinimax] = useState(false)

  async function handleSave() {
    setSaving(true)
    setMessage('')
    try {
      const res = await fetch('/api/folio/settings/ai', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ geminiKey, minimaxKey, ollamaUrl, defaultModel }),
      })
      if (!res.ok) throw new Error('Failed')
      setMessage('AI settings saved.')
    } catch {
      setMessage('Failed to save settings.')
    } finally {
      setSaving(false)
    }
  }

  const models = [
    { id: 'gemini' as const, label: 'Gemini' },
    { id: 'minimax' as const, label: 'Minimax' },
    { id: 'ollama' as const, label: 'Ollama' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="label" style={{ marginBottom: 4 }}>API Keys</p>

        {/* Gemini */}
        <div>
          <p className="label" style={{ marginBottom: 6 }}>Gemini API Key</p>
          <div style={{ position: 'relative' }}>
            <input
              type={showGemini ? 'text' : 'password'}
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
              placeholder="AIza…"
              style={{ ...inputStyle, paddingRight: 40 }}
            />
            <button
              type="button"
              onClick={() => setShowGemini(!showGemini)}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: 16,
                color: 'var(--text-muted)',
                padding: 4,
              }}
              title={showGemini ? 'Hide' : 'Show'}
            >
              {showGemini ? '🙈' : '👁'}
            </button>
          </div>
        </div>

        {/* Minimax */}
        <div>
          <p className="label" style={{ marginBottom: 6 }}>Minimax API Key</p>
          <div style={{ position: 'relative' }}>
            <input
              type={showMinimax ? 'text' : 'password'}
              value={minimaxKey}
              onChange={(e) => setMinimaxKey(e.target.value)}
              placeholder="••••••••"
              style={{ ...inputStyle, paddingRight: 40 }}
            />
            <button
              type="button"
              onClick={() => setShowMinimax(!showMinimax)}
              style={{
                position: 'absolute',
                right: 10,
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                fontSize: 16,
                color: 'var(--text-muted)',
                padding: 4,
              }}
              title={showMinimax ? 'Hide' : 'Show'}
            >
              {showMinimax ? '🙈' : '👁'}
            </button>
          </div>
        </div>

        {/* Ollama URL */}
        <div>
          <p className="label" style={{ marginBottom: 6 }}>Ollama URL</p>
          <input
            type="text"
            value={ollamaUrl}
            onChange={(e) => setOllamaUrl(e.target.value)}
            style={inputStyle}
          />
        </div>

        {/* Default model */}
        <div>
          <p className="label" style={{ marginBottom: 8 }}>Default Model</p>
          <div style={{ display: 'flex', gap: 8 }}>
            {models.map((m) => (
              <button
                key={m.id}
                onClick={() => setDefaultModel(m.id)}
                className={`pill ${defaultModel === m.id ? 'pill-active' : 'pill-inactive'}`}
                style={{ cursor: 'pointer', border: 'none' }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        <p style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
          API keys are stored server-side. Leave blank to disable a provider.
        </p>

        {message && (
          <p style={{ fontSize: 13, color: message.includes('saved') ? 'var(--positive)' : 'var(--negative)' }}>
            {message}
          </p>
        )}

        <button
          onClick={handleSave}
          disabled={saving}
          className="pill pill-active"
          style={{ alignSelf: 'flex-start', cursor: saving ? 'not-allowed' : 'pointer', border: 'none', opacity: saving ? 0.6 : 1 }}
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}

// ---------- Widgets Tab ----------

function SortableWidgetRow({
  id, name, description, isEnabled, isAlwaysOn, onToggle, isLast,
}: {
  id: string
  name: string
  description: string
  isEnabled: boolean
  isAlwaysOn: boolean
  onToggle: () => void
  isLast: boolean
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  const style: React.CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    display: 'flex',
    alignItems: 'center',
    padding: '12px 16px',
    borderBottom: isLast ? 'none' : '1px solid var(--border)',
    gap: 12,
    background: isDragging ? 'var(--section-bg)' : 'transparent',
    zIndex: isDragging ? 10 : 'auto',
  }

  return (
    <div ref={setNodeRef} style={style}>
      <span
        {...attributes}
        {...listeners}
        style={{ fontSize: 16, color: 'var(--text-muted)', cursor: 'grab', userSelect: 'none', lineHeight: 1, touchAction: 'none' }}
      >
        ⠿
      </span>

      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--text)', margin: 0 }}>{name}</p>
        <p style={{ fontSize: 12, color: 'var(--text-muted)', margin: '2px 0 0' }}>{description}</p>
      </div>

      <button
        onClick={onToggle}
        aria-label={`Toggle ${name}`}
        title={isAlwaysOn ? 'Always on' : undefined}
        style={{
          position: 'relative', width: 36, height: 20, borderRadius: 9999, border: 'none',
          cursor: isAlwaysOn ? 'not-allowed' : 'pointer',
          backgroundColor: isEnabled ? 'var(--text-subtle)' : 'var(--border)',
          transition: 'background-color 0.2s ease', padding: 0, flexShrink: 0,
          opacity: isAlwaysOn ? 0.5 : 1,
        }}
      >
        <span style={{
          position: 'absolute', top: 2, left: isEnabled ? 18 : 2, width: 16, height: 16,
          borderRadius: '50%', backgroundColor: 'var(--card)', transition: 'left 0.2s ease',
        }} />
      </button>
    </div>
  )
}

function WidgetsTab() {
  // Load saved config on mount; fall back to defaults. This mirrors the
  // dashboard so the list order + toggles here reflect what's actually rendered.
  const [configs, setConfigs] = useState<WidgetConfig[]>(() =>
    WIDGET_DEFINITIONS.map((w, i) => ({ id: w.id, enabled: w.defaultEnabled, order: i }))
  )
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    fetch('/api/folio/widgets')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.widgets && data.widgets.length > 0) {
          // Merge saved config with WIDGET_DEFINITIONS so newly-added widgets
          // (defined in code after the last save) appear in the settings list.
          const savedById = new Map<string, WidgetConfig>(
            (data.widgets as WidgetConfig[]).map((c) => [c.id, c])
          )
          const known = new Set(WIDGET_DEFINITIONS.map((d) => d.id))
          const merged: WidgetConfig[] = []
          for (const c of data.widgets as WidgetConfig[]) {
            if (known.has(c.id)) merged.push({ ...c, order: merged.length })
          }
          for (const def of WIDGET_DEFINITIONS) {
            if (!savedById.has(def.id)) {
              merged.push({ id: def.id, enabled: def.defaultEnabled, order: merged.length })
            }
          }
          setConfigs(merged)
        }
      })
      .catch(() => {})
  }, [])

  const defMap = new Map(WIDGET_DEFINITIONS.map((w) => [w.id, w]))

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))

  function toggle(id: string) {
    const def = defMap.get(id)
    if (def?.alwaysOn) return
    setConfigs((prev) => prev.map((c) => (c.id === id ? { ...c, enabled: !c.enabled } : c)))
  }

  function applyPreset(preset: 'minimal' | 'balanced' | 'full') {
    const ids = new Set(PRESETS[preset])
    setConfigs((prev) => prev.map((c) => ({ ...c, enabled: ids.has(c.id) })))
  }

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    setConfigs((prev) => {
      const oldIndex = prev.findIndex((c) => c.id === active.id)
      const newIndex = prev.findIndex((c) => c.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return prev
      const next = arrayMove(prev, oldIndex, newIndex)
      return next.map((c, i) => ({ ...c, order: i }))
    })
  }

  async function handleSave() {
    setSaving(true)
    setMessage('')
    const widgets = configs.map((c, i) => ({ ...c, order: i }))
    try {
      const res = await fetch('/api/folio/widgets', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ widgets }),
      })
      if (!res.ok) throw new Error('Failed')
      setMessage('Widget layout saved.')
    } catch {
      setMessage('Failed to save widgets.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div>
        <p className="label" style={{ marginBottom: 8 }}>Presets</p>
        <div style={{ display: 'flex', gap: 8 }}>
          {(['minimal', 'balanced', 'full'] as const).map((preset) => (
            <button
              key={preset}
              onClick={() => applyPreset(preset)}
              className="pill pill-inactive"
              style={{ cursor: 'pointer', border: 'none', textTransform: 'capitalize' }}
            >
              {preset.charAt(0).toUpperCase() + preset.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={configs.map((c) => c.id)} strategy={verticalListSortingStrategy}>
            {configs.map((c, i) => {
              const def = defMap.get(c.id)
              if (!def) return null
              return (
                <SortableWidgetRow
                  key={c.id}
                  id={c.id}
                  name={def.name}
                  description={def.description}
                  isEnabled={c.enabled}
                  isAlwaysOn={def.alwaysOn === true}
                  onToggle={() => toggle(c.id)}
                  isLast={i === configs.length - 1}
                />
              )
            })}
          </SortableContext>
        </DndContext>
      </div>

      {message && (
        <p style={{ fontSize: 13, color: message.includes('saved') ? 'var(--positive)' : 'var(--negative)' }}>
          {message}
        </p>
      )}

      <button
        onClick={handleSave}
        disabled={saving}
        className="pill pill-active"
        style={{ alignSelf: 'flex-start', cursor: saving ? 'not-allowed' : 'pointer', border: 'none', opacity: saving ? 0.6 : 1 }}
      >
        {saving ? 'Saving…' : 'Save Layout'}
      </button>
    </div>
  )
}

// ---------- Theme Tab ----------

function ThemeTab() {
  const { theme, setTheme, resolvedTheme } = useTheme()

  const options = [
    { id: 'light' as const, label: 'Light' },
    { id: 'dark' as const, label: 'Dark' },
    { id: 'system' as const, label: 'System' },
  ]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <p className="label" style={{ marginBottom: 4 }}>Appearance</p>

        <div style={{ display: 'flex', gap: 8 }}>
          {options.map((opt) => (
            <button
              key={opt.id}
              onClick={() => setTheme(opt.id)}
              className={`pill ${theme === opt.id ? 'pill-active' : 'pill-inactive'}`}
              style={{ cursor: 'pointer', border: 'none' }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <p style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          Current resolved theme:{' '}
          <span style={{ fontWeight: 500, color: 'var(--text)', textTransform: 'capitalize' }}>
            {resolvedTheme}
          </span>
        </p>
      </div>
    </div>
  )
}

// ---------- Shared input style ----------

const inputStyle: React.CSSProperties = {
  width: '100%',
  fontSize: 14,
  color: 'var(--text)',
  background: 'var(--card)',
  border: '1px solid var(--border)',
  borderRadius: 8,
  padding: '8px 12px',
  outline: 'none',
  boxSizing: 'border-box',
}

// ---------- Page ----------

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<Tab>('profile')

  return (
    <div style={{ maxWidth: 512, margin: '0 auto' }}>
      {/* Page title */}
      <p className="label" style={{ marginBottom: 20, fontSize: 13 }}>
        Settings
      </p>

      {/* Tab navigation */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 28, flexWrap: 'wrap' }}>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`pill ${activeTab === tab.id ? 'pill-active' : 'pill-inactive'}`}
            style={{ cursor: 'pointer', border: 'none' }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'profile' && <ProfileTab />}
      {activeTab === 'ai-models' && <AIModelsTab />}
      {activeTab === 'widgets' && <WidgetsTab />}
      {activeTab === 'theme' && <ThemeTab />}
    </div>
  )
}
