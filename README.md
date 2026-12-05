# Framecrest Studios

A film studio website and admin panel built with Next.js (App Router), Prisma, and PostgreSQL.

- Public site: home page with featured film and film catalogue, a single film page, an about section, and a contact form.
- Admin panel at `/adminframe`: film CRUD, about/settings editing, contact-message inbox, image uploads, and analytics dashboards.

## Requirements

- Node.js 20+ (and npm)
- PostgreSQL 14+ (17 is what this project has been tested against)

## Getting started

```powershell
npm install
npm run db:deploy   # apply the checked-in migrations
npm run db:seed     # optional: default about/settings plus sample films
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

For a preview that doesn't touch the database, set `FRAMECREST_PREVIEW=1` before starting the dev server (Windows PowerShell: `$env:FRAMECREST_PREVIEW="1"`; bash: `FRAMECREST_PREVIEW=1 npm run dev`).

## Database setup (required)

The app needs a PostgreSQL role and database. Without them you get
`PrismaClientInitializationError: ... Authentication failed ...` on every page that reads data.

Create the role and database (adjust the password and any identifiers as needed):

```sql
CREATE ROLE framecrest LOGIN PASSWORD 'change-me';
CREATE DATABASE framecrest OWNER framecrest;
```

Then set `DATABASE_URL` in `.env`:

```
DATABASE_URL=postgresql://framecrest:change-me@localhost:5433/framecrest?schema=public
```

Apply migrations and seed:

```powershell
npm run db:deploy
npm run db:seed
```

Notes:

- The port in `DATABASE_URL` must match the PostgreSQL instance you started. A common mistake is mixing an instance on 5432 with a URL pointing at 5433 (or vice versa).
- If the role or database doesn't exist you'll get an authentication error even with the correct password, because PostgreSQL is refusing the login before it looks up the database.
- After changing `prisma/schema.prisma`: run `npm run db:generate`, then `npm run db:deploy` (or `npm run db:migrate` while developing).
- `npm run db:studio` opens a browse/edit GUI against the same database.

## Environment variables

Required:

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection string |
| `ADMIN_EMAIL` | Email for the admin login |
| `ADMIN_PASSWORD_HASH` | bcrypt hash from `npm run admin:hash` |
| `JWT_SECRET` | Session signing secret (use a long random value) |
| `NEXT_PUBLIC_SITE_URL` | Canonical public origin, e.g. `http://localhost:3000` |

Optional:

