# carmbo-app

## Seeding the demo database

The local CLI adds **2,000 students, 100 products, 30 sales events, and 1,000 sales** by default.
Names, course/campaign titles, notes, and delivery addresses are synthetic Hebrew data. Emails use
ASCII local parts on the reserved `example.com` domain; Israeli-format phone numbers are synthetic
but are not reserved or guaranteed to be non-routable.

Obtain the **separate demo database** connection URL privately and set `DEMO_DB_CONNECTION_STRING`
in your local shell. Do not use the real production URL or commit credentials. The website URL
is not a database connection URL.

```bash
# With DEMO_DB_CONNECTION_STRING already set:
pnpm seed:demo

# Copy the exact host:port/database target printed by the preview:
pnpm seed:demo --execute --confirm-target 'demo-db-host:5432/demo_database'

# Optional count overrides, useful for smaller runs:
pnpm seed:demo --students 20 --products 5 --sales-events 2 --sales 10
```

Preview is the default and makes **no database connection or writes**. Execution requires both
`--execute` and matching `--confirm-target`. The confirmation checks your intent, not whether a
host really belongs to the demo. You can also supply `--database-url`, but the dedicated environment
variable avoids exposing credentials in shell arguments. Ordinary app database variables and
environment files are never loaded. URLs must specify a host, user, and database. The original
connection URL is passed directly to postgres.js, which handles its connection parameters.
URL inspection is only for target confirmation; the connected database name is checked before
writes. The CLI does not strip parameters or implement unsupported driver features. In particular,
postgres.js 3.4.7 does not implement channel binding and forwards `channel_binding` as a server
startup parameter, which the server may reject.

The database must already have the app's schema. The CLI does not run migrations, reset tables,
start a server, or initialize jobs. It calls the published student/product/event/sale models,
preserving their history, search indexes, and relationships, and verifies persisted batch IDs,
event products, sale references, dates, prices, and manual status before reporting success.

Sales are manual one-time purchases, initially inactive and disconnected. Products have no
external-provider links; optional student mailing-list providers are omitted. No real or fake
provider services are needed, and no messages, enrollments, payments, invoices, or Google Sheets
requests are made. This avoids storing process-local fake contact IDs that the running demo
cannot resolve.

Each invocation adds a fresh batch, preserving existing records. Emails and normalized phone
numbers are unique against the new batch; phone generation also excludes existing database phones.
History reasons contain `demo-seed:<batch UUID>` for attribution. Calls run sequentially with a
transaction per record, **not** a transaction for the whole batch. On failure the CLI exits nonzero
and reports how many records were already committed. Those records remain; rerunning adds another
batch rather than resuming. Progress and a final verified-count summary are printed without the
connection credentials.

## Shared code and database migrations

The app depends on the published `@giltayar/carmbo-common` package for shared helpers, layout,
branding assets, layout translations, and the complete SQL migration history. Import its
`commons/*`, `layout/*`, and `sql/migration` subpaths rather than local copies.

App creation supplies the application version and UI configuration to the shared package.
`src/app/i18next.ts` supplies the app's domain locales; layout locales come from the package.
Static serving preserves `/src/<app-version>/layout/` URLs using the package's public asset
roots, while domain assets, Bootstrap, and HTMX remain app-owned.

Database preparation and test setup call the packaged `migrate({sql})`, which locates the
installed migrations without relying on an app-local SQL directory.

To change shared code, build, test, and publish carmbo-common first. Then install that published
version in this package with pnpm, and build/test the app. These packages are independent:
there are no workspace links or relative imports between them.

Build with `pnpm build` before running `pnpm test`; the build also creates the app's Docker image.
The integration tests require Docker/PostgreSQL and Playwright Chromium.
The Docker image installs the exact pnpm version declared in `package.json` before installing
dependencies, so package-manager upgrades invalidate the cached installer layer.

Publishing runs a `prepublish` check that validates the stored Docker Hub credentials before the
npm package is published. Run `pnpm prepublish` to check them manually. The check is non-interactive
and fails if credentials are missing or rejected; run `docker login` and retry.

## Community pages

The published `@giltayar/carmbo-pages-community` package owns the community list, create/update
forms, archive/restore actions, history, memberships, and registration emails.
The published `@giltayar/carmbo-pages-email` package owns email pages, reusable templates, and their
translations and assets. Their page routes are mounted at `/communities` and `/emails` in the same
Firebase-authenticated scope as students when `WITH_COMMUNITIES=true`.
Communities are disabled by default: unset or `WITH_COMMUNITIES=false` omits the routes
(including their assets), the delivery webhook, and the Communities and Emails navigation items.
Values are parsed with Zod
`stringbool`: `true`, `1`, `yes`, `on`, `y`, and `enabled` enable communities; `false`, `0`, `no`,
`off`, `n`, and `disabled` disable them. Matching is case-insensitive; other values fail startup
validation. This also applies to fake-mode startup.

Adding a member sends a registration email through Resend, as a background job, and the member page
refreshes its status while it is sent. With `WITH_COMMUNITIES=true`, startup fails unless these are
also set in the deployed service's environment:

- `APP_BASE_URL` — the app's public `https://` URL. At startup the app registers a Resend webhook for
  `<APP_BASE_URL>/api/emails/resend/webhook` (deleting any leftover webhook for that same URL from a
  previous process) and deletes it when the app closes. That route is mounted outside
  authentication, since Resend calls it; every request is verified by the webhook's signature.
- `RESEND_API_KEY` — a **full-access** key (managing webhooks needs more than sending access).
- `RESEND_FROM` — the sender, on a domain verified in Resend.

Emails are written in `LANGUAGE` (`he` for Hebrew, English otherwise). Fake mode
(`FAKE=-fake WITH_COMMUNITIES=true pnpm start`) uses the package's fake email service, needs none of
these settings, and never sends anything. To try real sending locally, point `APP_BASE_URL` at a
public tunnel to the local app.
The community, email, and email-template tables are created by the installed `@giltayar/carmbo-commons@2.4.1`
migrations.

### Email templates

The Emails/Templates navigation opens `/emails/templates`. The published email package supplies
the template editor and its prebuilt React/JavaScript/CSS assets; the app does not bundle them again.
Template pages, assets, preview, and send-preview endpoints share the Firebase authentication
boundary and are disabled when communities are disabled.

The app passes its database, clock, email service, and configured sender to the email routes.
Preview emails use that service directly without creating queued emails or jobs. Fake mode uses
the same fake provider as community emails. Existing community registration emails do not yet use
saved templates; adopting them is a separate change.

## Database backup

Send a `POST` request to `/backup/db-backup?secret=<CARMBO_API_SECRET>` to create a PostgreSQL
backup. The route runs `pg_dump` with `DB_CONNECTION_STRING` and writes the result to
`DB_BACKUP_FILE`, which defaults to `/db-backup/db-backup.sql`.

The application image includes the Sentry CLI and runs the backup under `sentry bash-hook`, using
`SENTRY_DSN` to report command failures.
