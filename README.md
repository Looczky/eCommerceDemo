# E-commerce demo

Next.js App Router, TypeScript, Tailwind CSS, Prisma and PostgreSQL, with ESLint,
Vitest and Playwright. Phase 3 specialists implemented the storefront, API services,
database models and demo catalog in parallel. Central integration verifies the
core shopping journey and API contracts. Independent QA/review and central
remediation are complete for the scope recorded in `docs/validation-report.md`.
See `PLANS.md` for current status.

## Local setup

Use Node.js 24 (at least 24.11) and npm 11. Docker Compose is the recommended
local PostgreSQL runtime. Never reuse the checked-in development credentials
outside local development.

```sh
nvm use
cp .env.example .env
cp .env.test.example .env.test
npm ci
npm run db:up
npm run db:deploy
npm run db:seed
npm run db:check
npm run dev
```

Browser checkout requires Web Locks and working browser storage; fresh
submission fails before creating an order when Web Locks is unavailable. Saved
attempts remain locked if recovery storage cannot be safely finalized.

Open <http://localhost:3000>. Prisma generation runs after installation and
before production builds. The Prisma config reads `.env`;
Next.js also reads its standard environment files. Keep the database URL in
`.env` so both tools agree. `APP_ORIGIN` must exactly match the browser origin.

PostgreSQL 17 runs on loopback port 5432 with a named data volume. A separate
test instance runs on loopback port 5433 with temporary storage. The Compose
stack is project-scoped. Use `npm run db:stop` to stop it without deleting the
development data volume. If using an existing PostgreSQL service, set the two
URLs yourself; test data must live in a separate database ending in `_test`.

The local user must be allowed to access Docker. A socket permission error
means the containers have not started; obtain Docker access or supply a
reachable PostgreSQL instance before running database checks. Do not change
socket permissions or reset existing databases as a workaround.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start development server on port 3000 |
| `npm run build` | Generate Prisma client and compile production app |
| `npm start` | Start the compiled production app |
| `npm run lint` | ESLint with no allowed warnings |
| `npm run typecheck` | Generate Next route types and run strict TypeScript checks |
| `npm test` / `npm run test:watch` | Vitest unit tests / watch mode |
| `npm run test:integration` | Real PostgreSQL connection test; needs running test DB |
| `npx playwright install chromium` | Install Chromium for browser tests |
| `npm run test:e2e` | Start production server on port 3100 and run Chromium tests; build first |
| `npm run db:generate` / `npm run db:validate` | Generate client / validate Prisma schema |
| `npm run db:up` / `npm run db:stop` | Start / stop local PostgreSQL instances |
| `npm run db:check` | Verify development connection through Prisma |
| `npm run db:migrate -- --name <name>` | Create/apply development migration once models exist |
| `npm run db:deploy` | Apply reviewed existing migrations |
| `npm run db:seed` | Upsert the demo categories/products, preserving existing prices and stock |
| `npm run db:test:prepare` | Apply migrations and seed the isolated TEST_DATABASE_URL; no reset |

The initial migration defines catalog and order tables. The seed supplies four
categories, 24 active products and one inactive fixture. Original illustrations
are staged in `prisma/assets/products/` and published in `public/products/`.
No reset script is provided. Generated client output and local environment
files are ignored by Git. Do not use schema push as migration history.

## Boundaries and test safety

```text
src/app/                 App Router layouts/pages; api/ reserved for backend
src/components/          Shared UI (frontend)
src/hooks/               Cart state, quote and other frontend hooks
src/contracts/           Browser-safe DTOs, errors, shared limits (orchestrator)
src/lib/db.ts            Lazy server-only Prisma singleton (orchestrator)
src/lib/server/          Server services and validation (backend)
src/generated/prisma/    Generated and ignored; run db:generate after schema changes
prisma/                  Schema, migrations, seed catalog and image sources (data)
public/products/         Published local SVG product images (orchestrator copy)
tests/unit/              Vitest/jsdom and Testing Library
tests/integration/       Vitest/Node with real PostgreSQL
tests/e2e/               Playwright against production server
```

`src/lib/db.ts` exports `getDb()`, which creates one client lazily and reuses
it across development reloads. It is marked `server-only`; browser code must
use shared contracts rather than Prisma types. CLI database checks use the
React server condition to import that same client outside Next.js.

Run `npm run db:test:prepare` before database/browser integration checks.
Integration and browser tests require `TEST_DATABASE_URL` (loaded from
`.env.test`, then `.env`); they refuse a missing URL, non-PostgreSQL protocol,
or database name without the `_test` suffix. They never fall back to the
development database. Browser tests pass this URL and their own `APP_ORIGIN`
to the server. API/browser checkout checks create simulated orders and decrement
inventory only in the test database; preparation preserves existing stock and
never deletes data. Future inventory tests must isolate fixtures or serialize mutations. Vitest integration
tests run without file parallelism. Do not point these variables at shared data.

Tests cover storefront rendering/metadata, test-database safety, `SELECT 1`
through Prisma, API errors/pricing/idempotency/privacy, search, persistent cart,
checkout, and customer route states. The catalog lives in the `(catalog)` route
group to scope streaming loading UI to `/`; product and order lookups can return
HTTP 404 before streaming starts. This changes no public URLs. Independent QA
also covers checkout validation, rollback, stock competition, concurrent replay,
identity replacement, remounts and storage failures. Broad cross-browser and
accessibility audits remain outside the executed coverage.

Approved design: [architecture](docs/architecture.md),
[API contracts](docs/api-contracts.md), [data model](docs/data-model.md).
Milestones and ownership: [PLANS.md](PLANS.md).
Phase 3 files, implementation checks and integration requirements:
[implementation handoff](docs/phase3-report.md).
Central integration results and remaining validation limits:
[integration report](docs/integration-report.md).
Independent validation, prioritized findings, central fixes and actual results:
[validation report](docs/validation-report.md).

Foundation command/dependency record and unresolved environment issues:
[foundation report](docs/foundation-report.md).

Tooling references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation),
[Tailwind PostCSS setup](https://tailwindcss.com/docs/installation/framework-guides/nextjs),
and [Prisma PostgreSQL adapter](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql).
