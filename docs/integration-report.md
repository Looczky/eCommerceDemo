# Phase 4 central integration

Date: 2026-10-26. Integrated the frontend, backend and data handoffs centrally.
No product features or dependencies added. No independent QA/reviewer agents
were launched; this report covers the requested integration work.

## API and contract verification

Frontend JSON calls use the contract paths, same-origin credentials,
`Content-Type: application/json`, and frozen `Idempotency-Key` headers for orders.
Session success handles its empty 204 response. Quotes consume `{ quote }`,
checkout consumes `{ order }`, and error handling consumes `{ error }`.
Server-rendered catalog/detail/confirmation pages import shared server services
directly. Confirmation uses the guest cookie without exposing credentials in URLs.
No DTO or service signature changes were needed.

Production API/browser checks verified:

- Categories and catalog pagination/sorting, product detail fields, local SVGs,
  malformed/repeated/unknown filters, and literal SQL wildcard search.
- Authoritative cart quote totals, zero fees, unavailable product state,
  invalid quantities, foreign-origin rejection and the 16 KiB request limit.
- Session bootstrap, missing-session checkout rejection, unknown client-total
  rejection, expected-price conflict details, server-calculated order totals,
  successful persistence and matching confirmation snapshots.
- Exact-key replay returns the same order without a second stock decrement;
  changed payload with the same key conflicts. Confirmation excludes private
  contact/hash values and a different browser cannot retrieve the order.

## Database setup

`npm run db:up`, `npm run db:deploy`, `npm run db:seed`, and
`npm run db:generate` passed for development. Development was already migrated;
no migration was pending. Seeding upserted four categories and 25 products
(24 active) while preserving prices/inventory.

Added `npm run db:test:prepare` and `scripts/prepare-test-db.ts`. This validates
`TEST_DATABASE_URL` with the existing guard, passes it explicitly as the child
commands' database URL, applies committed migrations and runs the normal
non-destructive seed. The initial migration was successfully applied to
`ecommerce_demo_test` on port 5433 and its seed succeeded. No reset, truncation or
data deletion occurred. Checkout verification created simulated test orders and
decremented test inventory; development inventory was not used for purchases.

## Integration fixes

The first browser/API run found three failing assertions: unknown product and
unauthorized order pages displayed not-found content with HTTP 200. Root
`src/app/loading.tsx` caused streaming before the lookup/authorization check.
Next.js fixes HTTP status once streaming begins, as documented in its
[loading status-code guidance](https://nextjs.org/docs/app/api-reference/file-conventions/loading#status-codes).

Moved the existing home page and loading UI into `src/app/(catalog)/` without
changing `/`. Product/order pages now resolve existence/authorization before
streaming and return HTTP 404. Catalog loading behavior is preserved.

After the move, stale `.next/dev/types` still referenced the old root page and
caused TS2307/TS2344 errors. Cleared that generated directory and reran route
generation; no application type errors remained. Updated the obsolete foundation
smoke test to assert the actual storefront title/content/styles and added
repeatable API/customer route integration coverage.

## Customer routes verified against production

| Route / state | Result |
| --- | --- |
| `/` | Renders 24 active products and storefront styles/metadata |
| `/?q=mug&category=home-living&inStock=true` | Browser filter submission updates URL and shows matching product |
| `/products/stoneware-mug` | Details render; add-to-cart works |
| `/cart` | Quantity update and refresh preserve cart; empty state after purchase |
| `/checkout` | Form submits session and order requests successfully; empty-cart state works |
| `/orders/[orderId]` | New persisted order displays and survives reload in owning browser |
| Missing product / foreign or missing-cookie order | Not-found UI with HTTP 404 |
| Invalid filters / no results | Reset and empty-results UI render |
| Narrow viewport | Empty/invalid/not-found routes checked at 390 × 844; no horizontal overflow in checked state |

No browser page errors were observed in the complete shopping journey.

## Actual check outcomes

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed after clearing stale generated types |
| `npm run lint` | Passed with zero warnings |
| `npm test` | 5 unit tests passed |
| `npm run db:test:prepare` | Test migration and seed passed |
| `npm run test:integration` | 1 PostgreSQL/Prisma connection test passed |
| `npm run build` | Production compilation, TypeScript, route collection and prerendering passed |
| `npm run test:e2e` | 5 Chromium/API tests passed after the route-boundary fix |

The Playwright production server was shut down automatically. Database services
remain running. Existing package versions and shared contracts are unchanged.

## Remaining failures and limits

No failures remain in the executed integration checks. Independent QA/security
review, concurrent inventory/idempotency race stress, fault-injected network
recovery, full accessibility audit and broad cross-browser/visual coverage were
not performed in this phase. The existing ESLint 9 deprecation notice remains
a tooling maintenance item. These passing integration checks do not claim the
entire Phase 5 acceptance program has been completed.
