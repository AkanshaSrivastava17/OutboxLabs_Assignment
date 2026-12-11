import 'dotenv/config';
import { prisma } from '../lib/prisma';

interface EtherealAccountResponse {
  user: string;
  pass: string;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
  };
}

async function createFreshEtherealAccount(): Promise<EtherealAccountResponse> {
  const res = await fetch('https://api.nodemailer.com/user', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ requestor: 'reachinbox-scheduler', version: '1.0.0' }),
  });
  if (!res.ok) {
    throw new Error(`Ethereal API returned ${res.status}: ${await res.text()}`);
  }
  return (await res.json()) as EtherealAccountResponse;
}

async function main() {
  const targetCount = Number(process.argv[2] ?? 3);
  const existing = await prisma.sender.count();
  const toCreate = Math.max(0, targetCount - existing);

  if (toCreate === 0) {
    console.log(`Already have ${existing} sender(s) in database (target: ${targetCount}).`);
    return;
  }

  console.log(`Creating ${toCreate} new Ethereal SMTP sender account(s)...`);

  for (let i = 0; i < toCreate; i++) {
    const acc = await createFreshEtherealAccount();
    await prisma.sender.upsert({
      where: { email: acc.user },
      update: {},
      create: {
        email: acc.user,
        host: acc.smtp.host,
        port: acc.smtp.port,
        secure: acc.smtp.secure,
        smtpUser: acc.user,
        smtpPass: acc.pass,
      },
    });
    console.log(
      `Sender ${existing + i + 1}: ${acc.user} | password: ${acc.pass} (webmail: https://ethereal.email/login)`,
    );
  }
}

main()
  .catch((err) => {
    console.error('Failed to seed senders:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
