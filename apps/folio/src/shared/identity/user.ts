import type { User as PrismaUser } from "@folio/db"

export type User = Pick<PrismaUser, "id" | "email" | "name" | "image">
