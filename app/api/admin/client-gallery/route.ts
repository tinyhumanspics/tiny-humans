import { NextResponse } from "next/server";
import { z } from "zod";
import { isAdmin, signedIn } from "@/lib/admin/auth";
import { BookingError } from "@/lib/booking/errors";
import { isDatabaseConfigured, isMissingTable } from "@/lib/db/client";
import { driveProblem } from "@/lib/gallery/drive";
import { GalleryInputError, cleanUpFolder, clientGalleryView, copyPicksAgain, deliverGallery, emailExtrasReady, emailGallery, emailGalleryAgain, emailSecondNow, emailSneakPeek, linkClientFolder, makeClientFoldersNow, openMoreDays, removeSecondParent, reopenForMore, saveFinal, sendRawFiles, setFinalDownloads, setFinalOrder, setFinalOnly, setFinalWatermark, setPayFirst, setFullGallery, setPeekDownloads, setPickLimit, setSecondParent, setWatermark, startEditing, unlockPicks } from "@/lib/gallery/server";
import { setTestPaid } from "@/lib/gallery/test-family";
import { getLead, getLeadRow } from "@/lib/leads/server";
import { log } from "@/lib/log";
import { locales } from "@/i18n/config";
import type { ClientGalleryView } from "@/lib/gallery/types";

export const dynamic = "force-dynamic";

const reference = z.string().trim().min(3).max(40);
const share = z.number({ error: "Type how many photos each parent chooses." }).int().min(1, "Each parent needs at least 1 photo.").max(500, "500 photos at most.");
const action = z.discriminatedUnion("action", [
  z.object({ reference, action: z.literal("make") }),
  z.object({ reference, action: z.literal("link"), folderId: z.string().trim().min(1).max(200) }),
  z.object({ reference, action: z.literal("limit"), value: z.number().int().min(1, "At least 1 photo.").max(500, "500 photos at most.").nullable() }),
  z.object({ reference, action: z.literal("watermark"), on: z.boolean() }),
  z.object({ reference, action: z.literal("pay-first"), on: z.boolean() }),
  z.object({ reference, action: z.literal("final-watermark"), on: z.boolean() }),
  z.object({ reference, action: z.literal("final-only"), on: z.boolean() }),
  z.object({ reference, action: z.literal("full-gallery"), on: z.boolean() }),
  z.object({ reference, action: z.literal("peek-downloads"), on: z.boolean() }),
  z.object({ reference, action: z.literal("final-downloads"), on: z.boolean() }),
  z.object({ reference, action: z.literal("send-raw"), email: z.boolean() }),
  z.object({ reference, action: z.literal("sneak-peek") }),
  z.object({ reference, action: z.literal("unlock") }),
  z.object({ reference, action: z.literal("reopen-more"), count: z.number().int().min(1, "At least 1 photo.").max(100, "100 photos at most."), who: z.enum(["first", "second"]).optional() }),
  z.object({
    reference,
    action: z.literal("second-parent"),
    name: z.string().trim().min(1, "Type the second parent's name.").max(80, "That name is too long."),
    email: z.string().trim().max(200).pipe(z.email("Check the second parent's email address.")),
    split: z.object({ first: share, second: share }).nullable(),
  }),
  z.object({ reference, action: z.enum(["second-remove", "second-email", "start-editing"]) }),
  z.object({ reference, action: z.literal("copy") }),
  z.object({ reference, action: z.literal("deliver"), email: z.boolean(), cover: z.string().trim().max(200).nullable(), note: z.string().max(1000, "The note is too long (1,000 characters at most).") }),
  z.object({ reference, action: z.literal("save-final"), cover: z.string().trim().max(200).nullable(), note: z.string().max(1000, "The note is too long (1,000 characters at most).") }),
  z.object({ reference, action: z.literal("email-gallery") }),
  z.object({ reference, action: z.literal("email-gallery-again"), locale: z.enum(locales) }),
  z.object({ reference, action: z.literal("extras-ready"), email: z.boolean().default(true) }),
  z.object({ reference, action: z.literal("more-days") }),
  z.object({ reference, action: z.literal("clean-up") }),
  z.object({ reference, action: z.literal("final-order"), ids: z.array(z.string().trim().min(1).max(200)).max(1000) }),
  z.object({ reference, action: z.literal("test-paid"), on: z.boolean() }),
]);

async function guard() {
  if (!(await isAdmin())) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  if (!isDatabaseConfigured()) return NextResponse.json({ error: "The database isn't connected yet." }, { status: 503 });
  return null;
}

