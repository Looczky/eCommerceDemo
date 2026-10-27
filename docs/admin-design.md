# Admin panel design and handoff

Status: bounded admin-stage contracts ready for frontend/data implementation.
The backend specialist owns this document and the new `src/contracts/admin.ts`.
Existing guest/storefront contracts and checkout behavior remain unchanged.

## Pages and behavior

- `/admin`: server-rendered login screen if unauthenticated; redirect an existing
  authenticated admin to `/admin/orders`.
- `/admin/orders`: private, dynamic server-rendered newest-first order list.
- `/admin/orders/[orderId]`: private, dynamic details, including purchased item
  snapshots, contact and shipping information, totals, and completion control.
- Orders are sorted by `createdAt DESC, id DESC`. List query parameters are
  `from`, `to`, `page` (default 1, max 10,000), `pageSize` (default 20, max 50).
  `from`/`to` accept real date-only `YYYY-MM-DD` values, years 0001–9998. The
  lower bound is inclusive 00:00 UTC; `to` includes that entire UTC calendar day
  through an exclusive midnight boundary on the following day. Reject unknown
  or repeated query parameters, impossible dates, and from > to. Filter changes
  reset page to 1. Beyond-last pages return empty items and requested metadata.
- A new admin-managed `PENDING`/`COMPLETED` value is shown as Pending/Completed.
  It is distinct from the immutable `SIMULATED_CONFIRMED` checkout status. The
  control sends an explicit desired status, so retrying a response cannot toggle
  the order twice. No change to payment, stock, purchased amounts or guest DTOs.
- Missing/expired sessions redirect server pages to `/admin`; client API 401
  handling returns to login. Never put tokens, passwords or hashes in URLs.

## Data handoff — exact Prisma names

Data owns `prisma/**`. Keep all existing fields and relations. Add:

```prisma
enum OrderCompletionStatus {
  PENDING
  COMPLETED
}

// Additional Order fields; existing rows default to Pending.
completionStatus OrderCompletionStatus @default(PENDING)
completedAt      DateTime? @db.Timestamptz(3)

// Additional Order index for default admin ordering and date range.
@@index([createdAt, id])

model AdminSession {
  tokenHash             String   @id @db.Char(64)
  credentialFingerprint String   @db.Char(64)
  createdAt             DateTime @default(now()) @db.Timestamptz(3)
  expiresAt             DateTime @db.Timestamptz(3)

  @@index([expiresAt])
}

model AdminLoginThrottle {
  id              String    @id @db.VarChar(32)
  windowStartedAt DateTime  @db.Timestamptz(3)
  attempts        Int       @default(0)
  blockedUntil    DateTime? @db.Timestamptz(3)
}
```

Use default PostgreSQL table/column names (no mapping). Migration adds checks:
session hash/fingerprint each lowercase 64-character hex; session expiry after
creation; throttle `id = 'admin-login'`, attempts 0–5, blockedUntil either null
or after windowStartedAt; and `(completionStatus = 'COMPLETED')` iff
`completedAt IS NOT NULL`. Do not seed sessions or orders or change existing
stock/prices. Apply the additive migration without destructive reset and
regenerate Prisma client. Data reports exact migration path and commands.

## Server service handoff — exact exports

All modules below are server-only. Frontend server pages may call these services
directly; browser components call the HTTP endpoints. Every order service
independently validates its raw cookie, even when its HTTP/page caller already
checked authentication. No service takes a browser-supplied trusted principal.

```ts
// src/lib/server/admin/auth.ts
getAdminIdentity(rawToken: string | undefined): Promise<AdminIdentityDto | null>
requireAdminSession(rawToken: string | undefined): Promise<AdminIdentityDto>
loginAdmin(request: AdminLoginRequest, previousToken?: string): Promise<{ token: string; admin: AdminIdentityDto }>
logoutAdmin(rawToken: string | undefined): Promise<void>

// src/lib/server/admin/orders.ts
parseAdminOrderFilters(params: URLSearchParams): AdminOrderFilters
listAdminOrders(rawToken: string | undefined, filters: AdminOrderFilters): Promise<AdminOrdersResponse>
getAdminOrder(rawToken: string | undefined, orderId: string): Promise<AdminOrderDetailDto | null>
setAdminOrderCompletion(rawToken: string | undefined, orderId: string,
  status: OrderCompletionStatus): Promise<AdminOrderDetailDto | null>

// src/lib/server/admin/errors.ts
class AdminError extends Error { code: AdminErrorCode; status: number; fieldErrors?: FieldErrors }
```

Types come exclusively from `src/contracts/admin.ts`. `getAdminIdentity` returns
null for absent/invalid/expired/revoked tokens or missing/malformed credential
configuration; database failures propagate as sanitized service errors through
the caller. Protected services throw 401 `ADMIN_UNAUTHORIZED` for missing auth.
`getAdminOrder` returns null for malformed/missing IDs only after authentication.

## HTTP contracts

