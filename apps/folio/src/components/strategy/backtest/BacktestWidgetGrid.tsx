'use client'

import { useEffect, useState, type ReactNode } from 'react'
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy } from '@dnd-kit/sortable'
import { SortableWidget } from '@/components/folio/dashboard/sortable-widget'
import { BACKTEST_WIDGET_DEFINITIONS, buildDefaultBacktestConfigs, mergeBacktestConfigs } from '@/lib/backtest-widgets'
import type { WidgetConfig } from '@/types'

export interface BacktestWidgetGridProps {
  renderChildren: (id: string) => ReactNode
}

export function BacktestWidgetGrid({ renderChildren }: BacktestWidgetGridProps) {
  const [configs, setConfigs] = useState<WidgetConfig[]>(buildDefaultBacktestConfigs)
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor))

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const r = await fetch('/api/folio/backtest-widgets')
        if (!r.ok) return
        const body = await r.json()
        if (!cancelled && Array.isArray(body.widgets) && body.widgets.length > 0) {
          setConfigs(mergeBacktestConfigs(body.widgets))
        }
      } catch {/* noop — defaults already in place */}
    })()
    return () => { cancelled = true }
  }, [])

  function persist(next: WidgetConfig[]) {
    setConfigs(next)
    void fetch('/api/folio/backtest-widgets', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ widgets: next, preset: 'custom' }),
    })
  }

  function onHide(id: string) {
    persist(configs.map((c) => (c.id === id ? { ...c, enabled: false } : c)))
  }

  function onResize(id: string) {
    const def = BACKTEST_WIDGET_DEFINITIONS.find((d) => d.id === id)
    if (!def) return
    persist(configs.map((c) => {
      if (c.id !== id) return c
      const current = c.size ?? def.size
      const nextSize = current === 'full' ? 'half' : 'full'
      return { ...c, size: nextSize }
    }))
  }

  function onDragEnd(e: DragEndEvent) {
    const { active, over } = e
    if (!over || active.id === over.id) return
    const oldI = configs.findIndex((c) => c.id === active.id)
    const newI = configs.findIndex((c) => c.id === over.id)
    if (oldI < 0 || newI < 0) return
    persist(arrayMove(configs, oldI, newI).map((c, i) => ({ ...c, order: i })))
  }

  const visible = configs.filter((c) => c.enabled)

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <SortableContext items={visible.map((c) => c.id)} strategy={rectSortingStrategy}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
          {visible.map((c) => {
            const def = BACKTEST_WIDGET_DEFINITIONS.find((d) => d.id === c.id)
            if (!def) return null
            const size = c.size ?? def.size
            return (
              <SortableWidget
                key={c.id}
                id={c.id}
                title={def.name}
                size={size}
                alwaysOn={def.alwaysOn}
                onHide={onHide}
                onResize={onResize}
              >
                {renderChildren(c.id)}
              </SortableWidget>
            )
          })}
        </div>
      </SortableContext>
    </DndContext>
  )
}
