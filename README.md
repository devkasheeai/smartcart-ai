# SmartCart AI — Next.js + MySQL

SmartCart AI is now a native **Next.js 16.5.1 / React 19 / TypeScript** application. Its backend uses Next.js Route Handlers, mysql2, bcrypt and the Stripe SDK. No PHP runtime is required by the new application.

The earlier PHP implementation is preserved in the gitignored `legacy-php/` backup. Existing MySQL records and product images are reused. Do not deploy or commit the legacy backup: it contains local configuration.

## Start locally

Requirements: Node.js 24 (installed here), MySQL 8 (Wampserver), npm.

From `D:\wampserver\www\ai projects\smartcart-ai`:

```powershell
npm install
Copy-Item .env.example .env.local  # Only on a fresh installation; do not overwrite your configured file.
# Edit .env.local for your own MySQL and Stripe test credentials.
npm run db:setup
npm run dev
```

This workspace already has `.env.local` configured and local dependencies restored from existing installations on this computer. **Do not overwrite `.env.local`.** On this computer, start with `npm run db:setup` and `npm run dev`.

- Storefront: http://127.0.0.1:3000
- Admin: http://127.0.0.1:3000/admin
- Database: `smartcart_ai`

The old Apache `/ai%20projects/smartcart-ai/` URL is not the Next.js server. Next.js runs on port 3000. Webpack is selected in the scripts to avoid Windows sandbox junction restrictions encountered with Turbopack.

## Database migration

`npm run db:setup` creates the schema if absent, adds payment/session support if missing, and preserves existing users/products/orders/order_items/login_attempts. It does not truncate, drop or recreate populated tables. Demo products are seeded only when the products table is empty. The command reports before/after record counts.

New supporting tables: `web_sessions` (hashed opaque session IDs with expiry) and `payment_events` (unique Stripe event IDs). Existing PHP bcrypt password hashes beginning `$2y$` remain usable through bcrypt compatibility normalization.

Admin product images are stored in the `media_assets` MySQL table and served by `/media/[file]`, so uploads remain available across serverless deployments. New uploads are limited to 4 MB to fit Vercel's request size limit.

Back up the database before deployment or schema changes using your normal MySQL backup procedure. To revert the application, stop Next.js and restore the previous application checkout; the migration is additive, so existing PHP-compatible tables and records remain. Restore a database backup only if needed and only after confirming which data it would replace.

## Storefront

Responsive homepage and category navigation; catalog search, category/brand/budget/stock filters, sorting and pagination; product details/specifications and related products; server-persisted cart and wishlist; registration/login/logout/profile; private customer order history and guest confirmation links; COD and Stripe test hosted Checkout; guided catalog finder using category/budget/keyword filters. Product content is fictional demo data.

## Administration

The `/admin` interface includes real MySQL-derived order counts, paid card revenue, outstanding COD amounts, customer counts, low-stock counts and 30-day order trends. It supports product creation/editing/archiving, pricing and inventory, image uploads, category renaming, order search/filter/pagination, order details/status, eligible cancellation and test refunds, plus a read-only customer directory and customer order history.

Every admin endpoint checks the user's server-side role. Hiding UI is not the authorization boundary. New privileged accounts have **not** been silently provisioned: the earlier account-creation request remains subject to owner approval. Existing admin users, if present in MySQL, can sign in with their existing password. Unauthenticated customers cannot access administrative APIs.

After the owner explicitly approves privileged account creation, they can run `npm run admin:create -- --email=you@example.com --confirm-admin-creation`. This opt-in command refuses to change an existing account and displays a random password once in the local terminal. It is never run automatically by setup or application startup.

## Stripe TEST checkout

The existing test secret was transferred from the owner's open Stripe test dashboard into protected local configuration and migrated to `.env.local`. It is never exposed as a `NEXT_PUBLIC_` variable or committed to Git. Live secret keys are rejected. Card data is collected only on Stripe's hosted checkout.

