'use client'

import { useState } from 'react'
import { useTheme } from '@/components/theme-provider'
import { WIDGET_DEFINITIONS, PRESETS } from '@/lib/widgets'
import type { WidgetConfig } from '@/types'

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
      const res = await fetch('/api/settings/ai', {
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

function WidgetsTab() {
  const initialEnabled = WIDGET_DEFINITIONS.reduce<Record<string, boolean>>((acc, w) => {
    acc[w.id] = w.defaultEnabled
    return acc
  }, {})

  const [enabled, setEnabled] = useState<Record<string, boolean>>(initialEnabled)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')

  function applyPreset(preset: 'minimal' | 'balanced' | 'full') {
    const ids = new Set(PRESETS[preset])
    const next: Record<string, boolean> = {}
    WIDGET_DEFINITIONS.forEach((w) => {
      next[w.id] = ids.has(w.id)
    })
    setEnabled(next)
  }

  async function handleSave() {
    setSaving(true)
    setMessage('')
    const widgets: WidgetConfig[] = WIDGET_DEFINITIONS.map((w, i) => ({
      id: w.id,
      enabled: enabled[w.id] ?? w.defaultEnabled,
      order: i,
    }))
    try {
      const res = await fetch('/api/widgets', {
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
      {/* Presets */}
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

      {/* Widget list */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {WIDGET_DEFINITIONS.map((widget, index) => {
          const isEnabled = enabled[widget.id] ?? widget.defaultEnabled
          const isAlwaysOn = widget.alwaysOn === true
          return (
            <div
              key={widget.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                padding: '12px 16px',
                borderBottom:
                  index < WIDGET_DEFINITIONS.length - 1
                    ? '1px solid var(--border)'
                    : 'none',
                gap: 12,
              }}
            >
              {/* Drag handle (visual only) */}
              <span
                style={{
                  fontSize: 16,
                  color: 'var(--border)',
                  cursor: 'grab',
                  userSelect: 'none',
                  lineHeight: 1,
                }}
              >
                ⠿
              </span>

              {/* Name + description */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <p
                  style={{
                    fontSize: 14,
                    fontWeight: 500,
                    color: 'var(--text)',
                    margin: 0,
                  }}
                >
                  {widget.name}
                </p>
                <p
                  style={{
                    fontSize: 12,
                    color: 'var(--text-muted)',
                    margin: '2px 0 0',
                  }}
                >
                  {widget.description}
                </p>
              </div>

              {/* Toggle */}
              <button
                onClick={() => {
                  if (isAlwaysOn) return
                  setEnabled((prev) => ({ ...prev, [widget.id]: !prev[widget.id] }))
                }}
                aria-label={`Toggle ${widget.name}`}
                title={isAlwaysOn ? 'Always on' : undefined}
                style={{
                  position: 'relative',
                  width: 36,
                  height: 20,
                  borderRadius: 9999,
                  border: 'none',
                  cursor: isAlwaysOn ? 'not-allowed' : 'pointer',
                  backgroundColor: isEnabled
                    ? 'var(--text-subtle)'
                    : 'var(--border)',
                  transition: 'background-color 0.2s ease',
                  padding: 0,
                  flexShrink: 0,
                  opacity: isAlwaysOn ? 0.5 : 1,
                }}
              >
                <span
                  style={{
                    position: 'absolute',
                    top: 2,
                    left: isEnabled ? 18 : 2,
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    backgroundColor: 'var(--card)',
                    transition: 'left 0.2s ease',
                  }}
                />
              </button>
            </div>
          )
        })}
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
