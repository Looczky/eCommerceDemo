# E-commerce implementation plan

Status: admin order-management stage complete through delegated implementation,
independent QA and read-only review. QA reports 51 unit, 12 integration and 14
Playwright tests passing, plus lint, TypeScript and production build. Reviewer
reported no confirmed actionable defect. See `docs/admin-report.md`.

## Scope and approval gate

### Admin order-management stage

User requirements: username/password admin login at `/admin`, order list, click
through to order detail, date filtering with newest first, and a clearly marked
completed/not-completed state. Interpret completion as admin-managed fulfillment,
separate from simulated checkout confirmation. Use one local administrator,
UTC date-only range filters and textual/color Pending/Completed badges; allow
marking completed or pending. Existing orders default to pending.

Delegation plan shown before work:

| Work ID | Owner | Scope / dependency | Acceptance |
| --- | --- | --- | --- |
| ADM-01 | Backend | Define admin auth/API/service/data interfaces in `docs/admin-design.md` and new `src/contracts/admin.ts`; no other writer changes these independently | Explicit auth, date, status, error and storage contracts before dependent work |
| ADM-02 | Data | `prisma/**`; depends on ADM-01 | Non-destructive completion/session/auth-throttle migration, generated client, existing orders preserved |
| ADM-03 | Frontend | `src/app/admin/**`, `src/components/admin/**`; depends on ADM-01 | Login, protected list/detail, date controls, completion badges/actions, clear failure/empty states |
| ADM-04 | Backend | `src/app/api/admin/**`, `src/lib/server/admin/**`, safe credential setup/root env-script wiring; depends on ADM-01/02 | Protected server services/APIs, password hashes, expiring revocable sessions, logout and bounded login throttling |
| ADM-05 | QA | Tests and test infrastructure; follows implementation | Admin/auth/date/status regressions plus affected shop suites, lint/type/build; actual command outcomes |
| ADM-06 | Reviewer | Strictly read-only, parallel with QA when ready | Independent auth/privacy/correctness/migration review; actionable prioritized findings |

Current handoffs: ADM-01 complete (`docs/admin-design.md`, new admin DTOs).
ADM-02 complete: Data applied additive migration
`20261026171138_admin_sessions_order_completion` to development and regenerated
Prisma. Reported product/order counts, money and inventory aggregates unchanged;
both prior orders defaulted Pending with null completion timestamp. ADM-03 and
ADM-04 are running within exclusive frontend/backend scopes. Test database
migration/seed and final validation remain assigned to QA; orchestrator has run
no tests and changed no application code in this stage.

ADM-03/04 complete: Frontend delivered 15 files within admin routes/components
and reported scoped lint/TypeScript checks passing. Backend delivered protected
services/APIs and credential tooling; reported scoped lint/TypeScript plus real
Next environment login/protected-list/logout checks passing. Local credentials
are in `.local/admin-credentials.txt`, mode 0600 and Git-ignored; their contents
are not included in reports. Setup preserves existing config and uses colon-
delimited scrypt encoding compatible with Next/dotenv.

ADM-05/06 complete: QA executed tests with temporary test credentials and a fresh
isolated database; Reviewer independently inspected source read-only. Final QA
reports 51 unit, 12 PostgreSQL integration and 14 browser/API tests passing;
lint, TypeScript and production build also passed. Review found no confirmed
actionable application issue. QA corrected its own fixture/assertion/runner
issues and reran before the final green handoff; no application corrective cycle
was necessary. Orchestrator only inspected handoffs and maintained plans/reports,
with no application/schema/test implementation or QA execution in this stage.

Continuation 2026-10-27: inspected persisted handoff status after interruption.
Data work is complete and is not being repeated. Resumed existing Frontend and
Backend specialist threads for the remaining admin UI/auth/API implementation;
no admin implementation files had been persisted before resumption.

Scheduling: Backend defines interfaces first and hands off; Data and Frontend
then run in parallel. Resume Backend implementation after Data finishes. Keep
at most two specialists active alongside the orchestrator. Then run QA and
Reviewer independently in parallel. Prefer existing specialist threads.

Orchestrator owns planning/status only: no application/schema/test changes or
QA execution. Any validation finding must be consolidated with ID, severity,
component, expected behavior, reproduction and responsible specialist; show the
corrective delegation plan before routing it. Specialists fix their owned code;
QA runs regressions and Reviewer rechecks security/correctness as appropriate.
Repeat until required tests pass and critical findings are resolved or explicitly
accepted. Do not rerun unrelated completed work without a validation reason.

### Existing storefront scope

Build a guest storefront using Next.js App Router, TypeScript, Tailwind CSS,
Prisma, and PostgreSQL. Deliver a product catalog, product details, search and
filtering, a shopping cart, simulated checkout, and order confirmation. Use
Vitest and Playwright for automated verification. No real payment processing.

The approved design is recorded in:

- `docs/architecture.md`: application boundaries, routes, security, and testing.
- `docs/api-contracts.md`: shared DTOs, requests, responses, and errors.
- `docs/data-model.md`: entities, invariants, transactions, and seed data.

