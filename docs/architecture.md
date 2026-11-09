# Architecture

Next.js renders the protected workspace on the server and supplies only authorized non-secret records to the interactive React dashboard. Server Actions validate Zod inputs and authenticate with `auth.getUser()` before database operations. Supabase SSR cookies are refreshed by the Next.js proxy. Postgres RLS remains authoritative even when users call Supabase directly.

The current dashboard reads a tenant workspace in one bounded implementation. Sync history is limited to the latest 50 runs. Reservation reads are presently unpaginated and subject to Supabase's configured API row limit; this is a pilot-size MVP, not an unlimited-data calendar. Add range-based calendar queries and cursor pagination before scaling.

## Reservation writes

Server Action → authenticated Supabase client → RLS → inventory trigger → physical-unit row lock → overlap query → commit. Every reservation/block writer shares the unit lock. Pending and confirmed direct bookings block; cancelled bookings do not. Imported external blocks block subsequent direct bookings but may overlap existing inventory so real external conflicts remain represented.

## Calendar import

Owner request → `begin_sync` authorization/lease → protected URL returned only to the server → HTTPS fetch with pinned public DNS, bounded redirects/time/body → adapter → ICAL.js normalization → `finish_sync` transaction. The completion function validates the lease, writes UID-linked records, reconciles missing events, updates history, and releases the lease atomically. Failure records a sanitized message without changing imported inventory. The five-minute lease prevents concurrent runs and fences delayed completions. A crashed run is marked failed when a later run reclaims an expired lease.

Adapters share the iCalendar parser. Official Booking.com Connectivity APIs remain a future adapter. Outbound channel operations are absent. Unit feed exports communicate unavailable dates for testing and must not be attached to live listings without explicit approval.

## Availability export

Generate 32 random bytes → store SHA-256 hash via owner-authorized RPC → show bearer URL once. Public route validates token shape → server-only service client looks up hash → reads only dates/IDs for that unit → emits generic unavailable events. Rotation invalidates the previous token; revocation removes it. HTTP responses are no-store and noindex. Hosting access logs may contain request paths: restrict log access and do not share logs containing feed paths.

## Boundaries

No payments, messaging, billing, pricing engine, outbound channel synchronization, workers, queue, Redis, Docker, or additional backend. There is no scheduler enabled; manual sync is explicit. The service-role client is confined to token-protected export reads. All dashboard mutations use the user's authenticated database context.

## Progressive web app

The App Router manifest declares a standalone install with standard, maskable and Apple icons derived from a tracked SVG. The browser handles installation and OS permissions; iPhone gets explicit home-screen instructions. No push notifications, background synchronization or new infrastructure are introduced.

The production-only service worker preloads only public icons and a guest-free offline HTML document. Application navigations are network-first with the offline document as a failure fallback. API/auth requests, writes, and cross-origin requests are never intercepted or stored. No reservations, session cookies, RSC responses or app HTML enter Cache Storage. An online/offline subscription disables save buttons and warns that availability needs a connection. Pending updates require an explicit reload; forms are not refreshed automatically. Cache cleanup is limited to this app's versioned public cache prefix.

The mobile workspace uses bottom navigation and a More sheet, responsive reservation cards, safe-area padding, 44px-or-larger actions, 16px form controls and scrollable bottom-sheet forms. The unit timeline intentionally scrolls horizontally with sticky unit labels. Desktop tables remain available on wider screens.
