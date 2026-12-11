# ReachInbox Email Scheduler

A production-grade full-stack email job scheduler and dashboard built with **TypeScript, Express.js, BullMQ, Redis, PostgreSQL (Prisma), Elasticsearch, Nodemailer (Ethereal SMTP), Google OAuth 2.0, Slack OAuth 2.0**, and **React + Vite + Tailwind CSS**.

Schedules email campaigns using **BullMQ delayed jobs (zero cron jobs)**, survives restarts without duplicating or losing emails, enforces configurable worker concurrency, per-sender send spacing, and multi-instance-safe hourly rate limits with live Slack notifications, exposes a live Bull Board queue dashboard, and indexes all emails in Elasticsearch for full-text search.

---

## Features Implemented

### Backend
- **Scheduling API (`POST /api/emails/schedule`)**: Zod-validated campaign creation with `Idempotency-Key` support, recipient deduplication, optional sender pinning or automatic round-robin across Ethereal senders, and chunked bulk inserts/enqueues for 1,000+ emails.
- **Persistent Queue Scheduler (No Cron)**: Uses BullMQ delayed jobs backed by Redis 7 with AOF (`--appendonly yes --appendfsync everysec --maxmemory-policy noeviction`). No `cron`, `node-cron`, or `agenda` anywhere.
- **Restart Persistence & Boot Reconciliation**: PostgreSQL is the source of truth. On startup, the worker runs `reconcileOnBoot()` once (no periodic timer) to reclaim stale `PROCESSING` rows whose lease expired and re-enqueue any `SCHEDULED` row missing from Redis.
- **Idempotency**: Enforced at 4 layers — `Idempotency-Key` unique constraint on `Campaign`, `(campaignId, toEmail)` unique constraint on `ScheduledEmail`, BullMQ `jobId === scheduledEmail.id`, and an atomic conditional DB claim (`SCHEDULED` -> `PROCESSING` with lease).
- **Multiple Senders via Ethereal SMTP**: `Sender` table with cached Nodemailer transports per sender and a seed script (`npm run seed:senders 3`) that provisions live Ethereal accounts.
- **Worker Concurrency**: Configurable via `WORKER_CONCURRENCY` env variable; all guards are atomic in Redis/Postgres so parallel jobs never race.
- **Per-Sender Minimum Delay**: Redis `SET NX PX` gap lock (`MIN_DELAY_BETWEEN_SENDS_MS`, default `2000` ms) per sender so different senders send concurrently while each sender respects provider throttling.
- **Hourly Rate Limiting (Multi-Instance Safe)**: Atomic Redis Lua counter keyed by `rl:<senderId>:<utcHourWindow>` capped by `MAX_EMAILS_PER_HOUR_PER_SENDER` (default `200`). Over-limit jobs are **never dropped or failed** — they are deferred via `job.moveToDelayed()` to the start of the next UTC hour plus `seq` ms to preserve campaign order.
- **Live Slack OAuth & Rate-Limit Alerts**: Real Slack OAuth v2 (`incoming-webhook` scope) storing per-user webhooks in PostgreSQL. Posts a live message the moment a sender hits its hourly limit (deduplicated once per sender-hour via Redis NX). Gracefully skips if disconnected and resumes immediately upon reconnect without redeployment.
- **Elasticsearch Search**: Indexes emails on creation and every status/star update (`GET /api/emails/search`), with a full rebuild script (`npm run reindex`).
- **Live BullMQ Dashboard**: Mounted at `/admin/queues` behind HTTP Basic Auth (`BULL_BOARD_USER` / `BULL_BOARD_PASSWORD`).
- **Real Google OAuth 2.0**: `passport-google-oauth20` with Redis-backed sessions (`connect-redis`) so login sessions also survive restarts.

### Frontend
- **Figma-Matched UI**: Built with React 18, TypeScript, Tailwind CSS 4, TanStack Query, React Router, and Lucide icons.
- **Real Google OAuth Login**: Matches the Figma Login screen, redirecting authenticated users to `/app/scheduled`.
- **Sidebar & App Shell**: Displays the user's avatar, name, email, Logout dropdown, `Compose` button, live `Scheduled` and `Sent` counters, and `Connect Slack` / `Disconnect` controls.
- **Compose New Email Page**: Full-page composer with `From` sender selector (Automatic Round-Robin or specific sender), `To` removable chips with `+N` overflow and CSV/TXT `Upload List` parser displaying detected email count, `Subject`, `Delay between 2 emails`, `Hourly Limit` (initialized from backend config), rich-text formatting toolbar, and `Send Later` popover with presets + custom date/time picker.
- **Scheduled & Sent Email Views**: Real-time polling list with search bar (backed by Elasticsearch), starred filter, manual refresh, time/status badges, Ethereal preview links, loading spinners, empty states, and error retry states.
- **Email Detail View**: Full message view with sender info, timestamps, status badge, Ethereal preview link, and rate-limit/error banners.

---

## Prerequisites

