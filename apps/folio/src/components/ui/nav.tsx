'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from 'next-auth/react'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { AppSwitcher } from '@/components/ui/app-switcher'

type NavLink = { href: string; label: string; exact?: boolean }

type Props = {
  /** Which app owns this nav — drives the AppSwitcher indicator. */
  currentApp: 'folio' | 'strategy'
  /** Section-specific links shown in the middle of the bar. */
  links: NavLink[]
  /** Max inner width; keeps folio narrow and strategy wide. */
  maxWidth?: number
}

/**
 * Single top navigation bar. One bar, not two.
 *
 * Layout:  [ ◆ logo | AppSwitcher ]  [ section links ]  [ theme | avatar ]
 * - Logo links to "/" (landing) so users can always get back.
 * - AppSwitcher gives one-click jump between folio and strategy.
 * - Section links adapt per-app.
 * - Right side: theme toggle + user initial.
 *
 * Accessibility: semantic <nav>, aria-current on active link,
 *                aria-label via AppSwitcher, focus-visible inherits from globals.
 */
export function Nav({ currentApp, links, maxWidth = 960 }: Props) {
  const pathname = usePathname()
  const { data: session, status } = useSession()

  if (status !== 'authenticated') return null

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
          maxWidth,
          margin: '0 auto',
          display: 'flex',
          alignItems: 'center',
          height: 56,
          gap: 24,
        }}
      >
        {/* Left cluster: logo + app switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
          <Link
            href="/"
            aria-label="Home"
            style={{
              fontSize: 15,
              fontWeight: 500,
              letterSpacing: '0.01em',
              color: 'var(--text)',
              textDecoration: 'none',
            }}
          >
            ◆ financial-platform
          </Link>
          <AppSwitcher current={currentApp} />
        </div>

        {/* Middle: section links */}
        <div style={{ display: 'flex', gap: 20, flex: 1, height: '100%', alignItems: 'stretch' }}>
          {links.map(({ href, label, exact }) => {
            const isActive = exact ? pathname === href : pathname.startsWith(href)
            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? 'page' : undefined}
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

        {/* Right cluster: theme + avatar */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <ThemeToggle />
          <div
            aria-label={session?.user?.email ?? 'user'}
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
