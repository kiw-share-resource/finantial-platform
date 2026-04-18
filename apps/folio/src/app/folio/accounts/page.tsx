'use client'

import { useEffect, useState } from 'react'
import { AccountCard } from '@/components/folio/accounts/account-card'
import { CreateAccountModal } from '@/components/folio/accounts/create-account-modal'
import { formatThb } from '@/lib/currency'

interface Platform {
  id: string
  name: string
  type: string
  brandColor: string
}

interface Account {
  id: string
  name: string
  balance: number
  type: string
  lastUpdated: string | null
  creditLimit: number | null
  dueDate: string | null
  platform: Platform
}

export default function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)

  async function handleDelete(id: string) {
    await fetch(`/api/accounts/${id}`, { method: 'DELETE' })
    loadAccounts()
  }

  function loadAccounts() {
    fetch('/api/folio/accounts')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data)) setAccounts(data)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    loadAccounts()
  }, [])

  const bankAccounts = accounts.filter((a) => a.type === 'savings')
  const creditCards = accounts.filter((a) => a.type === 'credit_card')
  const investmentAccounts = accounts.filter((a) => a.platform.type === 'investment')

  const totalCash = bankAccounts.reduce((sum, a) => sum + a.balance, 0)
  const totalInvestment = investmentAccounts.reduce((sum, a) => sum + a.balance, 0)
  const totalCredit = creditCards.reduce((sum, a) => sum + a.balance, 0)
  const totalAll = totalCash + totalInvestment + totalCredit

  if (loading) {
    return (
      <div style={{ paddingTop: '40px', textAlign: 'center' }}>
        <p style={{ color: 'var(--text-muted)', fontSize: '14px' }}>Loading…</p>
      </div>
    )
  }

  return (
    <div style={{ maxWidth: '600px', margin: '0 auto' }}>
      {showCreate && (
        <CreateAccountModal
          onClose={() => setShowCreate(false)}
          onCreated={() => loadAccounts()}
        />
      )}

      {/* Header */}
      <div style={{ marginBottom: '28px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h1 style={{ fontSize: 20, fontWeight: 600, color: 'var(--text)', margin: 0 }}>
            Accounts
          </h1>
          <button
            onClick={() => setShowCreate(true)}
            className="pill pill-active"
            style={{ border: 'none', cursor: 'pointer', fontSize: 12 }}
          >
            + Add account
          </button>
        </div>

        {/* Summary card */}
        <div className="card">
          <p className="label" style={{ marginBottom: 8 }}>Total</p>
          <p style={{ fontSize: 28, fontWeight: 300, color: 'var(--text)', margin: '0 0 12px', letterSpacing: '-0.5px' }}>
            {formatThb(totalAll)}
          </p>
          <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap' }}>
            {totalCash > 0 && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, margin: '0 0 2px' }}>Cash</p>
                <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--positive)', margin: 0 }}>{formatThb(totalCash)}</p>
              </div>
            )}
            {totalInvestment > 0 && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, margin: '0 0 2px' }}>Investment</p>
                <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--positive)', margin: 0 }}>{formatThb(totalInvestment)}</p>
              </div>
            )}
            {totalCredit !== 0 && (
              <div>
                <p style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: 0.5, margin: '0 0 2px' }}>Credit</p>
                <p style={{ fontSize: 14, fontWeight: 500, color: 'var(--negative)', margin: 0 }}>{formatThb(totalCredit)}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Empty state */}
      {accounts.length === 0 && (
        <div
          style={{
            textAlign: 'center',
            padding: '48px 20px',
            color: 'var(--text-muted)',
            fontSize: '14px',
          }}
        >
          No accounts yet — Upload a statement to add your first account
        </div>
      )}

      {/* Bank Accounts section */}
      {bankAccounts.length > 0 && (
        <div style={{ marginBottom: '28px' }}>
          <p className="label" style={{ marginBottom: '12px' }}>
            Bank Accounts
          </p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {bankAccounts.map((account) => (
              <AccountCard
                key={account.id}
                id={account.id}
                name={account.name}
                balance={account.balance}
                platformName={account.platform.name}
                platformColor={account.platform.brandColor}
                type={account.type}
                lastUpdated={account.lastUpdated}
                creditLimit={account.creditLimit}
                dueDate={account.dueDate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </div>
      )}

      {/* Credit Cards section */}
      {creditCards.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <p className="label" style={{ marginBottom: 12 }}>Credit Cards</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {creditCards.map((account) => (
              <AccountCard
                key={account.id}
                id={account.id}
                name={account.name}
                balance={account.balance}
                platformName={account.platform.name}
                platformColor={account.platform.brandColor}
                type={account.type}
                lastUpdated={account.lastUpdated}
                creditLimit={account.creditLimit}
                dueDate={account.dueDate}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </div>
      )}

      {/* Investment Platforms section */}
      {investmentAccounts.length > 0 && (
        <div style={{ marginBottom: 28 }}>
          <p className="label" style={{ marginBottom: 12 }}>Investment Platforms</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {investmentAccounts.map((account) => (
              <AccountCard
                key={account.id}
                id={account.id}
                name={account.name}
                balance={account.balance}
                platformName={account.platform.name}
                platformColor={account.platform.brandColor}
                type={account.type}
                lastUpdated={account.lastUpdated}
                onDelete={handleDelete}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
