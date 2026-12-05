# Raven

**One task, one link. Stop asking for updates.**
_a Relay Labs product (formerly Handoff)_

When you give someone a task, you also give them one link: a live status page for that one task. They tap **Got it**, **In progress**, **Blocked** or **Done**, with an optional note or file. You see it live and get a ping only when something changes. If nothing moves before the deadline, Raven sends a gentle reminder.

The rule: protect "one tap, no signup". The receiver never needs an account or an app, and every extra is optional for them.

## What's in v1

| | |
|---|---|
| **Create** | Title, receiver name, deadline (quick picks), optional details, your name. No account: the sender's private key is kept in the browser. |
| **Share** | `/t/<slug>` link with Copy, WhatsApp and native Share. |
| **Receiver page** | 4 big state buttons, optional note (500 chars) and file (10 MB), activity timeline, optional "Remind me" push opt-in. |
| **Sender view** | `/t/<slug>/manage`: big live status, timeline, edit, close/reopen, WhatsApp nudge, private link to open on another device, "Ping me on changes". |
| **Sent list** | `/sent`: every handoff from this browser, grouped into Needs you / Open / Done / Closed. |
| **Live** | Supabase Realtime broadcast on every change; the page updates instantly. |
| **Pings** | Web Push (no third-party service) to the sender on each receiver update. Works on Android, desktop, and iPhone once Raven is added to the Home Screen. |
| **Reminders** | Every 10 min (pg_cron): one "due soon" nudge when the deadline is near (24 h, or half the task's life for short tasks) and the receiver hasn't touched it; one "overdue" nudge after the deadline. Blocked tasks aren't nagged. |

## Stack

- **Frontend**: React 19 + Vite + TypeScript, plain CSS (Relay Labs design: cream, near-black, blue `#85C5F3`, Inter Display, JetBrains Mono). Deployed on Vercel.
- **Backend**: Supabase. Postgres with RLS-closed tables and a small `SECURITY DEFINER` RPC surface, Realtime broadcast, Storage (`raven-files`), pg_net, pg_cron, and one Edge Function (`raven-push`) for Web Push.

```
src/
  pages/        Home (create), Receiver, Manage (sender), Sent, NotFound
  components/   Layout, HandoffForm, Timeline, Icons, bits
  lib/          api.ts (RPC calls), push.ts, store.ts (local sender keys), format.ts
public/         sw.js (push), manifest, icons, raven.svg (placeholder mark)
supabase/
  migrations/   20261205000001_raven_core.sql, 20261205000002_raven_platform.sql
  functions/raven-push/index.ts
  config.sql.example
```

## Security model

- Tables have RLS on and no grants for `anon`/`authenticated`. The browser can only call the `raven_*` RPCs.
- The **slug** (10 random chars) is the receiver's capability: anyone with the link can view and update status, which is the product.
- The **sender key** (32 random chars) is stored only as a SHA-256 hash. Edit, close and sender pings require it.
- Files go to a public bucket under an unguessable path `<slug>/<uuid>/<name>`, and uploads are only accepted into an open handoff's folder.
- `raven-push` runs without JWT on purpose: it only takes an event id, and `raven_claim_push` lets each event be pushed once.
- VAPID private key lives in `public.raven_config` (service-role only), never in the repo.

## Setup

See **[SETUP.md](SETUP.md)** for step-by-step instructions: run the frontend locally, create the database in your Supabase project, deploy the push function, and go live on Vercel.

```bash
npm install
npm run dev      # http://localhost:5173 (needs .env.local, see SETUP.md)
npm run build    # typecheck + production build
```

## Next (from the roadmap, not in v1)

WhatsApp/Telegram bot replies, recurring handoffs, checklists with progress, email reminders, daily digest, branded client pages, calendar sync. Swap `public/raven.svg` for the final logo from `brand/products/raven/final-v2/` and re-run `npm run icons`.
