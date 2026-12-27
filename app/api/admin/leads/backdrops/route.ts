import { after } from "next/server";
import { z } from "zod";
import { leadAction } from "@/lib/admin/lead-action";
import { refreshCalendarEvent, saveOwnerBackdrops } from "@/lib/booking/backdrop-page";
import { backdropPicks } from "@/lib/booking/validation";
import { log } from "@/lib/log";

export const dynamic = "force-dynamic";

const schema = z.object({ reference: z.string().trim().min(3).max(40), picks: backdropPicks });

/** Owner area (owner, Dec 27): a family's backdrops picked in Leads, when they text them. The Outlook event is updated after. */
export function POST(req: Request) {
  return leadAction(req, schema, "admin.backdrops", async (row, input) => {
    if (!(await saveOwnerBackdrops(row, input.picks))) return;
    after(() => refreshCalendarEvent(row).catch((err) => log.error("admin.backdrops", "Outlook event not updated", { reference: row.bookingReference, error: err as Error })));
  });
}
