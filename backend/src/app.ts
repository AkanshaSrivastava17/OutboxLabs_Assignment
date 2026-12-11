import express from 'express';
import cors from 'cors';
import session from 'express-session';
import RedisStore from 'connect-redis';
import passport from 'passport';
import { createBullBoard } from '@bull-board/api';
import { BullMQAdapter } from '@bull-board/api/bullMQAdapter';
import { ExpressAdapter } from '@bull-board/express';

import { env } from './config/env';
import './config/passport';
import { redis } from './lib/redis';
import { emailQueue } from './queue/emailQueue';
import { basicAuth } from './middleware/basicAuth';
import { errorHandler } from './middleware/errorHandler';
import { authRouter, meRouter } from './routes/auth';
import { slackCallbackRouter, slackRouter } from './routes/slack';
import { emailsRouter } from './routes/emails';
import { sendersRouter } from './routes/senders';

export const app = express();

app.set('trust proxy', 1);
app.use(cors({ origin: env.FRONTEND_URL, credentials: true }));
app.use(express.json({ limit: '5mb' }));

app.use(
  session({
    store: new RedisStore({ client: redis, prefix: 'sess:' }),
    secret: env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: env.NODE_ENV === 'production' ? 'none' : 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 3600 * 1000,
    },
  }),
);

app.use(passport.initialize());
app.use(passport.session());

app.get('/health', (_req, res) => res.json({ ok: true }));

// Live BullMQ Queue Dashboard (protected by HTTP Basic Auth)
const boardAdapter = new ExpressAdapter();
boardAdapter.setBasePath('/admin/queues');
createBullBoard({
  queues: [new BullMQAdapter(emailQueue)],
  serverAdapter: boardAdapter,
});
app.use('/admin/queues', basicAuth, boardAdapter.getRouter());

// Auth & Slack OAuth routes
app.use('/auth', authRouter);
app.use('/auth/slack', slackCallbackRouter);
app.use('/api/auth', meRouter);
app.use('/api/slack', slackRouter);

// Core API routes
app.use('/api/emails', emailsRouter);
app.use('/api/senders', sendersRouter);

app.use(errorHandler);