All endpoints live under `src/app/api/admin/**`, use Node runtime, dynamic
rendering, and `Cache-Control: private, no-store`. No CORS credentials policy.
All mutations reuse the existing exact `APP_ORIGIN`, JSON content-type and
streamed 16-KiB guards. Reject unknown body/query fields. Every protected API
authorizes before processing filters or reading/updating orders, in addition to
authorization within its service.

| Endpoint | Request | Success |
| --- | --- | --- |
| `POST /api/admin/login` | `{ username, password }`; no query | 200 `{ admin: { username, expiresAt } }`, sets session cookie |
| `POST /api/admin/logout` | `{}`; session required | 204, revokes DB session and clears cookie |
| `GET /api/admin/session` | Session required; no query | 200 `{ admin: { username, expiresAt } }` |
| `GET /api/admin/orders` | Session required; validated list query | 200 `AdminOrdersResponse` |
| `GET /api/admin/orders/[orderId]` | Session required; no query | 200 `{ order: AdminOrderDetailDto }`; 404 if absent |
| `PATCH /api/admin/orders/[orderId]/completion` | Session required; `{ completionStatus: 'PENDING' | 'COMPLETED' }` | 200 `{ order: AdminOrderDetailDto }`; 404 if absent |

Error envelope: `{ error: { code, message, fieldErrors? } }` using the admin-only
code union. 400 `VALIDATION_ERROR`, 401 `INVALID_CREDENTIALS` for bad login or
`ADMIN_UNAUTHORIZED` for missing protected authentication, 403 `FORBIDDEN`,
404 `ORDER_NOT_FOUND`, 413 `PAYLOAD_TOO_LARGE`, 415 `UNSUPPORTED_MEDIA_TYPE`,
429 `TOO_MANY_ATTEMPTS` plus `Retry-After` seconds, and generic 500/503 errors.
Credential failures always use the same message regardless of username/password.

## Authentication, throttling and local setup

- One configured local administrator; no registration, role table, password
  reset or public credential-management endpoint. `ADMIN_USERNAME` is a
  case-sensitive 1–64 character ASCII username (`A-Z a-z 0-9 _ . -`). Login
  trims username and preserves password bytes; password input is 1–256 chars.
- `ADMIN_PASSWORD_HASH` format is
  `scrypt:131072:8:1:<32 lowercase hex salt chars>:<128 lowercase hex key chars>`.
  The colon delimiter is intentional: Next.js expands dollars in `.env` values,
  so the earlier dollar-delimited proposal was replaced before credentials were
  provisioned. Next.js and dotenv now consume the exact same encoding.
  Use Node's async scrypt, fixed N=131072/r=8/p=1, 64-byte output, 16-byte random
  salt, 256-MiB max memory, and constant-time byte comparison. Both valid and
  invalid usernames perform the configured password hash work. Never log a body
  or reveal username-specific failure. Missing/malformed config fails closed.
- Successful login issues a random 32-byte base64url `demo_admin` cookie:
  HttpOnly, SameSite=Strict, Path=/, host-only, eight-hour Max-Age, Secure for
  HTTPS origins. Store only SHA-256 token hash in AdminSession. Save SHA-256 of
  the configured username/hash as credentialFingerprint; changing credentials
  immediately invalidates existing sessions. Expiry is absolute and enforced
  server-side on every lookup; logout deletes the row. Delete expired sessions
  opportunistically at login, and revoke any presented prior session when the
  login handler replaces its cookie. Never expose session/credential/guest hashes.
- One durable global throttle row (`admin-login`) bounds storage and resists
  arbitrary username/IP churn. A transaction claims an attempt under a row lock
  before hash work. Allow five attempts per 15-minute window, then 429 through
  the end of that window. Successful login resets its window/count. DB failures
  fail closed. This intentionally conservative demo throttle can temporarily
  deny a legitimate login after an attacker consumes the global budget; proxy
  aware per-client controls and operations belong to deployment hardening.
- Backend will add `npm run admin:setup` and `scripts/setup-admin.ts`, with no
  dependency additions. If neither `.env` nor inherited process environment
  contains admin config, generate username `admin`, a random strong password,
  and its scrypt hash. Preserve all existing environment lines, append only new
  keys, create `.local/admin-credentials.txt` with file mode 0600 and an ignored
  parent directory, and never echo its contents. A partial/preexisting config
  or preexisting credential file causes a safe refusal, never an overwrite.
  Setup can be invoked after provisioning to point the user at that file only.
- Backend will also add a password-hash command for custom credentials, taking
  password via hidden interactive input or stdin (never command arguments), and
  writing the hash only to an explicitly chosen ignored local destination. No
  password/hash is printed to logs. `.env.example` will show blank admin config
  placeholders, and `.gitignore` will explicitly cover `.local/`.

Frontend owns `src/app/admin/**` and `src/components/admin/**`. Backend owns
admin APIs/services, this new contract/design, setup scripts/docs and the
necessary environment/package setup entries. Data owns the additive Prisma
schema/migration. Final build, regressions, security checks and browser tests
belong to independent QA/reviewer stages, not this contract handoff.

Implementation references: [Next.js authentication and data-access authorization](https://nextjs.org/docs/app/guides/authentication)
and [Node.js crypto scrypt/timing-safe comparison](https://nodejs.org/api/crypto.html).
