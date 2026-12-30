import { after, NextResponse } from "next/server";
import { NO_STORE, tooMany } from "@/lib/booking/manage-api";
import { log } from "@/lib/log";
import { verifyWaiverResign } from "@/lib/payments/link";
import { allow, clientIp } from "@/lib/rate-limit";
import { BODY_LIMITS, TOO_LARGE, readJson, tooLargeResponse } from "@/lib/security/body";
import { scheduleWaiverFiles } from "@/lib/waiver/files";
import { resignView, sendWaiverEmails, signFromLink, WaiverInputError, WaiverNotReadyError } from "@/lib/waiver/server";
import { linkSignSchema } from "@/lib/waiver/validation";

export const dynamic = "force-dynamic";

/**
 * The re-sign link (owner, Nov 29): /waiver/sign?b=<booking reference>&s=<signature>. Public, so the
 * signature is checked first; nothing about the booking is shown for a bad link. Never logs the link.
 */
const invalid = () => NextResponse.json({ state: "invalid" }, { status: 404, headers: NO_STORE });

function failed(err: unknown, scope: string) {
  if (err instanceof WaiverNotReadyError) return NextResponse.json({ error: "notReady" }, { status: 503, headers: NO_STORE });
  if (err instanceof WaiverInputError) return NextResponse.json({ error: err.message }, { status: 400, headers: NO_STORE });
  log.error("api.waiver.sign", `${scope} failed`, { error: err as Error });
  return NextResponse.json({ error: "failed" }, { status: 500, headers: NO_STORE });
}

/** GET ?b=&s=: the form (the booking's release, in its language), "already signed", or not valid. */
export async function GET(req: Request) {
  if (!(await allow("waiverLink", clientIp(req)))) return tooMany();
  const q = new URL(req.url).searchParams;
  const reference = q.get("b") ?? "";
  if (!verifyWaiverResign(reference, q.get("s") ?? "")) return invalid();
  try {
    const view = await resignView(reference);
    return view.state === "invalid" ? invalid() : NextResponse.json(view, { headers: NO_STORE });
  } catch (err) {
    return failed(err, "page");
  }
}

/** POST {s, sign}: the parent tapped Done. Saved like the iPad (the old release becomes superseded), then the emails. */
export async function POST(req: Request) {
  if (!(await allow("waiverLink", clientIp(req)))) return tooMany();
  const raw = await readJson(req, BODY_LIMITS.waiver);
  if (raw === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const parsed = linkSignSchema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please check the form." }, { status: 400, headers: NO_STORE });
  const { s, sign } = parsed.data;
  if (!verifyWaiverResign(sign.reference, s)) return invalid();
  try {
    const out = await signFromLink(sign, req.headers.get("user-agent"));
    if ("state" in out) return out.state === "signed" ? NextResponse.json(out, { status: 409, headers: NO_STORE }) : invalid();
    // the parent's copy by email, as on the iPad (owner, Nov 11), and a note to the owner when they said yes (Dec 13)
    after(() => sendWaiverEmails(out.id));
    // and its PDF in the owner's OneDrive (Dec 29)
    scheduleWaiverFiles();
    return NextResponse.json({ saved: out }, { status: 201, headers: NO_STORE });
  } catch (err) {
    return failed(err, "sign");
  }
}
