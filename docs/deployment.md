# Deployment and operations

## Verified environment

- Repository: https://github.com/bkonjanovski/hotel-management-platform
- Git Credential Manager account verified through GitHub's authenticated user API.
- A portable Node LTS runtime is available in ignored `.tools`; add its directory to the terminal PATH if Node/npm are not installed system-wide.
- Supabase and Vercel CLI sessions are authenticated. Supabase project `ywnnquwaalipxobjvtpa` was created by the owner and its initial SQL was applied manually, then verified and recorded in migration history. The second additive security migration is applied too.
- Development demo: https://hotel-management-platform-demo.vercel.app on `ohd-ev/hotel-management-platform-demo`, Node 24. GitHub repository access is connected. No paid services are enabled.
- The owner confirmed evaluation/demo hosting eligibility and authorized read-only calendar imports for the real property. Automated verification uses synthetic identities only, and outbound listing updates remain disabled.

## Secure account access

Preferred: connect the Supabase and Vercel integrations in this chat so existing projects and organizations can be inspected. Alternatively authenticate locally:

```sh
npx supabase login
npx supabase projects list
npx vercel login
npx vercel whoami
npx vercel project ls
```

Supabase access tokens can be created in the dashboard account Access Tokens settings and supplied only through the CLI login prompt or a securely managed `SUPABASE_ACCESS_TOKEN` process variable. Vercel authentication uses the CLI browser login; if a scoped token is required, create it in Account Settings → Tokens and use it only for management in the local session. Neither management token belongs in runtime environment variables or Git. The app's service-role key is a separate project runtime secret used only for protected availability exports.

Inspect resources before selecting one. If no suitable Supabase project exists, obtain approval for a specific free project/region before creating it. Never upgrade plans or enable paid resources automatically.

## Hosting constraint

As checked on 2026-11-09, [Vercel Hobby](https://vercel.com/docs/plans/hobby) is limited to personal non-commercial use. A real accommodation operation/commercial SaaS pilot may require Pro, even without payment processing. This conflicts with the request to keep all infrastructure on free tiers. Resolve the hosting eligibility with Vercel or approve an alternative/paid plan before commercial deployment. No billing change is authorized by this repository.

Supabase's [current pricing page](https://supabase.com/pricing) describes free quotas and inactivity behavior; inspect the selected organization’s dashboard for the actual included compute, database, auth, egress and mail limits before provisioning. The project has no storage, realtime, queue or paid add-on dependency. Do not promise fixed future quotas based on this document.

## Preview and production

1. Apply the migration to the approved empty Supabase project and verify RLS against a dedicated two-user test project.
2. Import the existing GitHub repo in Vercel, or `npx vercel link` to the intended project. Framework: Next.js. Use a supported Node LTS version meeting dependency requirements (the locked fetch library requires Node 22.19+).
3. Add `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `NEXT_PUBLIC_APP_URL` and `SUPABASE_SERVICE_ROLE_KEY` to the intended deployment environments. Never add account management tokens. Use the exact origin for each environment's APP_URL.
4. Configure exact Supabase auth callback URLs for localhost, preview and production. Avoid broad untrusted redirect patterns. Verify signup email delivery; the built-in Supabase mailer is for development and has restrictions.
5. Run all checks and `npx vercel` for a preview. A preview with the public variables baked in must be rebuilt after those variables change.
6. Validate `/api/health`, signup/confirmation/login/logout, private-route redirects, a property, two units, adjacent and overlapping direct stays, manual blocks, isolation between two accounts, a synthetic calendar import, repeated imports, and rotated/revoked feeds.
7. Promote only after the cloud checks pass and hosting eligibility is resolved. `npx vercel --prod` is the production deployment command. Git integration should deploy future pushes from the configured production branch.

## Operations

- Sync is manual. Never advertise real-time updates. Check stale/error connections before relying on availability.
- Rerun a timed-out sync after five minutes; the new run reclaims the stale lease. A paused connection retains its imported data.
- Server errors are sanitized. Do not add URL logging to fetch exceptions or guest data to access logs. Feed bearer tokens can appear in hosting path logs; limit access and redact paths before sharing logs.
- Export secrets can be rotated/revoked in the unit feed dialog. Rotate a compromised channel URL on its source platform and replace it in connection settings.
- Back up the database before future schema changes. Keep migrations versioned, additive where possible, and reviewed against the actual database. No destructive cloud migration has been run.
- Add SMTP delivery, data retention/account deletion, observability and tested backup restoration before opening public commercial registration.

## Not yet verified

Hosted PostgREST/RLS, normal login, Vercel runtime connectivity, authenticated browser flows, availability feeds, and repeated imports of the public synthetic fixture have passed. Real email confirmation delivery, actual Airbnb/Booking.com feeds and commercial hosting eligibility remain unverified. See [current delivery status](status.md).
