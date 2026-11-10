# Staydesk

A reservation workspace for independent accommodation operators. Built with Next.js App Router, React, TypeScript, Tailwind, shadcn-style UI primitives, Supabase Auth/PostgreSQL/RLS, Zod, and Lucide.

**Development demo:** https://hotel-management-platform-demo.vercel.app — configured with Supabase and verified with synthetic accounts, authenticated browser workflows, and repeated synthetic calendar imports. Use synthetic data only; commercial hosting and real-listing verification remain pending. See [delivery status](docs/status.md).

## Features

- Installable PWA with Android/maskable and Apple home-screen icons, an install button with iPhone guidance, and user-controlled update reloads.
- Touch-first phone/tablet layout: bottom navigation, reservation cards, large controls, safe-area spacing, scrollable calendar and bottom-sheet forms.
- Immediate workspace tab changes with preserved calendar/search state and browser back/forward support. After 30 seconds, navigation, focus or reconnection can refresh authorized data in the background; saves still use server validation. Private workspace responses are never cached for offline use.
- English / Macedonian interface switch in the top-right corner, remembered by this browser; localized calendar dates and messages.
- EUR and MKD currency choices for properties and direct reservations. New reservations inherit the selected property's currency; amounts are never automatically converted.
- Account signup, email confirmation callback, login/logout, protected workspace.
- Multiple properties, independent physical units, per-property timezone/currency, unit deactivation.
- Direct reservations with edits, cancellation, search, source/status/date filters.
- Transactional availability protection, manual blocks, adjacent stays, pending holds.
- Weekly/monthly unit timeline, details, conservative conflict alerts, operational overview.
- Airbnb and supported Booking.com iCalendar imports, listing-to-unit mapping, manual sync, history, idempotent updates and safe reconciliation.
- SSRF-resistant server-side fetching; credential URLs excluded from browser reads.
- Private unit availability feeds with 256-bit token rotation/revocation; guest data never exported.
- RLS on every tenant table, database integration tests, unit/security tests, Playwright smoke/workflow tests.

## Run locally

Install Node.js LTS (22.19+; this checkout was verified with 26.13). Then:

```sh
npm ci
cp .env.example .env.local
# Fill the Supabase URL and publishable key in .env.local.
npm run dev
```

On Windows PowerShell use `Copy-Item .env.example .env.local`. The temporary `.tools/node-*-win-x64` runtime downloaded during implementation is ignored by Git; it is not part of the app. If Node is not on PATH, add that directory to your current terminal PATH or install Node normally.

Open http://localhost:3000. Without Supabase configuration the app displays an explicit setup screen, not a simulated workspace.

## Supabase setup

1. Inspect your existing projects. Use a dedicated empty project. **Creating a project requires your approval.**
2. For a new project, apply all files in `supabase/migrations` in filename order, or use the CLI workflow below. The configured demo already has both migrations recorded: do not rerun its initial SQL. Do not apply migrations blindly to an existing production schema.
3. In the Connect dialog or Settings → API Keys, copy the project URL and publishable key to `.env.local`. These two values are intentionally public; RLS enforces access.
4. For availability exports, set the **server-only** `SUPABASE_SERVICE_ROLE_KEY` to a current server secret (`sb_secret_...`) from API Keys. The existing variable name is retained; legacy service-role keys also work. Never use a `NEXT_PUBLIC_` prefix for it.
5. In Authentication → URL Configuration, set the site URL and add `http://localhost:3000/auth/callback` and the exact deployment callback URL. Keep email confirmation enabled. For a real pilot, verify email delivery with an approved SMTP provider; built-in mail has restrictive limits.
6. Restart Next.js, sign up, confirm the email, and log in. The auth trigger creates the profile automatically.

```sh
npx supabase login
npx supabase projects list
npx supabase link --project-ref YOUR_APPROVED_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
```

The CLI may request the project database password securely. Do not put account tokens or database passwords in committed files. Docker is not required for the application or its disposable PostgreSQL test runner.

## Environment

| Variable                               | Location          | Purpose                                                      |
| -------------------------------------- | ----------------- | ------------------------------------------------------------ |
| `NEXT_PUBLIC_SUPABASE_URL`             | Browser + server  | Supabase project URL                                         |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser + server  | Publishable API key, protected by RLS                        |
| `NEXT_PUBLIC_APP_URL`                  | Browser + server  | Exact origin used for confirmation and feed links            |
| `SUPABASE_SERVICE_ROLE_KEY`            | Server only       | Minimal availability lookup after feed-token validation      |
| `E2E_EMAIL`, `E2E_PASSWORD`            | Test process only | Dedicated synthetic account for authenticated workflow tests |
| `E2E_CALENDAR_URL`                     | Test process only | Optional publicly reachable HTTPS synthetic calendar fixture |

