# YatraKhoj (Phase 1: core loop + login)

    cp .env.example .env   # fill AUTH_SECRET and ADMIN_PASSWORD
    npm i && npx prisma db push && npx prisma db seed && npm run dev

- Login is mobile OTP over MSG91. Without `MSG91_AUTH_KEY` the code is printed in the server console as `[dev SMS]` (plan reminders too). The two DLT template texts are in `.env.example`.
- Demo owners: 9999999999 and 8888888888 (each owns 4 businesses).
- Admin: /admin, sign in with ADMIN_MOBILE + OTP + ADMIN_PASSWORD.
- Verification documents: encrypted with `DOCS_KEY` in `private/verification` (not in git; back it up with the database). Rejected files are deleted after 90 days, others 1 year after the business stops being verified.
- Self-checks: `npx tsx --env-file=.env scripts/auth-check.ts` (OTP) and `scripts/content-check.ts` (review auto-hold, photo pipeline), `scripts/payments-check.ts` (GST, pro-rating, activation, refunds, reminders), `scripts/analytics-check.ts` (dedupe windows, IST days, bot/admin/team exclusion, campaign attribution), `scripts/creative-check.ts` (sizes, text fit, caption, quota, content check), `scripts/crm-check.ts` (CSV import and duplicates, visibility, Paid on activation), `scripts/placements-check.ts` (rotation, live dates, capacity, Premium category slot), `scripts/social-check.ts` (token sealing, OAuth state, publish gates, signed image links, expiry check), `scripts/verification-check.ts` (file types, encrypted storage, grant rules, suspension and document expiry, retention), `scripts/leads-check.ts` (stale leads, follow-ups, traveller outcome scoping, review prompts), `scripts/i18n-check.ts` (Hindi fallbacks, Hindi WhatsApp message, Devanagari names), `scripts/notify-check.ts` (opt-in, de-dupe, weekly cap, quiet hours, failures, segments), `scripts/blog-check.ts` (body parsing, visibility and scheduling, Hindi linking, revisions and restore), `scripts/coupons-check.ts` (percent and flat discounts, GST on the net price, limits, dates, plans, one use per business)
- Daily job (reminders, expiry after 7-day grace, Razorpay reconciliation): `npx tsx --env-file=.env scripts/daily.ts`, schedule it once a day
- Payments: owners pay at `/dashboard/<id>/billing`; sales record offline payments on `/sales`; admins approve, refund and set prices at `/admin/payments`
- Uploaded photos live in `uploads/` (gitignored), served at `/media/<id>.webp`.
- Hindi: the switch in the header sets a `lang` cookie. Strings live in `lib/i18n.ts` (English text is the key, a missing one shows English); destination and category Hindi names are `nameHi`/`overviewHi` columns. Business profile text stays as the owner wrote it.
- Notifications: owners opt in at `/dashboard/notifications` (WhatsApp and push, alerts and offers separately). Admins send offers at `/admin/broadcast`. WhatsApp uses Meta's Cloud API with the three `yk_*` templates in `lib/whatsapp.ts` (submit them to Meta first); push needs VAPID keys. Every attempt is logged in the `Notification` table. Offers: one a week per person, none between 9 pm and 8 am IST.
- Blog: admins write posts at `/admin/posts` (plain text, `##` for headings), publish or schedule them, start a linked Hindi version of any English post, and restore earlier text from the history. Readers see them at `/blog`, in their chosen language when a Hindi version is live; each pair points at the other with hreflang.
- Coupons: admins create codes at `/admin/coupons` (percent or flat, total-use limit, valid-from/through dates, optional plan list). Owners enter a code on the billing page; the discount comes off the price before GST and shows on the invoice. One use per business; the price never drops below ₹1.

**Auto-renewal (PAY-15):** opt-in on the billing page, through a Razorpay Subscription (cards, UPI AutoPay). Needs Subscriptions enabled on the Razorpay account, and the webhook must also send the `subscription.*` events. The first charge is on the plan end date; each `subscription.charged` becomes a normal renewal and invoice. Buying a different plan switches the mandate off.

**My trips (TRV-07):** signed-in travellers use "Save to a trip" on business and destination pages to group places into named trips; `/trips` lists, renames and deletes them. Trips are private to the traveller.

**Analytics PDF (ANL-07):** Premium owners and admins can download a one-page PDF of the Performance section next to the CSV (`/dashboard/<id>/analytics.pdf?p=30d`). It is written by `lib/pdf.ts` with no dependency (Latin-1 text only).

**Category benchmarks (ANL-06):** Premium dashboards compare three conversion rates with the median of other approved listings in the same category and period (`lib/benchmarks.ts`). Peers in the same destination are used when 5+ of them each have 20+ in the rate's denominator; otherwise the whole category, and the dashboard, PDF and email say which. Peers are never named.

**Weekly email summary (ANL-07):** owners add and confirm an email on `/dashboard/notifications` and tick the weekly summary. The daily job sends it on Mondays (IST) for each Premium listing they own (`lib/summary.ts`). Email goes through Resend: set `RESEND_API_KEY` and `EMAIL_FROM` (a verified domain). Without a key it is logged in dev and errors in production.

**Referral discount (PAY-16):** each business has a referral code on its billing page. A new business enters it before its first plan; when that first plan is paid, the referrer earns a credit worth 10% off a later renewal (max 3 credits at a time, not stacked with a coupon). The referrer is told when the credit is earned (WhatsApp template `yk_referral` must be submitted to Meta, plus push), and admins can review and void referrals at `/admin/referrals` (reason required, audit-logged). See `lib/referrals.ts`.
