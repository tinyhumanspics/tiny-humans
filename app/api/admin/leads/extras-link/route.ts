import { z } from "zod";
import { leadAction } from "@/lib/admin/lead-action";
import { sendExtrasLinkEmail } from "@/lib/photo-extras/server";

export const dynamic = "force-dynamic";

/** Owner only (owner, Nov 28): email the family their photo extras link; the page opens again for the days in Pricing. */
export function POST(req: Request) {
  return leadAction(req, z.object({ reference: z.string().trim().min(3).max(40) }), "admin.extras-link", (row) => sendExtrasLinkEmail(row));
}
