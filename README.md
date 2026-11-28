# YatraKhoj (Phase 1: core loop + login)

    cp .env.example .env   # fill AUTH_SECRET and ADMIN_PASSWORD
    npm i && npx prisma db push && npx prisma db seed && npm run dev

- Login is mobile OTP over MSG91. Without `MSG91_AUTH_KEY` the code is printed in the server console as `[dev SMS]` (plan reminders too). The two DLT template texts are in `.env.example`.
- Demo owners: 9999999999 and 8888888888 (each owns 4 businesses).
- Admin: /admin, sign in with ADMIN_MOBILE + OTP + ADMIN_PASSWORD.
- Verification documents: encrypted with `DOCS_KEY` in `private/verification` (not in git; back it up with the database). Rejected files are deleted after 90 days, others 1 year after the business stops being verified.
- Self-checks: `npx tsx --env-file=.env scripts/auth-check.ts` (OTP) and `scripts/content-check.ts` (review auto-hold, photo pipeline), `scripts/payments-check.ts` (GST, pro-rating, activation, refunds, reminders), `scripts/analytics-check.ts` (dedupe windows, IST days, bot/admin/team exclusion, campaign attribution), `scripts/creative-check.ts` (sizes, text fit, caption, quota, content check), `scripts/crm-check.ts` (CSV import and duplicates, visibility, Paid on activation), `scripts/placements-check.ts` (rotation, live dates, capacity, Premium category slot), `scripts/social-check.ts` (token sealing, OAuth state, publish gates, signed image links, expiry check), `scripts/verification-check.ts` (file types, encrypted storage, grant rules, suspension and document expiry, retention), `scripts/leads-check.ts` (stale leads, follow-ups, traveller outcome scoping, review prompts), `scripts/i18n-check.ts` (Hindi fallbacks, Hindi WhatsApp message, Devanagari names), `scripts/notify-check.ts` (opt-in, de-dupe, weekly cap, quiet hours, failures, segments)
- Daily job (reminders, expiry after 7-day grace, Razorpay reconciliation): `npx tsx --env-file=.env scripts/daily.ts`, schedule it once a day
- Payments: owners pay at `/dashboard/<id>/billing`; sales record offline payments on `/sales`; admins approve, refund and set prices at `/admin/payments`
- Uploaded photos live in `uploads/` (gitignored), served at `/media/<id>.webp`.
- Hindi: the switch in the header sets a `lang` cookie. Strings live in `lib/i18n.ts` (English text is the key, a missing one shows English); destination and category Hindi names are `nameHi`/`overviewHi` columns. Business profile text stays as the owner wrote it.
- Notifications: owners opt in at `/dashboard/notifications` (WhatsApp and push, alerts and offers separately). Admins send offers at `/admin/broadcast`. WhatsApp uses Meta's Cloud API with the three `yk_*` templates in `lib/whatsapp.ts` (submit them to Meta first); push needs VAPID keys. Every attempt is logged in the `Notification` table. Offers: one a week per person, none between 9 pm and 8 am IST.
