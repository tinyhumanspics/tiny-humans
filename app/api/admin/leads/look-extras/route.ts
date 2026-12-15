import { after } from "next/server";
import { z } from "zod";
import { LOOKS } from "@/config/props";
import { leadAction } from "@/lib/admin/lead-action";
import { refreshCalendarEvent } from "@/lib/booking/backdrop-page";
import { MAX_ADDED_PHOTOS, saveOwnerExtras } from "@/lib/booking/extras";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const schema = z.object({
  reference: z.string().trim().min(3).max(40),
  props: z.array(z.enum(LOOKS)).max(LOOKS.length).optional(),
  photos: z.number().int().min(0).max(MAX_ADDED_PHOTOS).optional(),
});

/**
 * Owner only (owner, Dec 15): the family's props in Leads (past the included ones = extra looks; Cozy Wrap too on
 * Tiny Life at Home) and/or the edited
 * photos to add. Both are lines on the pay link; the Outlook event is updated after.
 */
export function POST(req: Request) {
  return leadAction(req, schema, "admin.look-extras", async (row, input) => {
    if (!(await saveOwnerExtras(row, input)) && !input.props) return;
    after(() => refreshCalendarEvent(row).catch((err) => log.error("admin.look-extras", "Outlook event not updated", { reference: row.bookingReference, error: err as Error })));
  });
}
