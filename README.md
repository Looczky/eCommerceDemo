# E-commerce demo

Phase 2 foundation: Next.js App Router, TypeScript, Tailwind CSS, Prisma and
PostgreSQL, with ESLint, Vitest and Playwright. The homepage is a foundation
placeholder. Catalog, cart, checkout, API handlers, domain models, migrations
and seeds belong to later milestones.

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
npm run db:check
npm run dev
```

Open <http://localhost:3000>. Prisma generation runs after installation and
before production builds. No database connection or environment file is
required to build the placeholder app. The Prisma config reads `.env`;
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

No seed or reset script is provided until the data milestone. There are no
domain tables or migrations yet. Generated client output and local environment
files are ignored by Git. Do not use schema push as migration history.

## Boundaries and test safety

```text
src/app/                 App Router layouts/pages; api/ reserved for backend
src/components/          Shared UI (frontend)
src/features/cart/       Cart interactions (frontend)
src/features/checkout/   Checkout interactions (frontend)
src/contracts/           Browser-safe DTOs, errors, shared limits (orchestrator)
src/lib/db.ts            Lazy server-only Prisma singleton (orchestrator)
src/server/              Server services and validation (backend)
src/generated/prisma/    Generated and ignored; run db:generate after schema changes
prisma/                  Schema, future migrations/seeds (data)
public/products/         Future local product images (data)
tests/unit/              Vitest/jsdom and Testing Library
tests/integration/       Vitest/Node with real PostgreSQL
tests/e2e/               Playwright against production server
```

`src/lib/db.ts` exports `getDb()`, which creates one client lazily and reuses
it across development reloads. It is marked `server-only`; browser code must
use shared contracts rather than Prisma types. CLI database checks use the
React server condition to import that same client outside Next.js.

Integration and browser tests require `TEST_DATABASE_URL` (loaded from
`.env.test`, then `.env`); they refuse a missing URL, non-PostgreSQL protocol,
or database name without the `_test` suffix. They never fall back to the
development database. Browser tests pass this URL and their own `APP_ORIGIN`
to the server. The foundation tests do not reset or mutate databases. Future
inventory tests must isolate fixtures or serialize mutations. Vitest integration
tests run without file parallelism. Do not point these variables at shared data.

The foundation smoke test verifies actual production rendering, metadata and
Tailwind output in Chromium. Unit tests verify the test-database safety guard;
the integration test checks `SELECT 1` through the shared Prisma client.

Approved design: [architecture](docs/architecture.md),
[API contracts](docs/api-contracts.md), [data model](docs/data-model.md).
Milestones and ownership: [PLANS.md](PLANS.md).

Foundation command/dependency record and unresolved environment issues:
[foundation report](docs/foundation-report.md).

Tooling references: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation),
[Tailwind PostCSS setup](https://tailwindcss.com/docs/installation/framework-guides/nextjs),
and [Prisma PostgreSQL adapter](https://www.prisma.io/docs/orm/v7/core-concepts/supported-databases/postgresql).
