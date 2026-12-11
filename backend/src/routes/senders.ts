import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { requireAuth } from '../middleware/requireAuth';
import { wrap } from '../lib/asyncHandler';

export const sendersRouter = Router();

sendersRouter.get(
  '/',
  requireAuth,
  wrap(async (_req, res) => {
    const senders = await prisma.sender.findMany({
      orderBy: { createdAt: 'asc' },
      select: { id: true, email: true },
    });
    res.json({
      senders,
      defaults: {
        minDelaySeconds: Math.ceil(env.MIN_DELAY_BETWEEN_SENDS_MS / 1000),
        maxHourlyLimit: env.MAX_EMAILS_PER_HOUR_PER_SENDER,
      },
    });
  }),
);
