import { formatMoney } from "@/lib/pricing/engine";
import { formatLongDate, formatTimeLabel } from "@/lib/booking/dates";
import { ACCESS_LABEL, consentRows, depositOwnerRows, formatAddress, pricingRows, totalDueCents, travelOwnerLine, type BookingDetails, type CancellationDetails, type RescheduleDetails } from "@/lib/booking/templates";
import { renderHtml } from "@/lib/email/render";
import { backdropNames, propNames } from "@/lib/booking/backdrop-names";
import type { Looks } from "@/lib/booking/backdrops";
import type { RenderedEmail } from "@/lib/email/types";
import { InternalLayout, INTERNAL_COLORS as C } from "./components/InternalLayout";
import { babiesLabel } from "@/lib/booking/extra-babies";
import { familyLabel } from "@/lib/booking/family";
import type { HealthReport } from "@/lib/monitoring/events";
import type { BookingRequestRow } from "@/lib/db/schema";
import { ASKED_ALSO, choiceShort, coversFamily, placeAnswerOf, type AskedAlso, type PlaceAnswer, type WaiverKind, type WaiverUses } from "@/lib/waiver/text";
import { codeInPrice, formatUsMobile } from "@/lib/requests/types";
import { requestWhen } from "./RequestReceived";

/* Emails to the studio (English only: they go to the owner, not to families). */

const eastern = (d: Date) => new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", dateStyle: "medium", timeStyle: "short" }).format(d) + " (Eastern)";
const firstName = (name: string) => name.split(" ")[0];
const text = (heading: string[], rows: [string, string][]) => [...heading, "", ...rows.map(([k, v]) => `${k}: ${v}`)].join("\n");

/** New booking / lead notification. */
export async function internalNewBookingEmail(d: BookingDetails, createdAt: Date): Promise<RenderedEmail> {
  const rows: [string, string][] = [
    ["Booking reference", d.reference],
    ["Parent / guardian", d.contact.parentName],
    ["Customer email", d.contact.email],
    ["Customer phone", d.contact.phone],
    [d.babies.length > 1 ? "Babies" : "Baby", babiesLabel(d.babies)],
    ...(d.family?.length ? [["Family in the photos", familyLabel(d.family)] as [string, string]] : []),
    ["Bundle", d.bundle.name],
    ["Pricing", d.pricing.pricingType === "offer" ? `Special offer (${d.pricing.offerLabel})` : d.pricing.pricingType === "discount" ? `Discount code ${d.pricing.discountCode}` : "Regular price"],
    ...(d.pricing.pricingType === "regular" ? [["Regular price", formatMoney(d.pricing.regularCents)] as [string, string]] : []),
    ...pricingRows(d.pricing).map(([k, v]) => [k === "Bundle total" ? "Final bundle total" : k, v] as [string, string]),
    ["Travel", travelOwnerLine(d.travel)],
    ...(d.travel?.feeCents ? [["Total due", formatMoney(totalDueCents(d.pricing, d.travel))] as [string, string]] : []),
    ...depositOwnerRows(d).filter(([k]) => k !== "Due at booking"),
    ["Session date", formatLongDate(d.date)],
    ["Session time", `${formatTimeLabel(d.start)} to ${formatTimeLabel(d.end)}`],
    ["Location type", "At the family's home (we bring the studio)"],
    ["Session address", d.location ?? formatAddress(d.address)],
    [ACCESS_LABEL, d.address.accessNotes || "None"],
    ["Backdrop", d.backdrops?.length ? backdropNames(d.backdrops) : "Not chosen yet"],
    ...(d.props?.length ? [["Props", propNames(d.props)] as [string, string]] : []),
    ["Customer notes", d.contact.notes || "None"],
    ["Inspiration photo", d.inspirationTitle || "None"],
    ...consentRows(d.consents),
    ["Booked at", eastern(createdAt)],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="NEW BOOKING"
      bannerBg={C.green}
      bannerFg={C.yellow}
      summary={
        <>
          <b>{d.contact.parentName}</b> booked <b>{d.bundle.name}</b> for <b>{formatLongDate(d.date)}</b> at <b>{formatTimeLabel(d.start)}</b>.
        </>
      }
      rows={rows}
      footer={`Reply to this email to answer ${firstName(d.contact.parentName)} directly. The session is on the Outlook calendar.`}
    />,
  );
  return { subject: `New Tiny Humans Booking — ${d.contact.parentName} — ${formatLongDate(d.date)}`, html, text: text(["NEW BOOKING"], rows), attachments: [] };
}

/**
 * The family picked or changed their backdrop on the backdrop page, or the props for their looks after Cozy Wrap
 * (owner, Dec 15: one per look; `propsAllowed` 0 = a bundle without them).
 */
