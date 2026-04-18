export { default } from "next-auth/middleware"

export const matcher = [
  "/folio/:path*",
  "/strategy/:path*",
  "/api/folio/:path*",
  "/api/strategy/:path*",
]
