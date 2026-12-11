import { Router } from 'express';
import passport from 'passport';
import { env } from '../config/env';
import { requireAuth } from '../middleware/requireAuth';

export const authRouter = Router();

authRouter.get(
  '/google',
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    prompt: 'select_account',
  }),
);

authRouter.get(
  '/google/callback',
  passport.authenticate('google', {
    failureRedirect: `${env.FRONTEND_URL}/login?error=auth_failed`,
  }),
  (_req, res) => {
    res.redirect(`${env.FRONTEND_URL}/app/scheduled`);
  },
);

authRouter.post('/logout', (req, res, next) => {
  req.logout((err) => {
    if (err) return next(err);
    req.session.destroy(() => {
      res.clearCookie('connect.sid');
      res.json({ ok: true });
    });
  });
});

export const meRouter = Router();

meRouter.get('/me', requireAuth, (req, res) => {
  const { id, name, email, avatarUrl } = req.user!;
  res.json({ id, name, email, avatarUrl });
});
