import Link from "next/link"

type Props = {
  href: string
  title: string
  subtitle: string
  tags: string[]
}

export function AppCard({ href, title, subtitle, tags }: Props) {
  return (
    <Link
      href={href}
      style={{
        display: "block",
        borderRadius: 12,
        border: "1px solid var(--border, #D9D5CC)",
        background: "var(--surface, #FFFFFF)",
        padding: 32,
        textDecoration: "none",
        color: "inherit",
        transition: "border-color 200ms ease",
      }}
    >
      <h2 style={{ fontSize: 20, fontWeight: 500, marginBottom: 4 }}>{title}</h2>
      <p style={{ fontSize: 14, color: "var(--muted, #7a7367)", marginBottom: 24 }}>{subtitle}</p>
      <ul style={{ display: "flex", flexWrap: "wrap", gap: 8, fontSize: 12, color: "var(--muted, #7a7367)", listStyle: "none", padding: 0 }}>
        {tags.map((t) => (
          <li
            key={t}
            style={{
              borderRadius: 9999,
              border: "1px solid var(--border, #D9D5CC)",
              padding: "4px 12px",
            }}
          >
            {t}
          </li>
        ))}
      </ul>
      <div style={{ marginTop: 24, fontSize: 14 }}>open →</div>
    </Link>
  )
}
