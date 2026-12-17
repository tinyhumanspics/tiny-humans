import { after } from "next/server";
import { z } from "zod";
import { leadAction } from "@/lib/admin/lead-action";
import { refreshCalendarEvent } from "@/lib/booking/backdrop-page";
import { saveOwnerCandid } from "@/lib/booking/candid";
import { getLeadRow } from "@/lib/leads/server";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const schema = z.object({ reference: z.string().trim().min(3).max(40), on: z.boolean() });

/**
 * Owner only (owner, Dec 16): candid photos added to or taken off a booking in Leads. The pay link, the photo count and
 * the session's length change; the Outlook event's end moves now, its title and details right after.
 */
export function POST(req: Request) {
  return leadAction(req, schema, "admin.candid", async (row, input) => {
    if (!(await saveOwnerCandid(row, input.on))) return;
    after(async () => {
      const fresh = await getLeadRow(row.bookingReference);
      if (fresh) await refreshCalendarEvent(fresh, true).catch((err) => log.error("admin.candid", "Outlook event not updated", { reference: row.bookingReference, error: err as Error }));
    });
  });
}
