import Link from 'next/link'
import { formatThb } from '@/lib/currency'

interface AccountCardProps {
  id: string
  name: string
  balance: number
  platformName: string
  platformColor: string
  type: string
  lastUpdated: string | null
  creditLimit?: number | null
  dueDate?: string | null
}

export function AccountCard({
  id,
  name,
  balance,
  platformName,
  platformColor,
  type,
  lastUpdated,
  creditLimit,
  dueDate,
}: AccountCardProps) {
  const isCreditCard = type === 'credit_card'
  const utilization =
    isCreditCard && creditLimit && creditLimit > 0
      ? Math.min(100, Math.round((Math.abs(balance) / creditLimit) * 100))
      : null

  const formattedDate = lastUpdated
    ? new Date(lastUpdated).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : null

  const formattedDue = dueDate
    ? new Date(dueDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
      })
    : null

  return (
    <Link href={`/accounts/${id}`} style={{ textDecoration: 'none', display: 'block' }}>
      <div
        className="card"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          cursor: 'pointer',
          transition: 'border-color 0.15s ease',
        }}
      >
        {/* Top row: badge + name + balance */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          {/* Platform badge */}
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: '10px',
              backgroundColor: platformColor,
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span
              style={{
                fontSize: '13px',
                fontWeight: 700,
                color: '#fff',
                lineHeight: 1,
              }}
            >
              {platformName.charAt(0).toUpperCase()}
            </span>
          </div>

          {/* Name + last updated */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <p
              style={{
                fontSize: '14px',
                fontWeight: 500,
                color: 'var(--text)',
                margin: 0,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {name}
            </p>
            {formattedDate && (
              <p
                style={{
                  fontSize: '11px',
                  color: 'var(--text-muted)',
                  margin: '2px 0 0',
                }}
              >
                Updated {formattedDate}
              </p>
            )}
          </div>

          {/* Balance */}
          <p
            style={{
              fontSize: '15px',
              fontWeight: 500,
              color: 'var(--text)',
              margin: 0,
              flexShrink: 0,
            }}
          >
            {formatThb(balance)}
          </p>
        </div>

        {/* Credit card extras */}
        {isCreditCard && utilization !== null && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {/* Utilization bar */}
            <div
              style={{
                height: '3px',
                borderRadius: '2px',
                backgroundColor: 'var(--border)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  height: '100%',
                  width: `${utilization}%`,
                  backgroundColor: 'var(--negative)',
                  borderRadius: '2px',
                  transition: 'width 0.3s ease',
                }}
              />
            </div>

            {/* Utilization text + due date */}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: '11px', color: 'var(--negative)' }}>
                {utilization}% used
              </span>
              {formattedDue && (
                <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                  Due {formattedDue}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </Link>
  )
}