export async function internalBackdropEmail(b: { reference: string; parentName: string; email: string; phone: string; bundleName: string; date: string; start: string; before: Looks; after: Looks; propsAllowed: number; extraLookCents?: number }): Promise<RenderedEmail> {
  const backdrops = (ids: string[]) => (ids.length ? backdropNames(ids) : "Not chosen yet");
  const props = (ids: string[]) => (ids.length ? propNames(ids) : "Not chosen yet");
  // props past the included ones are extra looks on their pay link (owner, Dec 15)
  const extra = (ids: string[]) => Math.max(0, ids.length - b.propsAllowed);
  const extraText = (n: number) => (n ? `${n}${b.extraLookCents ? ` (+${formatMoney(n * b.extraLookCents)} on their pay link)` : ""}` : "None");
  const rows: [string, string][] = [
    ["Booking reference", b.reference],
    ["Customer name", b.parentName],
    ["Email", b.email],
    ["Phone", b.phone],
    ["Bundle", b.bundleName],
    ["Session", `${formatLongDate(b.date)} at ${formatTimeLabel(b.start)}`],
    ...(b.propsAllowed ? ([["Props now", props(b.after.props)], ["Props before", props(b.before.props)]] as [string, string][]) : []),
    ...(b.propsAllowed && (extra(b.after.props) || extra(b.before.props)) ? ([["Extra looks now", extraText(extra(b.after.props))], ["Extra looks before", extraText(extra(b.before.props))]] as [string, string][]) : []),
    ["Backdrop now", backdrops(b.after.picks)],
    ["Before", backdrops(b.before.picks)],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="BACKDROP UPDATE"
      bannerBg={C.blue}
      bannerFg="#ffffff"
      summary={
        <>
          <b>{b.parentName}</b> chose <b>{b.after.picks.length ? backdropNames(b.after.picks) : "no backdrop yet"}</b>
          {b.after.props.length ? (
            <>
              {" "}and <b>{propNames(b.after.props)}</b>
            </>
          ) : null}{" "}
          for their session on <b>{formatLongDate(b.date)}</b>. The Outlook event has been updated.
        </>
      }
      rows={rows}
      footer={`Reply to this email to contact ${firstName(b.parentName)} directly.`}
    />,
  );
  return { subject: `Backdrop update — ${b.parentName} — ${formatLongDate(b.date)} (${b.reference})`, html, text: text(["BACKDROP UPDATE"], rows), attachments: [] };
}

/** Cancelled booking notification. */
export async function internalCancellationEmail(c: CancellationDetails): Promise<RenderedEmail> {
  const rows: [string, string][] = [
    ["Booking reference", c.reference],
    ["Customer name", c.parentName],
    ["Email", c.email],
    ["Phone", c.phone],
    ["Bundle", c.bundleName],
    ["Original date", formatLongDate(c.date)],
    ["Original time", `${formatTimeLabel(c.start)} to ${formatTimeLabel(c.end)}`],
    ["Cancellation reason", c.reason],
    ["Cancelled at", eastern(c.cancelledAt)],
    ["Cancelled by", c.cancelledBy === "admin" ? "Tiny Humans (admin)" : "The customer"],
    ...(c.deposit
      ? [
          [
            "Deposit",
            c.deposit.result === "refunded"
              ? `${formatMoney(c.deposit.amountCents)} refunded to their card`
              : c.deposit.result === "kept"
                ? `${formatMoney(c.deposit.amountCents)} kept (not refunded)`
                : `${formatMoney(c.deposit.amountCents)} refund FAILED (${c.deposit.error ?? "error"}): refund it in Stripe`,
          ] as [string, string],
        ]
      : []),
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="CANCELLED BOOKING"
      bannerBg={C.red}
      bannerFg="#ffffff"
      summary={
        <>
          <b>{c.parentName}</b>&apos;s <b>{c.bundleName}</b> session on <b>{formatLongDate(c.date)}</b> at <b>{formatTimeLabel(c.start)}</b> was cancelled. The time is free again and the Outlook event has been
          removed.
        </>
      }
      rows={rows}
      footer={`Reply to this email to contact ${firstName(c.parentName)} directly.`}
    />,
  );
  return { subject: `Cancelled: Tiny Humans Booking — ${c.parentName} — ${formatLongDate(c.date)} (${c.reference})`, html, text: text(["CANCELLED BOOKING"], rows), attachments: [] };
}

