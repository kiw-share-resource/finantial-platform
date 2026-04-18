import 'dotenv/config'
import bcrypt from 'bcryptjs'
import { PrismaPg } from '@prisma/adapter-pg'

const { PrismaClient } = await import('../src/generated/prisma/client.ts')

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL! })
const prisma = new PrismaClient({ adapter })

async function main() {
  // Create demo user
  const passwordHash = await bcrypt.hash('password123', 12)

  const user = await prisma.user.upsert({
    where: { email: 'demo@folio.local' },
    update: {},
    create: {
      email: 'demo@folio.local',
      name: 'Demo User',
      passwordHash,
    },
  })

  console.log(`seeded user: ${user.email} (${user.id})`)

  // Seed platforms
  const platforms = [
    { name: 'SCB', type: 'bank', brandColor: '#4B2D8E' },
    { name: 'KPlus', type: 'bank', brandColor: '#00A651' },
    { name: 'TTB', type: 'credit_card', brandColor: '#F47920' },
    { name: 'UOB', type: 'credit_card', brandColor: '#003DA5' },
    { name: 'Dime', type: 'investment', brandColor: '#1A1A2E' },
  ]

  for (const p of platforms) {
    const platform = await prisma.platform.upsert({
      where: { id: p.name.toLowerCase() },
      update: {},
      create: {
        id: p.name.toLowerCase(),
        name: p.name,
        type: p.type,
        brandColor: p.brandColor,
      },
    })
    console.log(`seeded platform: ${platform.name} (${platform.id})`)
  }
}

main()
  .then(async () => {
    await prisma.$disconnect()
  })
  .catch(async (e) => {
    console.error(e)
    await prisma.$disconnect()
    process.exit(1)
  })
