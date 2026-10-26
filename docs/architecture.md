# E-commerce demo architecture

Status: implemented and independently validated within the scope of `validation-report.md`. The orchestrator records milestones in `PLANS.md`. Wire contracts and persistence definitions are in `api-contracts.md` and `data-model.md`; validation findings and central recovery corrections are documented below and in the validation report.

## Scope and assumptions

Build a single-store guest shopping demo with Next.js App Router, TypeScript, Tailwind CSS, Prisma, PostgreSQL, Vitest, and Playwright. A customer can browse, search and filter products, inspect details, maintain a cart, complete simulated checkout, and view an order confirmation.

- One currency: USD. All money uses integer minor units (cents); formatting happens at presentation boundaries. No floating-point price arithmetic.
- Products have one SKU and one stock counter; no variants. Orders contain physical-product shipping details solely to demonstrate checkout.
- Shipping and tax are explicitly zero for this demo. UI labels this assumption and the absence of payment processing. No card fields, payment credentials, payment provider, or email sending.
- No login, admin interface, discounts, returns, fulfillment, inventory reservation, cross-device cart, or automatic order-recovery flow. Deployment and production operations are future work.
- Production-style structure means server validation, concurrency-safe writes, private confirmations, accessible UI, and testable modules; it does not imply a production-ready shop or tax calculation.

## System and module boundaries

Use one Next.js application and one PostgreSQL database. Route handlers and Server Components call the same server-only services; Server Components do not make HTTP calls back into their own application. Use the Node.js runtime for Prisma-backed routes. Do not add a separate API server, message queue, or general repository abstraction.

| Proposed location | Responsibility / implementation owner |
| --- | --- |
| `src/app/**/page.tsx`, layouts and route loading/error UI | Frontend; server rendering and client composition |
| `src/components/**`, `src/hooks/**` | Frontend; interactive UI and browser state |
| `src/app/api/**/route.ts` | Backend; HTTP parsing, origin checks, cookies, DTO serialization |
| `src/lib/server/**` | Backend; catalog, quoting, checkout, order authorization, server validation (Phase 3 user scope) |
| `src/lib/db.ts` | Orchestrator foundation; shared Prisma client, marked server-only |
| `src/contracts/**` | Orchestrator; runtime-independent DTOs and shared limits, frozen before parallel work |
| `prisma/**` | Data; schema, SQL migrations, seed |
| `prisma/assets/products/**`, published to `public/products/**` | Data owns image sources; orchestrator publishes local seed assets |
| `tests/**`, test configuration | QA after implementation ownership is handed over |

The frontend may consume DTO types and pure formatting helpers; it must not import Prisma, database models, cookies, or server secrets. Shared contracts describe public values rather than exposing ORM-generated types. Backend validation may use a validation library, but public DTOs remain plain TypeScript types. Shared contract/configuration edits go through the orchestrator to prevent overlapping ownership.

## Pages and rendering

| Route | Behavior and rendering |
| --- | --- |
| `/` | Server-render catalog; query string is the source of truth for search/filter/sort/page |
| `/products/[slug]` | Server-render active product details; client quantity/add-to-cart controls |
| `/cart` | Client cart UI inside a server page; load persisted cart and request an authoritative quote |
| `/checkout` | Client validated form and quote inside a server page; bootstrap guest session through a route handler |
| `/orders/[orderId]` | Dynamic, private server page; authorize using guest cookie and shared order service |

Catalog filters use URL parameters so refresh, links and browser navigation work. Product cards link to detail pages; out-of-stock items remain browsable with disabled purchase controls. Product absence/inactivity yields a proper not-found page. Provide explicit loading, empty, validation, and recoverable server-error states.

Client Components are limited to search/filter controls, cart provider, quantity controls, checkout form and necessary interactions. Server pages load catalog data through services using exactly the filters and result DTOs in the API contract. Catalog reads are explicitly uncached for this demo to avoid stale stock/pricing surprises; order and checkout responses are always private and `no-store`.

## Cart lifecycle

The browser persists a versioned cart under `ecommerce-demo:cart:v1`: `{ version: 1, items: [{ productId, quantity }] }`. Do not store contact data, guest cookies, prices, or server order responses there. The product list may supply temporary in-memory display data; an authoritative quote reconstructs persisted cart display after reload.

