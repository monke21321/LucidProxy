# ReviewBoost

ReviewBoost helps local businesses get more Google reviews. Each business gets its own QR code and short review link. Customers who scan the code or tap the link land directly on that business's Google review form, and the owner sees every scan and click in a real-time dashboard.

Built with **Next.js 16** (App Router, Cache Components), **Tailwind CSS 4**, **Supabase** (Auth, Postgres, Storage), **Stripe** subscriptions and the `qrcode` library. It deploys on **Vercel**.

---

## Features

| Area | What's included |
| --- | --- |
| Marketing site | Hero, how it works, features, pricing, FAQ, footer, privacy and terms pages, scroll animations, responsive layout |
| Auth | Sign up, log in, forgot/reset password, email confirmation links, sign out, change password, delete account |
| Business setup | Name, type, location, Google review URL (or Place ID), logo upload, live QR preview |
| QR system | Unique code per business (`/q/<code>`) and shareable link (`/r/<code>`) that redirect straight to Google; PNG/SVG download; printable table cards (1 or 4 per page) |
| Analytics | Real scans and clicks only: totals, 7/30/90-day trends with period comparison, devices, busiest days and hours, per-location comparison, CSV export |
| Billing | Stripe Checkout with optional free trial, in-app plan switching with proration, Stripe Customer Portal, webhook sync |
| Plans | Starter $9 (1 business, basic analytics) · Pro $19 (3 businesses, advanced analytics, custom QR colors and logo) · Business $39 (10 businesses, multiple locations) |

### Honest by design

- **No review gating.** Every visitor is sent to the same Google review page. There is no "were you happy?" filter.
- **No fake reviews.** ReviewBoost never writes, posts or edits reviews.
- **No invented numbers.** Analytics count real visits only. Link-preview bots (Slack, iMessage, Facebook…), `HEAD` requests, the owner's own "Open" test clicks and repeat hits from the same device within 30 minutes are excluded. Google doesn't share who leaves a review, so the dashboard reports visits to the review page, not reviews posted.
- **Privacy-friendly tracking.** No IP addresses or visitor cookies are stored. A salted hash of the IP and browser, rotated daily, is used only for de-duplication.

---

## Project structure

```
reviewboost/
├── src/
│   ├── app/
│   │   ├── page.tsx                 # Landing page
│   │   ├── (auth)/                  # login, signup, forgot-password, reset-password + server actions
│   │   ├── auth/callback/           # Handles links from Supabase auth emails
│   │   ├── dashboard/               # Overview, businesses, analytics, billing, settings
│   │   ├── print/[id]/              # Printable table cards
│   │   ├── q/[slug]/  r/[slug]/     # Public QR / review-link redirects (+ tracking)
│   │   ├── link-unavailable/        # Shown for unknown or paused codes
│   │   └── api/                     # Stripe webhook, checkout return, CSV export
│   ├── components/                  # UI primitives, marketing and dashboard components
│   ├── lib/                         # Supabase clients, data access layer, plans, Stripe, QR, validation
│   └── proxy.ts                     # Session refresh + route protection (Next.js 16 "proxy")
├── supabase/
│   ├── migrations/                  # Database schema, RLS policies, functions, storage bucket
│   └── tests/                       # Database security tests (npm run test:db)
└── scripts/stripe-setup.mjs         # Creates the Stripe products/prices (and webhook)
```

---

## Setup

### 1. Prerequisites

