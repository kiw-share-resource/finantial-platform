import { getToken } from "next-auth/jwt"
import { NextRequest, NextResponse } from "next/server"

// /api/strategy/* is proxied to the strategy-api backend. The backend itself
// is the authorization boundary (Phase 4b-4 will add JWT validation there);
// including the path here keeps Next.js middleware from blocking the WS
// handshake with a 307 → /login redirect before the rewrite fires.
const PUBLIC_PATHS = ["/login", "/api/auth", "/api/strategy"]

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl

  // Allow WebSocket upgrades through without auth
  const upgrade = req.headers.get("upgrade")
  if (upgrade === "websocket" && pathname.startsWith("/api/strategy")) {
    return NextResponse.next()
  }

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next()
  }

  if (pathname.startsWith("/_next") || pathname.startsWith("/favicon")) {
    return NextResponse.next()
  }

  const token = await getToken({ req, secret: process.env.NEXTAUTH_SECRET })

  if (!token) {
    const loginUrl = new URL("/login", req.url)
    loginUrl.searchParams.set("callbackUrl", pathname)
    return NextResponse.redirect(loginUrl)
  }

  return NextResponse.next()
}

export const matcher = ["/((?!_next/static|_next/image|favicon.ico).*)"]