Hydrate the cart after mount; render a loading state until hydration finishes to avoid a false empty cart or hydration mismatch. Validate stored shape, UUIDs, integer quantities and bounds; discard malformed entries, coalesce repeated IDs within the allowed quantity, and cap distinct products. Handle unavailable browser storage with an in-memory cart and a clear persistence notice. Use the browser `storage` event to synchronize cart changes between tabs.

Adding or changing an item requests a fresh quote. A quote is a current estimate and does not reserve stock. The quote reports unavailable and insufficient-stock lines so the customer can remove or reduce them. Checkout is disabled until the latest quote is valid. Abandoned carts never change inventory.

The cart record also supports `completedOrderIds`, non-secret public order
references used as completion receipts. Cart items and receipt commit together
inside a same-origin Web Lock. Completion checks the live pending key and reads
the current shared cart before subtraction; cloned tabs and stale response
handlers cannot consume the same order twice. Failed attempt deletion retains
the lock, and receipt-based retries avoid another deduction. Fresh checkout
checks Web Locks before submitting; unsupported browsers get an explanation
without creating an order. Storage failures during recovery fail closed.

## Guest identity and private confirmation

Phase 5 recovery correction: `POST /api/session` returns a non-bearer,
domain-separated `Checkout-Session` response header. Browser saved attempts now
contain `{ key, body, sessionMarker }` and send the original marker on every
order POST. A mismatched marker (including a valid replacement guest cookie)
returns `SESSION_REQUIRED` before writes. Legacy attempts lacking a marker stay
locked without automatic replay. No raw cookie or database ownership hash is
returned to JavaScript. See the updated API contract for non-UI caller behavior.

Checkout bootstrap explicitly calls `POST /api/session` from the browser; a Server Component never attempts to set a cookie. The route sets a cryptographically random 32-byte base64url `demo_guest` cookie if absent or malformed. Cookie options: HttpOnly, SameSite=Lax, Path=/, host-only, seven-day Max-Age, Secure in HTTPS production. A valid existing cookie is retained; no token is returned to JavaScript. Bootstrap completes before submitting an order and is deduplicated within a tab.

Persist only SHA-256 of this token as the order's guest ownership value. Both order pages and order API reads require the cookie and filter on `(orderId, guestTokenHash)`. A missing or different cookie cannot recover an order, including after browser cookie expiry. Return the same not-found result for a missing, foreign, or unknown order; an unguessable order ID alone grants no access. No order-list endpoint exists. The cookie is a bearer capability: losing it loses demo confirmation access; clearing the cart does not clear it.

Cookie expiry here is browser retention, not a server-enforced revocation scheme: a copied bearer token remains valid until its orders are removed. The demo does not claim expiry of stolen credentials or offer account-grade session management. This limitation is acceptable for a non-deployed demo; a public deployment needs server-expiring sessions and retention policy.

Require the configured same origin on all state-changing POST endpoints, accept JSON only, and do not enable cross-origin credentials. Set private/no-store response headers for session, quote and order operations. Avoid recording cookies, idempotency keys, request bodies, addresses or email in logs. Never place confirmation credentials in URLs or browser storage. Provide a checkout notice asking for fictional demo contact details.

## Checkout and concurrent inventory

The server owns product availability, prices, currency and totals. The request includes quoted `expectedUnitPriceMinor` solely as a consistency assertion: a mismatch fails with `PRICE_CHANGED`; it never becomes the charged or stored price. Tax and shipping are derived from the demo's zero-value rules.

1. Validate origin, content type, cookie, idempotency header, body shape, limits, and duplicate product IDs. Canonicalize the request and compute its SHA-256 hash.
2. Look up `(guestTokenHash, idempotencyKey)` **before querying current products**. For a matching request hash, return the original order unchanged. A different hash returns `IDEMPOTENCY_CONFLICT`.
3. Begin a Prisma interactive database transaction. Insert the order header with the unique guest/key pair, request hash, contact snapshot and provisional zero totals. This uncommitted row claims the idempotency key; it is never exposed as a partial order.
4. Lock all requested product rows in ascending product-ID order using a parameterized PostgreSQL `SELECT ... FOR UPDATE`. Read current values under those locks and validate existence, active status, stock and expected prices. Every checkout uses the same locking order.
5. Calculate bounded integer totals, decrement stock, create immutable item snapshots and set final order totals/status within that transaction. Commit only when all operations succeed. Validation failure rolls everything back, including the provisional header and key claim.
6. A concurrent duplicate insert on the guest/key unique constraint waits for the first transaction. If it then reports that specific unique violation, roll back, load the committed order and compare request hashes before returning replay or conflict. Do not treat unrelated unique violations as replays. If the first transaction rolls back, the other insert can proceed normally.
7. Apply a small bounded retry for recognized transient transaction/deadlock errors, with the same key and body. After exhausted retries return a retryable service error; clients retain the request for safe retry.

