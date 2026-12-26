# Cloudflare deployment

## Architecture

The vinext App Router application runs as one Worker. Static files are served by
Workers Assets. Drizzle accesses the `DB` D1 binding directly; there is no connection
pool or database URL. CRUD operations use the Drizzle schema, and analytical queries
use bound SQLite SQL. Multi-statement writes that must succeed together use D1 batch.

The same Worker serves MCP and OAuth. The dedicated `OAUTH_KV` binding stores
OAuth registrations, pending consent, grants and token records. Local development
uses the simulated namespace. Existing logins, 2FA and personal API tokens
continue to use the existing authentication system and D1 schema.

The framework and Cloudflare adapter are pinned to vinext 1.3.0. Deployment uses
the global mise-managed `cf` CLI and Cloudflare Vite plugin v2 beta.
`cloudflare.config.ts` is the shared configuration. `@cloudflare/config/public`
provides the same configuration helpers as `cf/config` without installing the CLI
as a project dependency. Keep its version aligned with the Vite plugin.

This is a self-hosted edition. Do not set `CLOUD_MODE`: that variable belongs to
Umami's commercial hosted service, not Cloudflare Workers.

## Production instance

This checkout targets `https://umami.xingkaixin.me`, the `umami` Worker, and its
dedicated `umami` D1 database. `cloudflare.config.ts` contains the production account,
database ID, and Custom Domain. Both `workers.dev` and preview URLs are disabled.
`pnpm db:migrate:remote` and `pnpm db:create-admin --remote` operate on this
production database; local development continues to use `.wrangler/state`.

Production secrets and the initial administrator credentials are stored outside
the repository in `~/.config/umami/umami.xingkaixin.me/`, with owner-only file
permissions. Back up `worker-secrets.json` securely. The initial password in
`admin.json` should be replaced after first login, then removed from that file.
Do not copy the local development database or its test password into production.

Cloudflare Web Analytics auto-injection is disabled for `umami.xingkaixin.me`
by a zone Configuration Rule with `disable_rum: true`. This overrides the parent
zone's automatic beacon without changing analytics on other hostnames. The rule
is managed in Cloudflare, separately from Worker deployments.

## Local setup

Use Node.js 24, pnpm 11, and the global `cf` installed through mise
(`npm:cf`, tested with 1.0.0-beta.12). Do not add `cf` to project dependencies.
The current build emits Build Output Specification v0; cf 1.0.0-rc.0 rejects
that format. If the global CLI is newer, run deployment commands with
`mise exec npm:cf@1.0.0-beta.12 -- cf ...`, matching CI.
Install dependencies with `pnpm install --frozen-lockfile`. The approved
`workerd` install script supplies the local Workers runtime.

1. Copy `.dev.vars.example` to `.dev.vars`.
2. Generate two independent secrets with `openssl rand -hex 32`. Put one in
   `APP_SECRET` and the other in `TWO_FACTOR_ENCRYPTION_KEY`.
3. Run `pnpm db:migrate:local`.
4. Set `UMAMI_ADMIN_PASSWORD` in your environment, then run
   `pnpm db:create-admin --local`. `UMAMI_ADMIN_USERNAME` optionally overrides `admin`.
5. Run `pnpm dev`, or `pnpm build && pnpm start` to preview the production Worker.

The Vite plugin explicitly uses `.wrangler/state` for both development and
production preview, matching local cf commands. Always pass
`--local --persist-to .wrangler/state` when querying the local D1 database;
cf D1 commands default to the remote database and accept database IDs, not bindings.
Use `cf d1 raw --sql` for queries: cf 1.0.0-beta.12 does not implement the local
`d1 query` endpoint. The raw response contains `results.columns` and `results.rows`.
Miniflare v5 uses a new local storage identity. Existing Wrangler v4 local data is
left in place; initialize the new local database with the setup commands above.
Production D1 data is unaffected.

The local CLI scripts and CI database setup set `CHOKIDAR_USEPOLLING=true`.
cf 1.0.0-beta.12 can leave a Miniflare registry filesystem watcher open after a
successful local command; polling avoids this shutdown race. Set the same variable
for manual local cf commands if they do not exit.

There is no default `admin/umami` account. Builds never apply migrations, create
accounts, or connect to a remote database. Never commit `.dev.vars` or `.wrangler`.

## First deployment

For a separate instance, these commands create resources in your Cloudflare
account. Check `cf auth status` and choose a distinct Worker and database name
before proceeding. Do not repeat initial setup against the existing instance.

```sh
cf login
cf auth status
cf d1 create --name umami
```

Replace the D1 binding `id` in `cloudflare.config.ts` with the returned ID, and
update the Worker `name`, `accountId`, and Worker `domains` for the new instance.
The binding name stays `DB`. Update the database ID in the package migration
scripts and CI query when configuring a separate instance.