- **Node.js 20+** (tested on Node 22)
- **Docker Desktop** (for PostgreSQL 16, Redis 7, Elasticsearch 8)
- **Google Cloud Console OAuth 2.0 Client** (Web application)
- **Slack App** with `incoming-webhook` bot scope + an HTTPS tunnel (`ngrok` or `cloudflared`) for local Slack OAuth callback

---

## Setup & Run

### 1. Start Infrastructure (PostgreSQL, Redis, Elasticsearch)
```bash
docker compose up -d
```
Verify all services are healthy:
```bash
docker compose ps
curl http://localhost:9200
```

### 2. Configure & Run Backend
```bash
cd backend
cp .env.example .env
```
Fill in your real secrets in `backend/.env`:

| Variable | Description | Default / Example |
|---|---|---|
| `PORT` | Express API port | `4000` |
| `FRONTEND_URL` | React dashboard origin | `http://localhost:5173` |
| `BACKEND_URL` | Backend base URL | `http://localhost:4000` |
| `DATABASE_URL` | PostgreSQL connection string | `postgresql://reachinbox:reachinbox@localhost:5432/scheduler` |
| `REDIS_URL` | Redis connection string | `redis://localhost:6379` |
| `ELASTICSEARCH_URL` | Elasticsearch node URL | `http://localhost:9200` |
| `SESSION_SECRET` | Cookie & Slack state HMAC secret (16+ chars) | Random string |
| `GOOGLE_CLIENT_ID` | Google OAuth Client ID | From Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | Google OAuth Client Secret | From Google Cloud Console |
| `GOOGLE_CALLBACK_URL` | Google OAuth redirect URI | `http://localhost:4000/auth/google/callback` |
| `SLACK_CLIENT_ID` | Slack App Client ID | From api.slack.com/apps |
| `SLACK_CLIENT_SECRET` | Slack App Client Secret | From api.slack.com/apps |
| `SLACK_REDIRECT_URL` | HTTPS tunnel callback URL | `https://<tunnel>/auth/slack/callback` |
| `WORKER_CONCURRENCY` | Parallel BullMQ jobs per worker | `5` |
| `MIN_DELAY_BETWEEN_SENDS_MS` | Minimum ms between sends per sender | `2000` |
| `MAX_EMAILS_PER_HOUR_PER_SENDER` | Max emails/hour/sender (default & ceiling) | `200` |
| `JOB_MAX_ATTEMPTS` | Retry attempts on transient SMTP errors | `3` |
| `JOB_BACKOFF_DELAY_MS` | Exponential backoff base delay (ms) | `5000` |
| `JOB_LEASE_MS` | Crash-recovery lease for `PROCESSING` rows | `120000` |
| `SMTP_DRY_RUN` | Skip real SMTP during 1,000+ load tests | `false` |
| `BULL_BOARD_USER` | Basic auth username for `/admin/queues` | `admin` |
| `BULL_BOARD_PASSWORD` | Basic auth password for `/admin/queues` | Strong password |

Install dependencies, run migrations, seed Ethereal senders, and start API + worker:
```bash
npm install
npx prisma migrate dev --name init
npm run seed:senders 3
npm run dev
```
> **Note:** `npm run dev` runs the API (`dev:api`) and BullMQ worker (`dev:worker`) as two separate Node processes so you can stop/kill either independently during restart testing.

### 3. Configure & Run Frontend
```bash
cd frontend
cp .env.example .env
npm install
npm run dev
```
Open **http://localhost:5173** in your browser.
Bull Board is available at **http://localhost:4000/admin/queues**.

---

## Setting Up External OAuth & Ethereal

