import "server-only";
import { redirect } from "next/navigation";
import { configured, supabase } from "@/lib/supabase/server";
import type { Workspace } from "@/types/domain";
export class AuthenticationError extends Error {
  constructor() {
    super("Your session has expired. Sign in again to continue.");
  }
}
export async function requireUser(redirectIfMissing = false) {
  const db = await supabase();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) {
    if (redirectIfMissing) redirect("/login");
    throw new AuthenticationError();
  }
  return { db, user };
}
export async function workspace(
  redirectIfMissing = true,
): Promise<Workspace | null> {
  if (!configured()) return null;
  const { db, user } = await requireUser(redirectIfMissing);
  const results = await Promise.all([
    db
      .from("properties")
      .select("id,name,address,timezone,currency")
      .order("created_at"),
    db
      .from("units")
      .select("id,property_id,name,description,capacity,active")
      .order("name"),
    db
      .from("reservations")
      .select(
        "id,property_id,unit_id,guest_name,guest_email,guest_phone,check_in,check_out,status,source,total_price,currency,notes",
      )
      .order("check_in"),
    db
      .from("availability_blocks")
      .select("id,property_id,unit_id,start_date,end_date,reason"),
    db
      .from("channel_connections")
      .select(
        "id,property_id,unit_id,channel,external_listing_id,sync_enabled,sync_status,last_synced_at,last_error",
      ),
    db
      .from("sync_runs")
      .select(
        "id,channel_connection_id,started_at,status,imported_count,updated_count,removed_count,conflict_count,error_message",
      )
      .order("started_at", { ascending: false })
      .limit(50),
    db.from("inventory_conflicts").select("*"),
    db.from("profiles").select("display_name").eq("id", user.id).single(),
  ]);
  if (results.some((r) => r.error))
    throw new Error(
      "Could not load your workspace. Check the database migration and connection.",
    );
  return {
    loadedAt: Date.now(),
    properties: results[0].data ?? [],
    units: results[1].data ?? [],
    reservations: results[2].data ?? [],
    blocks: results[3].data ?? [],
    connections: results[4].data ?? [],
    runs: results[5].data ?? [],
    conflicts: results[6].data ?? [],
    displayName:
      results[7].data?.display_name || user.email || "Your workspace",
  } as Workspace;
}
