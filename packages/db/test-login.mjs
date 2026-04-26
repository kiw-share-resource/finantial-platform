import bcrypt from 'bcryptjs'
import { PrismaPg } from '@prisma/adapter-pg'

const adapter = new PrismaPg({ connectionString: 'postgresql://folio:folio123@localhost:5436/folio' })
const { PrismaClient } = await import('./src/generated/prisma/client.ts')
const prisma = new PrismaClient({ adapter })

const user = await prisma.user.findUnique({ where: { email: 'demo@folio.local' } })
console.log('User found:', user?.email, user?.name)
console.log('Password hash:', user?.passwordHash)

if (user) {
  const isValid = await bcrypt.compare('password123', user.passwordHash)
  console.log('Password valid:', isValid)
}

await prisma.$disconnect()