Approved demo assumptions: guest purchases, one SKU per product, USD cents,
US-only shipping addresses, zero tax and shipping fees, and simulated order
confirmation without payment processing or email. A versioned localStorage
cart stores product IDs and quantities. An HttpOnly guest cookie protects
confirmation access. Checkout uses authoritative prices, locked inventory,
transactional order snapshots, and guest-scoped idempotency keys. See the design
documents for retry and lost-cookie handling.

The user authorized two parallel Phase 5 agents: QA test creation/execution and
strictly read-only review. Wait for both before consolidating and centrally
fixing critical findings. Do not reset data or introduce product features.

## Agent responsibilities and ownership

| Agent | Responsibility | Owned files during implementation |
| --- | --- | --- |
| Orchestrator | Maintain this plan, establish foundation and shared contracts, coordinate dependencies, integrate, and run release checks | Root configuration, package manifest and lockfile, shared DTOs, integration wiring, `PLANS.md` |
| Architect | Define architecture, API contracts, data model, and resolve design questions | The three design documents in `docs/` |
| Frontend | Responsive, accessible customer pages, components, cart persistence, checkout and confirmation UI | `src/app/**` customer routes/layouts/loading/error UI excluding API handlers; `src/components/**`, `src/hooks/**` |
| Backend | Product queries and APIs, cart validation, checkout transactions, confirmation access, input validation | `src/app/api/**`, `src/lib/server/**`; exclude UI and Prisma schema/migrations |
| Data | Prisma schema, migrations, deterministic seed data and image sources | `prisma/**`; orchestrator copies staged image assets into `public/products/**` |
| QA | Unit, integration, and browser tests; reproducible defect reports | Agreed test directories and fixtures; production fixes go to their owners |
| Reviewer | Independent correctness, security, and maintainability review | Read-only review; findings name affected paths and impact |

The orchestrator owns `src/contracts/**`, `src/lib/db.ts`, and root configuration;
QA owns `tests/**` and receives test configuration ownership by explicit handoff
after foundation. Confirm any additional paths before implementation starts.
Shared types and root configuration have a single writer. Agents request coordinated
contract changes rather than editing another owner's files. Preserve existing
user files, including `AGENTS.md` and `.codex/`.

## Milestones and task dependencies

| ID | Milestone and owner | Depends on | Acceptance criteria |
| --- | --- | --- | --- |
| M0 | Architecture — architect; plan and consistency review — orchestrator | Repository instructions | All four planning documents exist, requirements map to routes/contracts/models, boundaries and tradeoffs are explicit, and no application code is added. User approves before M1. |
| M1 | Foundation — orchestrator | M0 approval | App Router, TypeScript, Tailwind, Prisma/PostgreSQL configuration, shared DTOs, server/client directory boundaries, Vitest/Playwright setup, and environment example are established. Secrets are excluded. Clean setup and command instructions are documented. |
| M2 | Data foundation — data | M1 and approved model | Schema and migrations enforce agreed invariants. Seed data is deterministic and supports catalog/filter/checkout tests. Migrations and seed run successfully against a disposable PostgreSQL database. |
| M3 | Storefront and cart — frontend | M1 and frozen API/DTO contracts; live integration depends on M4 | Catalog/detail/search/filter routes render responsive and accessible states. Cart supports add/update/remove, persistence, and agreed validation feedback. Loading, empty, unavailable-product, and error states work. |
| M4 | Product services and cart validation — backend | M1; database execution depends on M2 | Product reads, pagination, search/filter behavior, cart validation, and error envelopes conform to contracts. Server validates quantities and reads prices from the database. |
| M5 | Checkout and confirmation — backend and frontend in separate owned paths | Backend depends on M2/M4; frontend can build against M1 contracts, then integrate | Server recalculates totals and creates order/item snapshots transactionally. Stock/concurrency and retry behavior meet contracts. Simulated checkout leads to protected order confirmation; failure preserves the cart and creates no partial order. |
| M6 | Integration — orchestrator with owners | M2–M5 | Complete browser journey uses the real PostgreSQL-backed implementation. DTO, environment, migration, hydration, and error-handling mismatches are resolved. |
| M7 | Validation and review — QA and reviewer; fixes — owners | Test design begins after M0; complete validation follows M6 | QA runs unit/integration/browser checks; reviewer reports actionable findings independently. Critical issues are fixed and relevant checks rerun. Orchestrator records actual lint, typecheck, unit/integration test, production-build, and E2E outcomes, including any checks not run. |

Dependency path: M0 approval → M1 → M2 → M4 → M5 → M6 → M7.
M3 branches from M1 and joins M6. Checkout UI can be prepared while backend
checkout is built, using the agreed DTOs and test fixtures.

## Parallelizable work and handoffs

After M1, data can implement `prisma/`, frontend can implement UI against
contract fixtures, and backend can implement validation and service structure
against the agreed model. Backend database verification waits for M2; no agent
guesses a competing schema. Prioritize the data handoff to unblock API checks.

