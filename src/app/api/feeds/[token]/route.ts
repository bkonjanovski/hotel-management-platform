import { createHash } from "node:crypto";
import { admin } from "@/lib/supabase/admin";
import { exportCalendar } from "@/lib/channels/ical/export";
export const runtime = "nodejs";
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  const { token } = await params;
  const headers = {
    "Cache-Control": "private, no-store",
    "Referrer-Policy": "no-referrer",
    "X-Robots-Tag": "noindex",
  };
  if (!/^[a-f0-9]{64}$/.test(token))
    return new Response("Not found", { status: 404, headers });
  try {
    const db = admin();
    const { data: feed, error } = await db
      .from("unit_feed_tokens")
      .select("unit_id")
      .eq("token_hash", createHash("sha256").update(token).digest("hex"))
      .maybeSingle();
    if (error) throw error;
    if (!feed) return new Response("Not found", { status: 404, headers });
    const [reservations, blocks] = await Promise.all([
      db
        .from("reservations")
        .select("id,check_in,check_out")
        .eq("unit_id", feed.unit_id)
        .neq("status", "cancelled"),
      db
        .from("availability_blocks")
        .select("id,start_date,end_date")
        .eq("unit_id", feed.unit_id),
    ]);
    if (reservations.error || blocks.error) throw new Error("Feed unavailable");
    return new Response(
      exportCalendar(feed.unit_id, [
        ...reservations.data.map((r) => ({
          id: r.id,
          start: r.check_in,
          end: r.check_out,
        })),
        ...blocks.data.map((b) => ({
          id: b.id,
          start: b.start_date,
          end: b.end_date,
        })),
      ]),
      {
        headers: {
          ...headers,
          "Content-Type": "text/calendar; charset=utf-8",
          "Content-Disposition": 'inline; filename="availability.ics"',
        },
      },
    );
  } catch {
    return new Response("Feed temporarily unavailable", {
      status: 503,
      headers,
    });
  }
}
