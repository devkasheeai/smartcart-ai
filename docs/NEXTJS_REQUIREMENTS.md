# Next.js implementation brief

Source: the owner requested a Next.js rewrite and authorized obtaining a full implementation prompt from the already-open ChatGPT conversation. The generated prompt is in https://chatgpt.com/c/6b1e7bad-14ac-83e8-8761-7e699aa85417 (latest response).

## Accepted implementation scope

1. Next.js App Router, React, TypeScript and native Node Route Handlers; mysql2 pooling/prepared statements/transactions; Stripe SDK; Zod validation; no PHP runtime dependency.
2. Preserve the emerald, ink and off-white Stitch direction, existing local images and responsive product/card/navigation patterns; PKR prices throughout.
3. Preserve users/products/orders/order_items/login_attempts, their IDs and relationships. Apply additive schema changes only. Continue accepting PHP bcrypt hashes.
4. Working homepage/catalog/search/filter/sort/pagination/product details/related products/cart/wishlist/accounts/profile/order history/guest order links.
5. COD plus Stripe test hosted Checkout, server-calculated totals, row-locked stock, unique checkout keys, Stripe idempotency, signature-verified webhooks, verified order/amount/currency and idempotent settlement/stock restoration.
6. Explicit test refunds for eligible paid cancellations; no cancellation after shipping/delivery. Retain stock while remote payment state is unknown.
7. Separate protected admin with real analytics, products/create/edit/archive, image uploads, categories/inventory, searchable orders/status/cancellation, customer directory and order history.
8. Opaque server sessions, cookie protection, CSRF/origin checks, per-endpoint role/ownership checks, login throttling, upload validation and private configuration.
9. No fabricated reviews/statistics/live AI, no live payment keys or charges. Guided product finder applies catalog preferences.
10. No silent admin provisioning or GitHub push. Owner approval/repository details are separate outstanding steps.

## Verification expectations

TypeScript and production build; domain/security unit tests; localhost checks for MySQL preservation, real customer/cart/order flows, authorization boundaries, COD stock changes, Stripe test checkout success/failure/expiry and duplicate events, plus mobile layouts. Report unverified or blocked tests accurately.

## Deliberate initial limits

Single image and base inventory per product; guided keyword/category/budget finder; no email recovery/live AI/live payments/carrier integration. Customer directory is read-only and capped at 100 matching accounts. No unrelated product expansion was added.