- Node.js 20.9 or newer
- A [Supabase](https://supabase.com) project (the free tier is fine to start)
- A [Stripe](https://stripe.com) account (use test mode until launch)

### 2. Install

```bash
cd reviewboost
npm install
cp .env.example .env.local
```

### 3. Supabase

1. **Create the database schema.** In the Supabase Dashboard, open **SQL Editor**, paste the contents of `supabase/migrations/20261202000000_init.sql` and run it. (With the Supabase CLI: `supabase link` then `supabase db push`.) This creates all tables, Row Level Security policies, plan-limit triggers, analytics functions and the public `logos` storage bucket.
2. **API keys.** From **Project Settings → API Keys**, copy the project URL, the publishable (or anon) key and the secret (or service_role) key into `.env.local`.
3. **Auth URLs.** In **Authentication → URL Configuration**, set **Site URL** to your app URL (e.g. `http://localhost:3000` for development) and add `http://localhost:3000/auth/callback` and `https://<your-domain>/auth/callback` to **Redirect URLs**.
4. **Email confirmation.** Leave **Confirm email** on (recommended). Optionally, make links work even when opened on a different device by editing **Authentication → Email Templates**:
   - *Confirm signup:* `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=email&next=/dashboard">Confirm your email</a>`
   - *Reset password:* `<a href="{{ .SiteURL }}/auth/callback?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password">Reset your password</a>`
5. **Email sending (before launch).** Supabase's built-in email service is heavily rate-limited and meant for testing. Configure a custom SMTP provider (Resend, Postmark, SendGrid…) under **Authentication → SMTP Settings**.

### 4. Stripe

```bash
STRIPE_SECRET_KEY=sk_test_... npm run stripe:setup
```

This creates the three monthly plans ($9 / $19 / $39) and prints `STRIPE_PRICE_STARTER`, `STRIPE_PRICE_PRO` and `STRIPE_PRICE_BUSINESS` to paste into `.env.local`. It's safe to rerun.

**Webhook (local development):** install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run

```bash
stripe listen --forward-to localhost:3000/api/stripe/webhook
```

Copy the `whsec_...` secret it prints into `STRIPE_WEBHOOK_SECRET`.

**Customer Portal:** in the Stripe Dashboard go to **Settings → Billing → Customer portal** and click **Save** once (enable cancellations, payment-method updates and invoice history). The "Manage billing" button uses it.

### 5. Run

```bash
npm run dev
```

Open http://localhost:3000, create an account, pick a plan (use Stripe test card `4242 4242 4242 4242`), set up your business and scan your QR code.

---

## Deploying to Vercel

1. Push this repository to GitHub and click **Add New → Project** in Vercel.
2. Set **Root Directory** to `reviewboost` (this app lives in a subfolder of the repository).
3. Add every variable from `.env.example` under **Settings → Environment Variables**:
   - `NEXT_PUBLIC_SITE_URL`: your production URL, e.g. `https://reviewboost.yourdomain.com`
   - Supabase URL and keys, Stripe secret key, the three price IDs, `STRIPE_TRIAL_DAYS`
   - `ANALYTICS_SALT`: a random secret (`openssl rand -hex 32`)
   - `NEXT_PUBLIC_SUPPORT_EMAIL` (optional, shown in the footer)
4. Deploy, then add your custom domain.
5. **Production webhook:** create it in one step with
   `STRIPE_SECRET_KEY=sk_live_... npm run stripe:setup -- --webhook-url https://<your-domain>/api/stripe/webhook`
   (or add it manually under Stripe → Developers → Webhooks with the events listed by the script). Put its signing secret in `STRIPE_WEBHOOK_SECRET` and redeploy.
6. Update Supabase **Site URL** and **Redirect URLs** to the production domain.

> **Important:** QR codes encode `NEXT_PUBLIC_SITE_URL`. Set your final domain **before** customers print codes. Changing the domain later would break printed codes unless the old domain keeps redirecting.

---

## How it works

- **QR code:** `https://<site>/q/<code>` records a *QR scan*, then 302-redirects to the business's Google review URL.
- **Review link:** `https://<site>/r/<code>` records a *link click*, then redirects the same way. `?preview=1` (used by the dashboard's "Open" button) redirects without counting.
- Codes are 8-character random strings generated by the database and never change, so printed codes keep working even if the owner updates their Google link, name or logo.
- **Paused codes:** codes work while the owner's subscription is `active`, `trialing` or `past_due`, and while the business is within the plan's limit (oldest businesses first). Otherwise visitors see a short "paused" notice; reactivating the plan restores them instantly.
- **Google-only destinations:** review URLs must be on `google.*`, `g.page`, `goo.gl` or `g.co` over HTTPS. This is enforced in the app and by a database constraint, so the redirect can never be abused as an open redirect.

## Security model

- **Row Level Security** on every table: users can only read and change their own profile, businesses, events and subscription.
- Billing data (`customers`, `subscriptions`) is written only by the server from verified Stripe webhooks; users can't edit their plan or Stripe customer ID.
- Column-level grants stop users from changing a business's owner, code or timestamps.
- **Plan limits** (1 / 3 / 10 businesses) and the Pro-only QR styling are enforced by a database trigger, so they hold even if someone calls the Supabase API directly.
- Scan events can only be written by `resolve_review_link()`, which only the server (service role) can call.
- Logos live in a public bucket, but uploads and deletions are restricted to each user's own folder (PNG/JPG/WebP, 2 MB max).
- Server actions re-check the session and ownership before every mutation; Stripe webhooks are signature-verified; `?next=` redirects are restricted to same-site paths.

## Changing prices or limits

1. Prices: create new Stripe prices and update the `STRIPE_PRICE_*` variables, then update the displayed amounts in `src/lib/plans.ts`.
2. Business limits: change them in **both** `src/lib/plans.ts` and the `plan_business_limit()` SQL function (new migration).

## Testing

```bash
npm run lint
npm run typecheck
npm run build
PGHOST=localhost PGUSER=postgres npm run test:db   # needs a local Postgres 15+ server, NOT your Supabase project
```

`test:db` creates a throwaway database, loads a minimal stand-in for Supabase's `auth`/`storage` schemas, applies the migration and runs 60+ security checks (cross-user isolation, plan limits, URL validation, tracking de-duplication, pausing, cascade deletes), then drops the database.

## Launch checklist

- [ ] Final domain set in `NEXT_PUBLIC_SITE_URL`, Supabase URL configuration and the Stripe webhook
- [ ] Stripe in live mode: live secret key, live price IDs, live webhook secret, Customer Portal saved
- [ ] Custom SMTP configured in Supabase
- [ ] `ANALYTICS_SALT` set to a random secret
- [ ] Privacy policy and terms reviewed by a lawyer for your jurisdiction (the included pages are a starting point)
- [ ] Support email set in `NEXT_PUBLIC_SUPPORT_EMAIL`
- [ ] Test the full flow in production with a real card, then refund it
