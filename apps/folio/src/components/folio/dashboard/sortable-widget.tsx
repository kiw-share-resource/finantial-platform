'use client'

import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { WidgetWrapper } from '@/components/folio/dashboard/widget-wrapper'

interface Props {
  id: string
  title: string
  size: 'full' | 'half' | 'inline'
  alwaysOn?: boolean
  onHide: (id: string) => void
  onResize?: (id: string) => void
  children: React.ReactNode
}

export function SortableWidget({ id, title, size, alwaysOn, onHide, onResize, children }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id })

  return (
    <WidgetWrapper
      id={id}
      title={title}
      size={size}
      alwaysOn={alwaysOn}
      onHide={onHide}
      onResize={onResize}
      dragHandle={{
        attributes,
        listeners,
        setNodeRef,
        style: {
          transform: CSS.Transform.toString(transform),
          transition,
          opacity: isDragging ? 0.6 : 1,
          zIndex: isDragging ? 20 : undefined,
        },
      }}
    >
      {children}
    </WidgetWrapper>
  )
}
