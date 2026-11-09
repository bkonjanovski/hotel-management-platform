import { Client } from "pg";
import { readFile, writeFile, mkdir, rm, readdir } from "node:fs/promises";
import { resolve, dirname, sep } from "node:path";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";

// Always creates its own isolated cluster. Never reads production connection strings.
const root = resolve(".tools");
const databaseDir = resolve(root, `db-test-${randomUUID()}`);
if (!databaseDir.startsWith(root + sep))
  throw new Error("Invalid test directory");
const port = 15439;
const password = randomUUID();
const require = createRequire(import.meta.url);
const nativeModule = require.resolve(
  `@embedded-postgres/${process.platform === "win32" ? "windows" : process.platform}-${process.arch}`,
);
const { initdb, pg_ctl } = await import(pathToFileURL(nativeModule).href);
const exec = (binary, args) =>
  promisify(execFile)(binary, args, { windowsHide: true, timeout: 60000 });
const passwordFile = resolve(root, `test-password-${randomUUID()}`);
let started = false;
const clients = [];
let count = 0;
async function connect() {
  const c = new Client({
    host: "127.0.0.1",
    port,
    user: "postgres",
    password,
    database: "postgres",
  });
  await c.connect();
  clients.push(c);
  return c;
}
async function actor(id) {
  const c = await connect();
  await c.query("set role authenticated");
  await c.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
  return c;
}
async function check(name, run) {
  await run();
  count++;
  console.log(`PASS ${name}`);
}
const a = "10000000-0000-4000-8000-000000000001",
  b = "10000000-0000-4000-8000-000000000002";
