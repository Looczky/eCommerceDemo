# Local admin setup

The admin panel uses one configured local administrator. It has no public
registration or password-reset endpoint. Use fictional customer information in
this demo. Keep the local credentials private.

## Provision and sign in

```sh
npm run db:up
npm run db:deploy
npm run db:generate
npm run admin:setup
npm run dev
```

Read `.local/admin-credentials.txt` privately in your editor, then open
<http://localhost:3000/admin>. Setup generates username `admin` and a strong
random password, saves that file with mode 0600, and writes only the salted
password hash into the ignored `.env`. It never prints either secret. Restart
an already-running Next.js server after provisioning so it loads the new keys.

`.local/` and `.env` are ignored by Git. The setup command preserves existing
environment settings and refuses to overwrite existing credentials or partial
admin configuration. A normal second invocation reports that configuration
already exists and changes nothing. It also checks common `.env.*` override
files to avoid provisioning over an existing configuration. Commented example
keys are harmless; active empty admin keys are treated as a partial setup and
require an intentional manual decision.

Only local files are provisioned. No password is stored in the database.
Database sessions store token hashes, expire after eight hours, and are revoked
on logout. Credential changes invalidate sessions after the server loads the
new environment. Login attempts are globally limited to five per 15-minute
window; that throttle survives process restarts. A successful login resets it.

## Custom credentials

Generate a new salted hash without a command-line password:

```sh
npm run admin:hash -- .local/admin-password-hash.txt
```

In a terminal, the command prompts twice with input hidden. In noninteractive
use it reads a single password line from stdin; pipe from a trusted secret
source rather than placing a literal password in shell history. Passwords must
contain 16–256 characters. The output must be a new file directly under
`.local/`; existing files are never overwritten. The command prints only a
status message, never the password or encoded hash.

Privately edit `.env` to set `ADMIN_USERNAME` to a 1–64 character ASCII username
using letters, numbers, underscore, dot or hyphen. Set `ADMIN_PASSWORD_HASH` to
the complete generated file value, then restart the server. Treat the generated
hash as private credential material and remove unused local copies when done.
The format is `scrypt:131072:8:1:<saltHex>:<keyHex>`. Keep the colon separators;
they avoid Next.js dollar-variable expansion and need no escaping. Do not use
the superseded dollar-delimited proposal.

Missing or malformed configuration disables login. `APP_ORIGIN` must exactly
match the browser origin; all admin mutations require that origin and JSON.
The HttpOnly session cookie uses SameSite=Strict, a host-only scope and Secure
on HTTPS. Public deployment needs additional operational hardening; the global
demo throttle intentionally favors a simple bounded database footprint.

## Ownership and validation

Admin DTOs and API/service interfaces are documented in
[`admin-design.md`](admin-design.md). Admin completion status is independent
of simulated checkout status and does not change prices, inventory or order
snapshots. Independent QA and security review own final validation.
