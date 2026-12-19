import { NextResponse } from "next/server";
import { z } from "zod";
import { site } from "@/config/site";
import { editingEmail } from "@/emails/Internal";
import { setEditor } from "@/lib/admin/editing";
import { ownerOnly } from "@/lib/admin/owner-only";
import { PeopleError } from "@/lib/admin/people";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { getLead, getLeadRow } from "@/lib/leads/server";
import type { Lead } from "@/lib/leads/types";
import { log } from "@/lib/log";
import { readJson, TOO_LARGE, tooLargeResponse } from "@/lib/security/body";

export const dynamic = "force-dynamic";
const NO_STORE = { "cache-control": "no-store" };
const body = z.object({ reference: z.string().trim().min(1).max(40), personId: z.string().uuid().nullable() }).strict();

const longDate = (key: string) => new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${key}T12:00:00Z`));
const shortDate = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));

/** Tells them which family is theirs to edit, with a link to its card; false when it couldn't be sent. */
async function emailThem(person: { name: string; email: string }, lead: Lead): Promise<boolean> {
  try {
    const mail = await editingEmail({
      name: person.name,
      family: lead.parentName,
      baby: lead.babies?.map((b) => b.name).filter(Boolean).join(" & ") || lead.babyName,
      session: longDate(lead.sessionDate),
      picks: lead.gallery?.picksAt ? `Sent ${shortDate(lead.gallery.picksAt)}` : "Not sent yet",
      url: `${site.url}/admin/leads?lead=${encodeURIComponent(lead.reference)}&tab=editing`,
    });
    await sendEmail({ scope: "resend.internal.editing", from: emailConfig().internalFrom, to: person.email, subject: mail.subject, html: mail.html, text: mail.text });
    return true;
  } catch (err) {
    log.error("admin.editing", "Editing email not sent", { error: err as Error });
    return false;
  }
}

/** Owner only (owner, Dec 18): who edits this family's photos; personId null = back to the owner. */
export async function POST(req: Request) {
  const denied = await ownerOnly();
  if (denied) return denied;
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503, headers: NO_STORE });
  const raw = await readJson(req, 1024);
  if (raw === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const parsed = body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Choose who edits their photos." }, { status: 400, headers: NO_STORE });
  try {
    const row = await getLeadRow(parsed.data.reference);
    if (!row) return NextResponse.json({ error: "Lead not found." }, { status: 404, headers: NO_STORE });
    const { person, changed } = await setEditor(row.id, parsed.data.personId);
    const lead = await getLead(row.bookingReference);
    if (!lead) return NextResponse.json({ error: "Lead not found." }, { status: 404, headers: NO_STORE });
    const emailed = person && changed ? await emailThem(person, lead) : false;
    return NextResponse.json({ lead, emailed }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof PeopleError) return NextResponse.json({ error: err.message }, { status: 409, headers: NO_STORE });
    if (isMissingTable(err)) return NextResponse.json({ error: "This needs a one-time database update first (migration 0073). It runs with the next deploy." }, { status: 503, headers: NO_STORE });
    log.error("admin.editing", "Assign failed", { error: err as Error });
    return NextResponse.json({ error: "Couldn't save. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
