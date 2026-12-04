import { NextResponse } from "next/server";
import { z } from "zod";
import { isDatabaseConfigured } from "@/lib/db/client";
import { NO_STORE, invalidLink, tokenOk, tooMany } from "@/lib/booking/manage-api";
import { getReviewForm, saveReview, type ReviewKey } from "@/lib/reviews/server";
import { allow, clientIp } from "@/lib/rate-limit";
import { BODY_LIMITS, TOO_LARGE, readJson, tooLargeResponse } from "@/lib/security/body";
import { log } from "@/lib/log";
import en from "@/messages/en.json";

export const dynamic = "force-dynamic";

const e = en.review.errors;
const body = z.object({
  token: z.string().optional(),
  b: z.string().max(40).optional(),
  s: z.string().max(40).optional(),
  rating: z.number({ message: e.rating }).int(e.rating).min(1, e.rating).max(5, e.rating),
  body: z.string().trim().min(3, e.body).max(2000),
  displayName: z.string().trim().min(1, e.name).max(60),
  consentPublic: z.boolean(),
});

/** The link that opened the form: the gallery email's token, or the gallery's signed link (b + s). Null = not a link. */
function keyOf(v: { token?: string | null; b?: string | null; s?: string | null }): ReviewKey | null {
  if (v.token) return tokenOk(v.token) ? { token: v.token } : null;
  return v.b && v.s ? { reference: v.b, signature: v.s } : null;
}

/** GET /api/review?token=… (or ?b=…&s=…): the review form's data (first name, suggested display name, any earlier review). */
export async function GET(req: Request) {
  if (!(await allow("reviewGet", clientIp(req)))) return tooMany();
  const q = new URL(req.url).searchParams;
  const key = keyOf({ token: q.get("token"), b: q.get("b"), s: q.get("s") });
  if (!key || !isDatabaseConfigured()) return invalidLink();
  try {
    const form = await getReviewForm(key);
    return form ? NextResponse.json(form, { headers: NO_STORE }) : invalidLink();
  } catch (err) {
    log.error("api.review", "Could not load the review form", { error: err as Error });
    return NextResponse.json({ error: e.failed }, { status: 500, headers: NO_STORE });
  }
}

/** POST {token (or b + s), rating, body, displayName, consentPublic}: saves the family's review. */
export async function POST(req: Request) {
  if (!(await allow("reviewPost", clientIp(req)))) return tooMany();
  const raw = await readJson(req, BODY_LIMITS.review);
  if (raw === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const parsed = body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? e.failed }, { status: 400, headers: NO_STORE });
  const { token, b, s, ...input } = parsed.data;
  const key = keyOf({ token, b, s });
  if (!key || !isDatabaseConfigured()) return invalidLink();
  try {
    return (await saveReview(key, input)) ? NextResponse.json({ ok: true }, { headers: NO_STORE }) : invalidLink();
  } catch (err) {
    log.error("api.review", "Could not save the review", { error: err as Error });
    return NextResponse.json({ error: e.failed }, { status: 500, headers: NO_STORE });
  }
}
