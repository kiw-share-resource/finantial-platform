function required(name: string): string {
  const v = process.env[name]
  if (!v) throw new Error(`env var ${name} is required`)
  return v
}

function optional(name: string, fallback: string): string {
  return process.env[name] ?? fallback
}

export const env = {
  DATABASE_URL: required("DATABASE_URL"),
  NEXTAUTH_SECRET: required("NEXTAUTH_SECRET"),
  NEXTAUTH_URL: process.env.NEXTAUTH_URL,
  STRATEGY_API_URL: optional("STRATEGY_API_URL", "http://localhost:8000"),
} as const

export type Env = typeof env
