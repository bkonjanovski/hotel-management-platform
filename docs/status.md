# Delivery status — 2026-11-09

## Implemented locally

The repository contains a complete application implementation for the scoped pilot: authentication flow, protected workspace, property/unit management, direct reservations, transactional date protection, manual availability blocks, dashboard, calendar, reservation filters/details, channel configuration, read-only iCalendar import adapters, synchronization history/leases, conflict alerts, and private availability feeds. It includes a Supabase migration, security policies, tests, CI, and operating documentation.

No production URL or Supabase project reference exists yet. The application shows setup instructions until configured. This is **not a claim that the production acceptance criteria are complete**.

## Executed verification

| Check                             | Result                                                                                               |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| TypeScript strict checks          | Passed                                                                                               |
| ESLint                            | Passed                                                                                               |
| Vitest                            | 49 passed                                                                                            |
| Real PostgreSQL integration suite | 25 passed; isolated PostgreSQL 18.6 with Supabase-compatible auth/RLS roles; clean shutdown verified |
| Playwright Chromium               | 5 passed; 1 authenticated workflow skipped because no test credentials are configured                |
| Next.js production build          | Passed                                                                                               |
| npm dependency audit              | Zero reported vulnerabilities after targeted minimatch override                                      |
| Live DNS-pinned HTTPS fetch       | Passed against the official Node.js release index; no calendar/guest data imported                   |
| GitHub credential                 | Verified account `bkonjanovski`; remote initially empty                                              |

GitHub CI passed on Linux for initial application revision 8d57d23, including database tests, browser smoke tests, and the production build.

The database checks cover direct date validation, adjacency, pending/cancelled behavior, manual blocks, concurrent booking attempts, tenant isolation, credential-column protection, sync concurrency/fencing, external conflict preservation, idempotency, changed/removed/returning events, failed/partial import safety, and feed token lifecycle. The browser checks cover health, login/signup mode, setup state, invalid feed rejection, and a narrow-screen layout.

The final disposable test runner uses PostgreSQL's own lifecycle utilities. An earlier Windows wrapper left an I/O worker behind during shutdown; that owned test process was removed, and the corrected suite passed with exit code zero. No production database was accessed.

## Incomplete / blocked externally

- **Supabase:** no authenticated account connection or local CLI session was available. Existing projects/organizations have not been inspected. No project was created and no hosted migration, auth configuration, database connectivity check, or hosted tenant-isolation test has run. A new project requires explicit approval after inspection.
- **Vercel:** no authenticated account connection or local CLI session was available. No cloud project, preview or production deployment was created. Commercial hosting eligibility also needs resolution: Hobby is personal/non-commercial only, and paid resources are not approved.
- **Authenticated browser QA:** the implemented property/unit/reservation/calendar/connection workflow needs a dedicated synthetic Supabase test account. Real signup confirmation and email delivery remain unverified.
- **Airbnb/Booking.com pilot:** no actual property inventory, listing mappings or private export URLs were supplied through the app. Neither real listing has been accessed or modified. Booking.com export availability for this specific listing remains unverified. Official Connectivity API onboarding is not implemented.
- **Scheduled synchronization:** deliberately not enabled. Vercel's free daily polling is inadequate for prompt reservation monitoring. Manual sync is implemented; nothing is described as real-time.
- **Production smoke testing:** cannot run before deployment and auth/database configuration.

## Inputs needed to continue

Connect Supabase and Vercel here, or complete the CLI logins in [deployment.md](deployment.md). Then select an existing suitable project, or approve one concrete new free Supabase project if none exists. Resolve an eligible hosting plan without enabling charges automatically. After deployment, create actual physical units and paste private listing export URLs directly into the app's connection form; booking platform passwords are never needed.

## Pilot limits

Workspace reads currently use the configured Supabase API row limit, and sync history is the latest 50 runs. Add range-based queries/pagination before growing beyond a small pilot. Recurrence is rejected safely. Calendar data may contain only blocks and mirrored events may conservatively appear as conflicts. Syntactically complete but incorrectly truncated source feeds cannot be distinguished from genuine event removals. Public commercial signup additionally needs email delivery, retention/account deletion, backups, and operational review.