/** Lead updated: rescheduled. */
export async function internalRescheduleEmail(r: RescheduleDetails): Promise<RenderedEmail> {
  const rows: [string, string][] = [
    ["Booking reference", r.reference],
    ["Customer name", r.parentName],
    ["Customer email", r.email],
    ["Customer phone", r.phone],
    ["Bundle", r.bundleName],
    ["Previous date/time", `${formatLongDate(r.oldDate)}, ${formatTimeLabel(r.oldStart)} to ${formatTimeLabel(r.oldEnd)}`],
    ["New date/time", `${formatLongDate(r.newDate)}, ${formatTimeLabel(r.newStart)} to ${formatTimeLabel(r.newEnd)}`],
    ["Location", r.location],
    ["Rescheduled by", r.rescheduledBy === "admin" ? "Admin" : "Customer"],
    ["Rescheduled at", eastern(r.rescheduledAt)],
    ["Current status", r.status],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="LEAD UPDATED · RESCHEDULED"
      bannerBg={C.blue}
      bannerFg="#ffffff"
      summary={
        <>
          {/* One text node per run: React would add <!-- --> markers between adjacent text pieces. */}
          <b>{r.parentName}</b>&apos;s session moved from <b>{`${formatLongDate(r.oldDate)} ${formatTimeLabel(r.oldStart)}`}</b> to <b>{`${formatLongDate(r.newDate)} ${formatTimeLabel(r.newStart)}`}</b>. The
          Outlook event has been updated.
        </>
      }
      rows={rows}
      footer={`Reply to this email to contact ${firstName(r.parentName)} directly.`}
    />,
  );
  return { subject: `Tiny Humans Lead Updated — Rescheduled — ${r.parentName}`, html, text: text(["LEAD UPDATED", "RESCHEDULED"], rows), attachments: [] };
}

/** A family sent a review (from the link in the gallery email). */
export async function internalNewReviewEmail(r: { reference: string; parentName: string; email: string; rating: number; body: string; displayName: string; consentPublic: boolean; updated: boolean }): Promise<RenderedEmail> {
  const rows: [string, string][] = [
    ["Booking reference", r.reference],
    ["Customer", r.parentName],
    ["Rating", `${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)} (${r.rating}/5)`],
    ["Review", r.body],
    ["Name to show", r.displayName],
    ["OK to show on the website", r.consentPublic ? "Yes" : "No"],
  ];
  const banner = r.updated ? "REVIEW UPDATED" : "NEW REVIEW";
  const html = await renderHtml(
    <InternalLayout
      banner={banner}
      bannerBg={C.green}
      bannerFg={C.yellow}
      summary={
        <>
          <b>{r.parentName}</b> {r.updated ? "updated their review" : "left a review"}: <b>{`${r.rating} out of 5`}</b>.
        </>
      }
      rows={rows}
      footer="Reviews are saved with the lead in /admin → Leads → View details, where you can pick the ones to use on the website."
    />,
  );
  return { subject: `${r.updated ? "Review updated" : "New review"} — ${r.parentName} — ${r.rating}/5`, html, text: text([banner], rows), attachments: [] };
}

const PROBLEM_BANNER = { bounced: "EMAIL BOUNCED", complained: "MARKED AS SPAM", suppressed: "EMAIL NOT SENT", failed: "EMAIL FAILED" } as const;
const PROBLEM_SUBJECT = { bounced: "Email bounced", complained: "Marked as spam", suppressed: "Email not sent", failed: "Email failed" } as const;

