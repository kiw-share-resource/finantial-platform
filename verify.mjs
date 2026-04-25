import { PrismaPg } from "@prisma/adapter-pg"
import { PrismaClient } from "./packages/db/src/generated/prisma/client.ts"

const connectionString = process.env.DATABASE_URL || "postgresql://folio:folio@localhost:5434/folio"
const adapter = new PrismaPg({ connectionString })
const prisma = new PrismaClient({ adapter })

try {
  // Check for null groupIds
  const nullCount = await prisma.backtestRun.count({
    where: { groupId: null }
  });
  console.log(`BacktestRuns with null groupId: ${nullCount}`);

  // Check mode distribution in BacktestGroup
  const modes = await prisma.$queryRaw`
    SELECT mode, COUNT(*) as count FROM "BacktestGroup" GROUP BY mode ORDER BY mode
  `;
  console.log('BacktestGroup mode distribution:');
  modes.forEach(row => console.log(`  ${row.mode}: ${row.count}`));

  // Also check total BacktestGroup count
  const groupCount = await prisma.backtestGroup.count();
  console.log(`Total BacktestGroup records: ${groupCount}`);

  process.exit(0);
} catch (e) {
  console.error('Error:', e.message);
  console.error(e.stack);
  process.exit(1);
}
