# Next.js validation

## Completed

- Next.js 16.5.1, React 19.3.1, TypeScript 5.9.3, mysql2 3.26.6, bcryptjs 3.0.3, Stripe SDK 22.6.1 and Zod 4.5.4 restored from existing local installations without downloading dependencies.
- TypeScript application check passed after correcting SQL argument types.
- Seven domain/security tests passed: exact money/thresholds, checkout validation/client price stripping, CSRF/origin, payment binding, image path/inventory validation, media traversal, legacy bcrypt compatibility.
- Full production build passed using Webpack in `.next-build-check`: compilation, TypeScript, page generation and build tracing succeeded. Routes include the storefront, admin, native API, Stripe webhook and media handlers.

## Runtime verification pending

The sandbox returned `connect EACCES 127.0.0.1:3306` for the new Node process. Automatic escalation review was unavailable because its usage limit had been reached. The owner has been asked to run `npm run db:setup` and `npm run dev` outside the sandbox and agreed to report when the server is ready.

Until that runtime is ready, do not claim Next.js MySQL migration, storefront integration, authenticated admin mutations or Stripe end-to-end payment success as verified. Earlier PHP results are separate historical checks.

## Known environment findings

Turbopack could not create a Windows junction inside the sandbox. The application uses the supported Webpack option instead. One initial Webpack attempt was blocked creating a generated directory; later compilation succeeded after preparing output directories.

The existing Stripe key is test-mode and private. The PHP test-session attempt had returned an API error and CLI PHP lacked a configured CA bundle; that PHP path has been archived. The Next.js implementation uses the Stripe SDK and normal Node TLS verification. Its successful test transaction remains unverified. Webhook forwarding/signing-secret configuration also remains pending.

## Review artifacts

Code: `app/`, `components/`, `lib/`; additive setup: `scripts/setup.mjs`; test suite: `tests/security.test.ts`; legacy code/config: gitignored `legacy-php/`; current secrets: gitignored `.env.local`.
