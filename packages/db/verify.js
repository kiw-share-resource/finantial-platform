const { PrismaClient } = require('./src/generated/prisma');
const prisma = new PrismaClient();

(async () => {
  try {
    // Check for null groupIds
    const nullCount = await prisma.backtestRun.count({
      where: { groupId: null }
    });
    console.log(`BacktestRuns with null groupId: ${nullCount}`);

    // Check mode distribution in BacktestGroup
    const modes = await prisma.$queryRaw`
      SELECT mode, COUNT(*) as count FROM "BacktestGroup" GROUP BY mode
    `;
    console.log('BacktestGroup mode distribution:');
    modes.forEach(row => console.log(`  ${row.mode}: ${row.count}`));

    process.exit(0);
  } catch (e) {
    console.error('Error:', e.message);
    process.exit(1);
  }
})();