try {
  await mkdir(root, { recursive: true });
  const hydration = resolve(
    dirname(nativeModule),
    "../scripts/hydrate-symlinks.js",
  );
  await exec(process.execPath, [hydration]);
  await writeFile(passwordFile, password, { mode: 0o600 });
  await exec(initdb, [
    "-D",
    databaseDir,
    "-U",
    "postgres",
    "--pwfile",
    passwordFile,
    "-A",
    "scram-sha-256",
    "--encoding=UTF8",
    "--no-locale",
  ]);
  await rm(passwordFile);
  await exec(pg_ctl, [
    "-D",
    databaseDir,
    "-l",
    resolve(databaseDir, "server.log"),
    "-o",
    `-h 127.0.0.1 -p ${port} -c io_method=sync`,
    "-w",
    "start",
  ]);
  started = true;
  const db = await connect();
  await db.query(`create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    create function auth.role() returns text language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claim.role',true),''),current_user)$$;
    grant usage on schema public,auth to anon,authenticated,service_role;
    alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
    alter default privileges in schema public grant all on sequences to anon,authenticated,service_role;`);
  for (const migration of (await readdir("supabase/migrations"))
    .filter((file) => file.endsWith(".sql"))
    .sort()) {
    await db.query(
      await readFile(resolve("supabase/migrations", migration), "utf8"),
    );
  }
  await check(
    "trigger functions are not executable as public RPCs",
    async () => {
      const result = await db.query(
        "select has_function_privilege('anon','public.handle_new_user()','execute') as anonymous, has_function_privilege('authenticated','public.handle_new_user()','execute') as authenticated",
      );
      assert.deepEqual(result.rows[0], {
        anonymous: false,
        authenticated: false,
      });
    },
  );
  await check("all application functions have fixed search paths", async () => {
    const result = await db.query(
      "select count(*)::int as missing from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in ('owns_property','touch_updated_at','handle_new_user','guard_inventory','begin_sync','finish_sync','rotate_feed') and not exists(select 1 from unnest(p.proconfig) setting where setting like 'search_path=%')",
    );
    assert.equal(result.rows[0].missing, 0);
  });
  await db.query(
    "insert into auth.users(id,email) values($1,'tenant-a@example.test'),($2,'tenant-b@example.test')",
    [a, b],
  );
  const ca = await actor(a),
    cb = await actor(b),
    anonymous = await connect();
  await anonymous.query("set role anon");
  const pa = (
    await ca.query(
      "insert into properties(name) values('Synthetic Inn A') returning id",
    )
  ).rows[0].id;
  const pb = (
    await cb.query(
      "insert into properties(name) values('Synthetic Inn B') returning id",
    )
  ).rows[0].id;
  const ua = (
    await ca.query(
      "insert into units(property_id,name) values($1,'Unit A') returning id",
      [pa],
    )
  ).rows[0].id;
  const ub = (
    await cb.query(
      "insert into units(property_id,name) values($1,'Unit B') returning id",
      [pb],
    )
  ).rows[0].id;
  const insert = (c, unit, prop, start, end, status = "confirmed") =>
    c.query(
      "insert into reservations(property_id,unit_id,guest_name,check_in,check_out,status) values($1,$2,$3,$4,$5,$6) returning id",
      [prop, unit, "Synthetic Guest", start, end, status],
    );
  const first = (await insert(ca, ua, pa, "2026-11-10", "2026-11-13")).rows[0]
    .id;
  await check("valid direct reservation created", async () => assert.ok(first));
  await check("invalid date range rejected", () =>
    assert.rejects(
      insert(ca, ua, pa, "2026-11-20", "2026-11-19"),
      (e) => e.code === "23514",
    ),
  );
  await check("overlapping direct stay rejected", () =>
    assert.rejects(
      insert(ca, ua, pa, "2026-11-12", "2026-11-15"),
      (e) => e.code === "23P01",
    ),
  );
  await check("adjacent reservation allowed", () =>
    insert(ca, ua, pa, "2026-11-13", "2026-11-15"),
  );
  await check("cancelled reservation does not block", async () => {
    await insert(ca, ua, pa, "2026-11-16", "2026-11-19", "cancelled");
    await insert(ca, ua, pa, "2026-11-16", "2026-11-19");
  });
  await check("pending reservation blocks", async () => {
    await insert(ca, ua, pa, "2026-11-21", "2026-11-23", "pending");
    await assert.rejects(
      insert(ca, ua, pa, "2026-11-22", "2026-11-24"),
      (e) => e.code === "23P01",
    );
  });
  await check("manual block prevents direct booking", async () => {
    await ca.query(
      "insert into availability_blocks(property_id,unit_id,start_date,end_date) values($1,$2,'2026-12-01','2026-12-04')",
      [pa, ua],
    );
    await assert.rejects(
      insert(ca, ua, pa, "2026-12-02", "2026-12-03"),
      (e) => e.code === "23P01",
    );
  });
  await check("manual block cannot overlap active reservation", () =>
    assert.rejects(
      ca.query(
        "insert into availability_blocks(property_id,unit_id,start_date,end_date) values($1,$2,'2026-11-10','2026-11-11')",
        [pa, ua],
      ),
      (e) => e.code === "23P01",
    ),
  );
  await check("concurrent direct attempts produce one booking", async () => {
    const other = await actor(a);
    await ca.query("begin");
    await insert(ca, ua, pa, "2027-01-01", "2027-01-04");
    const second = insert(other, ua, pa, "2027-01-02", "2027-01-05").then(
      () => ({ ok: true }),
      (e) => ({ ok: false, code: e.code }),
    );
    await ca.query("commit");
    assert.deepEqual(await second, { ok: false, code: "23P01" });
  });
  await check(
    "tenant cannot read another property, unit, reservation, or profile",
    async () => {
      assert.equal(
        (await cb.query("select * from properties where id=$1", [pa])).rowCount,
        0,
      );
      assert.equal(
        (await cb.query("select * from units where id=$1", [ua])).rowCount,
        0,
      );
      assert.equal(
        (await cb.query("select * from reservations where id=$1", [first]))
          .rowCount,
        0,
      );
      assert.equal(
        (await cb.query("select * from profiles where id=$1", [a])).rowCount,
        0,
      );
    },
  );
  await check(
    "tenant cannot modify or create inventory for another tenant",
    async () => {
      assert.equal(
        (
          await cb.query(
            "update reservations set guest_name='Intruder' where id=$1",
            [first],
          )
        ).rowCount,
        0,
      );
      await assert.rejects(insert(cb, ua, pa, "2027-03-01", "2027-03-02"));
      await assert.rejects(
        ca.query(
          "insert into reservations(property_id,unit_id,check_in,check_out) values($1,$2,'2027-03-01','2027-03-02')",
          [pa, ub],
        ),
      );
    },
  );
  await check("unauthenticated table access exposes no records", async () => {
    for (const table of [
      "properties",
      "units",
      "reservations",
      "profiles",
      "availability_blocks",
    ])
      assert.equal(
        (await anonymous.query(`select * from ${table}`)).rowCount,
        0,
      );
  });
  const cid = (
    await db.query(
      "insert into channel_connections(property_id,unit_id,channel,external_listing_id,calendar_import_url) values($1,$2,'airbnb','synthetic-listing','https://example.com/private.ics') returning id",
      [pa, ua],
    )
  ).rows[0].id;
  const begin = async (c = ca) =>
    (await c.query("select begin_sync($1) as lease", [cid])).rows[0].lease;
  const finish = (lease, events, failed = false) =>
    ca.query("select finish_sync($1,$2,$3,$4::jsonb,$5)", [
      cid,
      lease.token,
      lease.run_id,
      JSON.stringify(events),
      failed,
    ]);
  const event = (
    start = "2026-11-11",
    end = "2026-11-14",
    hash = "hash-1",
  ) => ({ uid: "external-synthetic-1", start, end, hash, cancelled: false });
  await check("calendar URLs excluded from table reads", async () => {
    await assert.rejects(
      ca.query("select calendar_import_url from channel_connections"),
    );
    assert.equal(
      (await ca.query("select id,channel from channel_connections")).rowCount,
      1,
    );
  });
  await check("tenant cannot start another tenant sync", () =>
    assert.rejects(begin(cb)),
  );
  await check(
    "sync lease prevents concurrent runs and rejects incorrect fencing token",
    async () => {
      const lease = await begin();
      await assert.rejects(begin());
      await assert.rejects(
        finish({ ...lease, token: randomUUID() }, [event()]),
      );
      await finish(lease, [event()]);
    },
  );
  await check("external conflicts are preserved and surfaced", async () => {
    assert.equal(
      (
        await ca.query(
          "select * from reservations where source='airbnb' and status='external_block'",
        )
      ).rowCount,
      1,
    );
    assert.ok(
      (await ca.query("select * from inventory_conflicts")).rowCount > 0,
    );
  });
  await check("external event cannot be edited via table API", async () =>
    assert.equal(
      (
        await ca.query(
          "update reservations set status='cancelled' where source='airbnb'",
        )
      ).rowCount,
      0,
    ),
  );
  await check("repeated synchronization is idempotent", async () => {
    const lease = await begin();
    await finish(lease, [event()]);
    const r = (
      await ca.query(
        "select imported_count,updated_count from sync_runs where id=$1",
        [lease.run_id],
      )
    ).rows[0];
    assert.deepEqual(r, { imported_count: 0, updated_count: 0 });
  });
  await check("changed events update in place", async () => {
    await finish(await begin(), [event("2026-11-12", "2026-11-15", "hash-2")]);
    const rows = (
      await ca.query(
        "select check_in::text from reservations where source='airbnb'",
      )
    ).rows;
    assert.equal(rows.length, 1);
    assert.equal(rows[0].check_in, "2026-11-12");
  });
  await check(
    "failed fetch never reconciles existing availability",
    async () => {
      await finish(await begin(), [], true);
      assert.equal(
        (
          await ca.query(
            "select * from reservations where source='airbnb' and status<>'cancelled'",
          )
        ).rowCount,
        1,
      );
    },
  );
  await check("invalid partial import rolls back all writes", async () => {
    const lease = await begin();
    await assert.rejects(
      finish(lease, [
        event("2026-11-20", "2026-11-22", "changed"),
        { uid: "bad", start: "2026-11-25", end: "2026-11-24", hash: "bad" },
      ]),
    );
    assert.equal(
      (
        await ca.query(
          "select check_in::text from reservations where source='airbnb'",
        )
      ).rows[0].check_in,
      "2026-11-12",
    );
    await finish(lease, [], true);
  });
  await check(
    "missing events are cancelled after complete successful sync",
    async () => {
      await finish(await begin(), []);
      assert.equal(
        (
          await ca.query(
            "select * from reservations where source='airbnb' and status='cancelled'",
          )
        ).rowCount,
        1,
      );
      assert.equal(
        (
          await ca.query(
            "select * from external_calendar_events where event_type='removed'",
          )
        ).rowCount,
        1,
      );
    },
  );
  await check(
    "returning removed event reactivates the same reservation",
    async () => {
      await finish(await begin(), [event()]);
      assert.equal(
        (await ca.query("select * from reservations where source='airbnb'"))
          .rowCount,
        1,
      );
      assert.equal(
        (
          await ca.query(
            "select * from reservations where source='airbnb' and status='external_block'",
          )
        ).rowCount,
        1,
      );
    },
  );
  await check(
    "sync data and availability blocks remain tenant isolated",
    async () => {
      assert.equal(
        (await cb.query("select * from external_calendar_events")).rowCount,
        0,
      );
      assert.equal((await cb.query("select * from sync_runs")).rowCount, 0);
      assert.equal(
        (await cb.query("select * from availability_blocks")).rowCount,
        0,
      );
      assert.equal(
        (await cb.query("select * from inventory_conflicts")).rowCount,
        0,
      );
      assert.equal(
        (await cb.query("select id from channel_connections")).rowCount,
        0,
      );
    },
  );
  await check("feed rotation, tenant protection, and revocation", async () => {
    await ca.query("select rotate_feed($1,$2)", [ua, "a".repeat(64)]);
    await assert.rejects(
      cb.query("select rotate_feed($1,$2)", [ua, "b".repeat(64)]),
    );
    await assert.rejects(ca.query("select * from unit_feed_tokens"));
    await ca.query("select rotate_feed($1,$2)", [ua, "c".repeat(64)]);
    assert.equal(
      (
        await db.query(
          "select token_hash from unit_feed_tokens where unit_id=$1",
          [ua],
        )
      ).rows[0].token_hash,
      "c".repeat(64),
    );
    await ca.query("select rotate_feed($1,null)", [ua]);
    assert.equal(
      (await db.query("select * from unit_feed_tokens where unit_id=$1", [ua]))
        .rowCount,
      0,
    );
  });
  console.log(
    `\n${count} database integration checks passed. Isolated PostgreSQL; no production data accessed.`,
  );
} catch (error) {
  console.error(error);
  console.error(
    await readFile(resolve(databaseDir, "server.log"), "utf8").catch(() => ""),
  );
  process.exitCode = 1;
} finally {
  await Promise.allSettled(clients.map((c) => c.end()));
  if (started)
    await exec(pg_ctl, ["-D", databaseDir, "-m", "fast", "-w", "stop"]);
  await rm(passwordFile, { force: true });
  // The absolute, randomly generated path was checked against .tools above.
  await rm(databaseDir, { recursive: true, force: true });
}
