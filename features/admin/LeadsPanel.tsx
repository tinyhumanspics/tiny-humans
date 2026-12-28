"use client";

import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import AdminDialog from "./AdminDialog";
import LeadBackdrops from "./LeadBackdrops";
import LookExtras, { hasLookExtras } from "./LookExtras";
import type { AdminApi } from "@/lib/admin/client";
import type { EmailStatus, Lead, LeadDeposit, LeadEmail, LeadFilter, LeadList, SentEmail } from "@/lib/leads/types";
import { formatMoney } from "@/lib/pricing/engine";
import { lineName } from "@/lib/photo-extras/format";
import { formatLongDate, formatTimeLabel } from "@/lib/booking/dates";
import { ACCESS_LABEL, travelOwnerLine } from "@/lib/booking/templates";
import { propNames } from "@/lib/booking/backdrop-names";
import { findPhoto, useSiteSettings } from "@/components/providers/SiteSettingsProvider";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import RescheduleFlow from "@/features/booking/RescheduleFlow";
import DueDatesPanel from "./DueDatesPanel";
import { GalleryLine } from "./ClientGallery";
import { useAfterSend } from "./useAfterSend";
import EditorPicker, { firstOf } from "./EditorPicker";
import { DepositReminder, NOT_PAID_INTRO } from "./NotPaid";
import { mapsHref } from "@/lib/shoots/links";
import { smsHref, telHref } from "./contact-links";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";
import en from "@/messages/en.json";
import { addPhotos, babiesLabel, babiesShort } from "@/lib/booking/extra-babies";
import { boughtFrom } from "@/lib/photo-extras/math";
import { familyLabel } from "@/lib/booking/family";
import { PUBLIC_REVIEWS_MAX } from "@/lib/reviews/public";
import { RELEASE_WORD, usesSummary } from "@/lib/waiver/text";
import { PAST_AFTER_DAYS, bookingRules } from "@/config/booking";
import { addDaysKey, todayInZone } from "@/lib/booking/timezone";

/** "All" = every non-cancelled lead; cancelled leads only appear under Cancelled. */
const FILTERS: { id: LeadFilter; label: string; alwaysShow: boolean }[] = [
  { id: "all", label: "All", alwaysShow: true },
  { id: "confirmed", label: "Confirmed", alwaysShow: true },
  // families given to someone to edit, until delivered (owner, Dec 18); shown once there's one
  { id: "editing", label: "Editing", alwaysShow: false },
  { id: "rescheduled", label: "Rescheduled", alwaysShow: true },
  // sessions PAST_AFTER_DAYS after their date leave Confirmed / Rescheduled (owner, Nov 19)
  { id: "past", label: "Past", alwaysShow: true },
  // past clients the owner marked done (owner, Nov 11: "for email marketing")
  { id: "completed", label: "Completed", alwaysShow: true },
  // families whose time is held while they pay the deposit, with a reminder button (owner, Dec 13)
  { id: "not_paid", label: "Not paid", alwaysShow: true },
  { id: "cancelled", label: "Cancelled", alwaysShow: true },
];
const STATUS_LABEL: Record<Lead["status"], string> = { confirmed: "Confirmed", cancelled: "Cancelled", rescheduled: "Rescheduled", pending: "Pending" };
const statusLabel = (lead: Lead) => (lead.status === "pending" && lead.deposit?.status === "pending" ? "Waiting for deposit" : lead.status === "cancelled" && lead.deposit?.status === "expired" ? "Cancelled · deposit not paid" : STATUS_LABEL[lead.status]);
const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "");
const emailLine = (e: EmailStatus) => (e.sent ? `Sent ${when(e.at)}` : e.error ? `Not sent (${e.error})` : "Not sent");
/** "Photo use": the signed photo release when there is one (it's the record that counts), else the booking form's box. */
function photoUseLine(lead: Lead): string {
  const c = lead.consents!;
  const w = lead.waiver;
  if (w?.status === "signed") return `Waiver signed ${when(w.signedAt)}: ${usesSummary(w.uses)}${w.firstNameOk ? " · first name OK" : ""}`;
  if (w?.status === "revoked") return `Waiver taken back ${when(w.revokedAt)}: keep private`;
  return c.photos ? `OK to feature on the website + social media${c.photosAt ? ` (since ${when(c.photosAt)})` : ""} (booking form, no waiver yet)` : c.photosAt ? `Keep private (changed ${when(c.photosAt)})` : "Keep private";
}