| Variable | Purpose |
| --- | --- |
| `SESSION_DAYS` | Session lifetime in days (default 7) |
| `S3_BUCKET`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_PUBLIC_BASE_URL` | Direct image uploads to S3-compatible storage |
| `S3_ENDPOINT` | Custom endpoint for S3-compatible providers |
| `ANALYTICS_SECRET` | Random secret of at least 32 chars, enables analytics |
| `ANALYTICS_ENABLED` | Set to `0` to disable on non-standard hosts |
| `ANALYTICS_IP_HEADER`, `ANALYTICS_COUNTRY_HEADER` | Headers your trusted ingress overwrites (proxy deployments) |
| `ANALYTICS_RETENTION_DAYS` | Raw-event retention (default 90) |
| `CRON_SECRET` | Bearer secret for the analytics rollup job |
| `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` | Search console verification tokens |

Generate secrets with:

```powershell
npm run gen-jwt-secret
npm run admin:hash
```

## Admin panel

- Sign in at `/adminframe/login` with `ADMIN_EMAIL` and the password behind `ADMIN_PASSWORD_HASH`.
- Rotate the password: enter it via stdin to `npm run admin:hash` and update `ADMIN_PASSWORD_HASH`.
- The film editor supports Ctrl/Command + S to save; the command palette opens with Ctrl/Command + K.
- The admin panel and its API are guarded both by `src/proxy.ts` (redirect/401) and by server-side re-checks in each API handler, so the proxy is a fast gate only.

## Image storage

With no S3 variables set, uploads in development fall back to the local `.framecrest-images/` folder (git-ignored). Those images are local to the checkout — upload them to your production bucket and replace their URLs before deploying content created with local uploads.

For direct uploads, set the S3 variables above. Allow browser PUTs with the `Content-Type` header from your site origin in bucket CORS rules, and enable public reads through `S3_PUBLIC_BASE_URL`. The credentials need put/delete permission under `films/` and `about/`.

The admin editor accepts existing HTTPS image URLs even before storage is configured.

## Launch checks

- Set `NEXT_PUBLIC_SITE_URL` to the live HTTPS origin and configure image storage before publishing.
- Review the draft Privacy Policy and Website Terms against your actual hosting, contact-data retention, and jurisdictions.
- Submit `/sitemap.xml` after verifying ownership in Google Search Console and Bing Webmaster Tools.
- Verify the admin inbox and the studio contact email on the production host — the footer's site-issue link pre-fills a contact submission that lands in the Messages inbox.

## Production analytics

Analytics is disabled in development, on localhost, and on recognized preview deployments.

- Set a random `ANALYTICS_SECRET` (32+ chars) and the canonical `NEXT_PUBLIC_SITE_URL`. For previews on other hosts set `ANALYTICS_ENABLED=0`.
- Behind a proxy, set `ANALYTICS_IP_HEADER` and optionally `ANALYTICS_COUNTRY_HEADER` to headers your trusted ingress overwrites, and preserve the public Host when forwarding. Vercel headers are selected automatically.
- Without a trusted address header, events are still counted but visitor/visit estimates are unavailable.
- Schedule an authenticated call to `/api/analytics/rollup` after UTC midnight, with `Authorization: Bearer <CRON_SECRET>`. It rolls up past days and prunes raw events after `ANALYTICS_RETENTION_DAYS`. The first dashboard visit each day also attempts it; unaggregated days are read directly until the job succeeds. A scheduler is needed for routine retention when nobody uses the dashboard.
- Use the admin campaign builder with supported source/medium values and a published film slug as the campaign name. Prior opt-in aggregate data stays in the legacy table and is excluded from reports.

## Project structure

```
prisma/            schema.prisma, migrations/, seed.ts
src/app/           routes: public pages, /adminframe, /api/*
src/components/    UI, including admin/ form and table components
src/lib/           data access, auth, storage, analytics, validation
scripts/           gen-jwt-secret.ts, hash-password.ts
run.sh             dev/build/start/clean launcher (works in Git Bash and WSL)
install.sh         dependency/platform-binary setup
```

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Next.js dev server (port 3000) |
| `npm run build` / `npm run start` | Production build and serve |
| `npm run lint` | ESLint |
| `npm run db:migrate` | `prisma migrate dev` (dev) |
| `npm run db:deploy` | `prisma migrate deploy` (apply committed migrations) |
| `npm run db:generate` | Regenerate the Prisma client |
| `npm run db:seed` | Run `prisma/seed.ts` |
| `npm run db:studio` | Prisma Studio |
| `npm run admin:hash` | Hash an admin password |
| `npm run gen-jwt-secret` | Generate a JWT secret |

## Notes

- Next.js here is a recent version with breaking changes from older tutorials. If an API or convention surprises you, check the bundled docs under `node_modules/next/dist/docs/` rather than relying on training-data memory.
- On Windows, use `run.sh` from Git Bash/WSL, or `npm run dev` directly; the scripts avoid the Windows `next` shim's `node.exe` issue.

### Hiring and applications

Apply database migrations and regenerate Prisma with `npm run db:deploy`
and `npm run db:generate`. Start in Admin → Applications → Hiring settings.
Both paths start closed. Review the roles, reviewer names, opening settings,
notification recipients, and retention policy before accepting submissions.
The contact form continues to use the separate Messages inbox.

Set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY` and register the live
hostname with Turnstile before opening production applications. Set
`HIRING_IP_HEADER` to the visitor IP header your trusted proxy overwrites
(Vercel is detected automatically). The local test flow works without
Turnstile. Set a separate long random `HIRING_HASH_SECRET` to keep duplicate
detection stable across admin JWT secret rotation.

For attachments, set `HIRING_S3_BUCKET` to a dedicated **private** S3-compatible
bucket, distinct from public thumbnails. It reuses the configured S3 region,
endpoint and credentials. Restrict CORS browser PUTs to the site origin and
allow the Content-Type header. Give the service credentials read, write and
delete access to `pending/` and `applications/`. Keep public access blocked.
Development uses ignored local private storage. File formats are checked,
images are re-encoded without metadata, and a separate malware scanner can
be added by the owner if required.

Schedule `GET` or `POST /api/hiring/cleanup` at least daily with
`Authorization: Bearer <CRON_SECRET>` to remove expired uploads, purge
rejected/archived applications after the configured retention period, and
retry file deletion. A bucket lifecycle rule for the pending prefix is an
additional fallback. For optional email, configure `RESEND_API_KEY` and
`HIRING_EMAIL_FROM` and enable the desired preferences in hiring settings.
Reviewer names selected under the shared admin account are attributed labels.

### Film reviews

Apply the Prisma migrations with `npm run db:deploy`. Film pages are at
`/films/<slug>`. The Reviews queue and site-wide review settings are under
`/adminframe/reviews` and `/adminframe/settings/reviews`.

Production submissions require `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`.
Set a stable, random `REVIEW_SECRET` of at least 32 characters. Existing
installations can use `JWT_SECRET` as a fallback. Rotating the review secret
invalidates browser ownership and existing moderation hashes. Set
`REVIEW_IP_HEADER` to the name of a header that the hosting proxy overwrites
with the trusted client address. This enables network rate limits and blocks
alongside the per-browser limits. No raw network address is stored.

Schedule `POST /api/reviews/cleanup` nightly with
`Authorization: Bearer <CRON_SECRET>` to purge deleted content and reconcile
rating counters. Review notifications share the configured `RESEND_API_KEY`
and `HIRING_EMAIL_FROM` sender and use the recipients in Review settings.

### Public launch checks

- Set `NEXT_PUBLIC_SITE_URL` to the production HTTPS origin before building. Configure TLS at the hosting edge. When a reverse proxy terminates TLS, set `HTTPS_PROXY_HEADER` to the protocol header that the trusted edge overwrites, such as `x-forwarded-proto`. Check an HTTP request redirects once to HTTPS and that the HTTPS response includes HSTS. Leave the protocol header unset when Next.js already receives the external scheme.
- Analytics requires a server-only `ANALYTICS_SECRET` and visitor opt-in. The public footer provides a way to change the preference. Local development previews the controls with collection disabled. Use the admin Analytics page to check production events after opting in. Set `ANALYTICS_ENABLED=0` for non-production deployments that use production builds.
- Leave private credentials in server-side environment variables. Only publish browser-safe values, such as the Turnstile site key and public image base URL. Set both Turnstile keys to enable the spam challenge on the contact form.
- Production film image uploads are compressed to WebP. Next Image serves optimized variants for local and configured storage images. External image URLs render directly, so supply resized, compressed source files.
