# Roadmap

## Implemented

Next.js application, Supabase schema/migration/RLS, auth flow, property/unit management, direct booking writes, manual blocks, serialized availability checks, dashboard/timeline, filters/details/cancellation, channel mapping/configuration, read-only iCalendar adapters, sync leases/history/reconciliation, conflict view, privacy-preserving tokenized exports, tests and setup/deployment documentation.

## Required before accepting the real pilot

1. Connect Supabase/Vercel accounts and inspect existing resources. Obtain approval if a new Supabase project is needed.
2. Resolve Vercel commercial-plan eligibility without enabling billing automatically.
3. Apply migration and configure exact auth redirects, email delivery and environment secrets.
4. Run authenticated browser workflows, hosted RLS checks, preview verification and production smoke tests.
5. Owner creates actual property/units and maps both listings in the app. Import private feeds read-only and review dates, UID behavior, removal counts and mirrored conflicts together.

## After the pilot

Range-based calendar loading and reservation pagination; authenticated integration fixtures on a dedicated Supabase project; larger-feed handling; safe recurrence expansion; removal anomaly approval; reviewed periodic polling with monitoring; archival and account deletion; backup restoration drills; stronger observability with credential/PII redaction. Refactor the current cohesive workspace component into feature modules as the UI grows.

Official Booking.com Connectivity integration requires approval/onboarding. Outbound channel synchronization requires the owner's explicit authorization and loop protection. Payments, billing, housekeeping, pricing, AI, native apps and revenue reporting remain out of scope.
