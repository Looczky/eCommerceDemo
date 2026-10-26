# Phase 2 foundation handoff

Date: 2026-10-26. The user approved architecture and authorized repository
initialization. No frontend/backend feature tasks were delegated. This phase
stops at foundation; there are no product APIs, shopping flows, domain tables,
migrations or seed data yet.

## Delivered

- Next.js App Router in `src/app`, strict TypeScript and `@/*` aliases.
- Tailwind 4 PostCSS setup; local system fonts keep builds independent of font downloads.
- Prisma 7 PostgreSQL provider/generator, generated ignored client and lazy
  server-only singleton with a PostgreSQL adapter and connection timeout.
- PostgreSQL 17 Compose services: persistent development DB on loopback 5432,
  separate temporary test DB on loopback 5433, with health checks.
- Ignored local `.env` / `.env.test` files and checked-in placeholder examples.
- Shared catalog, quote/cart, checkout, confirmation, error and limit contracts.
  Types do not substitute for future server runtime validation.
- ESLint flat configuration, Vitest unit/integration projects, Testing Library,
  and Playwright Chromium with a production-server smoke test.
- Reserved directories for frontend, backend and data milestones; setup and
  command documentation in `README.md`; milestone status in `PLANS.md`.
- Next.js `agentRules: false` preserves the existing specialist instructions.
  Its automatically appended block was removed; original `AGENTS.md` restored.

## Installed direct dependencies

All direct versions are pinned exactly in `package.json`; the full transitive
graph is in `package-lock.json`. Verified with `npm ls --depth=0` and
`npm ls --all --json` (final full-tree check exited 0).

| Runtime dependency | Version |
| --- | --- |
| next | 16.4.3 |
| react / react-dom | 19.3.1 each |
| @prisma/client / @prisma/adapter-pg | 7.10.1 each |
| pg | 8.23.1 |
| dotenv | 18.0.9 |
| server-only | 0.0.1 |

| Development dependency | Version |
| --- | --- |
| typescript | 5.9.3 |
| tailwindcss / @tailwindcss/postcss | 4.3.3 each |
| postcss | 8.5.31 |
| prisma | 7.10.1 |
| eslint | 9.39.5 |
| eslint-config-next | 16.4.3 |
| vitest | 5.0.5 |
| @vitejs/plugin-react | 6.1.2 |
| jsdom | 30.1.3 |
| @testing-library/react | 16.3.3 |
| @testing-library/dom | 10.4.2 |
| @testing-library/jest-dom | 7.0.1 |
| @playwright/test | 1.64.1 |
| tsx | 4.23.15 |
| @types/node | 24.19.2 |
| @types/react / @types/react-dom | 19.3.0 each |
| @types/pg | 8.23.1 |

Tested using Node 24.18.0 and npm 11.16.0. `.nvmrc` selects Node 24 and package
engines require 24.11 or newer within that major. Prisma 7 was selected over
the registry's current 8 release candidate. PostgreSQL is configured as a Docker
image, not an npm dependency; its image was not pulled because Docker access failed.

## Commands executed

Repository files were initialized directly rather than running create-next-app
over the existing architecture documents. Read-only discovery included
`node --version`, `npm --version`, `npm view`, `command -v`, repository/config
reads, and Git status checks. Dependency initialization commands were:

```sh
npm install --save-exact next@16.4.3 react@19.3.1 react-dom@19.3.1 @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1 pg server-only dotenv
npm install --save-dev --save-exact typescript@5 @types/node@24 @types/react@19 @types/react-dom@19 @types/pg tailwindcss@4.3.3 @tailwindcss/postcss@4.3.3 postcss eslint@9 eslint-config-next@16.4.3 prisma@7.10.1 vitest@5.0.5 @vitejs/plugin-react jsdom @testing-library/react @testing-library/dom @testing-library/jest-dom @playwright/test@1.64.1 tsx
npm install --save-dev --save-exact eslint@10
npm approve-scripts prisma @prisma/engines esbuild unrs-resolver
npm install --save-dev --save-exact eslint@9.39.5
npx playwright install chromium
cp -n .env.example .env
cp -n .env.test.example .env.test
npm ci
```