Configure stable production secrets. Save them outside this repository; losing
`TWO_FACTOR_ENCRYPTION_KEY` makes stored authenticator secrets unreadable, and
changing `APP_SECRET` invalidates signed tokens and changes derived visitor IDs.
Both keys are declared with `bindings.secret()` so local `.dev.vars` values are
loaded by the Vite plugin. Create a private JSON file containing only these two
keys, each with its own
value generated by `openssl rand -hex 32`. Never commit this file.

```sh
pnpm db:migrate:remote
# Supply a strong UMAMI_ADMIN_PASSWORD in the environment first.
pnpm db:create-admin --remote
pnpm build
pnpm deploy:check
cf deploy --prebuilt --secrets-file /absolute/path/worker-secrets.json
```

`deploy:check` validates the existing `.cloudflare/output` build without deploying
it. `deploy` builds the app and deploys the result with `cf deploy --prebuilt`.
Remote deployment needs valid Cloudflare authorization and a real database ID.
On the first deployment with OAuth, `cf deploy` can [provision the KV namespace](https://developers.cloudflare.com/kv/concepts/kv-namespaces/)
for `OAUTH_KV: bindings.kv()`. The deployer needs permission to create it.
To use a dedicated existing namespace, set `bindings.kv({ id: '<namespace-id>' })`
before building. Keep that namespace across deployments to preserve authorizations.
No D1 migration or additional secret is needed for OAuth.
The first deployment above uploads code and secrets together. Subsequent
`pnpm deploy` runs preserve existing secrets.
Keep the Custom Domain in `cloudflare.config.ts` so future builds retain the binding.

After deployment, sign in, create a website, install its tracker, and verify a
pageview and a custom event in the dashboard. Set up 2FA before exposing an
administrator account widely.

## Connecting MCP and the CLI

Use the public HTTPS origin of the deployed Worker. For local development,
use the same loopback origin for discovery, browser sign-in and requests,
for example `http://127.0.0.1:3000`.

### Remote MCP

Add a Streamable HTTP server at `https://umami.example.com/mcp` and choose
OAuth in the client. Umami supports public client registration and Client ID
Metadata Documents. The client discovers the authorization server from the
`401` challenge and requests `analytics:read` with PKCE S256. Sign in to Umami,
complete any required two-factor authentication, check the app and return host,
then approve access.

The server advertises `io.modelcontextprotocol/skills` and serves
`skill://umami/SKILL.md`. A supporting client can load the skill without a
separate installation. Clients control whether they load skills. The eight
read-only tools also work with just the server instructions and tool descriptions.

For example, ask for a seven-day summary of a domain in Asia/Shanghai.
Use `websites` to find an ID if the name is ambiguous. `stats`, `summary`,
`trend`, `metrics` and `events` accept rolling ranges such as `24h` or `7d`,
calendar periods and inclusive `from`/`to` dates. The default timezone is UTC.
`active` covers five minutes and `realtime` covers thirty.

### Go CLI

Build with Go 1.24 or later using `mise run build` and install to
`~/.local/bin/umami` using `mise run install`. Existing token users can keep
their configuration. The CLI accepts a personal API token through stdin or
`UMAMI_TOKEN`. For interactive OAuth sign-in use the following commands.

```sh
umami auth login --url https://umami.example.com --oauth
umami auth status --json
umami websites --json
umami summary example.com --range 7d --tz Asia/Shanghai --json
```

OAuth opens a browser and receives the callback on a temporary port on
`127.0.0.1`. Add `--no-browser` to print the sign-in URL and open it yourself
on the same computer. The CLI stores OAuth credentials in the system keyring
and refreshes expired access automatically. Use a personal token for a headless
machine without a keyring. Explicit tokens take precedence over saved OAuth
credentials on queries. Unset `UMAMI_TOKEN` before signing in with `--oauth`.

### Permissions and revocation

An authorization covers the user's own sites and the websites of teams they
currently belong to. Event rows can contain URLs and query parameters. OAuth
cannot change data or manage the account. Tokens for `/mcp` and `/api` are
separate. The CLI uses `/api`.

Revoke a connection under **Settings → Security → Authorized apps**.
`umami auth logout` revokes the saved CLI OAuth grant and removes its local
credentials. For personal tokens it removes local configuration only. Revoke
the token itself under **Settings → Security → API tokens**.

## Configuration

Runtime values belong in Worker vars or secrets. UI/build values such as
`BASE_PATH`, `API_URL`, `COLLECT_API_ENDPOINT`, `TRACKER_SCRIPT_NAME`,
`DEFAULT_LOCALE`, and `DEFAULT_CURRENCY` must be present when building. Keep
matching runtime values consistent when a setting is also returned by `/api/config`.

`APP_SECRET` is required. The 2FA key is optional only if you do not enable or
require 2FA. `LOG_QUERY=1` logs SQL and parameter counts for diagnostics; do not
leave verbose query logging enabled in normal operation. Framework error logs may
include bound values, so restrict access to logs.

Collection reads geographic information from Cloudflare's trusted `request.cf`
metadata. A supplied payload IP has no geographic lookup. There is no local
MaxMind database or arbitrary third-party geolocation lookup. The default client
IP header is `cf-connecting-ip`; configure `CLIENT_IP_HEADER` only when you control
and trust the proxy setting that header.

## Database semantics and limits

- Timestamps are stored as UTC ISO text and converted to `Date` in typed CRUD.
  Timezone aggregation uses explicit offset transitions, including daylight saving.
- Fixed-point values use decimal text to preserve storage precision. Analytics
  arithmetic and API chart values use SQLite/JavaScript floating point.
- UUID and string IDs are text; booleans are integers; JSON is text; replay chunks
  are compressed blobs. Replay chunks above 1,900,000 compressed bytes are rejected
  before insertion to leave room below D1's row limit.
- Ingestion splits property rows to stay below 100 parameters per SQL statement,
  while keeping the event, its properties, and revenue in one atomic D1 batch.
- Continuous percentiles are calculated with SQL window functions and interpolation.
- D1 has no built-in PostgreSQL regular expression operator. Regex filters use
  RE2-compatible matching over scoped distinct values, then bind the matches back
  into SQL. Backreferences and lookaround are not supported. Queries exceeding
  50,000 distinct candidates or 1 MB of matched values fail explicitly. SQLite
  `LIKE` case folding is ASCII-only, which differs from some PostgreSQL collations.
  D1 also limits `LIKE`/`GLOB` patterns to 50 bytes; long wildcard searches need
  shorter patterns or the supported regex filters.
- There is no automatic sharding, read-replica session routing, pre-aggregation,
  background queue, or historical data retention job. Long raw-event scans and
  replay storage can become expensive before other limits are reached. Monitor
  D1 rows read/written and database size; benchmark representative traffic.

Cloudflare documents the current [D1 limits](https://developers.cloudflare.com/d1/platform/limits/)
and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/).
A paid Workers plan does not make D1 storage and scans unlimited.

## Existing PostgreSQL data

The D1 migration creates a new database; it does **not** import PostgreSQL data.
Do not run a PostgreSQL SQL dump against D1. An import must map timestamps, decimal
values, JSON and binary recordings to the schema in `src/db/schema`, preserve IDs,
and verify counts and report totals before switching the tracker endpoint.
Back up the old database and keep the old deployment available until validation
finishes. A tested historical-data importer is not included in this change.

## Verification and updates

```sh
pnpm test
pnpm check-types
pnpm build
pnpm deploy:check
```

The D1 test project runs against workerd/Miniflare, not an ORM mock. Existing UI
unit tests and Playwright tests cover separate parts of the app. To run Playwright
against the production preview, set `PLAYWRIGHT_BASE_URL`,
`PLAYWRIGHT_SKIP_WEB_SERVER=1`, `UMAMI_PASSWORD`, and `UMAMI_USER_ID` to your local
administrator details. Use a dedicated local database: tests create and delete data.
Stop the preview before rebuilding it or running `seed-data`; restart it afterward.
Separate local workerd processes must not write the same persisted D1 database
concurrently. `pnpm seed-data --days 1` adds demo data to the local database only.

Schema changes go through `pnpm db:generate`; review the generated SQL, back up
production data, and apply migrations explicitly before deploying dependent code.
Do not regenerate the initial migration after it has been used in production.

### Dependency security maintenance

Run `pnpm audit` after dependency updates. The targeted overrides in
`pnpm-workspace.yaml` keep affected transitive packages above their security
patch versions without upgrading unrelated application dependencies.

The 2026-09-30 security update raises the `fast-uri`, `brace-expansion`, and `fflate`
overrides and updates jsdom and the Cloudflare tooling to patched Undici versions.
The 2026-10-24 update adds overrides for `postcss-selector-parser`, `serialize-javascript`,
`shell-quote`, `source-map-js`, `undici`, and `zod`, and raises `fast-uri` and `sharp`.
Pinned Cloudflare releases are exempted from pnpm's minimum release age when
needed for security fixes or the cf beta migration.

As of 2026-10-24, the remaining moderate advisory is
[GHSA-67mh-4wv8-2f99](https://github.com/advisories/GHSA-67mh-4wv8-2f99):
Drizzle Kit 0.31.10 pulls esbuild 0.18.20 through its legacy ESM loader. The
advisory affects esbuild's development server; this project uses the loader for
schema tooling and does not call that server. The package is not part of the
deployed Worker. Keep the finding visible in audit output and revisit it when
Drizzle Kit replaces the loader. Do not force this old loader onto a newer
esbuild API solely to suppress the advisory.
