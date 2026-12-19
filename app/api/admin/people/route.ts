import { NextResponse } from "next/server";
import { z } from "zod";
import { ownerOnly } from "@/lib/admin/owner-only";
import { addPerson, joinUrl, listPeople, newLink, peopleReady, PeopleError, removePerson, type PersonSummary } from "@/lib/admin/people";
import { teamInviteEmail } from "@/emails/Internal";
import { emailConfig, sendEmail } from "@/lib/email/resend";
import { log } from "@/lib/log";
import { readJson, TOO_LARGE, tooLargeResponse } from "@/lib/security/body";

export const dynamic = "force-dynamic";
const NO_STORE = { "cache-control": "no-store" };

const id = z.string().uuid();
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), name: z.string().trim().min(1, "Their name, please.").max(80), email: z.string().trim().max(320).email("That email doesn't look right.") }),
  z.object({ action: z.literal("link"), id }),
  z.object({ action: z.literal("remove"), id }),
]);

/** Emails their link; false when it couldn't be sent (the owner can still copy it and text it). */
async function emailLink(person: PersonSummary, token: string): Promise<boolean> {
  try {
    const mail = await teamInviteEmail({ name: person.name, url: joinUrl(token) });
    await sendEmail({ scope: "resend.internal.team", from: emailConfig().internalFrom, to: person.email, subject: mail.subject, html: mail.html, text: mail.text });
    return true;
  } catch (err) {
    log.error("admin.people", "Invite email not sent", { error: err as Error });
    return false;
  }
}

/** Owner only: People who can sign in to /admin (owner, Dec 18). `ready` = migration 0072 applied. */
export async function GET() {
  const denied = await ownerOnly();
  if (denied) return denied;
  try {
    const ready = await peopleReady();
    return NextResponse.json({ ready, people: ready ? await listPeople() : [] }, { headers: NO_STORE });
  } catch (err) {
    log.error("admin.people", "List failed", { error: err as Error });
    return NextResponse.json({ error: "Couldn't load the people. Please try again." }, { status: 500 });
  }
}

/**
 * Owner only: add someone (they get an email with their link), send someone a new link, or remove someone. Adding and
 * new links answer with the link too, once, so the owner can copy it and text it.
 */
export async function POST(req: Request) {
  const denied = await ownerOnly();
  if (denied) return denied;
  const raw = await readJson(req, 4096);
  if (raw === TOO_LARGE) return tooLargeResponse(NO_STORE);
  const parsed = body.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Something's missing." }, { status: 400, headers: NO_STORE });
  const a = parsed.data;
  try {
    if (!(await peopleReady())) return NextResponse.json({ error: "This needs a one-time database update first (migration 0072)." }, { status: 503, headers: NO_STORE });
    if (a.action === "remove") {
      await removePerson(a.id);
      return NextResponse.json({ ready: true, people: await listPeople() }, { headers: NO_STORE });
    }
    const { person, token } = a.action === "add" ? await addPerson(a.name, a.email) : await newLink(a.id);
    const emailed = await emailLink(person, token);
    return NextResponse.json({ ready: true, people: await listPeople(), link: { id: person.id, url: joinUrl(token), emailed } }, { headers: NO_STORE });
  } catch (err) {
    if (err instanceof PeopleError) return NextResponse.json({ error: err.message }, { status: 409, headers: NO_STORE });
    log.error("admin.people", "Change failed", { error: err as Error });
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500, headers: NO_STORE });
  }
}