Do not set E2E credentials on Vercel. `.env.local` is ignored. Never paste private channel feed URLs into issues, logs, or source files.

## Verification

```sh
npm run typecheck
npm run lint
npm test
npm run test:db
npx playwright install chromium webkit
npm run test:e2e
npm run build
npm start
```

For service-worker verification, build first and run Playwright with `PLAYWRIGHT_PRODUCTION=true`; CI does this automatically. WebKit covers Safari-like rendering but does not replace a real-device installation check.

## Install on a phone

Open https://hotel-management-platform-demo.vercel.app and use the **Install app** button. Android browsers that support installation show their native prompt, or provide Install app / Add to Home screen in the browser menu. On iPhone, open the site in Safari, use Share → Add to Home Screen, and confirm Add. Installation behavior varies by browser; the app also works in a regular browser.

Installed mode opens without the browser toolbar. Internet is required to view current reservations, save changes and synchronize. Offline navigation shows a bilingual reconnect screen; existing screens show an offline warning and forms cannot save. The service worker caches only the public offline page and icons, never guest records, app HTML, credentials, API responses or booking writes. No offline changes are queued. New service-worker versions wait for a user-requested reload, so an open form is not automatically refreshed. Icons can be regenerated from the tracked SVG with `node scripts/generate-icons.mjs`.

The database runner creates its **own temporary PostgreSQL cluster** on loopback port 15439, creates minimal Supabase-compatible auth roles/functions, applies the real migration, and tests RLS and concurrency. It never accepts a live database URL. Windows sandbox environments may require permission to launch PostgreSQL. It tests database behavior, not hosted GoTrue/PostgREST configuration. The embedded binary wrapper has a prerelease package version; it is development-only and PostgreSQL itself is a released server build.

Authenticated Playwright workflow tests skip unless E2E credentials are supplied. They create clearly named synthetic records in the selected test project. A successful public HTTPS fixture is required to test manual import through the UI; no fake successful channel responses are used. Do not use a real guest account or production guest data for these tests.

For the approved development deployment, `scripts/verify-hosted.mjs` provisions two synthetic accounts, checks the real public API/RLS/feed endpoints, runs authenticated browser tests, and removes only those accounts and their records. It requires explicit process variables `HOSTED_TESTS_ALLOW_WRITES=synthetic` and `E2E_BASE_URL=https://hotel-management-platform-demo.vercel.app`. It reads existing app keys from the ignored environment file and does not send emails. Do not run it against a commercial guest-data environment. Playwright uses `E2E_BASE_URL` when set; otherwise it starts a local server.

## Deployment

Use the existing GitHub remote and connect it to an approved Vercel project. Configure the four application variables above for preview/production as appropriate, run migrations, configure callback URLs, deploy a preview, and verify before promoting. See [deployment guide](docs/deployment.md).

**Commercial hosting constraint:** Vercel Hobby is for personal, non-commercial use. The commercial property pilot needs an eligible plan or a separately approved hosting choice; no paid resources are created automatically. Free-tier polling is not real-time. This MVP prioritizes manual sync rather than a once-daily schedule that is inadequate for booking protection.

## Integration limitations

iCalendar usually communicates unavailable dates rather than full reservations. All imported events are conservatively labeled external blocks, without invented guest details or prices. Same dates across channels are not silently deduplicated because UIDs are not portable across platforms. Conflicts require owner review. Recurrence and unresolved timezone definitions fail the entire import safely. A syntactically valid but incorrectly truncated source feed cannot always be detected; review removal counts after synchronization. Never rely on read-only polling alone to eliminate double bookings.

Airbnb exports are supported by its official calendar workflow. Booking.com export availability depends on listing eligibility; Connectivity API access requires partner onboarding. No official channel API integration or outbound listing changes are implemented.

- [Architecture](docs/architecture.md)
- [Database and guarantees](docs/database.md)
- [Channel setup and limitations](docs/integrations.md)
- [Deployment and operations](docs/deployment.md)
- [Roadmap](docs/roadmap.md)
