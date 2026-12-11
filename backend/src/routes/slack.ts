import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { requireAuth } from '../middleware/requireAuth';
import { wrap } from '../lib/asyncHandler';
import {
  buildAuthorizeUrl,
  completeOAuth,
  postToSlack,
  readState,
} from '../services/slackService';

export const slackRouter = Router(); // mounted at /api/slack

slackRouter.get(
  '/status',
  requireAuth,
  wrap(async (req, res) => {
    const conn = await prisma.slackConnection.findUnique({
      where: { userId: req.user!.id },
      select: { channel: true, teamName: true },
    });
    res.json({
      connected: Boolean(conn),
      channel: conn?.channel ?? null,
      team: conn?.teamName ?? null,
    });
  }),
);

slackRouter.get('/connect', requireAuth, (req, res) => {
  res.json({ url: buildAuthorizeUrl(req.user!.id) });
});

slackRouter.delete(
  '/',
  requireAuth,
  wrap(async (req, res) => {
    await prisma.slackConnection.deleteMany({ where: { userId: req.user!.id } });
    res.json({ ok: true });
  }),
);

slackRouter.post(
  '/test',
  requireAuth,
  wrap(async (req, res) => {
    const sent = await postToSlack(
      req.user!.id,
      ':white_check_mark: Test notification from ReachInbox Email Scheduler.',
    );
    res.status(sent ? 200 : 409).json({ sent });
  }),
);

export const slackCallbackRouter = Router(); // mounted at /auth/slack

slackCallbackRouter.get(
  '/callback',
  wrap(async (req, res) => {
    const { code, state, error } = req.query as Record<string, string | undefined>;
    const fail = () => res.redirect(`${env.FRONTEND_URL}/app/scheduled?slack=error`);

    if (error || !code || !state) return fail();
    const userId = readState(state);
    if (!userId) return fail();

    try {
      await completeOAuth(code, userId);
      return res.redirect(`${env.FRONTEND_URL}/app/scheduled?slack=connected`);
    } catch (err) {
      console.error('[slack callback]', err);
      return fail();
    }
  }),
);
