# ResortFlow — Resort Guest CRM & Campaign Manager

Multi-tenant hospitality CRM on Cloudflare Workers + D1 + R2 + Resend + Meta WhatsApp Cloud API. Adapted from DermaFlow.

## What it does

- **Enquiries** — capture (manual, import, website form, WhatsApp), pipeline `new → contacted → interested → follow_up → converted / lost`, follow-up due dates, timeline, conversion to guest + stay.
- **Guests** — profiles with preferences, consent (`whatsapp_opt_in`, `email_opt_in`, `unsubscribed_at`), tags, notes, timeline, Excel/CSV import with phone normalisation and dedupe.
- **Stays** — date ranges (`check_in_date` … `check_out_date`), statuses `confirmed → checked_in → checked_out / cancelled`, reminders, calendar.
- **Rooms & packages** — `stay`, `dining`, `wellness`, `event`.
- **Segmentation** — tags, saved segments, live audience preview respecting channel consent.
- **Creative Library** — poster image upload to R2, email subject/body templates, approved WhatsApp template mapping, season tags.
- **Campaigns** — 4-step wizard (Audience → Creative → Preview → Schedule/Send), per-tenant daily cap (default 30/day across both channels), 9:00–20:00 IST send window, cron sender every 15 min, pause/resume, funnel report (`Sent → Delivered → Engaged → Replied → Follow-up created`).
- **Webhooks** — Meta WhatsApp statuses + inbound replies (STOP opt-out, reply-to-enquiry loop assigned to a sales user), Resend events (delivered/opened/clicked/bounced/complained).
- **Unsubscribe** — `/api/unsubscribe/:token` link in every campaign email.
- **Reviews** — post-checkout Google review requests, nudges, tracked `/r/:code` links.
- **AI drafts** — WhatsApp reply suggestions with human review (`OPENAI_MODEL`, default `gpt-4o-mini`).
- **Backups** — nightly CSV export to R2 + optional Google Sheet mirror (includes guests, enquiries, stays, campaign_recipients).

## Roles

`manager` (all + campaigns + team + reports), `sales` (enquiries, guests, campaigns), `front_desk` (today, arrivals, enquiries, guest notes, review nudges).

## Setup

1. Install: `npm install`
2. Create the D1 database and set its id in `wrangler.jsonc` (`d1_databases[0].database_id`):
   `npx wrangler d1 create resortflow`
3. Create the R2 bucket if needed: `npx wrangler r2 bucket create resortflow-assets`
4. Copy `.env.local.example` → `.dev.vars` (and `.env.local` for `npm run dev`), fill secrets.
5. Onboard the first resort tenant (schema + defaults + manager user):

   ```bash
   node scripts/onboard-tenant.mjs --name "Backwater Retreat" \
     --email manager@backwater.example --password "S3cret!Pass" \
     --phone "+91 98765 43210" --whatsapp "+91 98765 43210" \
     --app-url "https://resortflow.yourname.workers.dev"
   ```

   Use `--remote` for the deployed database. Add staff later:

   ```bash
   node scripts/create-auth-user.mjs sales@backwater.example "S3cret!Pass" "Asha" sales --remote
   ```

6. Set Worker secrets: `SESSION_SECRET`, `CRON_SECRET`, `WHATSAPP_API_KEY`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_DEFAULT_TENANT_ID`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `OPENAI_API_KEY`, VAPID keys.
7. Configure sender identity, approved WhatsApp template names and daily cap in **Settings → WhatsApp**.
8. Dev: `npm run dev`. Deploy: `npm run deploy` (builds with OpenNext and runs `wrangler deploy`).

## Public endpoints

- `POST /api/public/enquiry` — website form (embed `public/lead-form.js`; it posts to the script origin automatically).
- `GET /api/public/widget-config` — floating widget config.
- `GET /api/unsubscribe/:token` — email unsubscribe page.
- `POST /api/webhooks/whatsapp`, `POST /api/webhooks/resend`.
- `GET /r/:code` — tracked Google review link.
- `GET /api/assets/:key` — R2 creative media.

## Notes

- Multi-tenant in one D1: every table carries `tenant_id`; all queries filter by it.
- Placeholders in `wrangler.jsonc`: D1 `database_id` and `NEXT_PUBLIC_APP_URL` must be replaced before deploy.
- Old tests under `tests/` were removed with the clinic code; re-add Playwright specs for the resort flows.
