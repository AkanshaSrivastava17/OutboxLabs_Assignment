import { Router } from 'express';
import { EmailStatus } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/requireAuth';
import { HttpError } from '../middleware/errorHandler';
import { scheduleCampaign } from '../services/scheduleService';
import { indexEmail, searchEmails } from '../services/searchService';
import { wrap } from '../lib/asyncHandler';

export const emailsRouter = Router();
emailsRouter.use(requireAuth);

const scheduleSchema = z.object({
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(50000),
  recipients: z.array(z.string().email()).min(1).max(10000),
  startTime: z.coerce.date(),
  delaySeconds: z.coerce.number().int().min(0).max(3600),
  hourlyLimit: z.coerce.number().int().min(1).max(100000),
  senderId: z.string().uuid().optional(),
  idempotencyKey: z.string().min(8).max(100).optional(),
});

emailsRouter.post(
  '/schedule',
  wrap(async (req, res) => {
    const input = scheduleSchema.parse({
      ...req.body,
      idempotencyKey: req.header('idempotency-key') ?? req.body.idempotencyKey,
    });
    const { campaign, duplicate } = await scheduleCampaign(req.user!.id, input);
    res.status(duplicate ? 200 : 201).json({
      campaignId: campaign.id,
      total: campaign.total,
      duplicate,
    });
  }),
);

const searchSchema = z.object({
  q: z.string().trim().max(200).optional(),
  view: z.enum(['scheduled', 'sent']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

emailsRouter.get(
  '/search',
  wrap(async (req, res) => {
    const { q, view, page, pageSize } = searchSchema.parse(req.query);
    const status =
      view === 'sent'
        ? ['SENT', 'FAILED']
        : view === 'scheduled'
          ? ['SCHEDULED', 'PROCESSING']
          : undefined;
    res.json(await searchEmails({ userId: req.user!.id, q, status, page, pageSize }));
  }),
);

emailsRouter.get(
  '/counts',
  wrap(async (req, res) => {
    const rows = await prisma.scheduledEmail.groupBy({
      by: ['status'],
      _count: true,
      where: { userId: req.user!.id },
    });
    const countOf = (...statuses: EmailStatus[]) =>
      rows.filter((r) => statuses.includes(r.status)).reduce((acc, r) => acc + r._count, 0);
    res.json({
      scheduled: countOf('SCHEDULED', 'PROCESSING'),
      sent: countOf('SENT', 'FAILED'),
    });
  }),
);

const listSchema = z.object({
  view: z.enum(['scheduled', 'sent']).default('scheduled'),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(50),
});

emailsRouter.get(
  '/',
  wrap(async (req, res) => {
    const { view, page, pageSize } = listSchema.parse(req.query);
    const statuses: EmailStatus[] =
      view === 'sent' ? ['SENT', 'FAILED'] : ['SCHEDULED', 'PROCESSING'];
    const where = { userId: req.user!.id, status: { in: statuses } };

    const [items, total] = await Promise.all([
      prisma.scheduledEmail.findMany({
        where,
        orderBy:
          view === 'sent'
            ? { updatedAt: 'desc' }
            : [{ scheduledAt: 'asc' }, { seq: 'asc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          toEmail: true,
          subject: true,
          body: true,
          scheduledAt: true,
          sentAt: true,
          status: true,
          starred: true,
          previewUrl: true,
          lastError: true,
          rateLimitHits: true,
          sender: { select: { email: true } },
        },
      }),
      prisma.scheduledEmail.count({ where }),
    ]);

    res.json({ items, total, page, pageSize });
  }),
);

emailsRouter.get(
  '/:id',
  wrap(async (req, res) => {
    const email = await prisma.scheduledEmail.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
      include: { sender: { select: { email: true } } },
    });
    if (!email) throw new HttpError(404, 'Email not found');
    res.json(email);
  }),
);

emailsRouter.patch(
  '/:id/star',
  wrap(async (req, res) => {
    const existing = await prisma.scheduledEmail.findFirst({
      where: { id: String(req.params.id), userId: req.user!.id },
      select: { id: true, starred: true },
    });
    if (!existing) throw new HttpError(404, 'Email not found');

    const updated = await prisma.scheduledEmail.update({
      where: { id: existing.id },
      data: { starred: !existing.starred },
      select: { id: true, starred: true },
    });
    await indexEmail(existing.id);
    res.json(updated);
  }),
);
