# Channel integrations

All channel access is read-only HTTPS iCalendar import. There is no channel login, booking modification, cancellation, or automatic outbound availability update.

## Pilot setup

1. Create your property with its actual timezone and currency.
2. Add one unit per independently bookable physical accommodation. Do not assume a property is a single unit.
3. Open Channel connections → Connect a calendar. Select the physical unit and channel, add a recognizable listing reference, and paste that channel's **export** URL into the application form.
4. Connect the other platform to the same physical unit where both listings represent the same inventory.
5. Run Sync now for each connection. Compare imported date ranges against the original platform calendars. Check attribution, counts, errors, and conflicts.
6. Review repeated syncs for duplicate records, changed dates, and removal counts. Do not connect a Staydesk export feed to a live listing during the initial pilot.

Use the application form for private calendar URLs. Do not paste them into chat, GitHub, documentation, or terminal commands. Never provide booking platform passwords.

## Airbnb

In host Calendar, choose the listing, open Availability/calendar settings and calendar connections, then copy its export link (labels may vary by interface). Airbnb documents the supported export workflow in [Syncing your Airbnb calendar with other calendars](https://www.airbnb.com/help/article/99).

The export communicates blocked dates and may omit guest details, prices, and reservation identity. Imported events are external blocks, not automatically confirmed reservations. The source UID remains stable only within that feed. Airbnb's own refresh cadence does not make this app real-time.

## Booking.com

Inspect the listing’s Extranet calendar/rates-and-availability settings for Sync calendars and export support. Availability depends on listing configuration and account eligibility. The [partner help calendar guide](https://partner.booking.com/en-us/help/rates-availability/extranet-calendar/how-sync-calendars-across-channels) was not accessible to automated browsing during implementation; listing-specific availability remains unverified. If no export control is present, contact Booking.com Partner Support rather than attempting unofficial scraping or using unrelated API credentials.

The adapter accepts a supported iCalendar export using the same protected import engine. Booking.com's official [Connectivity APIs](https://developers.booking.com/connectivity/docs) require connectivity-partner onboarding. There is no claim of unrestricted official API access or a tested connection to your listing.

## Parsing and reconciliation

- ICAL.js parses events. Date-only events retain date semantics; UTC/defined timezone events convert to property calendar dates; floating times use source wall dates.
- Missing UID/start/end, invalid ranges, unresolved TZID, ambiguous duplicate UIDs, recurrence, malformed structure, incomplete response and fetch errors fail the whole run.
- Identical duplicate UIDs collapse to one event. Changed normalized dates/status update the same reservation.
- Missing events are cancelled only after a complete successful response and parse. Invalid or partial batches cannot mutate inventory.
- A syntactically complete but incorrectly truncated source calendar is not distinguishable from genuine removal. Review removal counts; automatic polling is not enabled.
- Cross-channel UIDs are never assumed equivalent. Potential mirrored events remain separate and are flagged when overlapping.
- Removing/replacing a feed does not imply a change on the platform. Pausing a connection retains its imported unavailable dates. Replacing its URL reconciles against the new feed on the next successful sync.

## Network safety

HTTPS only, no URL userinfo/custom ports/fragments, public addresses only after DNS resolution, validation on each redirect, maximum three redirects, pinned DNS address in TLS connection, 20-second request deadline, 10-second connect timeout and 2 MB decoded body cap. Error messages are sanitized and do not echo credential URLs.

## Export and scheduling

Unit availability exports contain only IDs/dates and `SUMMARY:Unavailable`. They include direct, pending, external and manual blocked dates. Tokens are strong, hashed at rest, rotatable and revocable. Exporting imported dates back into their original platform can create feedback loops; no live outbound configuration is enabled.

Vercel Hobby [cron limits](https://vercel.com/docs/schedules/cron-jobs/usage-and-pricing) allow at most daily execution per job with imprecise timing. This is too infrequent for dependable reservation monitoring. Manual sync is implemented and no schedule is silently enabled. Supabase Cron is an available future path, but credentials, account limits, secure invocation and retry operations must be reviewed against the selected project first. The app makes no real-time or double-booking-prevention guarantee for read-only polling.
