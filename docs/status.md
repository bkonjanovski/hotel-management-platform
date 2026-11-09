# Delivery status — 2026-11-09

## Development deployment

- Demo: https://hotel-management-platform-demo.vercel.app
- GitHub: https://github.com/bkonjanovski/hotel-management-platform
- Supabase: `ywnnquwaalipxobjvtpa`, `hotel-management-platform`, eu-west-1, PostgreSQL 17.
- Vercel: `ohd-ev/hotel-management-platform-demo`, Hobby, Next.js, Node 24.

The owner authorized **development/demo use with synthetic data only**. This is not the commercial real-property pilot. No paid services were enabled and no live Airbnb/Booking.com listing was accessed or changed. Vercel labels the stable deployment “production”; that platform label does not change the development-only scope.

## Setup completed

- Verified the manually applied initial schema: nine RLS-protected tables, 13 policies, seven core functions, protected credential columns and a security-invoker conflict view.
- Applied the additive trigger security migration: fixed function search paths and removed unnecessary RPC execution grants on trigger functions.
- Recorded both applied migrations in Supabase history without rerunning the initial schema.
- Configured ignored `.env.local` and Vercel application variables. The server secret was passed through stdin and stored as a Vercel Secret; no keys were logged or committed.
- Configured the Supabase site URL and exact localhost/demo confirmation callbacks, preserving other remote auth settings and keeping confirmation enabled.
- Linked Vercel to GitHub after the owner granted repository access to its GitHub app.

## Executed verification

| Check                                    | Result                                                                                                                                                                                          |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TypeScript / ESLint                      | Passed                                                                                                                                                                                          |
| Vitest                                   | 49 passed                                                                                                                                                                                       |
| Isolated PostgreSQL suite                | 27 passed, including hardening regression checks                                                                                                                                                |
| Hosted Supabase public API               | Seven checks passed: login/profile trigger, overlap and adjacency, concurrency, tenant read/write isolation, anonymous isolation, credential/RPC protection, and private feed lifecycle/privacy |
| Hosted Playwright Chromium               | Six passed, including the authenticated workflow and signed-out redirect; the unconfigured-workspace test was correctly skipped on the configured deployment                                    |
| Actual server-side calendar fetch/import | Public synthetic HTTPS fixture imported through the UI twice successfully                                                                                                                       |
| Deployed health/login/fixture endpoints  | HTTP 200                                                                                                                                                                                        |
| Hosted private availability feed         | HTTP 200 with generic unavailable events; previous/revoked tokens returned 404                                                                                                                  |
| Synthetic cleanup                        | Confirmed zero users, properties, reservations and sync runs remaining after verification                                                                                                       |

The browser workflow created accounts through the administrative synthetic-test setup, signed in normally, created a property/unit/direct reservation, checked calendar/table display, configured a channel and synchronized it twice. It did not send confirmation emails or test a real booking-platform feed. Browser tracing is disabled when test credentials are supplied so passwords do not enter trace artifacts.

An initial browser attempt exposed an overly strict test selector for a labeled select, not a failed database operation. The locator and full-workflow timeout were corrected; the rerun passed and both runs cleaned up their synthetic records.

## Remaining before real-property use

1. Resolve commercial hosting eligibility. Vercel Hobby is personal/non-commercial; no paid plan is authorized.
2. Create the owner's app account and confirm the email. Built-in Supabase mail is restricted; configure approved custom SMTP before broader signup. Real email delivery remains unverified.
3. Establish backup/restore, data retention/account deletion and operational monitoring appropriate to guest data.
4. In an eligible pilot environment, create actual physical inventory, map listings, and import private Airbnb/Booking.com export URLs read-only. Listing-specific Booking.com export availability remains unverified.

## Limits

Sync remains manual and is not real-time. The public `/demo-calendar.ics` is explicitly synthetic and is not evidence of a real Airbnb or Booking.com connection. Workspace reads currently use Supabase's API row limit; history shows the latest 50 runs. Add pagination before scaling. Recurrence fails safely, mirrored feeds may conservatively appear as conflicts, and syntactically complete but incorrectly truncated source feeds cannot always be detected.