/** Optional permissions from the booking form (server mode only). */
const consentRows = (lead: Lead): [string, string][] => {
  const c = lead.consents;
  if (!c) return [];
  return [
    ["Texts", c.sms ? `OK to text${c.smsAt ? ` (since ${when(c.smsAt)})` : ""}` : c.smsAt ? `Don't text (changed ${when(c.smsAt)})` : "Not OK to text"],
    ["Photo use", photoUseLine(lead)],
  ];
};
const clock = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-US", { timeStyle: "short", timeZone: "America/New_York" }).format(new Date(iso)) : "");
/** The deposit, in the owner's words. */
function depositLine(d: LeadDeposit, cancelled: boolean): string {
  const amount = formatMoney(d.amountCents);
  switch (d.status) {
    case "pending":
      return `${amount}: waiting for the family to pay on Stripe (their time is held until ${clock(d.holdUntil)})`;
    case "paid":
      if (d.refundError) return `${amount} paid ${when(d.paidAt)}. The automatic refund FAILED (${d.refundError}): use “Refund the deposit” below, or refund it in Stripe`;
      return cancelled ? `${amount} kept (paid ${when(d.paidAt)}, not refunded)` : `${amount} paid ${when(d.paidAt)}`;
    case "refunded":
      return `${amount} refunded ${when(d.refundedAt)}`;
    case "expired":
      return `${amount} not paid: the payment page closed and the time was released`;
    case "unpaid":
      return `${amount} NOT PAID: Stripe was down when they booked. Send them the payment link (it takes the deposit first)`;
  }
}
const depositRows = (lead: Lead): [string, string][] => {
  const d = lead.deposit;
  // `null` is an ordinary server booking made while deposits were off. Keep
  // `undefined` visually unchanged for mock mode, which has
  // no deposit/payment system at all.
  if (d === null) {
    return lead.status === "confirmed" || lead.status === "rescheduled"
      ? [["Deposit", "Not required for this booking ($0 paid today)"]]
      : [];
  }
  if (!d) return [];
  const rows: [string, string][] = [["Deposit", depositLine(d, lead.status === "cancelled")]];
  if (d.status === "expired") rows.push(["“Not confirmed yet” email", d.abandonedEmail ? sentLine(d.abandonedEmail) : "Not sent (they booked again, or chose another time themselves)"]);
  return rows;
};
type EmailProblem = NonNullable<Lead["emailProblems"]>[number];
const PROBLEM_KIND: Record<EmailProblem["kind"], string> = { bounced: "Bounced", complained: "Marked as spam", suppressed: "Not sent (blocked address)", failed: "Couldn't be sent" };
/** What Resend reported, in the owner's words. */
function problemLine(p: EmailProblem): string {
  const why = p.detail ? ` (${p.detail})` : "";
  switch (p.kind) {
    case "bounced":
      return `The ${p.email} bounced ${when(p.at)}${why}. Text the family to check their email address.`;
    case "complained":
      return `The ${p.email} was marked as spam ${when(p.at)}. Don't email them again: text instead.`;
    case "suppressed":
      return `The ${p.email} wasn't sent ${when(p.at)}: this address bounced or marked an email as spam before. Text the family.`;
    case "failed":
      return `The ${p.email} couldn't be sent ${when(p.at)}${why}. Text the family.`;
  }
}
const duplicateLine = (lead: Lead) => {
  const duplicate = lead.duplicate;
  if (!duplicate) return null;
  const sameBoth = duplicate.emailReferences.filter((reference) => duplicate.phoneReferences.includes(reference));
  const emailOnly = duplicate.emailReferences.filter((reference) => !sameBoth.includes(reference));
  const phoneOnly = duplicate.phoneReferences.filter((reference) => !sameBoth.includes(reference));
  return [
    sameBoth.length ? `same email and phone as ${sameBoth.join(", ")}` : "",
    emailOnly.length ? `same email as ${emailOnly.join(", ")}` : "",
    phoneOnly.length ? `same phone as ${phoneOnly.join(", ")}` : "",
  ]
    .filter(Boolean)
    .join("; ");
};
/** The card's baby part, with boy or girl once the family says (owner, Nov 20): " · Baby: Mia (Girl)", " · 2 babies: Baby 1 (Boy), Baby 2 (Girl)". */
const babyCard = (lead: Lead): string => {
  const babies = lead.babies?.length ? lead.babies : [{ name: lead.babyName ?? undefined, age: lead.babyAge }];
  const said = babiesShort(babies);
  return babies.length > 1 ? ` · ${babies.length} babies${said ? `: ${said}` : ""}` : said ? ` · Baby: ${said}` : "";
};
/** "confirmation email" → "Confirmation email", "“we got your request” email" → "“We got your request” email" */
const capitalized = (name: string) => name.replace(/^([“"]?)(\p{L})/u, (_, quote: string, letter: string) => quote + letter.toUpperCase());
const EMAIL_PROBLEM: Record<NonNullable<LeadEmail["problem"]>["kind"], string> = {
  bounced: "✗ Bounced: it didn't reach them. Text the family to check their email address.",
  complained: "✗ Marked as spam. Don't email them again: text instead.",
  suppressed: "✗ Not delivered: this address bounced or marked an email as spam before. Text the family.",
  failed: "✗ Couldn't be delivered. Text the family.",
};
/** Every family's delivery problems behind a number (owner, Dec 16: off the Dashboard, on each family): emails that didn't reach them, newest first. */
function DeliveryProblems({ lead }: { lead: Lead }) {
  const [open, setOpen] = useState(false);
  const problems = lead.emailProblems ?? [];
  if (!problems.length) return <p className={cn(styles.leadMeta, "chalk-soft")}>Delivery problems: none</p>;
  const first = lead.parentName.split(" ")[0];
  const id = `delivery-${lead.reference}`;
  return (
    <div className={styles.delivery}>
      <button type="button" className={cn(styles.smallButton, styles.deliveryButton)} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Delivery problems <span className={styles.navBadge}>{problems.length}</span>
      </button>
      {open && (
        <div id={id} className={styles.deliveryList}>
          <ol className={styles.historyList} aria-label={`Delivery problems for ${lead.parentName}`}>
            {problems.map((p, i) => (
              <li key={`${p.at}-${i}`}>
                <b className="chalk-soft">
                  {PROBLEM_KIND[p.kind]} · {capitalized(p.email)}
                </b>
                <span className="chalk-soft">{problemLine(p)}</span>
              </li>
            ))}
          </ol>
          <a className={styles.smallButton} href={smsHref(lead.phone, "")}>
            Text {first}
          </a>
        </div>
      )}
    </div>
  );
}
/** What happened to one email to the family, in the owner's words (owner, Nov 20). */
function emailStatusLine(e: LeadEmail): string {
  if (e.status === "failed") return `✗ Not sent ${when(e.at)} (${e.error ?? "error"}). Text the family.`;
  const sent = `Sent ${when(e.at)}`;
  if (e.problem) return `${sent} · ${EMAIL_PROBLEM[e.problem.kind]}${e.problem.detail ? ` (${e.problem.detail})` : ""}`;
  if (e.deliveredAt) return `${sent} · ✓ Delivered`;
  return `${sent} · ${e.tracked ? "delivery not confirmed yet" : "sent before delivery tracking"}`;
}

/**
 * Owner area: every booking/lead, filterable, with details and admin cancellation. helper: someone the owner added
 * (owner, Dec 18), who opens on their own "To edit" list and can't choose who edits.
 */
export default function LeadsPanel({ api, helper = false }: { api: AdminApi; helper?: boolean }) {
  // opens on Confirmed, the sessions coming up (owner, Nov 20); a helper on what they have to edit
  const [filter, setFilter] = useState<LeadFilter>(helper ? "editing" : "confirmed");
  const filters = helper ? [{ id: "editing" as const, label: "To edit", alwaysShow: true }, ...FILTERS.filter((f) => f.id !== "editing")] : FILTERS;
  // "Due dates" ("Not born yet" reservations) shows its own list instead of the bookings (?view=due opens it)
  const [dueView, setDueView] = useState(false);
  const [dueWaiting, setDueWaiting] = useState<number | null>(null);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the address once, on arrival
    if (new URLSearchParams(window.location.search).get("view") === "due") setDueView(true);
    api.listDueDates().then((l) => setDueWaiting(l.reservations.filter((r) => r.status === "reserved" || r.status === "scheduling").length)).catch(() => undefined);
  }, [api]);
  const [data, setData] = useState<LeadList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // "View details" opens the family's folder: only their card, nothing else to scroll past (owner, Nov 29).
  // It gets its own address (?lead=…&tab=…), so the phone's Back closes it and a reload keeps it open.
  const [folder, setFolder] = useState<Lead | null>(null);
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const listScroll = useRef(0); // where the list was, to come back to the same family
  const pushedFolder = useRef(false);
  const arrivalRef = useRef<string | null>(null);
  const openFolder = (lead: Lead) => {
    listScroll.current = window.scrollY;
    window.history.pushState({ leadFolder: lead.reference }, "", `${window.location.pathname}?lead=${encodeURIComponent(lead.reference)}&tab=${filter}`);
    pushedFolder.current = true;
    setFolder(lead);
  };
  const closeFolder = () => {
    if (pushedFolder.current) return window.history.back(); // the popstate below shows the list
    window.history.replaceState(null, "", window.location.pathname);
    setFolder(null);
  };
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    arrivalRef.current = q.get("lead");
    const tab = FILTERS.find((f) => f.id === q.get("tab"));
    if (arrivalRef.current && tab) setFilter(tab.id);
    const onPop = () => {
      pushedFolder.current = false;
      setFolder(null);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // a folder opens at its top; the list comes back where it was
  const folderRef = folder?.reference ?? null;
  const shownRef = useRef<string | null>(null);
  useLayoutEffect(() => {
    if (shownRef.current === folderRef) return;
    shownRef.current = folderRef;
    window.scrollTo(0, folderRef ? 0 : listScroll.current);
  }, [folderRef]);

  // back from the iPad ("Next →" on the thank-you screen): say it's saved, then tidy the address bar
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("waiver") !== "saved") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the address once, on arrival
    setSavedNote(`Waiver saved${q.get("ref") ? ` for ${q.get("ref")}` : ""}. It's on the lead under Photo use.`);
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // only the newest list request may show its result (a quick filter change could otherwise show the old list)
  const latestRequest = useRef(0);
  const load = useCallback(
    async (f: LeadFilter, offset = 0) => {
      const request = ++latestRequest.current;
      setLoading(true);
      setError(null);
      try {
        const res = await api.listLeads(f, offset);
        if (request !== latestRequest.current) return;
        setData((prev) => (offset && prev ? { ...res, leads: [...prev.leads, ...res.leads] } : res));
        // the open folder shows the newest copy; a lead that left this list (now Completed, say) stays as it was saved
        setFolder((f) => (f && res.leads.find((l) => l.reference === f.reference)) || f);
        // arriving on ?lead=… (a reload, or Back from the shoot folder): open it when it is in its tab's list
        const arrival = arrivalRef.current;
        arrivalRef.current = null;
        if (arrival) {
          const found = res.leads.find((l) => l.reference === arrival);
          if (found) setFolder(found);
          else {
            // not on this page of the list (a link from To do): fetch the family on its own
            const lead = await api.getLead(arrival).catch(() => null);
            if (request !== latestRequest.current) return;
            if (lead) setFolder(lead);
            else window.history.replaceState(null, "", window.location.pathname);
          }
        }
      } catch (e) {
        if (request !== latestRequest.current) return;
        setError(e instanceof Error ? e.message : "Couldn't load leads.");
      } finally {
        if (request === latestRequest.current) setLoading(false);
      }
    },
    [api],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads what is on screen (fine per react.dev)
    void load(filter);
  }, [filter, load]);

  const onDeleted = () => {
    closeFolder();
    void load(filter);
  };

  const today = todayInZone(bookingRules.timeZone);
  // a lead marked "Completed" (or taken back) moves section: reload the list and counts
  const onCompleted = (lead: Lead) => {
    setFolder((f) => (f?.reference === lead.reference ? lead : f));
    void load(filter);
    const back = (lead.status === "confirmed" || lead.status === "rescheduled") && lead.sessionDate < addDaysKey(today, -PAST_AFTER_DAYS) ? "Past" : STATUS_LABEL[lead.status];
    setSavedNote(lead.completedAt ? `${lead.parentName} moved to Completed.` : `${lead.parentName} moved back to ${back}.`);
  };

  // a deposit reminder went out: the card's button turns into "✓ Deposit reminder sent"; reload so the count and
  // anyone who paid meanwhile are up to date (no note at the top: owner, Nov 11)
  const onReminded = () => {
    void load(filter);
  };

  const onCancelled = (lead: Lead) => {
    // refresh counts + list so the cancellation shows immediately; the folder shows the saved lead meanwhile
    setFolder(lead);
    void load(filter);
  };

  // a time held again moves from Cancelled back to Not paid: its folder opens, with the link to text or copy
  const onHeldAgain = (lead: Lead) => {
    onCancelled(lead);
    setSavedNote(`${lead.parentName}'s time is held again. They're back in Not paid.`);
  };

  // Confirmed / Rescheduled: the coming sessions on top, the ones whose date passed under "Date passed" (owner, Nov 19)
  const leads = data?.leads ?? [];
  const split = filter === "confirmed" || filter === "rescheduled";
  const upcoming = split ? leads.filter((l) => l.sessionDate >= today) : leads;
  const passed = split ? leads.filter((l) => l.sessionDate < today) : [];
  const card = (lead: Lead) => (
    <LeadCard key={lead.reference} lead={lead} api={api} onOpen={() => openFolder(lead)} onCancelled={onCancelled} onCompleted={onCompleted} onDeleted={onDeleted}
      onHeldAgain={onHeldAgain} onReminded={filter === "not_paid" ? onReminded : undefined} />
  );

  if (folder) {
    const back = (
      <button type="button" className={cn(styles.linkButton, styles.folderBack, "chalk-soft")} onClick={closeFolder}>
        ← All leads
      </button>
    );
    return (
      <section className={styles.section} aria-label={`${folder.parentName}: lead folder`}>
        {back}
        {savedNote && <p className={cn(styles.ok, "chalk-soft")} role="status">{savedNote}</p>}
        {error && <p className={cn(styles.bannerError, "chalk-soft")} role="alert">{error}</p>}
        <ul className={styles.leadList}>
          <LeadCard key={folder.reference} lead={folder} api={api} helper={helper} onCancelled={onCancelled} onCompleted={onCompleted} onDeleted={onDeleted}
            onHeldAgain={onHeldAgain} onReminded={filter === "not_paid" ? onReminded : undefined} />
        </ul>
        {back}
      </section>
    );
  }

  return (
    <section className={styles.section} aria-label="Leads">
      <div className={styles.leadsTop}>
        {/* a helper's list comes first: the To edit chip says what it is (owner, Dec 18) */}
        <p className={cn(styles.muted, "chalk-soft")}>
          {helper ? "" : `Every booking. Confirmed shows every coming session, the rescheduled ones too (with a Rescheduled tag), the next one first; ${PAST_AFTER_DAYS} days after its date a session moves to Past. All shows active leads, newest first; cancelled ones stay under Cancelled as history.`}
        </p>
        <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={() => load(filter)} disabled={loading}>
          {loading ? "Loading…" : "Refresh"}
        </button>
      </div>

      <div className={styles.editTabs} role="group" aria-label="Filter leads">
        {filters.filter((f) => f.alwaysShow || (data?.counts[f.id] ?? 0) > 0).map((f) => (
          <button key={f.id} type="button" className={cn(styles.tab, !dueView && filter === f.id ? styles.tabActive : "")} aria-pressed={!dueView && filter === f.id} onClick={() => (setDueView(false), setFilter(f.id))}>
            {f.label} ({data?.counts[f.id] ?? 0})
          </button>
        ))}
        <button type="button" className={cn(styles.tab, dueView ? styles.tabActive : "")} aria-pressed={dueView} onClick={() => setDueView(true)}>
          Due dates ({dueWaiting ?? 0})
        </button>
      </div>

      {dueView ? (
        <DueDatesPanel api={api} onCount={setDueWaiting} />
      ) : (
        <>

      {savedNote && <p className={cn(styles.ok, "chalk-soft")} role="status">{savedNote}</p>}
      {error && <p className={cn(styles.bannerError, "chalk-soft")} role="alert">{error}</p>}
      {filter === "not_paid" && <p className={cn(styles.hintSmall, "chalk-soft")}>{NOT_PAID_INTRO}</p>}
      {filter === "cancelled" && <p className={cn(styles.hintSmall, "chalk-soft")}>Families who ran out of time to pay their deposit land here too. If their time is still free, you can hold it again and send them the link.</p>}
      {filter === "editing" && (
        <p className={cn(styles.hintSmall, "chalk-soft")}>
          {helper ? "Families Adrian gave you to edit, the oldest session first. Open one for their picks." : "Families you gave someone to edit, until their photos are delivered."}
        </p>
      )}
      {filter === "past" && <p className={cn(styles.hintSmall, "chalk-soft")}>{`Sessions whose date was more than ${PAST_AFTER_DAYS} days ago, latest first. Mark one Completed to keep it with your past clients.`}</p>}
      {data && data.leads.length === 0 && !loading && (filter === "not_paid" ? (
        <p className={cn(styles.hintSmall, "chalk-soft")}>Nobody&apos;s time is on hold right now.</p>
      ) : filter === "editing" ? (
        <p className={cn(styles.hintSmall, "chalk-soft")}>{helper ? "Nothing to edit right now. When Adrian gives you a family, it shows up here and you get an email." : "Nobody is editing a family right now."}</p>
      ) : (
        <p className={cn(styles.hintSmall, "chalk-soft")}>No {filter === "all" ? "" : `${filter} `}leads yet.</p>
      ))}

      <ul className={styles.leadList}>{upcoming.map(card)}</ul>
      {passed.length > 0 && (
        <>
          <h2 className={cn(styles.h3, "chalk")}>Date passed</h2>
          <p className={cn(styles.hintSmall, "chalk-soft")}>{`Each one moves to Past ${PAST_AFTER_DAYS} days after its date, or now if you mark it Completed.`}</p>
          <ul className={styles.leadList}>{passed.map(card)}</ul>
        </>
      )}
      {data && data.leads.length < data.total && (
        <button type="button" className={styles.smallButton} onClick={() => load(filter, data.leads.length)} disabled={loading}>
          Show more
        </button>
      )}
        </>
      )}
    </section>
  );
}

