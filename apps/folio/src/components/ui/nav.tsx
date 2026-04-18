'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ThemeToggle } from '@/components/ui/theme-toggle'

const navLinks = [
  { href: '/', label: 'Dashboard' },
  { href: '/accounts', label: 'Accounts' },
  { href: '/investments', label: 'Investments' },
  { href: '/upload', label: 'Upload' },
  { href: '/settings', label: 'Settings' },
]

export function Nav() {
  const pathname = usePathname()
  const { data: session, status } = useSession()

  if (status !== 'authenticated') {
    return null
  }

  const initial = session?.user?.name
    ? session.user.name.charAt(0).toUpperCase()
    : session?.user?.email
      ? session.user.email.charAt(0).toUpperCase()
      : '?'

  return (
    <nav
      style={{
        borderBottom: '1px solid var(--border)',
        backgroundColor: 'var(--bg)',
        padding: '0 20px',
      }}
    >
      <div
        style={{
          maxWidth: 896,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          height: 52,
          gap: 0,
        }}
      >
        {/* Brand */}
        <span
          style={{
            fontWeight: 600,
            fontSize: 16,
            letterSpacing: -0.5,
            color: 'var(--text)',
            marginRight: 32,
          }}
        >
          folio
        </span>

        {/* Nav links */}
        <div style={{ display: 'flex', gap: 24, flex: 1, height: '100%' }}>
          {navLinks.map(({ href, label }) => {
            const isActive =
              href === '/' ? pathname === '/' : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: 14,
                  fontWeight: isActive ? 500 : 400,
                  color: isActive ? 'var(--text)' : 'var(--text-muted)',
                  textDecoration: 'none',
                  borderBottom: isActive
                    ? '1.5px solid var(--text)'
                    : '1.5px solid transparent',
                  marginBottom: -1,
                  transition: 'color 0.15s ease',
                }}
              >
                {label}
              </Link>
            )
          })}
        </div>

        {/* Right side: toggle + avatar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <ThemeToggle />
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: '50%',
              backgroundColor: 'var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              fontWeight: 600,
              color: 'var(--text-subtle)',
            }}
          >
            {initial}
          </div>
        </div>
      </div>
    </nav>
  )
}