Inserting the idempotency claim before reading inventory makes concurrent exact retries succeed even if the first purchase exhausted stock. Row locks prevent two distinct orders from overselling; database checks provide a second guard. No external HTTP call occurs inside the transaction. Prices, product active status and quantities are rechecked at commit time regardless of a prior quote.

On submit, freeze the exact cart, quote prices and normalized form payload, create an idempotency UUID and persist `{ key, body, sessionMarker }` in `sessionStorage` for network/reload recovery within that tab. This contains demo contact information; clear it on success or explicit abandonment and never use localStorage. Disable cart and form edits in that tab while an attempt is unresolved. After an uncertain network result or retryable service error, retry the frozen request/key before allowing edits. On page load, check for an unresolved stored attempt **before session bootstrap**: submit its original request and marker directly without calling `POST /api/session`. If that returns `SESSION_REQUIRED`, stop recovery and explain that the old purchase cannot be looked up; do not bootstrap a new identity and silently resubmit it. Only a fresh checkout without an unresolved attempt bootstraps normally.

After a definite validation/conflict result, discard the attempt, refresh the quote, allow corrections and generate a new key on resubmission. A successful response clears that attempt and removes purchased quantities from the current cart (preserving additions made in other tabs after the frozen snapshot), then navigates to confirmation. Disable repeated submit controls; the server remains the actual duplicate-order safeguard. Explicitly abandoning an unresolved attempt does not cancel a possibly committed order; communicate that fact before allowing a fresh purchase.

## Verification strategy

- Vitest unit tests: stored-cart normalization and quantity boundaries; filter and checkout validation; integer totals; canonical request hashing; price-change and error mapping behavior.
- PostgreSQL integration tests: catalog filters/paging; quote states; transactional rollback; competing final-unit purchases; concurrent identical idempotency keys; altered-payload reuse; replay after product price/stock changes; foreign/missing-cookie confirmation denial. Use a real isolated PostgreSQL database, not SQLite or mocks, for lock and constraint behavior.
- Playwright: browse → details → add → update → refresh cart → checkout → confirmation; search/category/stock/sort filters; empty cart and no-results states; invalid checkout; stock/price conflict recovery; reload/retry confirmation without a duplicate order. Use deterministic seeds and avoid sharing inventory across parallel tests.
- UI validation: keyboard operation, form labels and associated error messages, focus on failed submission, status announcements for cart changes, responsive narrow/wide views and local image rendering.
- Required final checks: lint, TypeScript, unit/integration tests, production build and E2E. Report commands and actual results, including blocked checks; architecture completion does not satisfy implementation acceptance.

## Milestones, dependencies and integration risks

1. Freeze these contracts and the conceptual model; orchestrator records decisions in `PLANS.md`.
2. Orchestrator creates framework/tooling, shared DTOs/limits, Prisma singleton and environment examples. Select compatible package versions during foundation and record them; this design does not pin versions.
3. Frontend and backend implement against the frozen contracts while data creates schema, migrations and deterministic seed. Respect the repository's actual agent concurrency limit and distinct file ownership; stagger a specialist when slots are occupied. Backend integration depends on generated Prisma types, and database-backed tests depend on a migrated seeded database.
4. Orchestrator integrates and resolves DTO/schema drift, origin/cookie setup, database connectivity, loading behavior and rollback/idempotency paths.
5. QA and reviewer validate in parallel once interfaces stabilize. Fix critical findings, run all final checks and report remaining limitations.

Highest risks are money-unit drift, missing runtime validation, transaction races, stale quote acceptance, accidental order exposure, cookie bootstrap/recovery races, and destructive test database reset. Keep API/model documents synchronized via the orchestrator. Test setup must refuse destructive resets unless the explicitly configured database is a disposable test database. Guest-session loss and simultaneous first-time bootstrap in different tabs can make a confirmation inaccessible; the UI should explain this limitation and avoid automatically resubmitting an uncertain purchase with a new cookie. Public hosting, rate limiting, bot resistance, server-expiring sessions, legal/tax requirements and operational monitoring require a separate production-hardening task.
