"use client"

import { signOut } from "next-auth/react"

export function UserMenu({ email }: { email?: string | null }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
      {email && (
        <span style={{ fontSize: 13, color: "var(--muted, #7a7367)" }}>{email}</span>
      )}
      <button
        onClick={() => signOut({ callbackUrl: "/login" })}
        style={{
          fontSize: 13,
          background: "transparent",
          border: "none",
          cursor: "pointer",
          color: "inherit",
          padding: "4px 8px",
        }}
      >
        sign out
      </button>
    </div>
  )
}
