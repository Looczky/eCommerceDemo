# Data model and persistence rules

Status: approved model implemented in Phase 3, with the initial migration and seed applied to development PostgreSQL. Final behavioral/concurrency verification and test database setup remain pending. `prisma/schema.prisma` and SQL migrations are the executable definitions. `api-contracts.md` defines public DTOs; do not expose Prisma records directly.

## Entities

All IDs are UUIDs. Use database timestamps with time zone for `createdAt` and `updatedAt`. Money fields are signed PostgreSQL `integer` cents and are nonnegative unless a tighter range appears below. Currency is restricted to USD by database check. UUID generation may use Prisma defaults; it must not depend on client-supplied order IDs.

### Category

| Field | Type / rule |
| --- | --- |
| id | UUID primary key |
| slug | Unique varchar(80), lowercase slug format |
| name | varchar(100), nonempty |
| createdAt | Timestamp, defaults to now |
| updatedAt | Timestamp, maintained on mutation |

One category has many products; every product belongs to exactly one category. Category deletion is restricted while products refer to it.

### Product

| Field | Type / rule |
| --- | --- |
| id | UUID primary key |
| sku | Unique varchar(64), nonempty |
| slug | Unique varchar(120), lowercase slug format |
| name | varchar(160), nonempty |
| description | text, plain text; application limit 5,000 characters |
| imageUrl | varchar(300), local `/products/...` asset path |
| imageAlt | varchar(200), meaningful nonempty text |
| categoryId | Required foreign key to Category, restrict deletion |
| unitPriceMinor | integer, 1–100,000 cents |
| currency | varchar(3), USD only |
| stockQuantity | integer, 0–100,000 |
| isActive | boolean, true by default |
| createdAt | Timestamp, defaults to now |
| updatedAt | Timestamp, maintained on mutation |

Expose availability as derived `stockQuantity > 0`, not a separate stored flag. Inactive products do not appear in catalog/detail or quote data. Deactivate products instead of deleting purchased ones. Stock decrements occur only inside checkout transactions. Price and active-state updates must use database writes that respect row locks.

### Order

| Field | Type / rule |
| --- | --- |
| id | Server-generated UUID primary key |
| guestTokenHash | char(64), lowercase SHA-256 hex; never the raw cookie |
| idempotencyKey | UUID; unique together with guestTokenHash |
| requestHash | char(64), SHA-256 of normalized checkout payload |
| status | Enum, only `SIMULATED_CONFIRMED` in this demo |
| currency | varchar(3), USD only |
| subtotalMinor | integer, 0–495,000,000 |
| shippingMinor | integer, always 0 |
| taxMinor | integer, always 0 |
| totalMinor | integer, equals subtotalMinor + shippingMinor + taxMinor |
| customerName | varchar(120), trimmed nonempty snapshot |
| customerEmail | varchar(254), trimmed lowercase snapshot |
| shippingLine1 | varchar(200), nonempty snapshot |
| shippingLine2 | varchar(200), normalized empty string if absent |
| shippingCity | varchar(100), nonempty snapshot |
| shippingPostalCode | varchar(10), validated US ZIP format |
| shippingCountryCode | char(2), US only |
| createdAt | Timestamp, defaults to now |

One order has 1–50 item rows. Order ID is the displayed reference; do not create a race-prone sequential human reference. No User, Cart, Payment, CheckoutAttempt or GuestSession table is needed. Guest ownership is a hashed bearer cookie, with the limitations documented in `architecture.md`; no account or server-expiring session is implied.

The checkout transaction first inserts an uncommitted order header with provisional zero totals to claim the unique idempotency pair, then fills its items and totals. Those intermediate values are never committed. Do not expose a public pending state or retain failed orders. A failed transaction releases the key claim and all inventory changes. Only successfully committed orders consume keys.

### OrderItem

| Field | Type / rule |
| --- | --- |
| id | UUID primary key |
| orderId | Required foreign key to Order |
| productId | Required foreign key to Product, restrict product deletion |
| productName | varchar(160), immutable purchase snapshot |
| sku | varchar(64), immutable purchase snapshot |
| quantity | integer, 1–99 |
| unitPriceMinor | integer, 1–100,000, immutable server-price snapshot |
| lineTotalMinor | integer, equals quantity × unitPriceMinor |

Unique `(orderId, productId)` enforces one line per product. The parent order supplies currency. Confirmation always uses snapshot name/SKU/price, even if the product changes later. Order deletion may cascade to items for explicit disposable-test cleanup or a future retention tool; there is no runtime delete endpoint and deletion never restores stock automatically.