The user explicitly requested three simultaneous specialists for Phase 3;
frontend, backend, and data ran concurrently in available runtime slots.
Backend depends on the data schema for generated Prisma types; frontend uses
the fixed service signatures below while backend is implemented. No specialist
edits shared contracts or another owner's files.

Service handoff under `src/lib/server/`:

- `catalog.ts`: `parseCatalogFilters(URLSearchParams): CatalogFilters`,
  `listProducts(CatalogFilters): Promise<ProductsResponse>`,
  `listCategories(): Promise<CategoriesResponse>`,
  `getProductBySlug(string): Promise<ProductDetailDto | null>`.
- `orders.ts`: `getOrderForGuest(orderId, rawGuestToken): Promise<OrderConfirmationDto | null>`.
- `errors.ts`: shared server `ApiError` class for page/handler error mapping.

The newer user scope locates backend services in `src/lib/server/**` instead of
`src/server/**`. Data stages image sources under `prisma/assets/products/` to
respect its restricted scope. Root seed configuration and public asset copying
remain orchestrator-owned.

QA can design scenarios and fixtures from approved contracts while features
are implemented. Once integration is available, QA execution and reviewer
inspection can run in parallel, with fixes routed to owners. Agents report
modified paths, actual verification results, remaining dependencies, and
contract changes at each handoff.

## End-to-end acceptance criteria

- A new customer can browse seeded products, view a product, and combine
  search/filter/pagination without losing URL state or seeing incorrect totals.
- Unknown products, empty results, invalid query parameters, and service errors
  have the documented responses and usable UI states.
- A customer can add a product, change quantities, remove lines, and reload
  without losing the cart. Invalid or unavailable items are handled explicitly.
- The server uses authoritative prices, validates quantities, calculates totals
  in integer minor units, and rejects tampered or malformed checkout input.
- Simulated checkout creates a consistent order with immutable item and address
  snapshots. Insufficient stock, concurrent purchases, and repeated submission
  cannot create partial orders or unintended duplicate purchases.
- Successful checkout reaches an order confirmation with the purchased items
  and totals; unauthorized users cannot retrieve another customer's order data.
- Core flows work on mobile and desktop with semantic controls, keyboard
  access, labels, visible focus, and readable validation errors.
- Critical unit, database integration, and browser journey tests pass. Lint,
  type checking, and production build pass. Any environmental blocker or
  unexecuted check is disclosed rather than reported as successful.
- No real payment credentials or committed secrets are required. Setup,
  migration, seeding, running, and testing instructions are reproducible.

## Change control and current status

M0 is complete and approved. M1 foundation code/configuration is implemented;
lint, type checking, five unit tests, Prisma validation/generation, a clean
lockfile install, production build, development HTTP response, and one production
Chromium smoke test passed. After the user fixed Docker permissions, both
PostgreSQL containers became healthy, the Prisma connection check passed, and
the database integration test passed (1 test). See
`docs/foundation-report.md` for exact versions, commands, and check outcomes.
Phase 3 delivered the M2–M5 implementation through three parallel specialists.
The development migration and seed were applied; four categories, 24 active
products, one inactive fixture and 24 public illustrations are ready. Frontend
and backend scoped lint/TypeScript checks passed. These are implementation
handoffs, not completed end-to-end acceptance. M6 integration verification and
M7 validation/review remained pending at the Phase 3 handoff. No final build or
test suite was run during Phase 3. Full ownership/file lists and setup checks
are recorded in `docs/phase3-report.md`.

Phase 4 centrally verified real API contracts and the complete browser journey.
Development and test migrations/seeds succeeded without reset/deletion. Catalog
streaming was scoped to `src/app/(catalog)/` so product/order not-found responses
return HTTP 404. Stale generated development route types were cleared after
that move. The outdated foundation smoke test was updated and repeatable API/
route integration coverage added. TypeScript, lint, 5 unit tests, 1 PostgreSQL
integration test, production build and 5 Chromium/API integration tests passed.
M6 integration is complete for the requested scope; independent M7 QA/reviewer
work and broader acceptance coverage remain pending. See `docs/integration-report.md`.

Phase 5 ran QA and a strictly read-only reviewer in parallel. The review found
P1 changed-guest replay and two P2 cart/recovery problems. Central fixes bind
browser attempts to their original guest marker, finalize carts idempotently
under a cross-tab lock, retain locks after cleanup failure, and reject unsupported
fresh checkout before submission. Reviewer recheck found no new blocking issue.
Final suites passed on a newly migrated/seeded isolated test database: 35 unit,
6 PostgreSQL integration and 12 Chromium/API tests. Lint, TypeScript and production
build passed. M7 is complete for this validation scope; broader accessibility,
cross-browser and deployment hardening are outside the verified claims.
See `docs/validation-report.md` for prioritized findings and actual command outcomes.
Any later change to shared contracts,
schema, or checkout invariants is coordinated by the orchestrator, documented,
and communicated to affected owners before dependent work resumes.
