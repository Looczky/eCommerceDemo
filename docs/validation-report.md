# Independent validation and remediation

Date: 2026-10-26. QA and reviewer ran concurrently. QA owned tests only;
reviewer modified no source, tests, configuration or database state. The
orchestrator consolidated findings and made production fixes after both agents
finished. The reviewer then performed a bounded read-only recheck of those fixes.

## Consolidated findings, prioritized

| Priority | Finding and evidence | Resolution |
| --- | --- | --- |
| P1 | Saved uncertain checkout could be replayed as a new purchase after its original guest cookie was replaced by another valid guest cookie. Guest-scoped uniqueness alone did not bind browser recovery to its original owner. Reviewer confirmed from source; the corrected scenario is now exercised in Chromium. | Session bootstrap returns a domain-separated, non-bearer `Checkout-Session` marker. Browser attempts persist/send it; server rejects mismatches before writes. Legacy no-marker attempts remain locked rather than silently discarded. |
| P2 | Original and remounted checkout success handlers could both subtract the same purchase, removing later cart additions. QA reproduced quantity 3 where 4 was expected after a later addition to 5 and one purchased unit. | Completion checks the live attempt key, reads the latest shared cart under a Web Lock, and atomically stores items plus public order-reference receipt. Stale callbacks skip deduction/navigation; cloned tabs share completion receipts. |
| P2 | `clearAttempt` unlocked state even when sessionStorage deletion failed, retaining a replayable request across reload. Reviewer confirmed from source. | Cleanup returns failure and keeps the attempt locked. Persisted completion receipts prevent another deduction during recovery; explicit abandonment also stays locked if deletion fails. |

All three findings are fixed and have regression coverage. The reviewer recheck
confirmed their source-level resolution and found no new blocking regression.
No additional confirmed server pricing, owner authorization, transaction or SQL
constraint defect was reported. This is not a claim that no undiscovered bugs exist.

Web Locks availability is checked before fresh submission, so an unsupported
browser does not create an order then discover it cannot finalize the cart.
Previously saved recovery still fails closed when storage/coordination cannot
be used. This compatibility behavior has an executed browser test.

## Test coverage and ownership

QA added:

- `tests/unit/server-contracts.test.ts`: filter parsing, invalid query shapes,
  checkout boundaries/normalization, integer totals, canonical request hashing,
  and guest token validation.
- `tests/integration/catalog-orders.test.ts`: mixed quote states, transactional
  rollback, competing final-unit purchases, concurrent exact replay, replay after
  price/stock mutation, immutable snapshots and owner privacy.
- `tests/e2e/api-validation.spec.ts`: malformed checkout requests and media type.
- `tests/e2e/checkout-remount-race.spec.ts`: delayed successful response/remount.
- `tests/e2e/checkout-owner-change.spec.ts`: uncertain purchase and replaced cookie.

The orchestrator corrected owner-change test harness issues (Response serialization
and ambiguous Next.js route-announcer alert), added marker unit coverage, and
added `tests/e2e/checkout-storage.spec.ts` for failed deletion, cloned attempts,
legacy attempts and preflight Web Locks rejection. No failure assertions were
weakened to match broken behavior.

Integration tests create their own PostgreSQL product fixtures and deactivate
only their own fixtures afterward. They do not reset/delete existing data.
Browser scenarios use shared seeded inventory and are serialized across files
with `workers: 1`; actual races are driven explicitly within a test. This fixed
a harness interference failure where simultaneous purchases changed another
test's expected stock. Repeated browser runs consume test stock; use fresh
disposable test databases for complete repeat runs, not development inventory.

## Actual execution record

Initial QA execution before the two recovery regressions: 34 unit tests,
6 PostgreSQL integration tests and 6 browser/API tests passed. Scoped test lint
and TypeScript checks passed. The new remount regression failed with the actual
double-subtraction mismatch. QA's later owner-change execution was blocked by
sandbox startup (`bwrap`); the orchestrator subsequently ran it outside the
unavailable sandbox using the approved execution path.

After central fixes, the first expanded browser run passed 10/11; the remaining
stock assertion failed because concurrent files purchased the same seeded mug.
With file workers serialized, 11/11 passed. The added unsupported-browser
preflight scenario then passed as a focused run.

Final complete suite run used a fresh isolated database,
`ecommerce_validation_1793030300320_test`, on the test PostgreSQL service.
It was created without deleting or resetting the existing test/development
databases. `TEST_DATABASE_URL` and `DATABASE_URL` were scoped to that new database
for child commands; the existing URL guard validated the target. Committed
migrations and the deterministic seed were applied before running suites.

| Final command | Actual result |
| --- | --- |
| `npm run db:test:prepare` with isolated environment | Migration and seed passed: four categories, 25 products, 24 active |
| `npm test` | 35 passed across 2 files |
| `npm run test:integration` | 6 passed across 2 files, real PostgreSQL |
| `npm run test:e2e` | 12 passed using Chromium and 1 file worker; includes explicit tab/request races |
| `npm run lint` | Passed, zero warnings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; Prisma generation, production compilation, TypeScript and route/prerender checks |

The production build was rerun after remediation and again for the final handoff.
Browser verification used the production server; Playwright stopped it after the
run. PostgreSQL services and the isolated validation database remain available
for inspection. No development checkout data was created by validation.

## Production changes

- `src/lib/server/guest.ts`, `src/app/api/session/route.ts`,
  `src/app/api/orders/route.ts`: marker generation and validation before writes.
- `src/components/api-client.ts`, `src/components/checkout-view.tsx`: bootstrap
  header handling, marker-bound recovery, legacy lock, stale callback guards,
  storage errors and pre-submission capability check.
- `src/hooks/use-cart.tsx`: guarded, receipt-based cross-tab finalization and
  cleanup failure handling.
- `src/contracts/checkout.ts`, `src/contracts/cart.ts`: documented recovery
  marker and non-secret completion receipts.
- `playwright.config.ts`: serialize files that share seeded test inventory.
- API/architecture documentation, README and `PLANS.md`: synchronized safeguards
  and verification status. No new dependency or database migration was needed.

## Remaining failures and limits

No failures remain in the executed checks and no confirmed P1/P2 finding is left
open. Browser execution covered Chromium only, including narrow-viewport route
states; a full cross-browser/visual/accessibility audit was not performed.
Fresh checkout requires Web Locks and usable storage; legacy no-marker attempts
require explicit abandonment rather than unsafe automatic replay. Normal API
callers that omit the optional marker retain guest-scoped idempotency behavior;
the browser always supplies its marker. Existing demo limitations (guest cookie
retention, simulated payment, zero fees) and ESLint 9's deprecation notice remain
as documented. Public deployment hardening was not part of this validation.
