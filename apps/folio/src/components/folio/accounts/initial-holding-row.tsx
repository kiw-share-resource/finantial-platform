'use client'

import { useState } from 'react'
import { formatCurrency } from '@/lib/currency'
import { HoldingEditForm, type HoldingEditable } from '@/components/folio/accounts/holding-edit-form'

interface Props {
  holding: HoldingEditable
  isFirst: boolean
  onSave: (id: string, patch: { quantity: number; costBasis: number; assetName: string; assetSymbol: string }) => Promise<string | null>
  onDelete: (id: string) => Promise<void> | void
}

export type InitialHoldingRowData = HoldingEditable

export function InitialHoldingRow({ holding, isFirst, onSave, onDelete }: Props) {
  const [editing, setEditing] = useState(false)

  async function handleSave(id: string, patch: { quantity: number; costBasis: number; assetName: string; assetSymbol: string }) {
    const err = await onSave(id, patch)
    if (!err) setEditing(false)
    return err
  }

  return (
    <div style={{ padding: '8px 0', borderTop: isFirst ? 'none' : '1px solid var(--border)' }}>
      {editing ? (
        <HoldingEditForm holding={holding} onSave={handleSave} onCancel={() => setEditing(false)} />
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>
              <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--text)' }}>{holding.assetSymbol}</span>
              <span style={{ fontSize: 10, color: 'var(--text-muted)', marginLeft: 8 }}>{holding.quantity} shares · {holding.currency}</span>
            </div>
            {holding.assetName && holding.assetName !== holding.assetSymbol && (
              <p style={{ fontSize: 10, color: 'var(--text-muted)', margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{holding.assetName}</p>
            )}
          </div>
          <span style={{ fontSize: 12, color: 'var(--text)' }}>{formatCurrency(holding.costBasis, holding.currency)}</span>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginLeft: 8 }}>
            <button
              onClick={() => setEditing(true)}
              style={{ fontSize: 10, color: 'var(--text-muted)', background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '4px 10px', cursor: 'pointer' }}
            >Edit</button>
            <button
              onClick={() => onDelete(holding.id)}
              style={{ fontSize: 10, color: 'var(--negative)', background: 'none', border: '1px solid var(--border)', borderRadius: 4, padding: '4px 10px', cursor: 'pointer' }}
            >Remove</button>
          </div>
        </div>
      )}
    </div>
  )
}
