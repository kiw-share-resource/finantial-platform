import { getServerSession, type Session } from "next-auth"
import { redirect } from "next/navigation"
import { authOptions } from "@/lib/auth"

export async function getSession(): Promise<Session | null> {
  return getServerSession(authOptions)
}

export async function requireUser(): Promise<NonNullable<Session["user"]>> {
  const session = await getSession()
  if (!session?.user) redirect("/login")
  return session.user
}