### Ethereal Email (Fake SMTP)
Run `npm run seed:senders 3` inside `backend/`. This calls `nodemailer.createTestAccount()` to generate 3 real Ethereal SMTP accounts, saves them in the `Sender` table, and prints their login credentials so you can inspect captured messages at [ethereal.email/login](https://ethereal.email/login). Every sent email also stores its direct `previewUrl` and renders an **Ethereal Preview** link in the Sent view.

### Google OAuth 2.0
1. In [Google Cloud Console](https://console.cloud.google.com/), configure the OAuth consent screen (External, add your email as a Test User).
2. Create an **OAuth Client ID** (Web application):
   - Authorized JavaScript origins: `http://localhost:5173`
   - Authorized redirect URI: `http://localhost:4000/auth/google/callback`
3. Copy Client ID & Secret into `backend/.env`.

### Slack OAuth 2.0 (Live Rate-Limit Notifications)
1. Create an app at [api.slack.com/apps](https://api.slack.com/apps) -> **Incoming Webhooks** -> Activate.
2. Under **OAuth & Permissions**, add bot scope `incoming-webhook`.
3. Start an HTTPS tunnel to port 4000 (e.g. `ngrok http 4000` or `cloudflared tunnel --url http://localhost:4000`).
4. Add `https://<your-tunnel-domain>/auth/slack/callback` to Slack Redirect URLs and set `SLACK_REDIRECT_URL` in `backend/.env`.
5. Click **Connect Slack** in the dashboard sidebar to authorize a channel.

---

## Architecture Overview

```
React Dashboard (Vite + Tailwind)
       │ REST + Redis Session Cookie
       ▼
Express API Process (:4000) ──► Bull Board (/admin/queues)
  │           │            │
  ▼ rows      ▼ delayed    ▼ index/search
PostgreSQL   Redis 7 AOF  Elasticsearch 8
  ▲           ▲            ▲
  └───────────┴────────────┘
     BullMQ Worker Process
       │               │
       ▼               ▼
 Ethereal SMTP    Slack Webhook
```

### How Scheduling Works
1. `POST /api/emails/schedule` validates the payload, deduplicates recipients, assigns senders round-robin (or uses the selected `senderId`), and writes the `Campaign` and `ScheduledEmail` rows in a single PostgreSQL transaction (**DB first, queue second**).
2. `enqueueRows()` adds one BullMQ delayed job per row (`jobId = row.id`, `delay = max(0, scheduledAt - now)`).
3. Rows are bulk-indexed into Elasticsearch.

### How Persistence on Restart Is Handled
- **Redis AOF**: Delayed jobs survive Redis restarts (`appendfsync everysec`, `noeviction`).
- **PostgreSQL Source of Truth + Boot Reconciliation**: Even if Redis is flushed (`FLUSHALL`) or the API/worker is killed with `kill -9`, `reconcileOnBoot()` runs when the worker starts, frees `PROCESSING` rows older than `JOB_LEASE_MS`, and re-adds any missing BullMQ jobs for `SCHEDULED` rows. Overdue emails send immediately; future emails fire at their original `scheduledAt`; `SENT` rows are never re-sent.

### How Rate Limiting & Concurrency Work
Inside `processEmailJob()`, every job passes through 4 atomic guards in order:
1. **Idempotency check**: Skip immediately if `status` is `SENT` or `FAILED`.
2. **Exhaustion pre-check**: Check Redis `rl:<senderId>:<utcHour>`. If already at limit, defer directly to `nextWindowStart(now) + seq` ms without touching the spacing lock.
3. **Per-sender spacing lock**: `SET gap:<senderId> 1 PX <MIN_DELAY_BETWEEN_SENDS_MS> NX` (default `2000` ms). If held, defer by `pttl + jitter`. Different senders proceed in parallel across `WORKER_CONCURRENCY` slots.
4. **Atomic hourly slot reservation**: Redis Lua script atomically checks `< limit` and `INCR`s with a 2-hour TTL. If exhausted, updates `scheduledAt` to next UTC hour + `seq`, triggers `notifyRateLimit()` (Slack), and calls `job.moveToDelayed()` + `throw new DelayedError()`.
5. **Conditional DB Claim**: `UPDATE ScheduledEmail SET status='PROCESSING'` where `status='SCHEDULED'` or lease expired.

### Behavior Under Load (1,000+ Emails)
With 3 senders, `MAX_EMAILS_PER_HOUR_PER_SENDER=200` (600/hour total), `MIN_DELAY_BETWEEN_SENDS_MS=2000`, and `WORKER_CONCURRENCY=5`:
- The API inserts and enqueues 1,000 rows in chunks of 500.
- During the current UTC hour, each sender dispatches 1 email every 2 seconds concurrently until hitting 200 (600 sent total in ~7 minutes).
- The remaining 400 jobs hit the exhaustion pre-check, are moved once to the next UTC hour (`nextWindowStart + seq` ms), and trigger exactly **one** Slack alert per sender.
- When the next UTC hour begins, the 400 deferred emails wake in original sequence order and finish sending with zero drops or duplicates.

Test this locally with:
```bash
cd backend
SMTP_DRY_RUN=true npm run load:test 1000
```

---

## Assumptions, Shortcuts & Trade-offs

- **Fixed UTC Hourly Window**: Hourly counters reset on the UTC clock hour boundary (`Math.floor(ts / 3600000)`). A sliding window is more precise across hour boundaries but requires higher Redis memory (sorted sets per sender).
- **At-Least-Once Delivery Guarantee**: True exactly-once SMTP delivery is impossible without provider-side idempotency keys. Our 4-layer guard closes every window except a process crash in the narrow gap between SMTP acceptance and the PostgreSQL `SENT` update.
- **Hourly Limit Ceiling**: The Compose form's Hourly Limit input is capped at `MAX_EMAILS_PER_HOUR_PER_SENDER` from the environment so users cannot bypass server-configured ceilings.
- **Elasticsearch Best-Effort Indexing**: Indexing errors are logged and never fail email delivery because PostgreSQL remains the source of truth; `npm run reindex` rebuilds the index anytime.
- **Figma Login Form**: The Email/Password fields on the Login card are rendered for visual parity with the Figma design; clicking Login prompts the user to use real Google OAuth as required by the assignment.
- **Email Attachments**: The Figma detail screen shows image attachments, which were outside the assignment scope and intentionally omitted.
- **No Cron Anywhere**: Boot reconciliation runs once on worker startup rather than on a periodic timer to strictly respect the no-cron constraint.