## Indexes and invariants

- Unique indexes: Category.slug; Product.sku; Product.slug; Order `(guestTokenHash, idempotencyKey)`; OrderItem `(orderId, productId)`.
- Product indexes: `(isActive, name, id)` for default listing and `(categoryId, isActive, unitPriceMinor, id)` for category/price filtering. Avoid an index for every combination at this seed size.
- OrderItem `productId` index supports foreign-key maintenance. The unique order/product index also supports loading an order's items.
- Order primary key lookup plus owner predicate suffices for private confirmation; no order-list endpoint needs an owner/date index.
- SQL migration CHECK constraints enforce price/stock/quantity bounds, currency/country constants, zero fees, line arithmetic and order total arithmetic. Add them explicitly if the chosen Prisma schema language cannot represent them.
- Nonempty strings, field lengths, hash syntax and slug syntax should be enforced by schema lengths/checks where practical and always by runtime/seed validation.
- A CHECK constraint cannot directly enforce that order subtotal equals the sum of separate item rows or that every order has an item. The checkout transaction guarantees these cross-row rules; real PostgreSQL integration tests verify them. Do not falsely claim a plain CHECK protects a cross-table aggregate.
- Maximum unit price and cart limits bound all sums within integer range. Derive totals from locked database rows; do not persist customer-supplied price expectations as actual prices.

Literal substring search of name/description uses case-insensitive database matching with escaped SQL wildcard characters. A sequential scan is acceptable for a small demo catalog. Do not add Elasticsearch, full-text/trigram extensions, or money `Float` columns. Page count and items should use a consistent read snapshot when fetched together.

## Transaction and migration strategy

Use normal PostgreSQL transactions plus explicit product row locks for checkout. Parameterize `SELECT ... FOR UPDATE`; never interpolate raw product IDs into SQL. Lock products in sorted UUID order, validate the locked records, and make stock decrements/order snapshot writes atomic. See the precise idempotency and conflict sequencing in `architecture.md`.

Default read-committed isolation plus these locks is sufficient for this bounded design. The order-header uniqueness claim serializes same-guest/same-key attempts; product locks serialize purchases of shared stock. Handle the identified idempotency unique-constraint race outside the failed transaction, then return the committed snapshot. Bounded transient transaction retries preserve the same request/key. Missing/inactive/insufficient-stock or changed-price checks roll back the entire transaction.

Maintain committed SQL migrations, including checks and indexes. Development uses the normal Prisma migration workflow; non-development environments apply already-reviewed migrations. Do not use schema push as deployment history. Provide environment variable examples with placeholders; credentials stay in ignored local environment files. At minimum document `DATABASE_URL`, `APP_ORIGIN` and a separate `TEST_DATABASE_URL`. Runtime and tooling connection details are chosen and verified during foundation.

## Seed and test data

- Seed approximately 24 products across four named categories, with deterministic UUIDs, SKUs, slugs, integer prices and local image paths. Include stock-zero, stock-one, inexpensive and higher-price products, descriptions with searchable words, and an inactive fixture outside the public catalog.
- Seed categories/products by stable unique IDs with upserts. Normal repeat seeding updates descriptive catalog data but must not overwrite existing stock counters or prices; those values are initial-create defaults. A separately explicit development/test reset may restore fixture state after clearing orders.
- Do not seed orders or real personal data. Keep category/product IDs identical between fixtures and browser assertions, but assert user-visible behavior rather than coupling every test to exact row ordering.
- Unit tests use pure fixtures. Integration and E2E use disposable PostgreSQL databases and migrations. Validate the target test database against an explicit test-only marker/name before destructive cleanup; never fall back to `DATABASE_URL` for a reset.
- Concurrency tests allocate fresh products/stock and use distinct guest cookies/keys as appropriate. Test workers either get isolated databases or run inventory-mutating suites serially with fixture reset between cases. No acceptance test relies on another test's order or inventory mutation.

## Persistence acceptance checks

Data implementation must demonstrate that negative stock and invalid quantities are rejected, one checkout cannot partially decrement inventory, competing purchases of the final unit produce one order, concurrent exact retries produce one order and one decrement, replay survives later price/stock changes, altered-body key reuse conflicts, product edits do not alter historical order snapshots, and a foreign or missing guest cookie cannot read the confirmation. These are required implementation tests, not results of this planning phase.
