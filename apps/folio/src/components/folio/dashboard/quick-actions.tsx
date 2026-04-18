'use client'

import Link from 'next/link'

const ACTIONS = [
  {
    href: '/upload',
    label: 'Upload Statement',
    description: 'Import transactions from a bank or broker PDF',
  },
  {
    href: '/investments',
    label: 'Add Investment',
    description: 'Record a new holding or portfolio position',
  },
  {
    href: '/accounts',
    label: 'Add Account',
    description: 'Connect a savings, cash, or credit account',
  },
]

export function QuickActions() {
  return (
    <div className="flex flex-col gap-2.5">
      {ACTIONS.map(({ href, label, description }) => (
        <Link key={href} href={href} className="card block hover:opacity-80 transition-opacity">
          <p className="text-sm font-medium" style={{ color: 'var(--text)' }}>
            {label}
          </p>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            {description}
          </p>
        </Link>
      ))}
    </div>
  )
}