/** Resend reported that a family didn't get one of our emails (sent once per address; see lib/email/delivery.ts). */
export async function internalEmailProblemEmail(p: { kind: keyof typeof PROBLEM_BANNER; emailName: string; detail: string | null; at: Date; reference: string; parentName: string; email: string; phone: string; bundleName: string; sessionStart: Date; cancelled: boolean }): Promise<RenderedEmail> {
  const first = firstName(p.parentName);
  const what = {
    bounced: `The ${p.emailName} to ${p.parentName} bounced: ${p.email} doesn't accept email. Text ${first} at ${p.phone} to check their email address.`,
    complained: `${p.parentName} marked the ${p.emailName} as spam, so Resend won't email them again. Text ${first} at ${p.phone} if you need to reach them.`,
    suppressed: `The ${p.emailName} to ${p.parentName} wasn't sent: ${p.email} bounced or marked an earlier email as spam, so Resend blocks it. Text ${first} at ${p.phone}.`,
    failed: `The ${p.emailName} to ${p.parentName} couldn't be sent. Text ${first} at ${p.phone}.`,
  }[p.kind];
  const summary = p.cancelled ? `${what} (This booking is cancelled.)` : what;
  const rows: [string, string][] = [
    ["Booking reference", p.reference],
    ["Customer name", p.parentName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Bundle", p.bundleName],
    ["Session", eastern(p.sessionStart)],
    ["Which email", p.emailName],
    ["When", eastern(p.at)],
    ...(p.detail ? ([["Reason", p.detail]] as [string, string][]) : []),
  ];
  const banner = PROBLEM_BANNER[p.kind];
  const html = await renderHtml(<InternalLayout banner={banner} bannerBg={C.red} bannerFg="#ffffff" summary={summary} rows={rows} footer="You'll also see this on the lead in /admin → Leads. We only email you about the first problem with an address." />);
  return { subject: `${PROBLEM_SUBJECT[p.kind]} — ${p.parentName} (${p.reference})`, html, text: text([banner, "", summary], rows), attachments: [] };
}

/** A family didn't pay the deposit within the hold (30 minutes): the time was released; follow up from /admin. */
export async function internalDepositUnpaidEmail(p: { reference: string; parentName: string; email: string; phone: string; bundleName: string; date: string; start: string; amountCents: number; leadsUrl: string }): Promise<RenderedEmail> {
  const first = firstName(p.parentName);
  const rows: [string, string][] = [
    ["Booking reference", p.reference],
    ["Customer name", p.parentName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Bundle", p.bundleName],
    ["Session they picked", `${formatLongDate(p.date)} at ${formatTimeLabel(p.start)}`],
    ["Deposit", `${formatMoney(p.amountCents)}, not paid`],
    ["Open the lead", p.leadsUrl],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="DEPOSIT NOT PAID"
      bannerBg={C.yellow}
      bannerFg={C.ink}
      summary={
        <>
          <b>{p.parentName}</b> started booking <b>{p.bundleName}</b> on <b>{formatLongDate(p.date)}</b> at <b>{formatTimeLabel(p.start)}</b> but didn&apos;t pay the{" "}
          <b>{formatMoney(p.amountCents)}</b> deposit within 30 minutes, so the time was released. In /admin → Leads you can hold it again and send {first} the payment link,
          or text {first} at {p.phone}.
        </>
      }
      rows={rows}
      footer={`Reply to this email to contact ${first} directly. ${first} also got a "Your date isn't confirmed yet" email.`}
    />,
  );
  return { subject: `Deposit not paid — ${p.parentName} — ${formatLongDate(p.date)} (${p.reference})`, html, text: text(["DEPOSIT NOT PAID", "", `${p.parentName} didn't pay the ${formatMoney(p.amountCents)} deposit within 30 minutes, so the time was released.`], rows), attachments: [] };
}

/** "Not born yet": a family reserved a bundle with their due date (and paid the deposit when deposits are on). */
export async function internalDueReservedEmail(p: {
  reference: string;
  parentName: string;
  email: string;
  phone: string;
  address: string;
  notes: string | null;
  bundleName: string;
  dueDate: string;
  babyCount: number;
  bundlePriceCents: number;
  regularPriceCents: number;
  offerLabel: string | null;
  depositStatus: string;
  depositCents: number;
  travelFeeCents: number | null;
  travelMiles: number | null;
  scheduleUrl: string;
  leadsUrl: string;
  /** Discount code entered while reserving (owner, Nov 11) and what it takes off. */
  code?: { code: string; offCents: number } | null;
  backdrops?: string[];
}): Promise<RenderedEmail> {
  const first = firstName(p.parentName);
  const price = p.bundlePriceCents < p.regularPriceCents ? `${formatMoney(p.bundlePriceCents)} (${p.offerLabel ?? "offer"}, regular ${formatMoney(p.regularPriceCents)}), kept for them` : `${formatMoney(p.bundlePriceCents)}, kept for them`;
  const deposit = p.depositStatus === "paid" ? `${formatMoney(p.depositCents)}, paid` : p.depositStatus === "unpaid" ? `${formatMoney(p.depositCents)}, NOT paid (Stripe was down): follow up` : "None (deposits are off)";
  const rows: [string, string][] = [
    ["Reservation", p.reference],
    ["Due date", formatLongDate(p.dueDate)],
    ["Bundle", p.bundleName],
    ["Babies expected", p.babyCount === 1 ? "1" : p.babyCount === 2 ? "Twins" : "Triplets"],
    ["Price", price],
    ["Deposit", deposit],
    ...(p.code ? [["Discount code", `${p.code.code}: ${formatMoney(p.code.offCents)} off (applied when they book their session)`] as [string, string]] : []),
    ...(p.backdrops?.length ? [["Backdrops", backdropNames(p.backdrops)] as [string, string]] : []),
    ["Customer name", p.parentName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Home", p.address],
    ["Travel (estimate)", p.travelFeeCents === null ? "Travel fees off" : p.travelFeeCents ? `${formatMoney(p.travelFeeCents)} (about ${p.travelMiles} miles)` : `No fee${p.travelMiles !== null ? ` (about ${p.travelMiles} miles)` : ""}`],
    ...(p.notes ? ([["Notes", p.notes]] as [string, string][]) : []),
    ["Their link to pick the session", p.scheduleUrl],
    ["Due dates in /admin", p.leadsUrl],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="DUE-DATE RESERVATION"
      bannerBg={C.yellow}
      bannerFg={C.ink}
      summary={
        <>
          <b>{p.parentName}</b> reserved <b>{p.bundleName}</b> with their due date, <b>{formatLongDate(p.dueDate)}</b>. When the baby arrives, {first} picks the session with the link
          in their email, or you book it in /admin → Leads → Due dates. Their due date is on your calendar; no session time is held yet.
        </>
      }
      rows={rows}
      footer={`Reply to this email to contact ${first} directly.`}
    />,
  );
  return { subject: `Due-date reservation — ${p.parentName} — due ${formatLongDate(p.dueDate)} (${p.reference})`, html, text: text(["DUE-DATE RESERVATION", "", `${p.parentName} reserved ${p.bundleName} with their due date (${formatLongDate(p.dueDate)}). Their due date is on your calendar; no session time is held yet.`], rows), attachments: [] };
}

/** Something broke (brief 01): one email per area per hour, to ALERT_EMAIL. Our own wording and codes only. */
export async function systemAlertEmail(a: { label: string; message: string; ref: string | null; at: Date; action: string }): Promise<RenderedEmail> {
  const rows: [string, string][] = [
    ["What happened", a.message],
    ["Where", a.label],
    ["Reference", a.ref ?? "–"],
    ["When", eastern(a.at)],
    ["What to check", a.action],
  ];
  const summary = `${a.label}: ${a.message}`;
  const footer = "You get at most one email an hour for each kind of problem. The daily health email lists every failure.";
  const html = await renderHtml(<InternalLayout banner="SOMETHING BROKE" bannerBg={C.red} bannerFg="#ffffff" summary={summary} rows={rows} footer={footer} />);
  return { subject: `Alert: ${a.label} problem`, html, text: text(["SOMETHING BROKE", "", summary], rows), attachments: [] };
}

/** The daily health check (brief 01): failures of the last 24 hours and warnings, or the Monday "all good". */
export async function healthReportEmail(r: HealthReport, now: Date): Promise<RenderedEmail> {
  const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
  if (r.kind === "all_good") {
    const rows: [string, string][] = [["Checked", eastern(now)]];
    const summary = "Nothing failed in the last 24 hours. You get this line every Monday, so a Monday without it means the check itself stopped.";
    const html = await renderHtml(<InternalLayout banner="ALL GOOD" bannerBg={C.green} bannerFg="#ffffff" summary={summary} rows={rows} footer="Tiny Humans daily health check." />);
    return { subject: "Health check: all good this week", html, text: text(["ALL GOOD", "", summary], rows), attachments: [] };
  }
  const failures = r.failures ? `${plural(r.failures, "failure")} in the last 24 hours${r.critical ? ` (${r.critical} critical)` : ""}.` : "Nothing failed in the last 24 hours.";
  const summary = r.warnings.length ? `${failures} ${plural(r.warnings.length, "thing")} also need${r.warnings.length === 1 ? "s" : ""} you.` : failures;
  const rows: [string, string][] = [
    ...r.warnings.map((w): [string, string] => ["Needs you", w]),
    ...r.areas.map((a): [string, string] => [
      `${a.label} (${a.count}${a.critical ? `, ${a.critical} critical` : ""})`,
      a.latest.map((e) => `${eastern(e.at)}: ${e.message}${e.ref ? ` (ref ${e.ref})` : ""}${e.times > 1 ? ` (×${e.times})` : ""}`).join(" · "),
    ]),
  ];
  const html = await renderHtml(<InternalLayout banner="DAILY HEALTH CHECK" bannerBg={C.yellow} bannerFg={C.ink} summary={summary} rows={rows} footer="Up to the 3 newest per area. Tiny Humans daily health check." />);
  const subject = r.failures ? `Health check: ${plural(r.failures, "problem")} in the last 24 hours` : "Health check: something needs you";
  return { subject, html, text: text(["DAILY HEALTH CHECK", "", summary], rows), attachments: [] };
}

/** New booking request (brief 02): the owner texts the parent to confirm, then sends the pay link from /admin. */
export async function internalNewRequestEmail(r: BookingRequestRow, adminUrl: string): Promise<RenderedEmail> {
  const when = requestWhen(r, "en");
  const mobile = formatUsMobile(r.mobile);
  const code = codeInPrice(r.pricing);
  const travel =
    r.travelStatus === "fee" ? `${formatMoney(r.travelFeeCents)} (about ${r.travelMiles} miles)` : r.travelStatus === "free" ? `Free (about ${r.travelMiles} miles)` : r.travelStatus === "unknown_zip" ? "Distance unknown: confirm it with them" : "No travel fee set";
  const rows: [string, string][] = [
    ["Name", r.firstName],
    ["Mobile", mobile],
    ["Email", r.email],
    ["When", r.type === "due_date" ? `Not born yet, ${when}` : `${when} (Miami time)`],
    ["Bundle", `${r.bundleName}${r.babyCount > 1 ? ` (${r.babyCount} babies)` : ""}: ${formatMoney(r.totalCents)}`],
    ...(code ? [["Code", `${code.code}: ${formatMoney(code.offCents)} off, already in that price`] as [string, string]] : []),
    ["ZIP code", r.zip],
    ["Travel", travel],
    ["OK to text", r.textConsent ? "Yes" : "Not ticked (call or email first)"],
    ["Language", r.locale === "es" ? "Spanish" : "English"],
    ...(r.holdUntil ? [["Time held until", eastern(r.holdUntil)] as [string, string]] : []),
    ["Reference", r.reference],
    ["Requests", adminUrl],
  ];
  const summary = `${r.firstName} sent a request for ${r.type === "due_date" ? "their due date" : when}. Text ${r.firstName} at ${mobile} to confirm, then send the pay link from /admin.`;
  const html = await renderHtml(<InternalLayout banner="NEW REQUEST: TEXT TO CONFIRM" bannerBg={C.yellow} bannerFg={C.ink} summary={summary} rows={rows} footer={`Reply to this email to write to ${r.firstName} directly.`} />);
  return { subject: `New request: ${r.firstName} · ${r.type === "due_date" ? `due ${formatLongDate(r.dueDate ?? "")}` : when} · ${r.bundleName}`, html, text: text(["NEW REQUEST: TEXT TO CONFIRM", "", summary], rows), attachments: [] };
}

/** A family paid for photo extras after their session (owner, Nov 20): what they added, the total and their note. */
export async function internalPhotoExtrasEmail(p: { reference: string; parentName: string; email: string; phone: string; bundleName: string; lines: { name: string; amountCents: number; when: string }[]; creditCents: number; totalCents: number; note: string | null; leadsUrl: string }): Promise<RenderedEmail> {
  const first = firstName(p.parentName);
  const rows: [string, string][] = [
    ["Booking reference", p.reference],
    ["Customer name", p.parentName],
    ["Email", p.email],
    ["Phone", p.phone],
    ["Bundle", p.bundleName],
    ...p.lines.map((l): [string, string] => [l.name, `${formatMoney(l.amountCents)} · deliver ${l.when}`]),
    ...(p.creditCents > 0 ? [["Credit (extras paid before)", `−${formatMoney(p.creditCents)}`] as [string, string]] : []),
    ["Total paid", formatMoney(p.totalCents)],
    ["Their note", p.note || "None"],
    ["Open the lead", p.leadsUrl],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="PHOTO EXTRAS PAID"
      bannerBg={C.yellow}
      bannerFg={C.ink}
      summary={
        <>
          <b>{p.parentName}</b> paid <b>{formatMoney(p.totalCents)}</b> for photo extras: {p.lines.map((l) => l.name).join(", ")}. Tick &ldquo;Delivered&rdquo; on their lead in /admin → Leads once you&apos;ve sent them.
        </>
      }
      rows={rows}
      footer={`Reply to this email to contact ${first} directly. ${first} got a thank-you with what they added and when it arrives.`}
    />,
  );
  return { subject: `New photo extras: ${p.reference} — ${p.parentName} (${formatMoney(p.totalCents)})`, html, text: text(["PHOTO EXTRAS PAID", "", `${p.parentName} paid ${formatMoney(p.totalCents)} for photo extras.`], rows), attachments: [] };
}

/**
 * A family sent their sneak peek picks (brief 09): how many, which ones are extra photos they bought (`bought`: file
 * names; owner, Dec 13), where they were copied, a link to their card. `chosenBy` (owner, Dec 27, two parents): who sent
 * them, and when they split the photos, the parent who hasn't sent theirs yet.
 */
export async function internalPicksInEmail(p: { reference: string; parentName: string; babyName: string | null; bundleName: string; again: boolean; sentNow: number; sentTotal: number; limit: number; bought: string[]; bw?: { names: string[]; total: number; extra: number; free: number; cents: number } | null; chosenBy?: { name: string; split: boolean; waitingFor: string | null } | null; toDeliver?: string | null; folder: string; leadUrl: string; at: Date }): Promise<RenderedEmail> {
  const by = p.chosenBy?.name ?? p.parentName;
  const first = firstName(by);
  const next = p.chosenBy?.waitingFor ? `${p.chosenBy.waitingFor} hasn't sent theirs yet.` : null;
  const baby = p.babyName?.trim() ? `Baby ${p.babyName.trim()}` : p.parentName;
  const extra = p.sentTotal > p.sentNow;
  const rows: [string, string][] = [
    ["Family", p.parentName],
    ["Baby", p.babyName?.trim() || "No name yet"],
    ["Bundle", p.bundleName],
    ...(p.chosenBy ? [["Sent by", `${by}${p.chosenBy.split ? " (they split the photos)" : " (they pick together)"}`] as [string, string]] : []),
    ...(next ? [["Still choosing", p.chosenBy!.waitingFor!] as [string, string]] : []),
    ["Picks", `${p.sentTotal} of ${p.limit}${extra ? ` (${p.sentNow} new extra ${p.sentNow === 1 ? "photo" : "photos"})` : ""}`],
    ...(p.bought.length ? [["Extra photos they bought", `${p.bought.length}: ${p.bought.join(", ")}`] as [string, string]] : []),
    // owner, Dec 20: the ones to edit in black and white, and what the ones past the free ones added to their balance
    ...(p.bw ? [["In black and white", `${p.bw.names.length}: ${p.bw.names.join(", ")}${p.bw.extra ? ` (${p.bw.total} in all, ${p.bw.extra} past the ${p.bw.free} free: ${formatMoney(p.bw.cents)} added to their balance)` : ""}`] as [string, string]] : []),
    // the number the delivery reminder on the owner's Mac reads (owner, Dec 29)
    ...(p.toDeliver ? [["Photos to deliver", p.toDeliver] as [string, string]] : []),
    ["Their picks folder", p.folder],
    ["Sent", eastern(p.at)],
    ["Booking reference", p.reference],
    ["Open their card", p.leadUrl],
  ];
  const summary = p.again ? (
    <>
      <b>{by}</b> chose again for <b>{baby}</b>: <b>{p.sentNow}</b> {p.sentNow === 1 ? "photo" : "photos"}. Use these, not the ones from before.
    </>
  ) : (
    <>
      <b>{by}</b> sent <b>{p.sentNow}</b> {extra ? "extra " : ""}
      {p.sentNow === 1 ? "pick" : "picks"} for <b>{baby}</b>. {next ?? "Time to edit!"}
    </>
  );
  const html = await renderHtml(<InternalLayout banner={p.again ? "PICKS UPDATED" : "PICKS IN"} bannerBg={C.blue} bannerFg="#ffffff" summary={summary} rows={rows} footer="Their picks are also on their card in /admin → Leads." />);
  return {
    subject: `${p.again ? "Picks updated" : "Picks in"}: ${by} chose ${p.again ? "again, " : ""}${p.sentNow} ${extra ? "extra " : ""}${p.sentNow === 1 ? "photo" : "photos"} (${baby})`,
    html,
    text: text([p.again ? "PICKS UPDATED" : "PICKS IN", "", `${by} ${p.again ? `chose again for ${baby}: ${p.sentNow} ${p.sentNow === 1 ? "photo" : "photos"}. Use these, not the ones from before.` : `sent ${p.sentNow} ${extra ? "extra " : ""}picks for ${baby}.`}${next ? ` ${next}` : ""} Their picks are also on their card in /admin → Leads.`, `Reply to reach ${first}.`], rows),
    attachments: [],
  };
}

/** The owner's words for the choices after the portfolio question, in the release's order. */
const ALSO: Record<AskedAlso, string> = { btsPhotos: "Behind-the-scenes photos", bts: "Behind-the-scenes videos", ads: "Ads" };

/**
 * A family said yes to the portfolio (owner, Dec 13: "receive the email if they said yes"), on the iPad or on their phone:
 * what they allow and what they don't, and their signed release. From v5 (Dec 16) the website and Instagram are answered apart.
 */
export async function internalPortfolioYesEmail(p: { reference: string; parentName: string; babyNames: string | null; kind: WaiverKind; uses: WaiverUses; firstNameOk: boolean; signedAt: Date; releaseUrl: string; leadUrl: string }): Promise<RenderedEmail> {
  const whose = p.babyNames ? `Baby ${p.babyNames}` : p.parentName;
  const hidden = coversFamily(p.kind) ? "only photos where no one's face can be seen" : "only photos where baby's face can't be seen";
  const website = placeAnswerOf(p.uses, "website");
  const instagram = placeAnswerOf(p.uses, "instagram");
  const faces = website !== "faceless" && instagram !== "faceless";
  const said = (a: PlaceAnswer) => (a === "yes" ? "Yes" : a === "faceless" ? `Yes, ${hidden}` : "No");
  const where = website !== "no" && instagram !== "no" ? "the website and Instagram" : website !== "no" ? "the website only" : "Instagram only";
  const rows: [string, string][] = [
    ["Family", p.parentName],
    ["Baby", p.babyNames ?? "No name yet"],
    ["Website", said(website)],
    ["Instagram and Facebook", said(instagram)],
    ...ASKED_ALSO.map((k): [string, string] => [ALSO[k], choiceShort(p.uses, k)]),
    ["First name in captions", p.firstNameOk ? "Yes" : "No"],
    ["Signed", eastern(p.signedAt)],
    ["Booking reference", p.reference],
    ["See the signed release", p.releaseUrl],
    ["Open their card", p.leadUrl],
  ];
  const summary = (
    <>
      <b>{p.parentName}</b> said <b>yes</b>: you can add <b>{whose}</b>&apos;s photos to <b>{where}</b>
      {faces ? "." : <>, in some places <b>{hidden}</b> (see below).</>}
    </>
  );
  const html = await renderHtml(<InternalLayout banner={faces ? "THEY SAID YES" : "YES, WITHOUT FACES"} bannerBg={C.green} bannerFg={C.yellow} summary={summary} rows={rows} footer="Their answers are also on their card in /admin → Leads. They can change their mind at any time." />);
  const only = where.endsWith(" only") ? ` (${where})` : "";
  return {
    subject: `They said yes to the portfolio${only}${faces ? "" : ", without faces"}: ${p.parentName}${p.babyNames ? ` (${whose})` : ""}`,
    html,
    text: text([faces ? "THEY SAID YES" : "YES, WITHOUT FACES", "", `${p.parentName} said yes: you can add ${whose}'s photos to ${where}${faces ? "" : `, in some places ${hidden} (see below)`}.`], rows),
    attachments: [],
  };
}

/**
 * Someone the owner added to /admin (owner, Dec 18): their link to choose a password. It works once, for 7 days.
 * The link is a secret: nothing else (logs, the sent-emails list) keeps it.
 */
/** To someone the owner added, when he gives them a family's photos to edit (owner, Dec 18). */
export async function editingEmail(p: { name: string; family: string; baby: string | null; session: string; picks: string; url: string }): Promise<RenderedEmail> {
  const first = firstName(p.name.trim()) || "there";
  const rows: [string, string][] = [
    ["Family", p.family],
    ...(p.baby ? ([["Baby", p.baby]] as [string, string][]) : []),
    ["Session", p.session],
    ["Their picks", p.picks],
    ["Their card", p.url],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="PHOTOS TO EDIT"
      bannerBg={C.yellow}
      bannerFg={C.ink}
      summary={
        <>
          Hi {first}! Adrian gave you <b>{p.family}</b>&apos;s photos to edit. They&apos;re on your To edit list in the owner area.
          <br />
          <br />
          <a href={p.url} style={{ display: "inline-block", padding: "12px 22px", borderRadius: 8, background: C.green, color: "#ffffff", fontWeight: "bold", textDecoration: "none" }}>
            Open their card
          </a>
        </>
      }
      rows={rows}
      footer="On their card, 2 · Their picks has Download their picks."
    />,
  );
  return {
    subject: `Photos to edit: ${p.family}`,
    html,
    text: text(["PHOTOS TO EDIT", "", `Hi ${first}! Adrian gave you ${p.family}'s photos to edit. They're on your To edit list in the owner area.`], rows),
    attachments: [],
  };
}

export async function teamInviteEmail(p: { name: string; url: string }): Promise<RenderedEmail> {
  const first = firstName(p.name.trim()) || "there";
  const rows: [string, string][] = [
    ["Choose your password", p.url],
    ["The link works", "Once, for 7 days"],
    ["Then sign in at", "www.tinyhumans.photography/admin, with this email and your password"],
  ];
  const html = await renderHtml(
    <InternalLayout
      banner="YOU'RE INVITED"
      bannerBg={C.yellow}
      bannerFg={C.ink}
      summary={
        <>
          Hi {first}! Adrian added you to the <b>Tiny Humans owner area</b>, where the families&apos; photos and picks are. Choose your password to get started.
          <br />
          <br />
          <a href={p.url} style={{ display: "inline-block", padding: "12px 22px", borderRadius: 8, background: C.green, color: "#ffffff", fontWeight: "bold", textDecoration: "none" }}>
            Choose my password
          </a>
        </>
      }
      rows={rows}
      footer="Didn't expect this? You can ignore it: without the link, nobody can sign in as you."
    />,
  );
  return {
    subject: "You're invited to the Tiny Humans owner area",
    html,
    text: text(["YOU'RE INVITED", "", `Hi ${first}! Adrian added you to the Tiny Humans owner area. Open the link to choose your password.`], rows),
    attachments: [],
  };
}
