import { after, NextResponse } from "next/server";
import { scheduleWaiverFiles } from "@/lib/waiver/files";
import { NO_STORE, waiverError, waiverGuard } from "@/lib/waiver/route";
import { sendWaiverEmails, signWaiver, waiverContext } from "@/lib/waiver/server";
import { referenceSchema, signSchema } from "@/lib/waiver/validation";

export const dynamic = "force-dynamic";

/** Owner only: what the signing screen shows about a booking (?ref=TH-…). */
export async function GET(req: Request) {
  const blocked = await waiverGuard(req);
  if (blocked) return blocked;
  const ref = referenceSchema.safeParse(new URL(req.url).searchParams.get("ref"));
  if (!ref.success) return NextResponse.json({ error: "That booking reference isn't right." }, { status: 400, headers: NO_STORE });
  try {
    return NextResponse.json({ context: await waiverContext(ref.data) }, { headers: NO_STORE });
  } catch (err) {
    return waiverError(err, "context");
  }
}

/** Owner only (the iPad, signed in): the parent tapped Done. Saves the release and updates the lead's Photo use. */
export async function POST(req: Request) {
  const blocked = await waiverGuard(req);
  if (blocked) return blocked;
  const length = Number(req.headers.get("content-length"));
  if (Number.isFinite(length) && length > 200_000) return NextResponse.json({ error: "That signature is too large." }, { status: 413, headers: NO_STORE });
  const parsed = signSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the form." }, { status: 400, headers: NO_STORE });
  try {
    const saved = await signWaiver(parsed.data, req.headers.get("user-agent"));
    // the parent's copy by email, right after the iPad shows Done (owner, Nov 11), and a note to the owner for a yes (Dec 13)
    after(() => sendWaiverEmails(saved.id));
    // and its PDF in the owner's OneDrive (Dec 29)
    scheduleWaiverFiles();
    return NextResponse.json({ saved }, { status: 201, headers: NO_STORE });
  } catch (err) {
    return waiverError(err, "sign");
  }
}
