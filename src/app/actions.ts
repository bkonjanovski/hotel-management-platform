"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/lib/data";
import { supabase } from "@/lib/supabase/server";
import {
  blockSchema,
  connectionSchema,
  idSchema,
  propertySchema,
  reservationSchema,
  unitSchema,
} from "@/lib/validation/schemas";
import { validateCalendarUrl } from "@/lib/channels/ical/safe-fetch";
import { synchronize } from "@/lib/channels/sync-service";
export type ActionResult = { ok: boolean; message: string; feedUrl?: string };
function record(form: FormData) {
  return Object.fromEntries(form.entries());
}
function failure(error: unknown): ActionResult {
  if (error instanceof z.ZodError)
    return {
      ok: false,
      message: error.issues.map((i) => i.message).join(". "),
    };
  return {
    ok: false,
    message:
      error instanceof Error
        ? error.message
        : "The operation failed. Please try again.",
  };
}
function dbFailure(error: { code?: string; message: string }) {
  if (error.code === "23P01")
    throw new Error(
      "These dates overlap an existing reservation or availability block.",
    );
  if (error.code === "23505") throw new Error("This record already exists.");
  throw new Error(
    "Could not save this change. Check your access and the selected property and unit.",
  );
}
export async function authenticate(
  _previous: ActionResult,
  form: FormData,
): Promise<ActionResult> {
  try {
    const credentials = z
      .object({
        email: z.email(),
        password: z.string().min(8).max(128),
        mode: z.enum(["login", "signup"]),
      })
      .parse(record(form));
    const db = await supabase();
    const { error, data } =
      credentials.mode === "signup"
        ? await db.auth.signUp({
            email: credentials.email,
            password: credentials.password,
            options: {
              emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/auth/callback`,
            },
          })
        : await db.auth.signInWithPassword({
            email: credentials.email,
            password: credentials.password,
          });
    if (error)
      return {
        ok: false,
        message:
          credentials.mode === "login"
            ? "Sign-in failed. Check your email and password."
            : "Signup failed. Please try again or use an existing account.",
      };
    if (!data.session)
      return {
        ok: true,
        message: "Check your email to confirm your account, then sign in.",
      };
  } catch (error) {
    return failure(error);
  }
  redirect("/");
}
export async function logout() {
  const db = await supabase();
  await db.auth.signOut();
  redirect("/login");
}
export async function saveProperty(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const values = propertySchema.parse(record(form));
    const id = form.get("id");
    const result = id
      ? await db
          .from("properties")
          .update(values)
          .eq("id", idSchema.parse(id))
          .select("id")
          .single()
      : await db.from("properties").insert(values).select("id").single();
    if (result.error) dbFailure(result.error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Property saved." };
  } catch (error) {
    return failure(error);
  }
}
export async function saveUnit(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const values = unitSchema.parse({
      ...record(form),
      active: form.get("active") === "on",
    });
    const id = form.get("id");
    const result = id
      ? await db
          .from("units")
          .update(values)
          .eq("id", idSchema.parse(id))
          .select("id")
          .single()
      : await db.from("units").insert(values).select("id").single();
    if (result.error) dbFailure(result.error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Unit saved." };
  } catch (error) {
    return failure(error);
  }
}
export async function saveReservation(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const parsed = reservationSchema.parse(record(form));
    const values = {
      ...parsed,
      guest_email: parsed.guest_email || null,
      total_price: parsed.total_price === "" ? null : parsed.total_price,
    };
    const id = form.get("id");
    const result = id
      ? await db
          .from("reservations")
          .update(values)
          .eq("id", idSchema.parse(id))
          .eq("source", "direct")
          .select("id")
          .single()
      : await db.from("reservations").insert(values).select("id").single();
    if (result.error) dbFailure(result.error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Reservation saved." };
  } catch (error) {
    return failure(error);
  }
}
export async function cancelReservation(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const result = await db
      .from("reservations")
      .update({ status: "cancelled" })
      .eq("id", idSchema.parse(form.get("id")))
      .eq("source", "direct")
      .select("id")
      .single();
    if (result.error) dbFailure(result.error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Reservation cancelled." };
  } catch (error) {
    return failure(error);
  }
}
export async function saveBlock(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const values = blockSchema.parse(record(form));
    const { error } = await db.from("availability_blocks").insert(values);
    if (error) dbFailure(error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Dates blocked." };
  } catch (error) {
    return failure(error);
  }
}
export async function removeBlock(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const { error } = await db
      .from("availability_blocks")
      .delete()
      .eq("id", idSchema.parse(form.get("id")))
      .select("id")
      .single();
    if (error) dbFailure(error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Block removed." };
  } catch (error) {
    return failure(error);
  }
}
export async function saveConnection(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const values = connectionSchema.parse(record(form));
    validateCalendarUrl(values.calendar_import_url);
    const { error } = await db.from("channel_connections").insert(values);
    if (error) dbFailure(error);
    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        "Calendar connected. Run a manual sync to import unavailable dates.",
    };
  } catch (error) {
    return failure(error);
  }
}
export async function updateConnection(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const id = idSchema.parse(form.get("id"));
    const values: { sync_enabled: boolean; calendar_import_url?: string } = {
      sync_enabled: form.get("sync_enabled") === "on",
    };
    const url = String(form.get("calendar_import_url") || "");
    if (url) values.calendar_import_url = validateCalendarUrl(url).href;
    const { error } = await db
      .from("channel_connections")
      .update(values)
      .eq("id", id)
      .select("id")
      .single();
    if (error) dbFailure(error);
    revalidatePath("/", "layout");
    return {
      ok: true,
      message:
        "Connection updated. Existing imported dates remain until the next successful sync.",
    };
  } catch (error) {
    return failure(error);
  }
}
export async function syncConnection(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    await synchronize(db, idSchema.parse(form.get("id")));
    revalidatePath("/", "layout");
    return { ok: true, message: "Calendar synchronized." };
  } catch (error) {
    revalidatePath("/", "layout");
    return failure(error);
  }
}
export async function rotateFeed(form: FormData): Promise<ActionResult> {
  try {
    const { db } = await requireUser();
    const id = idSchema.parse(form.get("unit_id"));
    const revoke = form.get("revoke") === "true";
    const token = randomBytes(32).toString("hex");
    const { error } = await db.rpc("rotate_feed", {
      uid: id,
      hash: revoke ? null : createHash("sha256").update(token).digest("hex"),
    });
    if (error) dbFailure(error);
    return {
      ok: true,
      message: revoke
        ? "Feed revoked."
        : "Copy this URL now. Generating another URL invalidates the previous one.",
      feedUrl: revoke
        ? undefined
        : `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/api/feeds/${token}`,
    };
  } catch (error) {
    return failure(error);
  }
}
export async function saveProfile(form: FormData): Promise<ActionResult> {
  try {
    const { db, user } = await requireUser();
    const display_name = z
      .string()
      .trim()
      .min(1)
      .max(120)
      .parse(form.get("display_name"));
    const { error } = await db
      .from("profiles")
      .update({ display_name })
      .eq("id", user.id);
    if (error) dbFailure(error);
    revalidatePath("/", "layout");
    return { ok: true, message: "Profile updated." };
  } catch (error) {
    return failure(error);
  }
}
