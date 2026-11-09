import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { adapters } from "./registry";
import { fetchCalendar } from "./ical/safe-fetch";
export async function synchronize(db: SupabaseClient, connectionId: string) {
  const { data: lease, error } = await db.rpc("begin_sync", {
    cid: connectionId,
  });
  if (error)
    throw new Error(
      error.message.includes("already running")
        ? "Synchronization is already running"
        : "Could not start synchronization",
    );
  try {
    const { data: connection, error: connectionError } = await db
      .from("channel_connections")
      .select("property_id")
      .eq("id", connectionId)
      .single();
    if (connectionError) throw connectionError;
    const { data: property, error: propertyError } = await db
      .from("properties")
      .select("timezone")
      .eq("id", connection.property_id)
      .single();
    if (propertyError) throw propertyError;
    const content = await fetchCalendar(lease.url);
    const adapter = adapters[lease.channel as keyof typeof adapters];
    if (!adapter) throw new Error("Unsupported channel");
    const events = adapter.parse(content, property.timezone);
    const result = await db.rpc("finish_sync", {
      cid: connectionId,
      token: lease.token,
      rid: lease.run_id,
      events,
    });
    if (result.error) throw result.error;
  } catch {
    await db.rpc("finish_sync", {
      cid: connectionId,
      token: lease.token,
      rid: lease.run_id,
      events: [],
      failed: true,
    });
    throw new Error(
      "Calendar import failed. Existing availability was retained. Check the URL, feed format, and synchronization history.",
    );
  }
}
