import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/admin/auth";
import { isDatabaseConfigured } from "@/lib/db/client";
import { log } from "@/lib/log";
import { deliveryEvent } from "@/lib/todo/server";

export const dynamic = "force-dynamic";

const page = (message: string, status: number) => new NextResponse(message, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Owner only: "Add to calendar" on a delivery to-do (owner, Dec 16). A calendar file the phone or computer offers to
 * add (the owner picks the calendar): the last day to deliver, with a reminder the day before.
 */
export async function GET(req: Request) {
  if (!(await isAdmin())) return page("Sign in to the owner area first.", 401);
  if (!isDatabaseConfigured()) return page("The database isn't connected yet.", 503);
  const reference = new URL(req.url).searchParams.get("reference")?.trim() ?? "";
  if (!reference || reference.length > 40) return page("Which family? Open it from your To do list.", 400);
  try {
    const event = await deliveryEvent(reference);
    if (!event) return page("Their picks aren't waiting any more: the gallery was delivered, or the picks were unlocked.", 404);
    return new NextResponse(event.file, {
      headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `inline; filename="${event.name}"`, "cache-control": "no-store" },
    });
  } catch (err) {
    log.error("admin.todos.calendar", "Could not make the calendar event", { error: err as Error });
    return page("Couldn't make the calendar event. Please try again.", 500);
  }
}
