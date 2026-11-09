import { createClient } from "@supabase/supabase-js";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { existsSync } from "node:fs";
import assert from "node:assert/strict";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
if (
  process.env.HOSTED_TESTS_ALLOW_WRITES !== "synthetic" ||
  !process.env.E2E_BASE_URL
) {
  throw new Error(
    "Set HOSTED_TESTS_ALLOW_WRITES=synthetic and E2E_BASE_URL to an approved development deployment. This creates and then removes synthetic users and records.",
  );
}
const origin = new URL(process.env.E2E_BASE_URL).origin;
const fixtureUrl =
  process.env.E2E_CALENDAR_URL || `${origin}/demo-calendar.ics`;
const projectUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publicKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const serverKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!projectUrl || !publicKey || !serverKey)
  throw new Error("Missing Supabase test configuration");
const options = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(projectUrl, serverKey, options);
const users = [];
const run = randomUUID();
let checks = 0;
const password = randomBytes(30).toString("base64url");
function must(result) {
  if (result.error)
    throw new Error(
      `Hosted test database operation failed (${result.error.code || "unknown"}): ${result.error.message}`,
    );
  return result.data;
}
async function check(name, fn) {
  await fn();
  checks++;
  console.log(`PASS ${name}`);
}
async function account(label) {
  const email = `staydesk-test-${run}-${label}@example.test`;
  const result = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: "Synthetic QA" },
  });
  if (result.error || !result.data.user)
    throw new Error("Could not provision synthetic test identity");
  users.push(result.data.user.id);
  const db = createClient(projectUrl, publicKey, options);
  const login = await db.auth.signInWithPassword({ email, password });
  if (login.error) throw new Error("Synthetic login failed");
  return { db, id: result.data.user.id, email };
}
async function clean() {
  for (const owner of users) {
    const properties = must(
      await admin.from("properties").select("id").eq("owner_id", owner),
    );
    for (const { id } of properties) {
      const connections = must(
        await admin
          .from("channel_connections")
          .select("id")
          .eq("property_id", id),
      );
      const connectionIds = connections.map((c) => c.id);
      if (connectionIds.length) {
        must(
          await admin
            .from("sync_runs")
            .delete()
            .in("channel_connection_id", connectionIds),
        );
        must(
          await admin
            .from("external_calendar_events")
            .delete()
            .in("channel_connection_id", connectionIds),
        );
      }
      must(await admin.from("reservations").delete().eq("property_id", id));
      must(
        await admin.from("availability_blocks").delete().eq("property_id", id),
      );
      must(
        await admin.from("channel_connections").delete().eq("property_id", id),
      );
      const units = must(
        await admin.from("units").select("id").eq("property_id", id),
      );
      if (units.length)
        must(
          await admin
            .from("unit_feed_tokens")
            .delete()
            .in(
              "unit_id",
              units.map((u) => u.id),
            ),
        );
      must(await admin.from("units").delete().eq("property_id", id));
      must(
        await admin
          .from("properties")
          .delete()
          .eq("id", id)
          .eq("owner_id", owner),
      );
    }
    const deleted = await admin.auth.admin.deleteUser(owner);
    if (deleted.error) throw new Error("Synthetic identity cleanup failed");
  }
  console.log(
    "Removed only the synthetic identities and records created by this run.",
  );
}
try {
  const a = await account("a"),
    b = await account("b");
  const property = must(
    await a.db
      .from("properties")
      .insert({
        name: `Synthetic API ${run}`,
        timezone: "Europe/Skopje",
        currency: "EUR",
      })
      .select("id")
      .single(),
  );
  const unit = must(
    await a.db
      .from("units")
      .insert({
        property_id: property.id,
        name: "Synthetic API unit",
        capacity: 2,
      })
      .select("id")
      .single(),
  );
  const base = {
    property_id: property.id,
    unit_id: unit.id,
    guest_name: "Synthetic Guest",
    currency: "EUR",
    source: "direct",
    status: "confirmed",
  };
  const reservation = must(
    await a.db
      .from("reservations")
      .insert({ ...base, check_in: "2027-02-10", check_out: "2027-02-13" })
      .select("id")
      .single(),
  );
  await check("hosted signup trigger and normal password login", async () =>
    assert.equal(
      must(await a.db.from("profiles").select("id").eq("id", a.id).single()).id,
      a.id,
    ),
  );
  await check("hosted overlap rejection and adjacency", async () => {
    const conflict = await a.db
      .from("reservations")
      .insert({ ...base, check_in: "2027-02-12", check_out: "2027-02-15" });
    assert.equal(conflict.error?.code, "23P01");
    must(
      await a.db
        .from("reservations")
        .insert({ ...base, check_in: "2027-02-13", check_out: "2027-02-15" }),
    );
  });
  await check(
    "hosted concurrent booking attempts create one reservation",
    async () => {
      const results = await Promise.all([
        a.db
          .from("reservations")
          .insert({ ...base, check_in: "2027-03-01", check_out: "2027-03-04" }),
        a.db
          .from("reservations")
          .insert({ ...base, check_in: "2027-03-02", check_out: "2027-03-05" }),
      ]);
      assert.equal(results.filter((r) => !r.error).length, 1);
      assert.equal(results.filter((r) => r.error?.code === "23P01").length, 1);
    },
  );
  await check(
    "hosted tenant read and write isolation through public API",
    async () => {
      assert.equal(
        must(await b.db.from("properties").select("id").eq("id", property.id))
          .length,
        0,
      );
      assert.equal(
        must(
          await b.db.from("reservations").select("id").eq("id", reservation.id),
        ).length,
        0,
      );
      assert.equal(
        must(
          await b.db
            .from("reservations")
            .update({ notes: "not allowed" })
            .eq("id", reservation.id)
            .select("id"),
        ).length,
        0,
      );
      assert.ok(
        (
          await b.db
            .from("units")
            .insert({ property_id: property.id, name: "Denied" })
        ).error,
      );
    },
  );
  await check("hosted anonymous access exposes no tenant records", async () => {
    const anonymous = createClient(projectUrl, publicKey, options);
    assert.equal(
      must(await anonymous.from("properties").select("id")).length,
      0,
    );
    assert.equal(
      must(await anonymous.from("reservations").select("id")).length,
      0,
    );
  });
  const connection = must(
    await a.db
      .from("channel_connections")
      .insert({
        property_id: property.id,
        unit_id: unit.id,
        channel: "airbnb",
        external_listing_id: `synthetic-${run}`,
        calendar_import_url: fixtureUrl,
      })
      .select("id")
      .single(),
  );
  await check(
    "hosted channel credential and sync authorization protection",
    async () => {
      assert.ok(
        (
          await a.db
            .from("channel_connections")
            .select("calendar_import_url")
            .eq("id", connection.id)
        ).error,
      );
      assert.ok((await b.db.rpc("begin_sync", { cid: connection.id })).error);
      assert.equal(
        must(
          await b.db
            .from("channel_connections")
            .select("id")
            .eq("id", connection.id),
        ).length,
        0,
      );
    },
  );
  await check(
    "hosted export generation, privacy, rotation and revocation",
    async () => {
      const token = randomBytes(32).toString("hex");
      must(
        await a.db.rpc("rotate_feed", {
          uid: unit.id,
          hash: createHash("sha256").update(token).digest("hex"),
        }),
      );
      const response = await fetch(`${origin}/api/feeds/${token}`);
      assert.equal(response.status, 200);
      const content = await response.text();
      assert.ok(content.includes("SUMMARY:Unavailable"));
      assert.ok(!content.includes("Synthetic Guest"));
      assert.ok(
        (await b.db.rpc("rotate_feed", { uid: unit.id, hash: "a".repeat(64) }))
          .error,
      );
      const next = randomBytes(32).toString("hex");
      must(
        await a.db.rpc("rotate_feed", {
          uid: unit.id,
          hash: createHash("sha256").update(next).digest("hex"),
        }),
      );
      assert.equal((await fetch(`${origin}/api/feeds/${token}`)).status, 404);
      must(await a.db.rpc("rotate_feed", { uid: unit.id, hash: null }));
      assert.equal((await fetch(`${origin}/api/feeds/${next}`)).status, 404);
    },
  );
  const npx = resolve(
    dirname(process.execPath),
    "node_modules/npm/bin/npx-cli.js",
  );
  const child = spawn(process.execPath, [npx, "playwright", "test"], {
    windowsHide: true,
    stdio: "inherit",
    env: {
      ...process.env,
      E2E_EMAIL: a.email,
      E2E_PASSWORD: password,
      E2E_CALENDAR_URL: fixtureUrl,
    },
  });
  const result = await new Promise((resolve) => child.on("exit", resolve));
  assert.equal(result, 0, "Authenticated browser suite failed");
  await check(
    "MKD property currency and reservation amount persist unchanged",
    async () => {
      const properties = must(
        await a.db
          .from("properties")
          .select("id,currency")
          .like("name", "Synthetic property %"),
      );
      assert.equal(properties.length, 1);
      assert.equal(properties[0].currency, "MKD");
      const reservations = must(
        await a.db
          .from("reservations")
          .select("currency,total_price")
          .eq("property_id", properties[0].id)
          .eq("source", "direct"),
      );
      assert.equal(reservations.length, 1);
      assert.equal(reservations[0].currency, "MKD");
      assert.equal(Number(reservations[0].total_price), 1250.5);
    },
  );
  console.log(
    `${checks} hosted API checks passed, plus the authenticated browser suite.`,
  );
} finally {
  await clean();
}
