import 'dotenv/config';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { scheduleCampaign } from '../services/scheduleService';

async function main() {
  const total = Number(process.argv[2] ?? 1000);
  const hourlyLimit = Number(process.argv[3] ?? env.MAX_EMAILS_PER_HOUR_PER_SENDER);

  let user = await prisma.user.findFirst({ orderBy: { createdAt: 'asc' } });
  if (!user) {
    user = await prisma.user.create({
      data: {
        googleId: 'load-test-user',
        email: 'loadtest@local.test',
        name: 'Load Test User',
      },
    });
  }

  const stamp = Date.now();
  const recipients = Array.from(
    { length: total },
    (_, i) => `load-${i}-${stamp}@example.com`,
  );

  const { campaign } = await scheduleCampaign(user.id, {
    subject: `Load Test Campaign (${total} emails)`,
    body: 'Automated load test verifying concurrency, per-sender spacing, and hourly rate limit deferral.',
    recipients,
    startTime: new Date(),
    delaySeconds: 0,
    hourlyLimit,
  });

  console.log(
    `[loadTest] Scheduled ${campaign.total} emails (campaign ${campaign.id}) for user ${user.email} with hourlyLimit=${hourlyLimit}`,
  );

  setInterval(async () => {
    const rows = await prisma.scheduledEmail.groupBy({
      by: ['status'],
      _count: true,
      where: { campaignId: campaign.id },
    });
    console.log(
      new Date().toISOString(),
      JSON.stringify(rows.map((r) => [r.status, r._count])),
    );
  }, 5000);
}

main().catch((err) => {
  console.error('[loadTest] failed:', err);
  process.exit(1);
});