- Prices and shipping totals come from MySQL and use integer minor units.
- Checkout locks inventory rows and saves orders transactionally before starting Stripe.
- Unique checkout keys and Stripe idempotency keys prevent duplicate orders/sessions.
- Payment returns re-fetch the Stripe session and verify session ID, order reference, amount, PKR currency and test mode. A redirect alone does not mark an order paid.
- Webhooks verify the raw-body signature with the Stripe SDK and re-fetch the session.
- Duplicate event IDs and row locks make settlement and expiry stock restoration idempotent.
- Unpaid sessions can be expired/cancelled. Paid unshipped test orders require an explicit successful test refund before cancellation/restocking.
- Shipped and delivered orders cannot be cancelled.

Webhook URL: `http://localhost:3000/api/stripe/webhook`.

For real local webhook delivery, use an official Stripe CLI installation in test mode:

```powershell
stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded --forward-to http://localhost:3000/api/stripe/webhook
```

Place that listener's `whsec_...` signing secret in `STRIPE_WEBHOOK_SECRET` in `.env.local`, then restart Next.js. A localhost URL cannot receive Stripe's internet webhook deliveries directly. Webhook forwarding is not yet configured in this workspace. Without it, payment return pages and admin refresh can verify a payment; for missed returns or expired sessions run `npm run payments:reconcile`.

If session creation times out, retry the saved order to recover the same Stripe session using its idempotency key. Stock is kept reserved while payment state is uncertain; it is not released on an unverified timeout. Reconciliation reports unresolved attempts for manual review.

Use Stripe's official fake test cards only. No real payment has been performed. A successful end-to-end test payment is still pending runtime verification.

## Checks

```powershell
npm run typecheck
npm test
npm run build
npm start
```

Security/domain tests cover PKR rounding, delivery thresholds, checkout input validation, ignored client prices, origin/CSRF rejection, payment amount/currency/order/test-mode checks, unsafe image paths, media traversal rejection and legacy bcrypt compatibility.

The prior PHP test reports in `docs/TEST_RESULTS.json` describe the legacy version only. Do not treat them as proof of the Next.js migration. Current migration checks and execution limits are recorded in `docs/NEXTJS_VALIDATION.md`.

## Vercel deployment

The source repository is `https://github.com/devkasheeai/smartcart-ai`. A public deployment needs a hosted MySQL-compatible database; the computer's local `127.0.0.1` database is reachable only on that computer. TiDB Cloud Starter is the selected demo provider. Create a **MySQL-compatible** Starter instance with a **$0 spending limit**, then configure Vercel's `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_SSL=1`, `APP_URL` and the Stripe **test** secret in the project environment. TiDB Cloud Starter requires TLS for public connections. Keep all credentials out of Git.

Initialize the remote database once with `npm run db:setup` using those remote variables from a trusted terminal. This creates empty tables and demo product seeds; it does not copy local customer or order records. Configure a real `STRIPE_WEBHOOK_SECRET` for the deployed `/api/stripe/webhook` endpoint before relying on asynchronous payment events. Test a hosted checkout end to end before publishing the store as ready for payments.

## Security and scope

Sessions use opaque random IDs stored as hashes in MySQL, HttpOnly/SameSite cookies, expiry, rotation on authentication and revocation on logout. Mutations require origin and CSRF validation. SQL values use prepared statements; upload paths are generated and binary signatures/size are checked. Media is served through a restricted image route. Secrets remain outside public assets and are gitignored.

Before public launch, supply real products/images, business/support information, approved privacy/returns/delivery policies, production HTTPS, least-privilege database credentials, backup/monitoring, email recovery, tax/shipping requirements and production webhook configuration. The guided finder uses catalog filters, not live AI. Password recovery email and multi-variant inventory are not configured. Customer directory currently shows up to 100 matching accounts.

## Design and development brief

ChatGPT generated the original Stitch design prompt and the subsequent Next.js implementation brief in this conversation: https://chatgpt.com/c/6b1e7bad-14ac-83e8-8761-7e699aa85417

Stitch project: https://stitch.google.com/projects/448681550819998453

The Next.js implementation adapts the emerald/off-white desktop/mobile design, reusing the original locally extracted hero and illustrative local product photos. Detailed scope is in `docs/NEXTJS_REQUIREMENTS.md`. No GitHub push has been made; repository details are still awaited.