/** Someone the owner added (a helper) signed in: they never clean up a folder (owner, Dec 19). */
const helper = async () => Boolean((await signedIn())?.person);
/** The family's gallery for whoever is signed in: no "Clean up the folder" for a helper. */
async function viewFor(row: Parameters<typeof clientGalleryView>[0]): Promise<ClientGalleryView> {
  const view = await clientGalleryView(row);
  if (view.gallery && (await helper())) view.gallery.cleanup.can = false;
  return view;
}

const failed = (err: unknown) => {
  if (err instanceof GalleryInputError) return NextResponse.json({ error: err.message }, { status: 400 });
  if (err instanceof BookingError) return NextResponse.json({ error: err.message }, { status: err.status });
  if (isMissingTable(err)) return NextResponse.json({ error: "The gallery tables aren't there yet: they're added by the next deploy." }, { status: 503 });
  log.error("admin.client-gallery", "Client gallery action failed", { error: err as Error });
  return NextResponse.json({ error: driveProblem(err) }, { status: 502 });
};

/** Owner only: a family's OneDrive folder and the sneak peek photo count (their card in /admin → Leads). */
export async function GET(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const ref = reference.safeParse(new URL(req.url).searchParams.get("reference"));
  if (!ref.success) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
  try {
    const row = await getLeadRow(ref.data);
    if (!row) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    return NextResponse.json({ view: await viewFor(row) });
  } catch (err) {
    return failed(err);
  }
}

/**
 * Owner only: "Make it now" (make the folders), "Change folder" (use an existing Clients/* folder), "Photos they can
 * choose", "Full edited gallery", the download switches (sneak peek RAW files, finished photos), Send → RAW files (downloads on, the
 * email, Delivered ticked), the watermark switch, "Deliver on the new site instead" (a Pixieset family), "Email the sneak peek", "Reopen sneak peek" (after delivery: N more to choose), "Copy again" (into Their picks), and delivery:
 * "Deliver" (with or without the gallery email), "Save changes", "Email the family" again (a failed one), "Send the gallery
 * email again" (a sent one, in English or Spanish), Send → extra photos (with or without the email),
 * "Open 30 more days", "Clean up the folder" once it closed (the owner only), the finished photos' order (dragged on the card), and a test family's "Pretend they paid".
 * "Two parents" (owner, Dec 27): save or remove the second one, email them, "Start editing now" without the other's picks.
 */
export async function POST(req: Request) {
  const denied = await guard();
  if (denied) return denied;
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Please try again." }, { status: 400 });
  try {
    const row = await getLeadRow(parsed.data.reference);
    if (!row) return NextResponse.json({ error: "Lead not found." }, { status: 404 });
    const a = parsed.data;
    if (a.action === "make") await makeClientFoldersNow(row);
    else if (a.action === "link") await linkClientFolder(row, a.folderId);
    else if (a.action === "limit") await setPickLimit(row, a.value);
    else if (a.action === "watermark") await setWatermark(row, a.on);
    else if (a.action === "pay-first") await setPayFirst(row, a.on);
    else if (a.action === "final-watermark") await setFinalWatermark(row, a.on);
    else if (a.action === "final-only") await setFinalOnly(row, a.on);
    else if (a.action === "full-gallery") await setFullGallery(row, a.on);
    else if (a.action === "peek-downloads") await setPeekDownloads(row, a.on);
    else if (a.action === "final-downloads") await setFinalDownloads(row, a.on);
    else if (a.action === "send-raw") await sendRawFiles(row, a.email);
    else if (a.action === "sneak-peek") await emailSneakPeek(row);
    else if (a.action === "unlock") await unlockPicks(row);
    else if (a.action === "reopen-more") await reopenForMore(row, a.count, a.who);
    else if (a.action === "second-parent") await setSecondParent(row, a);
    else if (a.action === "second-remove") await removeSecondParent(row);
    else if (a.action === "second-email") await emailSecondNow(row);
    else if (a.action === "start-editing") await startEditing(row);
    else if (a.action === "copy") await copyPicksAgain(row);
    else if (a.action === "deliver") await deliverGallery(row, a);
    else if (a.action === "save-final") await saveFinal(row, a);
    else if (a.action === "email-gallery") await emailGallery(row);
    else if (a.action === "email-gallery-again") await emailGalleryAgain(row, a.locale);
    else if (a.action === "extras-ready") await emailExtrasReady(row, a.email);
    else if (a.action === "more-days") await openMoreDays(row);
    else if (a.action === "clean-up") {
      if (await helper()) return NextResponse.json({ error: "Only the owner can clean up a folder." }, { status: 403 });
      await cleanUpFolder(row);
    }
    else if (a.action === "final-order") await setFinalOrder(row, a.ids);
    else if (a.action === "test-paid") await setTestPaid(row, a.on);
    return NextResponse.json({ view: await viewFor(row), lead: await getLead(row.bookingReference) });
  } catch (err) {
    return failed(err);
  }
}