/** A lead in the list (with "View details"), or opened as its folder (no onOpen: everything shown). */
function LeadCard({ lead, api, helper = false, onOpen, onCancelled, onCompleted, onDeleted, onHeldAgain, onReminded }: { lead: Lead; api: AdminApi; helper?: boolean; onOpen?: () => void; onCancelled: (l: Lead) => void; onCompleted: (l: Lead) => void; onDeleted: () => void; onHeldAgain: (l: Lead) => void; onReminded?: () => void }) {
  const open = !onOpen;
  const { photos } = useSiteSettings();
  const [completing, setCompleting] = useState(false);
  const [completeErr, setCompleteErr] = useState<string | null>(null);
  const canComplete = lead.status === "confirmed" || lead.status === "rescheduled";
  const toggleCompleted = async () => {
    setCompleting(true);
    setCompleteErr(null);
    try {
      onCompleted(await api.setCompleted(lead.reference, !lead.completedAt));
    } catch (e) {
      setCompleteErr(e instanceof Error ? e.message : "Couldn't save. Please try again.");
    } finally {
      setCompleting(false);
    }
  };
  const [cancelling, setCancelling] = useState(false);
  const [moving, setMoving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const doDelete = async () => {
    setDeleting(true);
    setDeleteErr(null);
    try {
      await api.deleteLead(lead.reference);
      setConfirmDelete(false);
      onDeleted();
    } catch (e) {
      setDeleteErr(e instanceof Error ? e.message : "Couldn't delete. Please try again.");
    } finally {
      setDeleting(false);
    }
  };
  const [reason, setReason] = useState("");
  const depositPaid = lead.deposit?.status === "paid";
  // inside the notice window a deposit is normally kept (owner's terms); the owner can still tick it
  const [refund, setRefund] = useState(!lead.deposit?.late);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inspiration = findPhoto(photos, lead.inspirationPhotoId)?.title ?? (lead.inspirationPhotoId ? "Photo no longer in the portfolio" : null);
  const city = lead.address.split(",").slice(-2, -1)[0]?.trim() ?? lead.address;
  const duplicate = duplicateLine(lead);

  const cancel = async (e: FormEvent) => {
    e.preventDefault();
    if (reason.trim().length < 3) return setErr("Add a cancellation reason.");
    setBusy(true);
    setErr(null);
    try {
      const updated = await api.cancelLead(lead.reference, reason.trim(), depositPaid ? refund : undefined);
      setCancelling(false);
      setReason("");
      onCancelled(updated);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : "Couldn't cancel. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const pr = lead.pricing;
  const payRows: [string, string][] = [
    ["Pricing type", pr.pricingType === "offer" ? "Special Offer" : pr.pricingType === "discount" ? "Discount Code" : "Regular"],
    ["Regular price", formatMoney(pr.regularCents)],
    ...(pr.pricingType === "offer" ? [["Offer", `${pr.offerLabel ?? "Special offer"}: ${formatMoney(pr.offerCents ?? pr.finalCents)}`] as [string, string]] : []),
    ...(pr.pricingType === "discount" ? [["Discount code", pr.discountCode ?? ""] as [string, string], ...(lead.codeCategory ? [["Code category", lead.codeCategory] as [string, string]] : []), ["Discount amount", formatMoney(pr.discountCents)] as [string, string]] : []),
    ["Final bundle price", formatMoney(pr.finalCents)],
    ...pr.addons.map((a) => [a.name, `${a.quantity} × ${formatMoney(a.unitPriceCents)} = ${formatMoney(a.totalCents)}`] as [string, string]),
    ...(lead.travel ? [["Travel", travelOwnerLine(lead.travel)] as [string, string]] : []),
    ...((pr.addonsCents > 0 || lead.travel?.feeCents) ? [["Total due", formatMoney(pr.totalCents + (lead.travel?.feeCents ?? 0))] as [string, string]] : []),
    ...depositRows(lead),
  ];
  const count = photosOf(lead);
  const rows: [string, string][] = [
    ...(count ? [["Photos", count.detail] as [string, string]] : []),
    [lead.babies && lead.babies.length > 1 ? "Babies" : "Baby", babiesLabel(lead.babies ?? [{ name: lead.babyName ?? undefined, age: lead.babyAge }])],
    ...(lead.family?.length ? [["Family in the photos", familyLabel(lead.family)] as [string, string]] : []),
    ...(lead.party ? [["Who's joining", lead.party] as [string, string]] : []),
    ["Full address", lead.address],
    [ACCESS_LABEL, lead.access || "None"],
    // the props for the looks after Cozy Wrap (owner, Dec 15): bundles with 2+ looks
    ...(lead.backdrops?.props.length ? [["Props", propNames(lead.backdrops.props)] as [string, string]] : lead.propsAllowed ? [["Props", "Not chosen yet"] as [string, string]] : []),
    ["Notes", lead.notes || "None"],
    ["Inspiration", inspiration || "None"],
    ["Outlook calendar", lead.calendarLinked ? "On the calendar" : lead.status === "cancelled" ? "Removed (cancelled)" : lead.deposit?.status === "pending" ? "Not yet (added once the deposit is paid)" : "Not on the calendar"],
    ["Internal notification", emailLine(lead.internalNotification)],
    ...(duplicate ? [["Possible duplicate", duplicate] as [string, string]] : []),
    ...(lead.bookedByOwner ? [["Booked by", "You (they got the pay link: the deposit, then their home, ages and backdrops)"] as [string, string]] : []),
    ...(lead.source
      ? ([
          ["Source", lead.source.label + (lead.source.metaClick ? " (Meta click id)" : "")],
          ["Campaign / ad set / ad", [lead.source.campaign, lead.source.term, lead.source.content].map((v) => v || "–").join(" / ")],
          ["Medium", lead.source.medium || "–"],
          ["First page visited", lead.source.landingPath || "–"],
          ["Came from site", lead.source.referrer || "–"],
          ["First visit", lead.source.at ? when(lead.source.at) : "–"],
        ] as [string, string][])
      : lead.bookedByOwner
        ? []
        : ([["Source", "Not tracked (booked before source tracking)"]] as [string, string][])),
  ];
  if (lead.cancellation) {
    rows.push(
      ["Cancellation reason", lead.cancellation.reason || ""],
      ["Cancelled on", `${when(lead.cancellation.at)}${lead.cancellation.by ? ` (by ${lead.cancellation.by === "admin" ? "Tiny Humans" : "the customer"})` : ""}`],
    );
  }

  return (
    <li className={cn(styles.leadCard, lead.status === "cancelled" ? styles.leadCancelled : "")}>
      <div className={styles.leadHead}>
        <span className={cn(styles.leadName, "chalk-soft")}>{lead.parentName}</span>
        <span className={styles.leadPills}>
          {canComplete && (
            <button type="button" className={cn(styles.statusPill, styles.completePill, lead.completedAt ? styles.completePillOn : "")} aria-pressed={Boolean(lead.completedAt)} disabled={completing}
              aria-label={`Completed: ${lead.parentName}`} title={lead.completedAt ? "Completed. Tap to move it back." : "Tap when the session is done: it moves to Completed."} onClick={toggleCompleted}>
              {completing ? "Saving…" : lead.completedAt ? "✓ Completed" : "Completed"}
            </button>
          )}
          <span className={cn(styles.statusPill, styles[`status_${lead.status}`])}>{statusLabel(lead)}</span>
          {lead.test && <span className={cn(styles.statusPill, styles.duplicatePill)}>Test family</span>}
          <PaidTag lead={lead} />
          <ExtrasTag lead={lead} />
          <GalleryTag lead={lead} />
          <EditorTag lead={lead} />
          {duplicate && <span className={cn(styles.statusPill, styles.duplicatePill)}>Possible duplicate</span>}
        </span>
      </div>
      {completeErr && <p className={cn(styles.error, "chalk-soft")} role="alert">{completeErr}</p>}
      <p className={cn(styles.leadLine, "chalk-soft")}>
        <b>{lead.bundleName}</b>
        {count ? ` · ${count.short}` : ""} · {formatMoney(lead.pricing.totalCents + (lead.travel?.feeCents ?? 0))}
        {lead.travel?.feeCents ? ` (incl. ${formatMoney(lead.travel.feeCents)} travel)` : ""} · {formatLongDate(lead.sessionDate)}, {formatTimeLabel(lead.start)}–{formatTimeLabel(lead.end)}
      </p>
      <p className={cn(styles.leadMeta, "chalk-soft")}>
        {lead.email} · {lead.phone}
        {babyCard(lead)}
        {lead.family?.length ? ` · +${lead.family.length} family` : ""} · At home in {city}
      </p>
      {onReminded && <DepositReminder lead={lead} api={api} onSent={onReminded} onDelete={() => setConfirmDelete(true)} />}
      {/* on the card under Cancelled, and first in the folder: the link is what gets sent next (owner, Dec 13) */}
      {(open || lead.status === "cancelled") && <DepositLinkPanel lead={lead} api={api} onUpdated={lead.status === "cancelled" ? onHeldAgain : onCancelled} />}
      <p className={styles.contactActions}>
        <a className={styles.smallButton} href={telHref(lead.phone)} aria-label={`Call ${lead.parentName}`}>Call</a>
        <a className={styles.smallButton} href={smsHref(lead.phone, "")} aria-label={`Text ${lead.parentName}`}>Text</a>
        <a className={styles.smallButton} href={`mailto:${lead.email}`} aria-label={`Email ${lead.parentName}`}>Email</a>
        <a className={styles.smallButton} href={mapsHref(lead.address)} target="_blank" rel="noopener noreferrer" aria-label={`Directions to ${lead.parentName}'s home (opens Maps)`}>Directions</a>
        {lead.status !== "cancelled" && (
          <Link className={styles.smallButton} href={`/admin/shoots/folder/b-${lead.reference}`}>Open shoot folder</Link>
        )}
        {/* owner, Nov 11: once signed, "Waiver signature" becomes "✓ Signed waiver" (the signed copy, print or PDF) + "Sign a new waiver" */}
        {lead.waiver?.status === "signed" ? (
          <>
            <Link className={cn(styles.smallButton, styles.signedWaiver)} href={`/admin/waiver/signed/${lead.waiver.id}`}>
              ✓ Signed {RELEASE_WORD[lead.waiver.kind]}waiver
            </Link>
            {lead.status !== "cancelled" && <Link className={styles.smallButton} href={`/admin/waiver/${encodeURIComponent(lead.reference)}`}>Sign a new waiver</Link>}
          </>
        ) : (
          lead.status !== "cancelled" && (
            <Link className={styles.smallButton} href={`/admin/waiver/${encodeURIComponent(lead.reference)}`}>
              {lead.waiverKind && lead.waiverKind !== "baby" ? `${RELEASE_WORD[lead.waiverKind].replace(/^./, (c) => c.toUpperCase())}waiver signature` : "Waiver signature"}
            </Link>
          )
        )}
      </p>
      <WaiverLine lead={lead} />
      {lead.waiverResignUrl && <ResignLine url={lead.waiverResignUrl} />}
      {duplicate && <p className={cn(styles.duplicateNote, "chalk-soft")}>Possible duplicate: {duplicate}.</p>}
      <DeliveryProblems lead={lead} />
      <p className={cn(styles.leadMeta, "chalk-soft")}>
        {lead.reference} · Booked {when(lead.createdAt)} · Source: <b>{lead.source?.label ?? (lead.bookedByOwner ? "Booked by you" : "Not tracked")}</b>
        {lead.source?.campaign ? ` · ${lead.source.campaign}` : ""}
      </p>
      {lead.cancellation && (
        <p className={cn(styles.leadCancelNote, "chalk-soft")}>
          Cancelled on {when(lead.cancellation.at)}: “{lead.cancellation.reason}”
        </p>
      )}
      {onOpen && (
        <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={onOpen}>
          View details
        </button>
      )}
      {open && (
        <LeadTabs lead={lead} label={`${lead.parentName}'s booking`}
          panels={{
            info: (
              <>
                <LeadBackdrops lead={lead} api={api} onUpdated={onCancelled} />
                <dl>
                  {rows.map(([k, v]) => (
                    <div key={k}>
                      <dt className="chalk-soft">{k}</dt>
                      <dd className="chalk-soft">{v}</dd>
                    </div>
                  ))}
                </dl>
              </>
            ),
            pay: (
              <>
                <dl>
                  {payRows.map(([k, v]) => (
                    <div key={k}>
                      <dt className="chalk-soft">{k}</dt>
                      <dd className="chalk-soft">{v}</dd>
                    </div>
                  ))}
                </dl>
                {lead.after && <PaymentPanel lead={lead} api={api} onUpdated={onCancelled} />}
              </>
            ),
            extras: (
              <>
                {paymentOpen(lead) && <LookExtras lead={lead} api={api} onUpdated={onCancelled} />}
                {extrasLink(lead) && <ExtrasPanel lead={lead} api={api} onUpdated={onCancelled} />}
              </>
            ),
            gallery: lead.after && <AfterSessionPanel lead={lead} api={api} onUpdated={onCancelled} />,
            emails: (
              <>
                <div className={styles.history}>
                  <p className={cn(styles.h3, "chalk-soft")}>Emails sent to {lead.parentName.split(" ")[0]} ({lead.sentEmails.length})</p>
                  {lead.sentEmails.length ? (
                    <ol className={styles.historyList} aria-label="Emails sent to the family">
                      {lead.sentEmails.map((e, i) => (
                        <li key={`${e.at}-${i}`}>
                          <b className="chalk-soft">{capitalized(e.name)}</b>
                          <span className="chalk-soft">{emailStatusLine(e)}</span>
                          {(e.subject || e.to !== lead.email.trim().toLowerCase()) && (
                            <span className={cn(styles.historyMeta, "chalk-soft")}>{[e.subject && `“${e.subject}”`, e.to !== lead.email.trim().toLowerCase() && `to ${e.to}`].filter(Boolean).join(" · ")}</span>
                          )}
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className={cn(styles.hintSmall, "chalk-soft")}>None yet.</p>
                  )}
                </div>
              </>
            ),
            waiver: (
              <>
                {consentRows(lead).length > 0 && (
                  <dl>
                    {consentRows(lead).map(([k, v]) => (
                      <div key={k}>
                        <dt className="chalk-soft">{k}</dt>
                        <dd className="chalk-soft">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {lead.consents && lead.status !== "cancelled" && <ConsentButtons lead={lead} api={api} onUpdated={onCancelled} />}
                {/* signing again is the "Sign a new waiver" button up top; a release they took back stays readable here */}
                {lead.waiver && lead.waiver.status !== "signed" && (
                  <p className={styles.contactActions}>
                    <Link className={cn(styles.linkButton, "chalk-soft")} href={`/admin/waiver/signed/${lead.waiver.id}`}>See the old waiver</Link>
                  </p>
                )}
              </>
            ),
            booking: (
              <>
                {/* the owner gives the editing to someone he added (owner, Dec 18); onCancelled shows the saved lead and refreshes */}
                {!helper && lead.status !== "cancelled" && <EditorPicker lead={lead} api={api} onSaved={onCancelled} />}
                {lead.history.length > 0 && (
                  <div className={styles.history}>
                    <p className={cn(styles.h3, "chalk-soft")}>Reschedule History</p>
                    <ol className={styles.historyList}>
                      <li>
                        <b className="chalk-soft">Original Appointment</b>
                        <span className="chalk-soft">{formatLongDate(lead.history[0].oldDate)}, {formatTimeLabel(lead.history[0].oldStart)}</span>
                      </li>
                      {lead.history.map((h, i) => (
                        <li key={h.at}>
                          <b className="chalk-soft">{i === 0 ? "Rescheduled" : "Rescheduled Again"}</b>
                          <span className="chalk-soft">{formatLongDate(h.newDate)}, {formatTimeLabel(h.newStart)}</span>
                          <span className={cn(styles.historyMeta, "chalk-soft")}>By {h.by === "admin" ? "Admin" : "Customer"} · {when(h.at)}</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
                {lead.status !== "cancelled" && moving && (
                  <div className={styles.adminReschedule}>
                    <p className={cn(styles.h3, "chalk-soft")}>Reschedule Booking</p>
                    <RescheduleFlow
                      idPrefix={`adm-${lead.reference}`}
                      current={{ date: lead.sessionDate, start: lead.start, end: lead.end }}
                      loadDays={(from, to) => api.leadAvailability(lead.reference, from, to)}
                      submit={async (slot) => {
                        try {
                          const updated = await api.rescheduleLead(lead.reference, slot);
                          setMoving(false);
                          onCancelled(updated);
                        } catch (e) {
                          const msg = e instanceof Error ? e.message : "Couldn't reschedule.";
                          throw Object.assign(new Error(msg), { code: /just booked/i.test(msg) ? "slot_unavailable" : undefined });
                        }
                      }}
                      onKeep={() => setMoving(false)}
                      keepLabel="Keep current time"
                    />
                  </div>
                )}
                {lead.status !== "cancelled" && lead.status !== "pending" && !moving && !cancelling && (
                  <button type="button" className={styles.smallButton} onClick={() => setMoving(true)}>
                    Reschedule Booking
                  </button>
                )}
                {lead.status !== "cancelled" && lead.status !== "pending" && !moving &&
                  (cancelling ? (
                    <form onSubmit={cancel} className={styles.leadCancelForm} noValidate>
                      <label htmlFor={`reason-${lead.reference}`} className={cn(styles.label, "chalk-soft")}>Reason for cancellation (sent to the customer)</label>
                      <textarea id={`reason-${lead.reference}`} className={cn(styles.input, styles.reasonInput)} rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} aria-invalid={Boolean(err)} />
                      {depositPaid && (
                        <>
                          <label className={styles.toggle}>
                            <input type="checkbox" checked={refund} onChange={(e) => setRefund(e.target.checked)} />
                            <span className="chalk-soft">Refund the {formatMoney(lead.deposit!.amountCents)} deposit to their card</span>
                          </label>
                          <p className={cn(styles.hintSmall, "chalk-soft")}>
                            {lead.deposit!.late ? "The session is inside the cancel notice, so the deposit is normally kept (your Terms). Tick it to refund anyway." : "Outside the cancel notice the deposit is refunded (your Terms)."}
                          </p>
                        </>
                      )}
                      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
                      <div className={styles.photoBar}>
                        <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={() => { setCancelling(false); setErr(null); }}>Keep booking</button>
                        <ChalkButton type="submit" variant="solid" disabled={busy} seed={890}>{busy ? "Cancelling…" : "Confirm cancellation"}</ChalkButton>
                      </div>
                      <p className={cn(styles.hintSmall, "chalk-soft")}>This removes the Outlook event, frees the time and emails the customer.</p>
                    </form>
                  ) : (
                    <button type="button" className={cn(styles.smallButton, styles.danger)} onClick={() => setCancelling(true)}>
                      Cancel Booking
                    </button>
                  ))}
                <div className={styles.dangerZone}>
                  <p className={cn(styles.hintSmall, "chalk-soft")}>Delete is permanent and meant for test bookings. To keep the history, use Cancel instead.</p>
                  <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={() => setConfirmDelete(true)}>Delete Lead</button>
                </div>
              </>
            ),
          }}
        />
      )}
      {confirmDelete && (
          <AdminDialog labelledBy={`del-t-${lead.reference}`} describedBy={`del-d-${lead.reference}`} onClose={() => setConfirmDelete(false)} busy={deleting}>
            <h3 id={`del-t-${lead.reference}`} className={cn(styles.h3, "chalk")}>Delete this lead permanently?</h3>
            <p id={`del-d-${lead.reference}`} className={cn(styles.muted, "chalk-soft")}>
              This will permanently remove the booking record and cannot be undone. ({lead.parentName}, {lead.reference})
              {lead.status !== "cancelled" ? (lead.test ? " No emails are sent." : " Its Outlook event is removed first; no emails are sent.") : ""}
              {lead.gallery ? " Its gallery goes too; its OneDrive folder stays in Tiny Humans/Clients (delete it there if you like)." : ""}
              {lead.deposit?.status === "paid" ? ` Its ${formatMoney(lead.deposit.amountCents)} deposit is refunded to their card.` : ""}
              {lead.deposit?.status === "pending" ? " Its Stripe deposit page is closed first, so it can't be paid anymore." : ""}
            </p>
            {deleteErr && <p className={cn(styles.error, "chalk-soft")} role="alert">{deleteErr}</p>}
            <div className={styles.photoBar}>
              <button type="button" className={styles.smallButton} onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</button>
              <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={doDelete} disabled={deleting}>{deleting ? "Deleting…" : "Delete Permanently"}</button>
            </div>
          </AdminDialog>
      )}
    </li>
  );
}

/**
 * How many photos they get (owner, Dec 20), as their emails say it: the bundle's count when they booked, with twins,
 * candid photos and what you added in Extras; then extra photos bought on their extras page, or the full gallery.
 */
function photosOf(lead: Lead): { short: string; detail: string } | null {
  const label = lead.after?.favorites?.trim() || null;
  const bought = boughtFrom((lead.extras?.orders ?? []).filter((o) => o.status === "paid"));
  if (bought.full) return { short: "Full gallery", detail: `Full gallery: every edited photo (bought after the session${label ? `; ${label} with their booking` : ""})` };
  if (!label) return null;
  if (!bought.extras) return { short: `${label} photos`, detail: `${label} edited photos` };
  const total = addPhotos(label, bought.extras);
  return { short: `${total} photos`, detail: `${total} edited photos: ${label} with their booking + ${bought.extras} bought after the session` };
}

type LeadTab = "info" | "pay" | "extras" | "gallery" | "emails" | "waiver" | "booking";
/** The pay link is open (not for a cancelled booking or one still waiting on its deposit). */
const paymentOpen = (lead: Lead) => Boolean(lead.after) && lead.status !== "cancelled" && lead.status !== "pending";
const extrasLink = (lead: Lead) => Boolean(lead.extras && (lead.extras.link || lead.extras.orders.length > 0));

/**
 * A family's folder in tabs (owner, Dec 20): Info, Payment, Extras, Gallery & review, Emails, Waiver, Booking, one open
 * at a time, so nothing needs a long scroll. A tab with nothing in it isn't shown; a small hint says what needs you.
 */
function LeadTabs({ lead, label, panels }: { lead: Lead; label: string; panels: Record<LeadTab, ReactNode> }) {
  const [tab, setTab] = useState<LeadTab>("info");
  const pay = lead.after?.payment;
  const owed = !pay ? 0 : pay.status === "paid" ? pay.extrasOwedCents : pay.amountCents;
  const tabs: { id: LeadTab; label: string; hint?: string }[] = [
    { id: "info", label: "Info" },
    { id: "pay", label: "Payment", hint: owed > 0 && lead.status !== "cancelled" ? `${formatMoney(owed)} due` : undefined },
    ...((paymentOpen(lead) && hasLookExtras(lead)) || extrasLink(lead)
      ? [{ id: "extras" as const, label: "Extras", hint: lead.extras?.orders.some((o) => o.status === "paid" && !o.deliveredAt) ? "to deliver" : undefined }]
      : []),
    ...(lead.after ? [{ id: "gallery" as const, label: "Gallery & review" }] : []),
    { id: "emails", label: "Emails", hint: String(lead.sentEmails.length) },
    ...(lead.consents || (lead.waiver && lead.waiver.status !== "signed") ? [{ id: "waiver" as const, label: "Waiver" }] : []),
    { id: "booking", label: "Booking" },
  ];
  const id = (t: LeadTab) => `lead-${lead.reference}-${t}`;
  const move = (e: KeyboardEvent<HTMLButtonElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = tabs.findIndex((t) => t.id === tab);
    const next = tabs[(at + step + tabs.length) % tabs.length].id;
    setTab(next);
    document.getElementById(`${id(next)}-tab`)?.focus();
  };
  return (
    <div className={styles.leadDetails}>
      <div className={styles.leadTabs} role="tablist" aria-label={label}>
        {tabs.map((t) => (
          <button key={t.id} type="button" role="tab" id={`${id(t.id)}-tab`} aria-controls={id(t.id)} aria-selected={tab === t.id} tabIndex={tab === t.id ? 0 : -1}
            className={cn(styles.tab, tab === t.id ? styles.tabActive : "")} onClick={() => setTab(t.id)} onKeyDown={move}>
            {t.label}
            {t.hint && (
              <>
                {" "}
                <small className={styles.leadTabHint}>{t.hint}</small>
              </>
            )}
          </button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} role="tabpanel" id={id(t.id)} aria-labelledby={`${id(t.id)}-tab`} hidden={tab !== t.id} className={styles.leadPanel}>
          {panels[t.id]}
        </div>
      ))}
    </div>
  );
}

/** "Paid $149" on the lead card, or "Not paid" once the session has ended. */
function PaidTag({ lead }: { lead: Lead }) {
  const a = lead.after;
  const d = lead.deposit;
  if (!a || lead.status === "cancelled" || lead.status === "pending") return null;
  const deposit = d?.status === "paid" ? d.amountCents : 0;
  if (d?.status === "unpaid" && !a.ended) return <span className={cn(styles.statusPill, styles.unpaidPill)}>Deposit not paid</span>;
  if (a.payment.amountCents <= 0) return deposit ? <span className={cn(styles.statusPill, styles.paidPill)}>Paid {formatMoney(deposit)}</span> : null;
  if (a.payment.status === "paid" && a.payment.extrasOwedCents > 0) return <span className={cn(styles.statusPill, styles.unpaidPill)}>Extras {formatMoney(a.payment.extrasOwedCents)} not paid</span>;
  if (a.payment.status === "paid") return <span className={cn(styles.statusPill, styles.paidPill)}>Paid {formatMoney(a.payment.amountCents + deposit)}</span>;
  if (a.ended) return <span className={cn(styles.statusPill, styles.unpaidPill)}>Not paid</span>;
  return deposit ? <span className={cn(styles.statusPill, styles.paidPill)}>Deposit {formatMoney(deposit)}</span> : null;
}

/** The client gallery's step on the card (brief 09): dashed while the family is choosing or we're editing. */
const GALLERY_TAG: Partial<Record<NonNullable<Lead["gallery"]>["stage"], string>> = { peek: "Sneak peek sent", editing: "Picks in · editing", final: "Gallery delivered", closed: "Gallery closed" };
/** Who edits their photos (owner, Dec 18): "Yours to edit" for that person; once delivered, "Edited by …". */
function EditorTag({ lead }: { lead: Lead }) {
  const e = lead.editor;
  if (!e) return null;
  const done = lead.gallery?.stage === "final" || lead.gallery?.stage === "closed";
  const who = e.mine ? "you" : firstOf(e.name);
  return <span className={cn(styles.statusPill, done ? styles.extrasPill : styles.extrasOpenPill)}>{done ? `Edited by ${who}` : e.mine ? "Yours to edit" : `Editing: ${who}`}</span>;
}

function GalleryTag({ lead }: { lead: Lead }) {
  const g = lead.gallery;
  const label = g && GALLERY_TAG[g.stage];
  if (!label) return null;
  return <span className={cn(styles.statusPill, g.stage === "peek" || g.stage === "editing" ? styles.extrasOpenPill : styles.extrasPill)}>{label}</span>;
}

/**
 * Photo extras on the lead card (owner, Nov 20): what the family paid for extras and whether something is still to
 * deliver, or an order they started but didn't pay. Nothing when they haven't bought any.
 */
function ExtrasTag({ lead }: { lead: Lead }) {
  const x = lead.extras;
  const paid = x?.orders.filter((o) => o.status === "paid") ?? [];
  if (!paid.length) return x?.orders.some((o) => o.status === "open") ? <span className={cn(styles.statusPill, styles.extrasOpenPill)}>Extras not paid</span> : null;
  return (
    <span className={cn(styles.statusPill, styles.extrasPill)}>
      Extras {formatMoney(x!.paidCents)} · {paid.some((o) => !o.deliveredAt) ? "to deliver" : "delivered"}
    </span>
  );
}

const sentLine = (e: SentEmail) => (e.status === "sent" ? `Sent ${when(e.at)}` : e.status === "failed" ? `Not sent (${e.error ?? "error"})` : "Sending…");

/** After the session: "Send sneak peek" (thank-you + Pixieset gallery to choose favorites + pay button if unpaid), "Gallery delivered" (review request), the review. */
function AfterSessionPanel({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const a = lead.after!;
  // before the session these can still be sent, after a confirm (owner, Oct 7)
  const { busy, err, run, sendOrConfirm, dialog } = useAfterSend(lead, onUpdated);
  const [galleryUrl, setGalleryUrl] = useState("");
  const [downloadPin, setDownloadPin] = useState("");
  const [peekUrl, setPeekUrl] = useState("");
  const [favorites, setFavorites] = useState(a.favorites ?? "");
  // the client gallery is on and this family has one: its boxes replace the Pixieset sneak peek box (brief 09)
  const [galleryMode, setGalleryMode] = useState(false);
  const [reviewNote, setReviewNote] = useState<string | null>(null);
  // they left the box empty, but told the owner it's OK (owner, Dec 27)
  const [askingOk, setAskingOk] = useState(false);
  const copyReview = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setReviewNote("Link copied.");
    } catch {
      setReviewNote("Couldn't copy. Press and hold the link to copy it.");
    }
  };
  const amount = formatMoney(a.payment.amountCents);
  const canRetry = (e: SentEmail | null) => !e || e.status === "failed";
  const id = `after-${lead.reference}`;
  if (lead.status === "cancelled" || lead.status === "pending") return null;
  return (
    <div className={styles.history}>
      <p className={cn(styles.h3, "chalk-soft")}>After the Session</p>
      <dl>
        <div>
          <dt className="chalk-soft">Sneak peek email</dt>
          <dd className="chalk-soft">{a.sessionDone ? sentLine(a.sessionDone) : "Not sent yet"}</dd>
        </div>
        <div>
          <dt className="chalk-soft">Gallery + review email</dt>
          <dd className="chalk-soft">{a.gallery ? sentLine(a.gallery) : "Not sent yet"}</dd>
        </div>
        {a.reviewReminder && (
          <div>
            <dt className="chalk-soft">Review reminder</dt>
            <dd className="chalk-soft">{sentLine(a.reviewReminder)}</dd>
          </div>
        )}
        {lead.gallery && (lead.gallery.stage === "peek" || lead.gallery.picksAt) && (
          <div>
            <dt className="chalk-soft">Picks</dt>
            <dd className="chalk-soft">{lead.gallery.picksAt ? `Received ${when(lead.gallery.picksAt)}` : "Not sent yet"}</dd>
          </div>
        )}
      </dl>
      <GalleryLine lead={lead} api={api} onMode={setGalleryMode} />
      {!galleryMode && canRetry(a.sessionDone) && a.canSend && (
          <div className={styles.adminReschedule}>
            <label htmlFor={`${id}-peek`} className={cn(styles.label, "chalk-soft")}>Pixieset sneak peek link</label>
            <input id={`${id}-peek`} className={styles.input} type="url" inputMode="url" placeholder="https://…" value={peekUrl} onChange={(e) => setPeekUrl(e.target.value)} />
            <label htmlFor={`${id}-favorites`} className={cn(styles.label, "chalk-soft")}>Favorites they can choose</label>
            <input id={`${id}-favorites`} className={styles.input} inputMode="numeric" maxLength={12} value={favorites} onChange={(e) => setFavorites(e.target.value)} />
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              Sends a thank-you with your gallery and &ldquo;choose your {favorites.trim() || "…"} favorites&rdquo;
              {a.payment.amountCents > 0 ? (a.payment.status === "paid" ? ". They've already paid, so there's no payment button." : `, plus a ${amount} payment button (not paid yet).`) : "."}
            </p>
            <button type="button" className={styles.smallButton} disabled={busy !== null || !peekUrl.trim() || !favorites.trim()} onClick={() => sendOrConfirm("done", () => api.sendSneakPeek(lead.reference, peekUrl.trim(), favorites.trim()))}>
              {busy === "done" ? "Sending…" : a.sessionDone ? "Try again: send sneak peek" : "Send sneak peek"}
            </button>
          </div>
      )}
      {!galleryMode && a.sessionDone?.status === "sent" && canRetry(a.gallery) && (
        <div className={styles.adminReschedule}>
          <label htmlFor={`${id}-gallery`} className={cn(styles.label, "chalk-soft")}>Final gallery link (optional)</label>
          <input id={`${id}-gallery`} className={styles.input} type="url" inputMode="url" placeholder="https://…" value={galleryUrl} onChange={(e) => setGalleryUrl(e.target.value)} />
          <label htmlFor={`${id}-pin`} className={cn(styles.label, "chalk-soft")}>Download PIN (optional)</label>
          <input id={`${id}-pin`} className={styles.input} inputMode="numeric" autoComplete="off" maxLength={12} placeholder="1234" value={downloadPin} onChange={(e) => setDownloadPin(e.target.value)} />
          <p className={cn(styles.hintSmall, "chalk-soft")}>Sends a thank-you with a link to leave a review{downloadPin.trim() ? `, and the download PIN ${downloadPin.trim()}` : ""}{a.payment.status !== "paid" && a.payment.amountCents > 0 ? `, plus a ${amount} payment button (still unpaid)` : ""}.</p>
          <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => sendOrConfirm("gallery", () => api.galleryDelivered(lead.reference, galleryUrl.trim() || undefined, downloadPin.trim() || undefined))}>
            {busy === "gallery" ? "Sending…" : a.gallery ? "Try again: Gallery delivered" : "Gallery delivered: send review request"}
          </button>
        </div>
      )}
      {a.reviewAsk && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.label, "chalk-soft")}>Ask for a review</p>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            Opens Messages with a short note and their review link, in their language. You press send.
            {a.reviewAsk.withGallery ? " Text gallery and review sends their gallery link in the same text." : ""}
          </p>
          <div className={styles.photoBarRight}>
            {/* one text with their gallery and their review link, once delivered (owner, Dec 19) */}
            {a.reviewAsk.withGallery && (
              <a className={cn(styles.smallButton, styles.primarySmall)} href={smsHref(lead.phone, a.reviewAsk.withGallery)}>
                Text gallery and review
              </a>
            )}
            <a className={styles.smallButton} href={smsHref(lead.phone, a.reviewAsk.sms)}>
              Text review link
            </a>
            <button type="button" className={styles.smallButton} onClick={() => void copyReview(a.reviewAsk!.url)}>
              Copy link
            </button>
          </div>
          {reviewNote && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{reviewNote}</p>}
        </div>
      )}
      {a.review && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.label, "chalk-soft")}>
            Review: {"★".repeat(a.review.rating)}
            {"☆".repeat(5 - a.review.rating)} · {a.review.displayName}
          </p>
          <p className="chalk-soft">“{a.review.body}”</p>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {when(a.review.at)} · {a.review.ownerOkAt ? `OK to show on the website (they told you, ${when(a.review.ownerOkAt)})` : a.review.consentPublic ? "OK to show on the website" : "Private: they didn't tick the box to show it on the website"}
            {a.review.approved ? " · Picked for the website" : ""}
          </p>
          {!a.review.consentPublic && (
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => setAskingOk(true)}>
              {busy === "review" ? "Saving…" : "Put it on the website"}
            </button>
          )}
          {a.review.consentPublic && (
            <>
              <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("review", () => api.setReviewApproved(lead.reference, !a.review!.approved))}>
                {busy === "review" ? "Saving…" : a.review.approved ? "Don't use on the website" : "Use on the website"}
              </button>
              <p className={cn(styles.hintSmall, "chalk-soft")}>
                Picked reviews show under “What families say” on the home page and the ad page ({PUBLIC_REVIEWS_MAX} at most). Choose the one at the top of the English and the Spanish pages in Settings → Reviews on the website.
              </p>
            </>
          )}
        </div>
      )}
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
      {dialog}
      {askingOk && a.review && !a.review.consentPublic && (
        <AdminDialog labelledBy={`${id}-ok-t`} describedBy={`${id}-ok-d`} onClose={() => setAskingOk(false)}>
          <h3 id={`${id}-ok-t`} className={cn(styles.h3, "chalk")}>Did {lead.parentName.split(" ")[0]} say it&apos;s OK?</h3>
          <p id={`${id}-ok-d`} className={cn(styles.muted, "chalk-soft")}>
            They left the box empty, so this review is private. Only put it on the website if they told you yes. It shows their words with the name &ldquo;{a.review.displayName}&rdquo;.
          </p>
          <div className={styles.photoBar}>
            <button type="button" className={styles.smallButton} onClick={() => setAskingOk(false)}>
              Cancel
            </button>
            {a.review.askOk && (
              <a className={styles.smallButton} href={smsHref(lead.phone, a.review.askOk)}>
                Text them to ask
              </a>
            )}
            <button
              type="button"
              className={cn(styles.smallButton, styles.primarySmall)}
              onClick={() => {
                setAskingOk(false);
                void run("review", () => api.setReviewApproved(lead.reference, true, true));
              }}
            >
              Yes, they told me
            </button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}

/**
 * Their release is an older version (the wording changed since they signed), so a link to sign the current one on
 * their phone (owner, Nov 29: kept for every future change). The owner copies it and texts it; it closes once they sign.
 */
function ResignLine({ url }: { url: string }) {
  const [note, setNote] = useState<string | null>(null);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setNote("Link copied.");
    } catch {
      setNote("Couldn't copy. Press and hold the link to copy it.");
    }
  };
  return (
    <div className={styles.photoBarRight}>
      <p className={cn(styles.hintSmall, "chalk-soft")}>New release to sign:</p>
      <input className={styles.input} readOnly value={url} aria-label="Link to sign the new release" onFocus={(e) => e.currentTarget.select()} />
      <button type="button" className={styles.smallButton} onClick={copy}>
        Copy
      </button>
      {note && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{note}</p>}
    </div>
  );
}

/** Photo waiver at a glance: signed (what they said yes to) or taken back. Nothing when there's none yet. */
function WaiverLine({ lead }: { lead: Lead }) {
  const w = lead.waiver;
  if (!w) return null;
  return (
    <p className={cn(styles.leadMeta, "chalk-soft")}>
      {w.kind === "baby" ? "Photo" : `${RELEASE_WORD[w.kind].replace(/^./, (c) => c.toUpperCase())}photo`} waiver {w.status === "signed" ? `signed ✓ ${when(w.signedAt)} · ${usesSummary(w.uses)}` : `taken back ${when(w.revokedAt)}: keep their photos private`}
    </p>
  );
}

/** Record a family's change of mind (e.g. they replied STOP). */
function ConsentButtons({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const c = lead.consents!;
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const change = async (next: { sms?: boolean; photos?: boolean }) => {
    setBusy(true);
    setErr(null);
    try {
      onUpdated(await api.setConsent(lead.reference, next));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.photoBarRight}>
      <button type="button" className={styles.smallButton} disabled={busy} onClick={() => change({ sms: !c.sms })}>
        {c.sms ? "They replied STOP: don't text" : "They said OK to texts"}
      </button>
      <button type="button" className={styles.smallButton} disabled={busy} onClick={() => change({ photos: !c.photos })}>
        {c.photos ? "Keep their photos private" : "They said OK to feature photos"}
      </button>
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
    </div>
  );
}

/** Today's date in Miami (YYYY-MM-DD). */
const miamiToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(new Date());

/**
 * A deposit still waiting (time held) or one whose 30 minutes ran out (time released): email, text or copy the
 * family's deposit link. A released time is held again for 30 minutes first, if it's still free.
 */
const EXTRAS_STATUS = { open: "Not paid yet (the family opened the payment page)", paid: "Paid", refunded: "Refunded" } as const;

/**
 * Photo extras after the session (owner, Nov 20): the session total, what the extras added and the total paid overall;
 * each order with its lines, status, note and a "Delivered" tick; and the family's extras link to text or copy.
 */
function ExtrasPanel({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const x = lead.extras!;
  const [busy, setBusy] = useState<string | null>(null);
  // the tick shows at once and stays while the list reloads; it goes back only if saving failed
  const [ticked, setTicked] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const first = lead.parentName.split(" ")[0];
  const tick = async (orderId: string, delivered: boolean) => {
    setBusy(orderId);
    setTicked((t) => ({ ...t, [orderId]: delivered }));
    setErr(null);
    setNote(null);
    try {
      onUpdated(await api.setExtrasDelivered(lead.reference, orderId, delivered));
      setNote(delivered ? "Marked as delivered." : "Marked as not delivered yet.");
    } catch (e) {
      setTicked(({ [orderId]: _failed, ...rest }) => rest);
      setErr(e instanceof Error ? e.message : "Couldn't save. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  // owner, Nov 28: a family who asked by text gets the link by email too; the page opens again
  const emailLink = async () => {
    setBusy("email");
    setErr(null);
    setNote(null);
    try {
      onUpdated(await api.emailExtrasLink(lead.reference));
      setNote(`Emailed to ${lead.email}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send the email. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => {
    setErr(null);
    try {
      await navigator.clipboard.writeText(x.link!);
      setNote("Extras link copied.");
    } catch {
      setNote(null);
      setErr("Couldn't copy. Press and hold the link below to copy it.");
    }
  };
  return (
    <div className={styles.history}>
      <p className={cn(styles.h3, "chalk-soft")}>Photo extras</p>
      <dl>
        <div>
          <dt className="chalk-soft">Session total</dt>
          <dd className="chalk-soft">{formatMoney(x.sessionTotalCents)} ({formatMoney(x.sessionPaidCents)} paid)</dd>
        </div>
        <div>
          <dt className="chalk-soft">Photo extras paid</dt>
          <dd className="chalk-soft">{formatMoney(x.paidCents)}</dd>
        </div>
        <div>
          <dt className="chalk-soft">Total paid overall</dt>
          <dd className="chalk-soft"><b>{formatMoney(x.sessionPaidCents + x.paidCents)}</b></dd>
        </div>
      </dl>
      {x.orders.length === 0 ? (
        <p className={cn(styles.hintSmall, "chalk-soft")}>No extras yet.</p>
      ) : (
        <ol className={styles.historyList} aria-label="Photo extras orders">
          {x.orders.map((o) => (
            <li key={o.id}>
              <b className="chalk-soft">{o.lines.map((l) => `${lineName(l, en.extras)} (${formatMoney(l.totalCents)})`).join(", ")}</b>
              {o.creditCents > 0 && <span className="chalk-soft">Credit for extras paid before: −{formatMoney(o.creditCents)}</span>}
              <span className="chalk-soft">
                {o.status === "paid" ? `Paid ${formatMoney(o.totalCents)}${o.paidAt ? ` on ${when(o.paidAt)}` : ""}` : `${EXTRAS_STATUS[o.status]}: ${formatMoney(o.totalCents)}`}
              </span>
              {o.note && <span className={cn(styles.historyMeta, "chalk-soft")}>Their note: “{o.note}”</span>}
              {o.status === "paid" && (
                <label className={styles.toggle}>
                  <input type="checkbox" checked={ticked[o.id] ?? Boolean(o.deliveredAt)} disabled={busy !== null} onChange={(e) => tick(o.id, e.target.checked)} />
                  <span className="chalk-soft">{o.deliveredAt ? `Delivered ${when(o.deliveredAt)}` : "Delivered"}</span>
                </label>
              )}
            </li>
          ))}
        </ol>
      )}
      {x.link && (
        <>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {/* the page closes the days set in Pricing after its last offer; emailing the link opens it again (owner, Nov 28) */}
            {!x.openUntil
              ? "Photo extras are off in Pricing, so the page is closed."
              : x.openUntil >= miamiToday()
                ? `The page is open until ${formatLongDate(x.openUntil)}. Emailing the link keeps it open longer.`
                : `The page closed on ${formatLongDate(x.openUntil)}. Emailing the link opens it again.`}
          </p>
          <div className={styles.photoBarRight}>
            <button type="button" className={styles.smallButton} disabled={busy !== null || !x.openUntil} onClick={emailLink}>
              {busy === "email" ? "Emailing…" : "Email the extras link"}
            </button>
            <a className={styles.smallButton} href={smsHref(lead.phone, en.extras.sms.replace("{name}", first).replace("{url}", x.link))}>
              Text the extras link
            </a>
            <button type="button" className={styles.smallButton} onClick={copy}>
              Copy extras link
            </button>
          </div>
          <input className={styles.input} readOnly value={x.link} aria-label="Photo extras link" onFocus={(e) => e.currentTarget.select()} />
        </>
      )}
      {note && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{note}</p>}
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
    </div>
  );
}

function DepositLinkPanel({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const d = lead.deposit;
  const [busy, setBusy] = useState<"email" | "hold" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const waiting = lead.status === "pending" && d?.status === "pending";
  const released = lead.status === "cancelled" && d?.status === "expired" && lead.sessionDate >= miamiToday();
  if (!d || (!waiting && !released)) return null;
  const amount = formatMoney(d.amountCents);
  const first = lead.parentName.split(" ")[0];
  const run = async (kind: "email" | "hold", email: boolean) => {
    setBusy(kind);
    setErr(null);
    setNote(null);
    try {
      const updated = await api.depositLink(lead.reference, email);
      onUpdated(updated);
      const until = clock(updated.deposit?.holdUntil ?? null);
      setNote(email ? `Emailed to ${lead.email}. Their time is held until ${until}.` : `Held again until ${until}. Text or copy the link below.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't do that. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  const copy = async () => {
    setErr(null);
    try {
      await navigator.clipboard.writeText(d.link!);
      setNote("Link copied.");
    } catch {
      setNote(null);
      setErr("Couldn't copy. Press and hold the link below to copy it.");
    }
  };
  return (
    <div className={styles.history}>
      <p className={cn(styles.h3, "chalk-soft")}>Deposit link</p>
      <p className={cn(styles.hintSmall, "chalk-soft")}>
        {waiting
          ? `Waiting for the ${amount} deposit; their time is held until ${clock(d.holdUntil)}. If ${first} didn't get to the payment page, send the link: it works until then.`
          : `${first} didn't pay in time, so their session time was released. If it's still free, you can hold it again for 30 minutes and send them the link.`}
      </p>
      {d.linkEmail && (
        <dl>
          <div>
            <dt className="chalk-soft">Payment link email</dt>
            <dd className="chalk-soft">{sentLine(d.linkEmail)}</dd>
          </div>
        </dl>
      )}
      <div className={styles.photoBarRight}>
        {waiting && d.link ? (
          <>
            <a className={styles.smallButton} href={smsHref(lead.phone, en.emails.deposit.link.smsBody.replace("{name}", first).replace("{deposit}", amount).replace("{url}", d.link))}>
              Text the link
            </a>
            <button type="button" className={styles.smallButton} onClick={copy}>
              Copy link
            </button>
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("email", true)}>
              {busy === "email" ? "Sending…" : "Email payment link"}
            </button>
            <input className={styles.input} readOnly value={d.link} aria-label="Deposit payment link" onFocus={(e) => e.currentTarget.select()} />
          </>
        ) : (
          <>
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("hold", false)}>
              {busy === "hold" ? "Holding…" : "Hold again & get link"}
            </button>
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("email", true)}>
              {busy === "email" ? "Sending…" : "Hold again & email link"}
            </button>
          </>
        )}
      </div>
      {note && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{note}</p>}
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
    </div>
  );
}

/** Payment: status + the booking's payment link (never expires) to text, copy or email — before or after the session. */
function PaymentPanel({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const p = lead.after!.payment;
  const d = lead.deposit;
  const [busy, setBusy] = useState<"email" | "check" | "refund" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const canRefund = d?.status === "paid" && (lead.status === "cancelled" || Boolean(d.refundError));
  const refund = async () => {
    setBusy("refund");
    setErr(null);
    setNote(null);
    try {
      onUpdated(await api.refundDeposit(lead.reference));
      setNote("Refunded. It usually reaches their card in 5–10 business days.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't refund. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  if (lead.status === "cancelled" || lead.status === "pending") {
    return canRefund ? (
      <div className={styles.history}>
        <p className={cn(styles.h3, "chalk-soft")}>Deposit</p>
        <div className={styles.photoBarRight}>
          <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={refund}>
            {busy === "refund" ? "Refunding…" : `Refund the ${formatMoney(d!.amountCents)} deposit`}
          </button>
        </div>
        {note && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{note}</p>}
        {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
      </div>
    ) : null;
  }
  const amount = formatMoney(p.amountCents);
  const nextAmount = formatMoney(p.next.amountCents);
  const status =
    p.amountCents <= 0
      ? "Nothing to pay"
      : p.status === "paid"
        ? `Paid ${formatMoney(p.amountCents - p.extrasOwedCents)}${p.paidAt ? ` on ${when(p.paidAt)}` : ""}${p.extrasOwedCents > 0 ? `. ${formatMoney(p.extrasOwedCents)} for extras added after is not paid yet.` : ""}`
        : p.status === "open"
          ? `Not paid yet (${amount}). The family opened the payment page.`
          : `Not paid yet (${amount})`;
  const showLink = p.link && (p.status !== "paid" || p.next.kind === "deposit" || p.extrasOwedCents > 0);
  const copy = async () => {
    setErr(null);
    try {
      await navigator.clipboard.writeText(p.link!);
      setNote("Link copied.");
    } catch {
      setNote(null);
      setErr("Couldn't copy. Press and hold the link below to copy it.");
    }
  };
  const email = async () => {
    setBusy("email");
    setErr(null);
    setNote(null);
    try {
      onUpdated(await api.emailPaymentLink(lead.reference));
      setNote(`Emailed to ${lead.email}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't send. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  const check = async () => {
    setBusy("check");
    setErr(null);
    setNote(null);
    try {
      const updated = await api.checkPayment(lead.reference);
      onUpdated(updated);
      setNote(updated.after?.payment.status === "paid" ? "Stripe confirms it's paid. Updated." : "Stripe has no payment for this booking yet.");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't check with Stripe. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  const first = lead.parentName.split(" ")[0];
  return (
    <div className={styles.history}>
      <p className={cn(styles.h3, "chalk-soft")}>Payment</p>
      <dl>
        <div>
          <dt className="chalk-soft">Status</dt>
          <dd className="chalk-soft">{status}</dd>
        </div>
        {d && d.status !== "expired" && d.status !== "pending" && (
          <div>
            <dt className="chalk-soft">Deposit</dt>
            <dd className="chalk-soft">{depositLine(d, false)}</dd>
          </div>
        )}
        {p.linkEmail && (
          <div>
            <dt className="chalk-soft">Payment link email</dt>
            <dd className="chalk-soft">{sentLine(p.linkEmail)}</dd>
          </div>
        )}
      </dl>
      {(p.amountCents > 0 && p.status !== "paid") || p.extrasOwedCents > 0 || d?.status === "unpaid" ? (
        <div className={styles.photoBarRight}>
          <span className={cn(styles.hintSmall, "chalk-soft")}>Paid, but it still says not paid?</span>
          <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={check}>
            {busy === "check" ? "Checking…" : "Check with Stripe"}
          </button>
        </div>
      ) : null}
      {canRefund && (
        <div className={styles.photoBarRight}>
          <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={refund}>
            {busy === "refund" ? "Refunding…" : `Refund the ${formatMoney(d!.amountCents)} deposit`}
          </button>
        </div>
      )}
      {showLink && (
        <>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {p.next.kind === "deposit"
              ? `This link never expires. Before the session it takes the ${nextAmount} deposit; after that it charges the rest. Send it any time.`
              : p.status === "paid"
                ? `They paid in full before the extras were added. The same link now charges just the ${formatMoney(p.extrasOwedCents)} for the extras.`
                : `${d === null ? "Created automatically when the booking was confirmed. " : ""}This link never expires and always charges ${amount}. Send it any time, before or after the session.`}
          </p>
          <div className={styles.photoBarRight}>
            <a className={styles.smallButton} href={smsHref(lead.phone, en.emails.paymentLink.smsBody.replace("{name}", first).replace("{url}", p.link!))}>
              Text the link
            </a>
            <button type="button" className={styles.smallButton} onClick={copy}>
              Copy link
            </button>
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={email}>
              {busy === "email" ? "Sending…" : "Email the link"}
            </button>
          </div>
          <input className={styles.input} readOnly value={p.link!} aria-label="Payment link" onFocus={(e) => e.currentTarget.select()} />
        </>
      )}
      {note && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{note}</p>}
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
    </div>
  );
}
