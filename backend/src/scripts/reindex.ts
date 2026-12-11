import 'dotenv/config';
import { prisma } from '../lib/prisma';
import { ensureEmailIndex } from '../lib/es';
import { indexEmailsByIds } from '../services/searchService';

async function main() {
  await ensureEmailIndex();
  let cursor: string | undefined;
  let total = 0;

  for (;;) {
    const rows = await prisma.scheduledEmail.findMany({
      select: { id: true },
      orderBy: { id: 'asc' },
      take: 1000,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });
    if (rows.length === 0) break;
    cursor = rows[rows.length - 1].id;
    await indexEmailsByIds(rows.map((r) => r.id));
    total += rows.length;
    console.log(`[reindex] indexed ${total} emails (cursor: ${cursor})`);
  }

  console.log(`[reindex] complete. Total indexed: ${total}`);
}

main()
  .catch((err) => {
    console.error('[reindex] failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
