# Database

Apply the versioned SQL migration to a new approved Supabase project. UUID primary keys, foreign keys, date checks, indexes, timestamp triggers, and RLS are included.

| Table                    | Ownership / relationship                                     | Access                                                            |
| ------------------------ | ------------------------------------------------------------ | ----------------------------------------------------------------- |
| profiles                 | Auth user ID; signup trigger                                 | Self select/update                                                |
| properties               | owner_id → auth.users                                        | Owner                                                             |
| units                    | property_id; one independent inventory unit                  | Property owner                                                    |
| reservations             | Composite unit/property FK; optional composite connection FK | Owner reads; direct rows only for table writes                    |
| availability_blocks      | Composite unit/property FK                                   | Owner                                                             |
| channel_connections      | Unit + property; channel/listing reference                   | Owner; credential column excluded from select grants              |
| external_calendar_events | Connection + stable external UID → reservation               | Owner reads; sync function writes                                 |
| sync_runs                | Connection; status/counts/errors                             | Owner reads; sync function writes                                 |
| unit_feed_tokens         | Unit; hashed bearer token                                    | No anon/authenticated table access; owner-authorized rotation RPC |

`inventory_conflicts` is a security-invoker view. It lists active overlapping reservation pairs and reservation/block pairs, inheriting RLS from both source tables. Identical date ranges from mirrored external feeds remain conservative conflicts until reviewed.

## Availability invariant

Dates are PostgreSQL DATE values. A stay is `[check_in,check_out)`. Overlap is `existing.check_in < new.check_out AND existing.check_out > new.check_in`. Pending, confirmed and external blocks hold dates; cancelled rows do not.

`guard_inventory` acquires a physical unit row lock before querying both reservations and manual blocks. Under the application’s default READ COMMITTED isolation, concurrent direct inserts serialize and the second sees the committed first booking. This is a database-level strategy rather than an exclusion constraint: unconditional exclusion would discard the external conflicts that must be preserved. Unit/property movement on existing inventory rows is rejected. Rebook on a different unit by cancelling and creating a new reservation.

The test runner exercises concurrent connections, direct/manual overlap, and external conflict preservation. Applications must retain the default READ COMMITTED isolation for these writes. If introducing long-running REPEATABLE READ transactions, redesign locking/inventory enforcement before doing so.

The second migration fixes every application's function search path to `public, pg_temp` and removes public execution grants on trigger functions. Owner-checked SECURITY DEFINER RPCs remain intentionally callable by authenticated users; Supabase's advisor flags these for review even though their ownership checks are required by the application. Anonymous execution of the sync/feed helpers is denied.

## Synchronization

The `(connection,external_uid)` key is unique. Each source connection gets its own reservation UID namespace. Events link to reservations and store normalized hashes, date ranges, last-seen times and removed status. Raw calendar descriptions and guest details are deliberately not retained. Source identity, dates, hash and linkage provide traceability with minimal private data.

Imports run as SECURITY DEFINER functions with fixed search paths and explicit ownership checks. Normal authenticated users cannot edit external reservations or event/sync bookkeeping. A successful complete import cancels reservations missing from that connection; event rows are retained as removed. An invalid batch rolls back all changes. Valid empty calendars can reconcile all events. A failed fetch/parse calls only the failure branch and preserves inventory.

## Operational constraints

Foreign keys intentionally prevent deleting properties/units that have linked history. The UI edits properties and deactivates units instead of destructive deletes. Retention, account deletion, backups and archival require a reviewed operational workflow before public commercial onboarding. Supabase Auth is responsible for password hashing, sessions and email confirmation. Every table has RLS, with no anonymous tenant-data policy.