ESLint 10 was checked, then replaced with 9 because the installed plugin peer
ranges produced an invalid dependency tree. An anonymous PostCSS export lint
warning was fixed. Setting package type to module resolved Vite's config-loader
warning. npm's approved lifecycle packages are explicitly recorded by version
in `package.json`. A clean install successfully regenerated Prisma.

Verification commands (some repeated after fixes):

| Command | Actual final outcome |
| --- | --- |
| `npm run db:generate` | Passed; model-free client generated |
| `npm run db:validate` | Passed; PostgreSQL foundation schema valid |
| `npm run lint` | Passed; no warnings |
| `npm run typecheck` | Passed; route type generation and strict TypeScript |
| `npm test` | Passed; 5 test-database isolation guard cases |
| `npm run build` | Passed; Prisma generation and Next.js production build; `/` and not-found prerendered |
| `npm run dev -- --hostname 127.0.0.1 --port 3000` | Started successfully; final startup ready in 313 ms |
| `curl --fail --silent --output /tmp/ecommerce-dev-response.html --write-out '%{http_code}\n' http://127.0.0.1:3000` | HTTP 200 |
| `npm run test:e2e` | Passed; 1 Chromium test against production server, including Tailwind computed style |
| `npm ls --depth=0` / `npm ls --all --json` | Passed after ESLint correction |
| `docker compose version` / `docker compose config --quiet` | Passed; Compose v5.6.0 and valid configuration |
| `docker info --format '{{.ServerVersion}}'` | Failed; Docker socket permission denied |
| `sudo -n docker info --format '{{.ServerVersion}}'` | Failed; password required; no interactive sudo used |
| `docker context ls --format '{{.Name}} {{.DockerEndpoint}}'` | Only default context, same inaccessible socket |
| `npm run db:up` | Failed; Docker socket permission denied; no containers started |
| `npm run db:check` | Failed; development PostgreSQL unavailable |
| `npm run test:integration` | 1 test failed; cannot reach PostgreSQL at 127.0.0.1:5433 |
| `git check-ignore .env .env.test src/generated/prisma/client.ts` | All three paths correctly ignored |
| `git diff --check` | Exited 0; files remain uncommitted, mostly untracked |

The browser test starts `npm run start -- --hostname 127.0.0.1 --port 3100`
and shuts it down afterward. Development servers were also stopped after
verification. No app or database service was left running by this phase.
`npm ci` audited 601 packages and reported zero known vulnerabilities at execution
time; this is not a claim about future advisories.

## Original handoff issues (database blocker resolved below)

1. Live PostgreSQL startup and verification require Docker access or supplied
   development/test PostgreSQL URLs. This is a host permission issue, not an
   automatic approval rejection. No Docker group/socket permissions were changed.
   Once access is available, run `npm run db:up`, `npm run db:check`, and
   `npm run test:integration`. Database connectivity is not claimed as passing.
2. npm marks ESLint 9 deprecated/unsupported. It is pinned to satisfy the
   included plugins' peer ranges without overrides. Revisit ESLint 10 when
   those peer ranges catch up. Lint and full dependency validation currently pass.

The application foundation builds and starts. Database configuration is ready,
but its live connection remains unverified. Domain schema/migrations/seeds and
storefront/backend features are intentionally left for later milestones.

## Docker permission recheck — 2026-10-26

After the user fixed Docker access, reran:

- `npm run db:up`: passed; pulled PostgreSQL 17 image and started both services.
- `npm run db:check`: passed; PostgreSQL connection through Prisma succeeded.
- `npm run test:integration`: passed; 1 test in 1 file.
- `docker compose ps`: development and test containers both healthy, bound to
  loopback ports 5432 and 5433 respectively.

This supersedes the original database failure/unverified status above. Phase 2
foundation verification is complete. Both database containers are left running
for development; `npm run db:stop` stops them without deleting development data.
No domain tables, migrations, seeds, or feature implementation were added.
The ESLint deprecation notice remains as previously documented.
