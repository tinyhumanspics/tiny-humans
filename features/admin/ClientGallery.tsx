"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { bookingRules } from "@/config/booking";
import { todayInZone } from "@/lib/booking/timezone";
import { deliveryDue, monthDay } from "@/lib/todo/rules";
import { useCatalog } from "@/components/providers/CatalogProvider";
import type { AdminApi } from "@/lib/admin/client";
import { folderNames, isRaw, replacedFolder } from "@/lib/gallery/names";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView, TestFamily } from "@/lib/gallery/types";
import type { Lead } from "@/lib/leads/types";
import { formatMoney } from "@/lib/pricing/engine";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";
import { localePath } from "@/i18n/path";
import { saveDraft } from "@/lib/gallery/preview-draft";
import AdminDialog from "./AdminDialog";
import DownloadPicks from "./DownloadPicks";
import PhotoOrder from "./PhotoOrder";
import { smsHref } from "./contact-links";

/* Client gallery (brief 09): the Settings switch, the line on the family's card, and the family's gallery screen (owner, Dec 19). */

type Note = { kind: "ok" | "error"; text: string } | null;
const message = (e: unknown, fallback: string) => (e instanceof Error ? e.message : fallback);
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });

/** /admin → Settings: "Client gallery" on/off. Off = Pixieset as today. */
export function GallerySwitch({ api }: { api: AdminApi }) {
  const [state, setState] = useState<{ enabled: boolean; databaseConfigured: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => {
    api.getGallerySwitch().then(setState).catch((e: unknown) => setNote({ kind: "error", text: message(e, "Couldn't load the switch.") }));
  }, [api]);
  const change = async () => {
    if (!state) return;
    setBusy(true);
    setNote(null);
    try {
      const next = await api.setGallerySwitch(!state.enabled);
      setState(next);
      setNote({ kind: "ok", text: next.enabled ? "Client gallery is on." : "Client gallery is off. Pixieset works as before." });
    } catch (e) {
      setNote({ kind: "error", text: message(e, "Couldn't save. Please try again.") });
    } finally {
      setBusy(false);
    }
  };
  const on = state?.enabled ?? false;
  return (
    <>
      <h2 className={cn(styles.h2, "chalk")}>Client gallery</h2>
      <ChalkBox className={styles.publicationCard} seed={961} wobble={2.2} strokeWidth={2.2} color={on ? "var(--sun-yellow)" : "var(--chalk-white)"}>
        <div className={styles.publicationHead}>
          <div>
            <p className={cn(styles.publicationState, on ? styles.publicationLive : "", "chalk")}>{state ? (on ? "On: families get the new gallery" : "Off: families get Pixieset") : "…"}</p>
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              {on
                ? "Families get their photos on tinyhumans.photography/gallery. Families already on Pixieset keep their Pixieset links. OneDrive folders work either way."
                : "Families get Pixieset links, as today. This switch doesn't touch OneDrive: each new booking still gets its folder in Tiny Humans/Clients, and a test family works with it off."}
            </p>
          </div>
          <ChalkButton variant={on ? "outline" : "solid"} onClick={change} disabled={busy || !state?.databaseConfigured} seed={962}>
            {busy ? "Saving…" : on ? "Turn the client gallery off" : "Turn the client gallery on"}
          </ChalkButton>
        </div>
        {state && !state.databaseConfigured && <p className={cn(styles.hintSmall, "chalk-soft")}>The switch needs the database.</p>}
        {note && (
          <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
            {note.text}
          </p>
        )}
      </ChalkBox>
      {state?.databaseConfigured && <TestFamilyBox api={api} />}
    </>
  );
}

/**
 * Settings: "Try it with a test family" (owner, Dec 4: try the gallery on the live site with his own email, then delete
 * it). It works with the switch off; no money, no calendar event, nothing to Meta.
 */
function TestFamilyBox({ api }: { api: AdminApi }) {
  const { bundles } = useCatalog();
  const active = bundles.filter((b) => b.active !== false);
  const [family, setFamily] = useState<TestFamily | null | undefined>(undefined);
  const [firstName, setFirstName] = useState("");
  const [email, setEmail] = useState("");
  const [babyName, setBabyName] = useState("Test");
  const [bundleId, setBundleId] = useState(() => active[0]?.id ?? "");
  const [locale, setLocale] = useState<"en" | "es">("en");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => {
    api.testFamily().then(setFamily, (e: unknown) => setNote({ kind: "error", text: message(e, "Couldn't check for a test family.") }));
  }, [api]);
  const make = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNote(null);
    try {
      const made = await api.makeTestFamily({ firstName: firstName.trim(), email: email.trim(), babyName: babyName.trim(), bundleId: bundleId || active[0]?.id || "", locale });
      setFamily(made);
      setNote({ kind: "ok", text: "Test family made. Its OneDrive folder is being made now." });
    } catch (err) {
      setNote({ kind: "error", text: message(err, "Couldn't make it. Please try again.") });
    } finally {
      setBusy(false);
    }
  };
  return (
    <ChalkBox className={styles.publicationCard} seed={963} wobble={2.2} strokeWidth={2.2}>
      <p className={cn(styles.publicationState, "chalk")}>Try it with a test family</p>
      <p className={cn(styles.hintSmall, "chalk-soft")}>
        A family with your own email, so you get every email and sign-in code a family gets and see exactly what they see. It works even with the switch off. No money, no calendar event, nothing goes to Meta. Its session shows as yesterday at 5 AM. When you&apos;re done, open it in Leads and press Delete Lead: it&apos;s gone from your records.
      </p>
      {family === undefined && !note && <p className={cn(styles.hintSmall, "chalk-soft")}>Checking…</p>}
      {family && (
        <p className={cn(styles.leadLine, "chalk-soft")}>
          ✓ Your test family: {family.parentName}
          {family.babyName ? ` (Baby ${family.babyName})` : ""} · {family.reference} · {family.email}. Find it in Leads → All.
        </p>
      )}
      {family === null && (
        <form className={styles.ownerBookForm} onSubmit={make}>
          <label htmlFor="test-first" className={cn(styles.label, "chalk-soft")}>Your first name</label>
          <input id="test-first" className={styles.input} autoComplete="given-name" maxLength={60} required value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          <label htmlFor="test-email" className={cn(styles.label, "chalk-soft")}>Your email</label>
          <input id="test-email" className={styles.input} type="email" inputMode="email" autoComplete="email" maxLength={200} required value={email} onChange={(e) => setEmail(e.target.value)} />
          <label htmlFor="test-baby" className={cn(styles.label, "chalk-soft")}>Baby&apos;s name</label>
          <input id="test-baby" className={styles.input} maxLength={60} value={babyName} onChange={(e) => setBabyName(e.target.value)} />
          <label htmlFor="test-bundle" className={cn(styles.label, "chalk-soft")}>Bundle</label>
          <select id="test-bundle" className={styles.input} value={bundleId} onChange={(e) => setBundleId(e.target.value)}>
            {active.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} · {b.photos} photos
              </option>
            ))}
          </select>
          <label htmlFor="test-locale" className={cn(styles.label, "chalk-soft")}>Emails and gallery in</label>
          <select id="test-locale" className={styles.input} value={locale} onChange={(e) => setLocale(e.target.value === "es" ? "es" : "en")}>
            <option value="en">English</option>
            <option value="es">Spanish</option>
          </select>
          <p className={styles.contactActions}>
            <button type="submit" className={cn(styles.smallButton, styles.primarySmall)} disabled={busy || !active.length}>
              {busy ? "Making it…" : "Make a test family"}
            </button>
          </p>
        </form>
      )}
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </ChalkBox>
  );
}

function balanceLine(b: AdminGalleryView["balance"], downloads: boolean): string {
  if (b.paid || b.dueCents <= 0) return `${b.paid ? "Balance: Paid." : "Nothing left to pay."} ${downloads ? "Downloads are open." : "View only: downloads are off."}`;
  const due = formatMoney(b.dueCents);
  return `Balance: not paid yet (${due}). They can look now${downloads ? "; downloads unlock when they pay" : ""}. The email adds a ${due} payment button.`;
}

function limitHint(l: AdminGalleryView["limit"]): string {
  if (l.full) return `${l.fullBought ? "They bought the full gallery" : "Full edited gallery"}: you edit every photo in Sneak peek, and they don't choose.`;
  if (l.extras) return `${l.total - l.extras} + ${l.extras} extra ${l.extras === 1 ? "photo" : "photos"} they bought = ${l.total}. Extra photos they buy are always added on top of your number.`;
  return `${l.owner === null ? `Their bundle's ${l.bundle ?? l.total}` : `Your number (their bundle has ${l.bundle ?? "no number"})`}. Extra photos they buy are added on top automatically. The email and their gallery use it.`;
}

/**
 * The extra photos they bought (owner, Dec 13: "she purchased 5 more; you tell us which ones"): how many, which of
 * their picks they are (the ones past the number that comes with their bundle), and whether they're in Their picks yet.
 */
function BoughtExtras({ g, copied }: { g: AdminGalleryView; copied: boolean }) {
  const bought = g.limit.extras;
  const chosen = g.picks.filter((p) => p.extra);
  if (g.limit.full || !bought) return null;
  const status = !chosen.length
    ? `They haven't chosen ${bought === 1 ? "it" : "them"} yet (${g.picks.length} of ${g.limit.total} chosen so far). You'll see ${bought === 1 ? "it" : "them"} here when they do.`
    : `${chosen.length < bought ? `${chosen.length} of ${bought} chosen so far. ` : ""}${chosen.some((p) => !p.sent) ? "They haven't pressed Send yet. After they do, the site copies them into their picks folder." : copied ? `✓ Sent, and copied into ${g.picksFolder!.name} with the rest.` : "✓ Sent."}`;
  return (
    <div className={cn(styles.offerBox, styles.boughtBox)} role="group" aria-label="Extra photos they bought">
      <p className={styles.leadLine}><b>They bought {bought} extra {bought === 1 ? "photo" : "photos"}</b></p>
      {chosen.length > 0 && (
        <>
          <p className={cn(styles.hintSmall, "chalk-soft")}>{chosen.length === 1 ? "This is the one" : "These are the ones"} (chosen after their first {g.picks.length - chosen.length}):</p>
          <Thumbs picks={chosen} />
          <p className={cn(styles.leadMeta, "chalk-soft")}>{chosen.map((p) => p.name).join(", ")}</p>
        </>
      )}
      <p className={cn(styles.hintSmall, "chalk-soft")}>{status}</p>
    </div>
  );
}

/** The second ask (owner, Dec 13): they kept their photos private, and their gallery asked once more after they sent their picks. */
function secondAskLine({ secondAsk: ask, stage }: AdminGalleryView): string | null {
  if (!ask) return null;
  const on = ask.at ? ` (${day(ask.at)})` : "";
  const where = ask.where ? ` ${ask.where}.` : "";
  const said = {
    waiting: stage === "final" || stage === "closed" ? "they didn't answer, so their photos stay private." : "no answer yet.",
    declined: `they said no, thanks${on}. Their photos stay private.`,
    private: `they signed to keep their photos private${on}.`,
    portfolio: `✓ they said yes${on}!${where} Their new release is signed.`,
    faceless: `✓ they said yes, but without showing any faces${on}.${where} Their new release is signed.`,
  }[ask.answer];
  return `Portfolio, asked again after they sent their picks: ${said}`;
}

/** Small private OneDrive pictures of their picks (owner only). */
const Thumbs = ({ picks, more = 0 }: { picks: AdminGalleryView["picks"]; more?: number }) => (
  <div className={styles.slotTags}>
    {picks.map((p) => (
      // eslint-disable-next-line @next/next/no-img-element -- a private OneDrive thumbnail, owner only
      <img key={p.id} className={styles.rolePickThumb} src={`/api/admin/client-gallery/photo/${encodeURIComponent(p.id)}${isRaw(p.name) ? "?raw=1" : ""}`} alt={p.name} loading="lazy" />
    ))}
    {more > 0 && <span className={cn(styles.hintSmall, "chalk-soft")}>+{more} more</span>}
  </div>
);

/** Where a family's gallery is (owner, Dec 19): the four steps on top of their gallery screen. */
type Phase = "peek" | "picks" | "edit" | "done";
const PHASES: { id: Phase; label: string }[] = [
  { id: "peek", label: "Sneak peek" },
  { id: "picks", label: "Picks" },
  { id: "edit", label: "Editing" },
  { id: "done", label: "Delivered" },
];

function phaseNow(g: AdminGalleryView): Phase {
  if (g.stage === "final" || g.stage === "closed") return "done";
  if (g.finalOnly || g.limit.full || g.stage === "editing") return "edit";
  return g.stage === "peek" ? "picks" : "peek";
}

/** Under each step's name: done, now, waiting… */
function phaseState(p: Phase, g: AdminGalleryView, now: Phase): string {
  if (p === "peek") return g.finalOnly ? "Pixieset" : g.sneakPeekSentAt ? "✓ Sent" : now === "peek" ? "Now" : g.limit.full ? "Not needed" : "";
  if (p === "picks") return g.finalOnly ? "Pixieset" : g.limit.full ? "Not needed" : g.picksSentAt ? "✓ In" : now === "picks" ? "Waiting" : "";
  if (p === "edit") return now === "done" ? "✓ Done" : now === "edit" ? "Now" : "";
  return g.stage === "closed" ? "Closed" : now === "done" ? "✓ Sent" : "";
}

/** Their sneak peek went out with a Pixieset link (before the switch was on): they finish on Pixieset, unless the owner chose to deliver here. */
const onPixieset = (lead: Lead, v: ClientGalleryView) => Boolean(lead.after?.sessionDone?.status === "sent" && v.gallery && !v.gallery.sneakPeekSentAt && !v.gallery.finalOnly);
const hasFolderIn = (v: ClientGalleryView) => v.folder.state === "made" || v.folder.state === "linked";
const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The delivery day for their picks (the same one To do shows): "due Dec 23" and "Due in 2 days". */
function dueOf(g: AdminGalleryView): { due: string; tag: string; urgent: boolean } | null {
  if (g.stage !== "editing" || !g.picksSentAt) return null;
  const tz = bookingRules.timeZone;
  return deliveryDue(todayInZone(tz, new Date(g.picksSentAt)), todayInZone(tz));
}

/** The line about their gallery on the family's card (owner, Dec 19: the gallery itself has its own screen). */
function cardLine(lead: Lead, v: ClientGalleryView): string {
  const f = v.folder;
  if (!hasFolderIn(v)) return f.state === "none" ? "No OneDrive folder yet." : f.state === "gone" ? "Their OneDrive folder is gone." : "Their OneDrive folder isn't made yet.";
  if (!v.enabled) return `Folder: Clients/${f.name}. The client gallery is off (Settings).`;
  if (onPixieset(lead, v)) return "Their sneak peek went out on Pixieset: finish there (below), or deliver on the new site from their gallery.";
  const g = v.gallery;
  if (!g) return `Folder: Clients/${f.name}.`;
  const now = phaseNow(g);
  if (g.stage === "closed") return g.final.closesAt ? `Gallery closed ${day(g.final.closesAt)}.` : "Gallery closed.";
  if (now === "done") return `Delivered ${day(g.final.deliveredAt!)}${g.final.closesAt ? ` · open until ${day(g.final.closesAt)}` : ""}${g.final.pending ? ` · ${count(g.final.pending, "new pick")} to edit` : ""}.`;
  if (now === "edit") {
    const due = dueOf(g);
    return `Editing${due ? ` · due ${monthDay(due.due)} (${due.tag.toLowerCase()})` : ""}.`;
  }
  if (now === "picks") return `Waiting for their picks · ${g.picks.length} of ${g.limit.total} chosen.`;
  return "Sneak peek not sent yet.";
}

/**
 * Their gallery on the family's card in Leads (owner, Dec 19): one line on where it is, and Open gallery (their gallery
 * screen holds the rest). `onMode` tells the card to hide the Pixieset boxes when the gallery is on for them.
 */
export function GalleryLine({ lead, api, onMode }: { lead: Lead; api: AdminApi; onMode: (galleryMode: boolean) => void }) {
  const [view, setView] = useState<ClientGalleryView | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    api.clientGallery(lead.reference).then(
      (v) => {
        if (!live) return;
        setView(v);
        onMode(Boolean(v.enabled && v.gallery && hasFolderIn(v) && !onPixieset(lead, v)));
      },
      (e: unknown) => live && setError(message(e, "Please try again later.")),
    );
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads once per family
  }, [api, lead.reference]);
  return (
    <div className={styles.adminReschedule}>
      <p className={cn(styles.h3, "chalk-soft")}>Gallery</p>
      <p className={cn(styles.leadLine, "chalk-soft")}>{view ? cardLine(lead, view) : error ? `Couldn't check the gallery: ${error}` : "Checking OneDrive…"}</p>
      <p className={styles.contactActions}>
        <Link className={cn(styles.smallButton, styles.primarySmall)} href={`/admin/galleries/${encodeURIComponent(lead.reference)}`}>
          Open gallery
        </Link>
      </p>
    </div>
  );
}

/**
 * One family's gallery (owner, Dec 19: "organized, smooth"), on its own screen: where it is (the four steps), Next (the
 * one thing to do now, with its buttons), their OneDrive folders with how many photos each holds, their picks, Reopen
 * sneak peek, and Settings (everything that's set once) folded away. `peek` and `galleryEmail` are the send flows with
 * the "the session hasn't happened yet" check; `onLead` refreshes the screen after an action. A family whose sneak peek
 * went out with a Pixieset link finishes on Pixieset (owner, Dec 4: nobody gets half of each), unless the owner presses
 * "Deliver on the new site instead" (owner, Dec 5): then they don't choose here.
 */
export function FamilyGallery({
  lead,
  api,
  onLead,
  peek,
  galleryEmail,
}: {
  lead: Lead;
  api: AdminApi;
  onLead: (lead: Lead) => void;
  peek: { can: boolean; busy: boolean; send: (fn: () => Promise<Lead>) => void };
  galleryEmail: { can: boolean; busy: boolean; send: (fn: () => Promise<Lead>) => void };
}) {
  const [view, setView] = useState<ClientGalleryView | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [choices, setChoices] = useState<ClientFolderChoice[] | null>(null);
  const [picked, setPicked] = useState("");
  const [picking, setPicking] = useState(false);
  const [limitText, setLimitText] = useState("");
  const [moreText, setMoreText] = useState("1");
  // one "Reopen sneak peek" (owner, Dec 19): what for, and how they pay for more; then the text to send them
  const [reopenFor, setReopenFor] = useState<"change" | "more">("change");
  const [payBy, setPayBy] = useState<"site" | "free">("free");
  const [textNow, setTextNow] = useState<string | null>(null);
  const [cleaning, setCleaning] = useState(false);
  // a step that's done, opened again to see what happened in it (owner, Dec 19: "go back to the picks")
  const [look, setLook] = useState<Phase | null>(null);
  const [reviewNote, setReviewNote] = useState<string | null>(null);
  const [cover, setCover] = useState<string | null>(null);
  const [famNote, setFamNote] = useState("");
  // the saved note, or before delivery the one written for them (owner, Dec 17): the box only takes it when it changes,
  // so saving another switch doesn't undo what the owner typed
  const noteFrom = useRef<string | null>(null);
  const coverFrom = useRef<string | null | undefined>(undefined);
  const [againIn, setAgainIn] = useState<"en" | "es">(lead.locale ?? "en");
  const id = `folder-${lead.reference}`;

  const show = (v: ClientGalleryView) => {
    setView(v);
    setLimitText(v.gallery?.limit.owner != null ? String(v.gallery.limit.owner) : "");
    const savedCover = v.gallery?.final.coverId ?? null;
    if (coverFrom.current === undefined || savedCover !== coverFrom.current) {
      coverFrom.current = savedCover;
      setCover(savedCover ?? v.gallery?.final.photos[0]?.id ?? null);
    }
    const noteNow = v.gallery?.final.note ?? v.gallery?.final.notePreset ?? "";
    if (noteNow !== noteFrom.current) {
      noteFrom.current = noteNow;
      setFamNote(noteNow);
    }
  };
  /** After a send that failed half way (delivered, email not sent), the screen still shows what happened. */
  const refresh = () => api.clientGallery(lead.reference).then(show, () => undefined);
  useEffect(() => {
    let live = true;
    api
      .clientGallery(lead.reference)
      .then((v) => live && show(v))
      .catch((e: unknown) => live && setLoadError(message(e, "Please try again later.")));
    return () => {
      live = false;
    };
  }, [api, lead.reference]);

  const run = async (what: string, fn: () => Promise<ClientGalleryView | { view: ClientGalleryView; lead: Lead }>, ok: string) => {
    setBusy(what);
    setNote(null);
    try {
      const r = await fn();
      if ("view" in r) {
        show(r.view);
        onLead(r.lead);
      } else show(r);
      setPicking(false);
      setNote({ kind: "ok", text: ok });
    } catch (e) {
      setNote({ kind: "error", text: message(e, "Something went wrong. Please try again.") });
    } finally {
      setBusy(null);
    }
  };
  const openPicker = async () => {
    if (picking) return setPicking(false);
    setPicking(true);
    if (choices) return;
    setBusy("list");
    try {
      setChoices(await api.clientFolders());
    } catch (e) {
      setNote({ kind: "error", text: message(e, "Couldn't list the folders.") });
    } finally {
      setBusy(null);
    }
  };
  const saveLimit = () => {
    const value = limitText.trim() ? Number(limitText.trim()) : null;
    if (value !== null && !(Number.isInteger(value) && value >= 1 && value <= 500)) return setNote({ kind: "error", text: "Type a number from 1 to 500, or leave it empty for their bundle's number." });
    return run("limit", () => api.galleryAction(lead.reference, { action: "limit", value }), value === null ? "Back to their bundle's number." : `Saved: they can choose ${value}.`);
  };

  const f = view?.folder;
  const pixieset = view ? onPixieset(lead, view) : false;
  const g = view?.enabled && !pixieset ? (view.gallery ?? null) : null;
  const hasFolder = view ? hasFolderIn(view) : false;
  const finalOnly = Boolean(g?.finalOnly);
  const fin = g?.final;
  // their gallery shows the finished photos now; after "Reopen sneak peek" it's their sneak peek again until Deliver
  const delivered = Boolean(fin?.deliveredAt) && (g?.stage === "final" || g?.stage === "closed");
  const closed = g?.stage === "closed";
  // paid (or nothing left to pay): their photos never show the logo, so the switch shows off (owner, Dec 17)
  const paidUp = Boolean(g && (g.balance.paid || g.balance.dueCents <= 0));
  const finalDirty = Boolean(fin && ((cover ?? null) !== (fin.coverId ?? fin.photos[0]?.id ?? null) || famNote.trim() !== (fin.note ?? "")));
  const deliverWithEmail = () =>
    galleryEmail.send(async () => {
      try {
        const r = await api.galleryAction(lead.reference, { action: "deliver", email: true, cover, note: famNote });
        show(r.view);
        return r.lead;
      } catch (e) {
        await refresh();
        throw e;
      }
    });
  // the gallery email went out: "Send the gallery email again" (owner, Dec 11: a family couldn't find it)
  const gallerySentAt = lead.after?.gallery?.status === "sent" ? lead.after.gallery.at : null;
  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNote({ kind: "ok", text: "Link copied. Paste it in a text or email: they sign in with the email they booked with and get a code." });
    } catch {
      setNote({ kind: "error", text: `Couldn't copy. Their link: ${url}` });
    }
  };
  const emailAgain = () =>
    galleryEmail.send(async () => {
      const r = await api.galleryAction(lead.reference, { action: "email-gallery" });
      show(r.view);
      return r.lead;
    });
  const emailPeek = () =>
    peek.send(async () => {
      const r = await api.galleryAction(lead.reference, { action: "sneak-peek" });
      show(r.view);
      return r.lead;
    });
  const pickButton = view?.connected && (
    <button type="button" className={styles.smallButton} aria-expanded={picking} aria-controls={`${id}-list`} disabled={busy === "link"} onClick={openPicker}>
      {hasFolder ? "Change folder" : "Pick a folder"}
    </button>
  );
  const pickList = picking && (
    <div id={`${id}-list`} className={styles.offerBox} role="radiogroup" aria-label="Their folder in Tiny Humans/Clients">
      <p className={cn(styles.label, "chalk-soft")}>Tiny Humans/Clients</p>
      {busy === "list" && <p className={cn(styles.hintSmall, "chalk-soft")}>Loading the folders…</p>}
      {choices?.length === 0 && <p className={cn(styles.hintSmall, "chalk-soft")}>No folders there yet.</p>}
      {choices?.map((c) => (
        <label key={c.id} className={styles.toggle}>
          <input type="radio" name={`${id}-pick`} value={c.id} checked={picked === c.id} onChange={() => setPicked(c.id)} />
          <span className="chalk-soft">{c.name}</span>
        </label>
      ))}
      <div className={styles.photoBarRight}>
        <button type="button" className={styles.smallButton} disabled={!picked || busy !== null} onClick={() => run("link", () => api.linkClientFolder(lead.reference, picked), "Folder linked. Sneak peek and Finished pictures are inside it.")}>
          {busy === "link" ? "Linking…" : "Use this folder"}
        </button>
      </div>
    </div>
  );
  const sent = g?.picks.filter((p) => p.sent) ?? [];
  const names = folderNames(Boolean(view?.gallery?.numbered));
  // numbered folders (owner, Dec 19): each round's folder lives inside "2 Their picks"
  const inPicks = (name: string) => (g?.numbered ? `${names.picks} › ${name}` : name);
  const moreCount = Number(moreText) || 0;
  // "Reopen sneak peek" (owner, Dec 18; one box Dec 19): change their picks (before delivery), or choose more photos
  // (bought on the site, or paid another way / free: opens now). Then the owner texts them, in their language.
  const changing = reopenFor === "change" && !delivered;
  const reopen = async () => {
    if (!g) return;
    const text = changing ? g.link.reopen.change : (moreCount === 1 ? g.link.reopen.moreOne : g.link.reopen.more).replace("{count}", String(moreCount));
    await run(
      changing ? "unlock" : "reopen-more",
      () => api.galleryAction(lead.reference, changing ? { action: "unlock" } : { action: "reopen-more", count: moreCount }),
      changing ? "Sneak peek reopened: they can change their picks and send them again." : `Sneak peek reopened: their gallery lets them choose ${count(moreCount, "more photo")}.`,
    );
    setTextNow(text);
  };
  const included = g?.picks.filter((p) => !p.extra) ?? [];
  const askLine = g && secondAskLine(g);
  const missingCopies = g?.picksFolder?.count != null && g.picksFolder.count < sent.filter((p) => !p.late).length;
  // after delivery (owner, Dec 18): what they choose goes into New picks, the ones to edit now
  const newPicks = g?.final.pending ?? 0;
  const missingNew = g?.newPicksFolder?.count != null && newPicks > 0 && g.newPicksFolder.count < newPicks;
  const limitDirty = (limitText.trim() || null) !== (g?.limit.owner != null ? String(g.limit.owner) : null);
  const phase = g && hasFolder ? phaseNow(g) : null;
  const due = g ? dueOf(g) : null;
  const seeLink = fin && fin.photos.length > 0 && (
    <a className={styles.smallButton} href={`${localePath("/gallery/preview", lead.locale ?? "en")}?b=${encodeURIComponent(lead.reference)}`} target="_blank" rel="noopener" onClick={() => saveDraft({ reference: lead.reference, cover, note: famNote, at: Date.now() })}>
      See what they see
    </a>
  );
  const openLink = (href: string | null | undefined, label: string) =>
    href ? (
      <a className={styles.smallButton} href={href} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    ) : null;
  // cover, order and note: in Next before delivery, folded away after (owner, Dec 17: their gallery as they get it)
  const coverAndNote = fin && fin.photos.length > 0 && (
    <>
      <p className={cn(styles.label, "chalk-soft")}>Cover photo and order</p>
      <p id="photo-order-help" className={cn(styles.hintSmall, "chalk-soft")}>
        Tap a photo to make it the cover. To change the order their gallery shows, drag a photo where you want it (on a phone, press and hold it first). It saves when you let go.
      </p>
      <PhotoOrder
        photos={fin.photos}
        cover={cover}
        disabled={busy !== null}
        onCover={setCover}
        onOrder={(ids) => void run("order", () => api.galleryAction(lead.reference, { action: "final-order", ids }), delivered ? "Order saved: their gallery shows the photos this way now." : "Order saved: their gallery will show the photos this way.")}
      />
      <label htmlFor={`${id}-note`} className={cn(styles.label, "chalk-soft")}>
        Note for the family <span className={styles.optional}>(optional)</span>
      </label>
      <textarea id={`${id}-note`} className={cn(styles.input, styles.reasonInput)} rows={fin.notePreset ? 7 : 3} maxLength={1000} placeholder="Shows on top of their gallery, signed Adrian & Alondra." value={famNote} onChange={(e) => setFamNote(e.target.value)} />
      {fin.notePreset && (
        <p className={cn(styles.hintSmall, "chalk-soft")}>
          Written for you in {lead.locale === "es" ? "Spanish" : "English"}, the language they chose. Change anything you like, or clear it to send no note.
          {famNote !== fin.notePreset && (
            <>
              {" "}
              <button type="button" className={styles.linkButton} onClick={() => setFamNote(fin.notePreset!)}>
                Put the written note back
              </button>
            </>
          )}
        </p>
      )}
    </>
  );
  const video = g?.video && fin && (
    <>
      <p className={cn(styles.leadMeta, "chalk-soft")}>
        Video: {!g.video.files ? "couldn't check it" : g.video.files.length === 0 ? "no video yet" : count(g.video.files.length, "video") + " found"}
      </p>
      {g.video.files?.length === 0 && (
        <p className={cn(fin.count && !closed ? styles.error : styles.hintSmall, "chalk-soft")}>
          {delivered ? "Their gallery is open without the video." : "Their video isn't in yet. You can still deliver."} Drag it (MP4) into Finalized video and it shows up in their gallery by itself, next to the photos.
        </p>
      )}
      {Boolean(g.video.files?.length) && g.finalWatermark && !g.balance.paid && g.balance.dueCents > 0 && (
        <p className={cn(styles.hintSmall, "chalk-soft")}>A video can&apos;t carry the logo, so they see a picture of it and it plays once they pay.</p>
      )}
      {g.video.files?.filter((v) => !v.mp4).map((v) => (
        <p key={v.name} className={cn(styles.error, "chalk-soft")}>{v.name} may not play on every phone. Export it as MP4 (H.264) and replace it.</p>
      ))}
    </>
  );

  // Next (owner, Dec 19): the one thing to do now, with what it needs
  let next: { title: string; tag?: { text: string; urgent: boolean } | null; body: ReactNode } | null = null;
  if (g && fin && f && phase === "peek") {
    next = {
      title: "Send the sneak peek",
      body: (
        <>
          <p className={cn(styles.leadLine, "chalk-soft")}>
            {f.peek?.count == null ? "Couldn't count the photos in Sneak peek right now." : f.peek.count === 0 ? "No photos in Sneak peek yet: drop the sneak peek pictures in that folder." : `${count(f.peek.count, "photo")} in Sneak peek.`} They choose {g.limit.total}.
          </p>
          <p className={styles.contactActions}>
            {openLink(f.peek?.webUrl, "Open Sneak peek")}
            {peek.can && (
              <button type="button" className={cn(styles.smallButton, styles.primarySmall)} disabled={peek.busy || busy !== null || limitDirty} onClick={emailPeek}>
                {peek.busy ? "Sending…" : lead.after?.sessionDone ? "Try again: email the sneak peek" : "Email the sneak peek"}
              </button>
            )}
          </p>
          {peek.can && <p className={cn(styles.hintSmall, "chalk-soft")}>Sends the thank-you with &ldquo;choose your {g.limit.total} favorites&rdquo;; the button opens their gallery. The number and the watermark are in Settings below.</p>}
        </>
      ),
    };
  } else if (g && phase === "picks") {
    next = {
      title: "Waiting for their picks",
      body: (
        <>
          <p className={cn(styles.leadLine, "chalk-soft")}>
            {g.picks.length ? `${g.picks.length} of ${g.limit.total} chosen${sent.length ? `, ${sent.length} sent` : ", not sent yet"}.` : `None of ${g.limit.total} chosen yet.`}
            {g.sneakPeekSentAt ? ` Sneak peek emailed ${day(g.sneakPeekSentAt)}.` : ""}
          </p>
          {g.picks.length > 0 && <Thumbs picks={g.picks.slice(0, 12)} more={g.picks.length - 12} />}
          <p className={styles.contactActions}>
            <button type="button" className={styles.smallButton} onClick={() => void copyLink(g.link.url)}>
              Copy gallery link
            </button>
          </p>
          <p className={cn(styles.hintSmall, "chalk-soft")}>Your delivery to-do starts when they send them.</p>
        </>
      ),
    };
  } else if (g && fin && phase === "edit") {
    const ready = fin.count != null && fin.count > 0 && (g.limit.full || finalOnly || fin.count >= sent.length);
    next = {
      title: ready ? "Ready to deliver" : g.limit.full ? "Edit every photo" : finalOnly ? "Edit their photos" : `Edit their ${count(sent.length, "pick")}`,
      tag: due && { text: due.tag, urgent: due.urgent },
      body: (
        <>
          {due && <p className={cn(styles.leadLine, "chalk-soft")}>Deliver by {monthDay(due.due)}.</p>}
          {finalOnly && <p className={cn(styles.hintSmall, "chalk-soft")}>Their sneak peek and picks were on Pixieset, so their gallery shows only the finished photos.</p>}
          {g.limit.full && <p className={cn(styles.hintSmall, "chalk-soft")}>{g.limit.fullBought ? "They bought the full gallery" : "Full edited gallery"}: export every edited photo (JPG) into Finished pictures, then deliver. They don&apos;t choose.</p>}
          <p className={cn(styles.leadLine, "chalk-soft")}>
            Finished pictures: {fin.count == null ? "couldn't count the photos" : !g.limit.full && !finalOnly ? `${fin.count} of ${sent.length}` : count(fin.count, "photo")}
          </p>
          {!g.limit.full && fin.count != null && fin.count > 0 && fin.count < sent.length && (
            <p className={cn(styles.error, "chalk-soft")}>They picked {sent.length}; {fin.count} {fin.count === 1 ? "is" : "are"} in Finished pictures. You can still deliver.</p>
          )}
          {fin.count === 0 && <p className={cn(styles.hintSmall, "chalk-soft")}>Export the edited photos (JPG) into Finished pictures; they show up here.</p>}
          <p className={styles.contactActions}>
            {sent.length > 0 && <DownloadPicks reference={lead.reference} folderName={f?.name ?? lead.parentName} ids={sent.map((p) => p.id)} />}
            {openLink(g.picksFolder?.webUrl, `Open ${g.picksFolder?.name ?? names.picks}`)}
            {openLink(fin.webUrl, "Open Finished pictures")}
            {due && (
              <a className={styles.smallButton} href={`/api/admin/todos/calendar?reference=${encodeURIComponent(lead.reference)}`} aria-label="Add the delivery to your calendar">
                Add to calendar
              </a>
            )}
          </p>
          {g.stage === "new" && g.limit.full && peek.can && (
            <p className={styles.contactActions}>
              <button type="button" className={styles.smallButton} disabled={peek.busy || busy !== null || limitDirty} onClick={emailPeek}>
                {peek.busy ? "Sending…" : "Email the sneak peek first"}
              </button>
            </p>
          )}
          {video}
          {coverAndNote}
          {fin.photos.length > 0 && <p className={styles.contactActions}>{seeLink}</p>}
          <p className={cn(styles.hintSmall, "chalk-soft")}>{balanceLine(g.balance, g.finalDownloads)}</p>
          <p className={styles.contactActions}>
            <button type="button" className={styles.smallButton} disabled={busy !== null || galleryEmail.busy || !fin.count} onClick={() => run("deliver", () => api.galleryAction(lead.reference, { action: "deliver", email: false, cover, note: famNote }), "Delivered without an email: their gallery shows the finished photos.")}>
              {busy === "deliver" ? "Saving…" : "Save without emailing"}
            </button>
            <button type="button" className={cn(styles.smallButton, styles.primarySmall)} disabled={busy !== null || galleryEmail.busy || !fin.count} onClick={deliverWithEmail}>
              {galleryEmail.busy ? "Delivering…" : "Deliver and email the family"}
            </button>
          </p>
          <p className={cn(styles.hintSmall, "chalk-soft")}>Open 90 days after you deliver, with a reminder email 7 days before it closes.</p>
          {finalOnly && (
            <p className={styles.contactActions}>
              <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("final-only", () => api.galleryAction(lead.reference, { action: "final-only", on: false }), "Back to Pixieset: its boxes are on their card in Leads.")}>
                {busy === "final-only" ? "Saving…" : "Back to Pixieset"}
              </button>
            </p>
          )}
        </>
      ),
    };
  } else if (g && fin && phase === "done" && closed) {
    const kept = g.video ? `${names.final} and ${names.video}` : names.final;
    next = {
      title: g.cleanup.can ? "Clean up their folder" : "Gallery closed",
      body: (
        <>
          <p className={cn(styles.leadLine, "chalk-soft")}>{fin.closesAt ? `Closed ${day(fin.closesAt)}. ` : ""}They see &ldquo;This gallery is closed&rdquo; and how to reach you.</p>
          {g.cleanup.at ? (
            <p className={cn(styles.hintSmall, "chalk-soft")}>✓ Folder cleaned up {day(g.cleanup.at)}: it keeps only {kept}. The sneak peek and their picks are in OneDrive&apos;s Recycle bin.</p>
          ) : (
            g.cleanup.can && <p className={cn(styles.leadLine, "chalk-soft")}>Their sneak peek and picks aren&apos;t needed any more. Clean up the folder to keep only {kept}.</p>
          )}
          <p className={styles.contactActions}>
            {g.cleanup.can && (
              <button type="button" className={cn(styles.smallButton, styles.primarySmall)} disabled={busy !== null} onClick={() => setCleaning(true)}>
                Clean up the folder
              </button>
            )}
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("more", () => api.galleryAction(lead.reference, { action: "more-days" }), "Open again for 30 days: they can sign in again. Let them know, or press Email the family.")}>
              {busy === "more" ? "Saving…" : "Open 30 more days"}
            </button>
          </p>
          {cleaning && (
            <AdminDialog labelledBy={`${id}-clean-t`} describedBy={`${id}-clean-d`} busy={busy === "clean-up"} onClose={() => setCleaning(false)}>
              <h3 id={`${id}-clean-t`} className={cn(styles.h3, "chalk")}>Clean up {f?.name ?? "their folder"}?</h3>
              <p id={`${id}-clean-d`} className={cn(styles.muted, "chalk-soft")}>
                This moves {names.peek} and {g.numbered ? `${names.picks} (every round)` : "every picks folder (Their picks, New picks…)"} to OneDrive&apos;s Recycle bin, and keeps only {kept}. You can restore them from the Recycle bin in OneDrive.
              </p>
              <div className={styles.photoBar}>
                <button type="button" className={styles.smallButton} disabled={busy === "clean-up"} onClick={() => setCleaning(false)}>
                  Cancel
                </button>
                <button
                  type="button"
                  className={cn(styles.smallButton, styles.primarySmall)}
                  disabled={busy !== null}
                  onClick={async () => {
                    await run("clean-up", () => api.galleryAction(lead.reference, { action: "clean-up" }), `Cleaned up: their folder keeps only ${kept}.`);
                    setCleaning(false);
                  }}
                >
                  {busy === "clean-up" ? "Moving…" : "Move to Recycle bin"}
                </button>
              </div>
            </AdminDialog>
          )}
        </>
      ),
    };
  } else if (g && fin && phase === "done") {
    next = {
      title: newPicks ? `Edit their ${count(newPicks, "new pick")}` : `Delivered ${day(fin.deliveredAt!)}`,
      body: (
        <>
          <p className={cn(styles.leadLine, "chalk-soft")}>
            ✓ Delivered {day(fin.deliveredAt!)}.{fin.closesAt ? ` Open until ${day(fin.closesAt)}. The reminder email goes out 7 days before.` : ""}
          </p>
          {g.newPicksFolder && newPicks > 0 && (
            <p className={cn(styles.leadLine, "chalk-soft")}>
              {missingNew ? `${g.newPicksFolder.count} of ${newPicks} new picks copied into ${g.newPicksFolder.name} so far.` : `✓ ${newPicks === 1 ? "1 new pick" : `${newPicks} new picks`} since delivery, in ${g.newPicksFolder.name}: those are the ones to edit.`}
            </p>
          )}
          <p className={styles.contactActions}>
            {newPicks > 0 && openLink(g.newPicksFolder?.webUrl, `Open ${g.newPicksFolder?.name ?? "New picks"}`)}
            {/* one text with both links, until they leave a review (owner, Dec 19) */}
            {g.link.withReview && <a className={cn(styles.smallButton, styles.primarySmall)} href={smsHref(lead.phone, g.link.withReview)}>Text gallery and review</a>}
            <a className={styles.smallButton} href={smsHref(lead.phone, g.link.sms)}>Text gallery link</a>
            <button type="button" className={styles.smallButton} onClick={() => void copyLink(g.link.url)}>Copy gallery link</button>
            {seeLink}
          </p>
          <p className={styles.contactActions}>
            <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("extras", () => api.galleryAction(lead.reference, { action: "extras-ready" }), "Sent: their extra photos are ready.")}>
              {busy === "extras" ? "Sending…" : "Email them: your extra photos are ready"}
            </button>
          </p>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {newPicks ? `They sent ${count(newPicks, "extra photo")} to edit. ` : ""}After you add extra photos to Finished pictures, they show up in their gallery; this button tells them.
            {fin.extrasReadyAt ? ` Last sent ${day(fin.extrasReadyAt)}.` : ""}
          </p>
          {video}
        </>
      ),
    };
  }
  const now = g ? phaseNow(g) : null;

  // Looking back (owner, Dec 19): what happened in a step that's done, without leaving their gallery screen
  const roundLine = (r: AdminGalleryView["rounds"][number]) =>
    `Round ${r.n}: ${count(r.photos, "photo")}, sent ${day(r.sentAt)} · ${r.done ? (r.n === 1 ? "delivered" : "ready email sent") : "to edit"}`;
  const back: { title: string; body: ReactNode } | null =
    !g || !look || look === now
      ? null
      : look === "peek"
        ? {
            title: g.sneakPeekSentAt ? `Sneak peek, sent ${day(g.sneakPeekSentAt)}` : "Sneak peek",
            body: (
              <>
                <p className={cn(styles.leadLine, "chalk-soft")}>
                  {g.cleanup.at ? "Their sneak peek was cleaned up: it's in OneDrive's Recycle bin." : f?.peek?.count != null ? `${count(f.peek.count, "photo")} in Sneak peek.` : "Couldn't count the photos in Sneak peek right now."}
                  {!finalOnly && !g.limit.full ? ` They could choose ${g.limit.total}.` : ""}
                </p>
                {!g.cleanup.at && <p className={styles.contactActions}>{openLink(f?.peek?.webUrl, "Open Sneak peek")}</p>}
              </>
            ),
          }
        : look === "picks"
          ? {
              title: g.picksSentAt ? `Their picks, sent ${day(g.picksSentAt)}` : "Their picks",
              body: (
                <>
                  <p className={cn(styles.leadLine, "chalk-soft")}>{count(sent.length, "photo")} sent.</p>
                  {sent.length > 0 && <Thumbs picks={sent.slice(0, 24)} more={sent.length - 24} />}
                  {g.rounds.length > 1 && g.rounds.map((r) => <p key={r.n} className={cn(styles.hintSmall, "chalk-soft")}>{roundLine(r)}</p>)}
                  <p className={styles.contactActions}>
                    {sent.length > 0 && <DownloadPicks reference={lead.reference} folderName={f?.name ?? lead.parentName} ids={sent.map((p) => p.id)} />}
                    {openLink(g.picksFolder?.webUrl, `Open ${g.picksFolder?.name ?? names.picks}`)}
                  </p>
                </>
              ),
            }
          : look === "edit" && fin
            ? {
                title: fin.deliveredAt ? `Editing, delivered ${day(fin.deliveredAt)}` : "Editing",
                body: (
                  <>
                    <p className={cn(styles.leadLine, "chalk-soft")}>
                      {g.picksSentAt ? `Their picks came in ${day(g.picksSentAt)}. ` : ""}
                      {fin.count != null ? `${count(fin.count, "photo")} in Finished pictures.` : ""}
                    </p>
                    <p className={styles.contactActions}>
                      {openLink(fin.webUrl, "Open Finished pictures")}
                      {seeLink}
                    </p>
                  </>
                ),
              }
            : null;
  const copyReview = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setReviewNote("Link copied.");
    } catch {
      setReviewNote("Couldn't copy. Press and hold the link to copy it.");
    }
  };
  const reviewAsk = delivered ? lead.after?.reviewAsk : null;
  const settingsLine = g
    ? [
        !finalOnly && (g.limit.full ? "Full gallery" : `They choose ${g.limit.total}`),
        !finalOnly && (g.watermark ? "Watermark on" : "No watermark"),
        g.finalDownloads ? "Downloads on" : "View only",
        g.peekDownloads ? "RAW on" : "RAW off",
      ]
        .filter(Boolean)
        .join(" · ")
    : "";
  return (
    <div className={styles.familyGallery}>
      {!view && <p className={cn(styles.hintSmall, "chalk-soft")}>{loadError ? `Couldn't check the gallery: ${loadError}` : "Checking OneDrive…"}</p>}
      {g && now && hasFolder && (
        <ol className={styles.progress} aria-label="Where their gallery is">
          {PHASES.map((p) => {
            const state = phaseState(p.id, g, now);
            const done = state.startsWith("✓");
            const label = (
              <>
                <span className={styles.progressLabel}>{p.label}</span>
                <span className={styles.stepState}>{state}</span>
              </>
            );
            return (
              <li key={p.id} className={styles.progressStep} data-state={done ? "done" : p.id === now ? "now" : undefined} data-look={look === p.id && p.id !== now ? "on" : undefined} aria-current={p.id === now ? "step" : undefined}>
                {/* a step that's done opens what happened in it; the step they're on goes back to Next (owner, Dec 19) */}
                {done || p.id === now ? (
                  <button type="button" className={styles.progressButton} aria-pressed={p.id === now ? !look || look === now : look === p.id} onClick={() => setLook(p.id === now || look === p.id ? null : p.id)}>
                    {label}
                  </button>
                ) : (
                  label
                )}
              </li>
            );
          })}
        </ol>
      )}
      {back && (
        <section className={styles.lookBox} aria-labelledby={`${id}-back`}>
          <h2 id={`${id}-back`} className={cn(styles.nextTitle, "chalk")}>{back.title}</h2>
          {back.body}
          <p className={styles.contactActions}>
            <button type="button" className={cn(styles.smallButton, styles.primarySmall)} onClick={() => setLook(null)}>
              {next ? `Back to Next: ${next.title}` : "Back"}
            </button>
          </p>
        </section>
      )}
      {next && !back && (
        <section className={styles.nextBox} aria-labelledby={`${id}-next`}>
          <div className={styles.nextHead}>
            <h2 id={`${id}-next`} className={cn(styles.nextTitle, "chalk")}>
              <span className={styles.nextKicker}>Next: </span>
              {next.title}
            </h2>
            {next.tag && <span className={cn(styles.todoTag, next.tag.urgent && styles.nextLate)}>{next.tag.text}</span>}
          </div>
          {next.body}
        </section>
      )}
      {/* the review ask from their card in Leads, here too once delivered (owner, Dec 19), until they leave one */}
      {reviewAsk && (
        <section className={styles.adminReschedule} aria-labelledby={`${id}-review`}>
          <h2 id={`${id}-review`} className={cn(styles.h3, "chalk-soft")}>Ask for a review</h2>
          <p className={cn(styles.hintSmall, "chalk-soft")}>Opens Messages with a short note and their review link, in their language. You press send.</p>
          <p className={styles.contactActions}>
            <a className={cn(styles.smallButton, styles.primarySmall)} href={smsHref(lead.phone, reviewAsk.sms)}>Text review link</a>
            <button type="button" className={styles.smallButton} onClick={() => void copyReview(reviewAsk.url)}>Copy link</button>
          </p>
          {reviewNote && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{reviewNote}</p>}
        </section>
      )}
      {delivered && lead.after?.review && (
        <p className={cn(styles.leadLine, "chalk-soft")}>
          ✓ They left a review: {"★".repeat(lead.after.review.rating)}
          {"☆".repeat(5 - lead.after.review.rating)}
        </p>
      )}
      {view?.enabled && pixieset && (
        <div className={styles.adminReschedule}>
          <h2 className={cn(styles.h3, "chalk-soft")}>Finishing on Pixieset</h2>
          <p className={cn(styles.hintSmall, "chalk-soft")}>Their sneak peek went out with a Pixieset link. They can finish on Pixieset (from their card in Leads), or get their finished photos on the new site. They chose on Pixieset, so the new site doesn&apos;t ask them to choose again.</p>
          <p className={styles.contactActions}>
            <button type="button" className={styles.smallButton} disabled={busy !== null || !hasFolder} onClick={() => run("final-only", () => api.galleryAction(lead.reference, { action: "final-only", on: true }), "Saved. Export the edited photos into Finished pictures, then deliver here.")}>
              {busy === "final-only" ? "Saving…" : "Deliver on the new site instead"}
            </button>
          </p>
          {!hasFolder && <p className={cn(styles.hintSmall, "chalk-soft")}>Their folder isn&apos;t there yet: make it (or pick one) below first.</p>}
        </div>
      )}
      {lead.test && g && (
        <div className={styles.adminReschedule}>
          <h2 className={cn(styles.h3, "chalk-soft")}>Test family</h2>
          <label className={styles.toggle}>
            <input type="checkbox" checked={g.balance.paid} disabled={busy !== null} onChange={(e) => run("test-paid", () => api.galleryAction(lead.reference, { action: "test-paid", on: e.target.checked }), e.target.checked ? "Pretending they paid: downloads open and the logo comes off." : "Back to not paid.")} />
            <span className="chalk-soft">Pretend they paid</span>
          </label>
          <p className={cn(styles.hintSmall, "chalk-soft")}>No money moves. Don&apos;t press the Pay button in the test emails: that one is a real card payment. When you&apos;re done, press Delete Lead at the bottom of their card in Leads.</p>
        </div>
      )}

      {f && (
        <section className={styles.adminReschedule} aria-labelledby={`${id}-folders`}>
          <h2 id={`${id}-folders`} className={cn(styles.h3, "chalk-soft")}>Folders</h2>
          {hasFolder ? (
            <>
              <p className={cn(styles.leadMeta, "chalk-soft")}>OneDrive › Tiny Humans/Clients/{f.name}</p>
              <ol className={styles.folderList} data-numbered={g?.numbered || undefined} aria-label={`Folders inside ${f.name}`}>
                {!g?.cleanup.at && (
                  <li>
                    <span className={styles.folderName}>{names.peek}</span>
                    <span className={styles.folderCount}>{f.peek?.count == null ? "" : count(f.peek.count, "photo")}</span>
                    {openLink(f.peek?.webUrl, "Open")}
                  </li>
                )}
                {g?.picksFolder && (
                  <li>
                    <span className={styles.folderName}>{inPicks(g.picksFolder.name)}</span>
                    <span className={styles.folderCount}>{g.picksFolder.count == null ? "" : count(g.picksFolder.count, "photo")}</span>
                    {openLink(g.picksFolder.webUrl, "Open")}
                  </li>
                )}
                {g?.newPicksFolder && (
                  <li>
                    <span className={styles.folderName}>{inPicks(g.newPicksFolder.name)}</span>
                    <span className={styles.folderCount}>{g.newPicksFolder.count == null ? "" : count(g.newPicksFolder.count, "photo")}</span>
                    {openLink(g.newPicksFolder.webUrl, "Open")}
                  </li>
                )}
                <li>
                  <span className={styles.folderName}>{names.final}</span>
                  <span className={styles.folderCount}>{fin?.count == null ? "" : count(fin.count, "photo")}</span>
                  {openLink(fin?.webUrl, "Open")}
                </li>
                {g?.video && (
                  <li>
                    <span className={styles.folderName}>{names.video}</span>
                    <span className={styles.folderCount}>{g.video.files ? count(g.video.files.length, "video") : ""}</span>
                    {openLink(g.video.webUrl, "Open")}
                  </li>
                )}
              </ol>
              <p className={cn(styles.hintSmall, "chalk-soft")}>{f.state === "made" ? "✓ Made when the booking was confirmed." : "✓ Linked to a folder in OneDrive."} The site deletes nothing in OneDrive, except Clean up after the gallery closes (to the Recycle bin).</p>
              <p className={styles.contactActions}>
                {openLink(f.webUrl, "Open in OneDrive")}
                {pickButton}
              </p>
              {f.error && <p className={cn(styles.hintSmall, "chalk-soft")}>{f.error}</p>}
            </>
          ) : (
            <>
              {f.state === "none" ? (
                <p className={cn(styles.hintSmall, "chalk-soft")}>No folder yet: families booked before the client gallery don&apos;t have one.</p>
              ) : (
                <>
                  <p className={cn(styles.error, "chalk-soft")}>{f.state === "gone" ? "The folder is gone." : "Folder not made yet."}</p>
                  <p className={cn(styles.hintSmall, "chalk-soft")}>{f.error}</p>
                </>
              )}
              {view?.connected && (
                <p className={styles.contactActions}>
                  <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("make", () => api.makeClientFolder(lead.reference), "Folder made, with Sneak peek and Finished pictures inside.")}>
                    {busy === "make" ? "Making it…" : "Make it now"}
                  </button>
                  {pickButton}
                </p>
              )}
            </>
          )}
          {pickList}
          {view && !view.enabled && <p className={cn(styles.hintSmall, "chalk-soft")}>The client gallery is off, so their gallery isn&apos;t here. Turn it on in Settings.</p>}
        </section>
      )}

      {g && hasFolder && g.stage !== "new" && !finalOnly && !g.limit.full && (
        <details className={styles.galleryFold}>
          <summary className={styles.galleryFoldHead}>
            <span className={cn(styles.galleryFoldTitle, "chalk")}>Their picks</span>
            <span className={cn(styles.galleryFoldSummary, "chalk-soft")}>
              {g.picks.length ? `${g.picks.length} of ${g.limit.total} chosen${sent.length === g.picks.length ? (g.picksSentAt ? `, sent ${day(g.picksSentAt)}` : ", sent") : `, ${sent.length} sent`}` : "None yet"}
            </span>
          </summary>
          <div className={styles.galleryFoldBody}>
            {included.length > 0 && <Thumbs picks={included.slice(0, 12)} more={included.length - 12} />}
            <BoughtExtras g={g} copied={Boolean(g.picksFolder) && !missingCopies} />
            {askLine && <p className={cn(styles.leadLine, "chalk-soft")}>{askLine}</p>}
            {g.picksFolder && (
              <p className={cn(styles.hintSmall, "chalk-soft")}>{missingCopies ? `${g.picksFolder.count} of ${sent.length} copied into ${g.picksFolder.name} so far.` : `✓ Copied into ${g.picksFolder.name}.`}</p>
            )}
            {g.picksFolder?.again && (
              <p className={cn(styles.leadLine, "chalk-soft")}>
                They chose again on {day(g.picksFolder.again)}. These are the new ones: {g.numbered ? `the old ones are in ${replacedFolder(1)}, so nobody edits them.` : "you can trash the older picks folder in OneDrive."}
              </p>
            )}
            {g.newPicksFolder && !newPicks && <p className={cn(styles.leadLine, "chalk-soft")}>Their last new picks are in {g.newPicksFolder.name}.</p>}
            <p className={styles.contactActions}>
              {sent.length > 0 && <DownloadPicks reference={lead.reference} folderName={f?.name ?? lead.parentName} ids={sent.map((p) => p.id)} />}
              {sent.length > 0 && (missingCopies || missingNew || !g.picksFolder) && (
                <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("copy", () => api.galleryAction(lead.reference, { action: "copy" }), "Copying into their picks folder. OneDrive takes a few seconds.")}>
                  {busy === "copy" ? "Copying…" : "Copy again"}
                </button>
              )}
            </p>
            <p className={cn(styles.hintSmall, "chalk-soft")}>When they send their picks, the site copies those photos into &ldquo;Their picks&rdquo; in their OneDrive folder. On your Mac, open it and drag them into Photoshop, or tap Download their picks (no OneDrive needed: one zip with Chrome or Edge on a computer).</p>
          </div>
        </details>
      )}

      {g && g.rounds.length > 0 && !finalOnly && !g.limit.full && (
        <section className={styles.adminReschedule} aria-labelledby={`${id}-rounds`}>
          <h2 id={`${id}-rounds`} className={cn(styles.h3, "chalk-soft")}>Rounds</h2>
          <ul className={styles.roundList}>
            {g.rounds.map((r) => (
              <li key={r.n}>
                <span className={styles.folderName}>Round {r.n}</span>
                <span className={r.done ? styles.folderCount : styles.todoTag}>{r.done ? (r.n === 1 ? "✓ Delivered" : "✓ Ready email sent") : "To edit"}</span>
                <span className={cn(styles.hintSmall, styles.roundLine, "chalk-soft")}>
                  {count(r.photos, "photo")} · sent {day(r.sentAt)}
                  {r.changed ? " · they changed their picks" : r.n > 1 ? " · more photos after delivery" : ""}
                </span>
              </li>
            ))}
          </ul>
          <p className={cn(styles.hintSmall, "chalk-soft")}>Every time they choose photos is a round. More photos after delivery (bought, or free from you) are the next round, until you email them &ldquo;your extra photos are ready&rdquo;.</p>
        </section>
      )}

      {g && hasFolder && !closed && !g.cleanup.at && !finalOnly && !g.limit.full && (textNow || delivered || (sent.length > 0 && g.stage === "editing")) && (
        <section className={styles.adminReschedule} aria-labelledby={`${id}-reopen`}>
          <h2 id={`${id}-reopen`} className={cn(styles.h3, "chalk-soft")}>Reopen sneak peek</h2>
          {textNow ? (
            <>
              <p className={cn(styles.leadLine, "chalk-soft")}>✓ Reopened. Now text them: Messages opens with a short text in their language, and you press send.</p>
              <p className={styles.contactActions}>
                <a className={cn(styles.smallButton, styles.primarySmall)} href={smsHref(lead.phone, textNow)}>
                  Text them
                </a>
                <button type="button" className={styles.smallButton} onClick={() => setTextNow(null)}>
                  Done
                </button>
              </p>
            </>
          ) : (
            <>
              {!delivered && (
                <fieldset className={styles.reopenGroup}>
                  <legend className={cn(styles.label, "chalk-soft")}>What for?</legend>
                  <label className={styles.toggle}>
                    <input type="radio" name={`${id}-for`} checked={reopenFor === "change"} onChange={() => setReopenFor("change")} />
                    <span className="chalk-soft">Change their picks</span>
                  </label>
                  <p className={cn(styles.hintSmall, "chalk-soft")}>
                    They start over and send them again. {g.numbered ? `Their first ones stay in OneDrive as “${replacedFolder(1)}”, so nobody edits them.` : "The new ones go into “Their picks updated”."}
                  </p>
                  <label className={styles.toggle}>
                    <input type="radio" name={`${id}-for`} checked={reopenFor === "more"} onChange={() => setReopenFor("more")} />
                    <span className="chalk-soft">Choose more photos</span>
                  </label>
                  <p className={cn(styles.hintSmall, "chalk-soft")}>Their picks stay. The extra ones go with them.</p>
                </fieldset>
              )}
              {!changing && (
                <>
                  {delivered && <p className={cn(styles.hintSmall, "chalk-soft")}>For more photos: their finished photos stay, and what they choose is a new round, the ones to edit.</p>}
                  <fieldset className={styles.reopenGroup}>
                    <legend className={cn(styles.label, "chalk-soft")}>How are they paying?</legend>
                    <label className={styles.toggle}>
                      <input type="radio" name={`${id}-pay`} checked={payBy === "site"} onChange={() => setPayBy("site")} />
                      <span className="chalk-soft">They pay on the site</span>
                    </label>
                    <p className={cn(styles.hintSmall, "chalk-soft")}>Text them their extras page. Once they pay, their gallery lets them choose by itself.</p>
                    <label className={styles.toggle}>
                      <input type="radio" name={`${id}-pay`} checked={payBy === "free"} onChange={() => setPayBy("free")} />
                      <span className="chalk-soft">Already paid, or free</span>
                    </label>
                    <p className={cn(styles.hintSmall, "chalk-soft")}>Paid by text, cash or a gift. It opens now.</p>
                  </fieldset>
                  {payBy === "free" && (
                    <>
                      <label htmlFor={`${id}-more`} className={cn(styles.label, "chalk-soft")}>How many more?</label>
                      <input id={`${id}-more`} className={styles.input} inputMode="numeric" maxLength={3} autoComplete="off" value={moreText} onChange={(e) => setMoreText(e.target.value.replace(/\D/g, ""))} />
                    </>
                  )}
                </>
              )}
              <p className={styles.contactActions}>
                {!changing && payBy === "site" ? (
                  g.link.reopen.pay ? (
                    <a className={cn(styles.smallButton, styles.primarySmall)} href={smsHref(lead.phone, g.link.reopen.pay)}>
                      Text them the extras page
                    </a>
                  ) : (
                    <span className={cn(styles.hintSmall, "chalk-soft")}>Their extras page link isn&apos;t available here.</span>
                  )
                ) : (
                  <button type="button" className={styles.smallButton} disabled={busy !== null || (!changing && moreCount < 1)} onClick={() => void reopen()}>
                    {busy === "unlock" || busy === "reopen-more" ? "Reopening…" : "Reopen sneak peek"}
                  </button>
                )}
              </p>
              <p className={cn(styles.hintSmall, "chalk-soft")}>
                {changing || payBy === "free"
                  ? `Then you text them, in their language.${changing ? "" : g.watermark ? " Their sneak peek keeps the watermark." : " The watermark is off: turn it on in Settings."}`
                  : "Opens Messages with a short text in their language and the link. You press send."}
              </p>
            </>
          )}
        </section>
      )}

      {delivered && !closed && fin && (fin.photos.length > 0 || gallerySentAt || galleryEmail.can) && (
        <details className={styles.galleryFold}>
          <summary className={styles.galleryFoldHead}>
            <span className={cn(styles.galleryFoldTitle, "chalk")}>Cover, note and email</span>
            <span className={cn(styles.galleryFoldSummary, "chalk-soft")}>{gallerySentAt ? `Gallery email sent ${day(gallerySentAt)}` : "Their gallery as they see it"}</span>
          </summary>
          <div className={styles.galleryFoldBody}>
            {coverAndNote}
            {(finalDirty || galleryEmail.can) && (
              <p className={styles.contactActions}>
                {finalDirty && (
                  <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("save", () => api.galleryAction(lead.reference, { action: "save-final", cover, note: famNote }), "Saved: their gallery shows the new cover and note.")}>
                    {busy === "save" ? "Saving…" : "Save changes"}
                  </button>
                )}
                {galleryEmail.can && (
                  <button type="button" className={styles.smallButton} disabled={busy !== null || galleryEmail.busy} onClick={emailAgain}>
                    {galleryEmail.busy ? "Sending…" : lead.after?.gallery ? "Try again: email the family" : "Email the family"}
                  </button>
                )}
              </p>
            )}
            {gallerySentAt && (
              <>
                <p className={cn(styles.hintSmall, "chalk-soft")}>Gallery email sent {day(gallerySentAt)}. If they can&apos;t find it, send it again, in English or Spanish.</p>
                <label htmlFor={`${id}-again`} className={cn(styles.label, "chalk-soft")}>Language</label>
                <select id={`${id}-again`} className={styles.input} value={againIn} disabled={busy !== null} onChange={(e) => setAgainIn(e.target.value === "es" ? "es" : "en")}>
                  <option value="en">English</option>
                  <option value="es">Spanish</option>
                </select>
                <p className={styles.contactActions}>
                  <button type="button" className={styles.smallButton} disabled={busy !== null || galleryEmail.busy} onClick={() => run("again", () => api.galleryAction(lead.reference, { action: "email-gallery-again", locale: againIn }), `Sent again to ${lead.email}, in ${againIn === "es" ? "Spanish" : "English"}. Ask them to check Spam and Promotions too.`)}>
                    {busy === "again" ? "Sending…" : "Send the gallery email again"}
                  </button>
                </p>
              </>
            )}
          </div>
        </details>
      )}

      {g && hasFolder && (
        <details className={styles.galleryFold}>
          <summary className={styles.galleryFoldHead}>
            <span className={cn(styles.galleryFoldTitle, "chalk")}>Settings</span>
            <span className={cn(styles.galleryFoldSummary, "chalk-soft")}>{settingsLine}</span>
          </summary>
          <div className={styles.galleryFoldBody}>
            {!finalOnly && (
              <>
                <label htmlFor={`${id}-limit`} className={cn(styles.label, "chalk-soft")}>Photos they can choose</label>
                <input id={`${id}-limit`} className={styles.input} inputMode="numeric" maxLength={3} autoComplete="off" placeholder={String(g.limit.bundle ?? g.limit.total)} value={limitText} onChange={(e) => setLimitText(e.target.value.replace(/\D/g, ""))} />
                <p className={cn(styles.hintSmall, "chalk-soft")}>{limitHint(g.limit)}</p>
                {limitDirty && (
                  <p className={styles.contactActions}>
                    <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={saveLimit}>{busy === "limit" ? "Saving…" : "Save the number"}</button>
                  </p>
                )}
                <label className={styles.toggle}>
                  <input
                    type="checkbox"
                    checked={g.limit.full}
                    disabled={busy !== null || g.limit.fullBought}
                    onChange={(e) => run("full", () => api.galleryAction(lead.reference, { action: "full-gallery", on: e.target.checked }), e.target.checked ? "Full edited gallery: they don't choose. Export every edited photo into Finished pictures, then deliver." : "Full edited gallery off: they choose their photos.")}
                  />
                  <span className="chalk-soft">Full edited gallery (every photo, they don&apos;t choose)</span>
                </label>
                <p className={cn(styles.hintSmall, "chalk-soft")}>
                  {g.limit.fullBought ? "They bought it on the extras page." : g.limit.full ? "You can skip the sneak peek: export every edited photo into Finished pictures, then deliver. They can download all of them." : "Turn on when they get every photo edited (paid by text, cash, or a gift). Families who buy it on the extras page get it by themselves."}
                </p>
                <label className={styles.toggle}>
                  <input type="checkbox" checked={g.watermark} disabled={busy !== null} onChange={(e) => run("watermark", () => api.galleryAction(lead.reference, { action: "watermark", on: e.target.checked }), e.target.checked ? "Watermark on." : "Watermark off: their sneak peek shows plain photos (still no downloads).")} />
                  <span className="chalk-soft">Watermark on the sneak peek</span>
                </label>
              </>
            )}
            {!closed && (
              <label className={styles.toggle}>
                <input type="checkbox" checked={g.finalWatermark && !paidUp} disabled={busy !== null || paidUp} onChange={(e) => run("final-watermark", () => api.galleryAction(lead.reference, { action: "final-watermark", on: e.target.checked }), e.target.checked ? "Watermark on: until they pay, their photos show your logo in the middle." : "Watermark off: their photos show clean (downloads still wait until they pay).")} />
                <span className="chalk-soft">Watermark on the finished photos until they pay</span>
              </label>
            )}
            {!closed && paidUp && <p className={cn(styles.hintSmall, "chalk-soft")}>They&apos;ve paid, so their photos show no watermark.</p>}
            {!closed && (
              <label className={styles.toggle}>
                <input type="checkbox" checked={g.finalDownloads} disabled={busy !== null} onChange={(e) => run("final-downloads", () => api.galleryAction(lead.reference, { action: "final-downloads", on: e.target.checked }), e.target.checked ? "Downloads on: they can download their photos once they've paid." : "Downloads off: their gallery is view only, even after they pay.")} />
                <span className="chalk-soft">Let them download the finished photos</span>
              </label>
            )}
            <p className={cn(styles.hintSmall, "chalk-soft")}>{balanceLine(g.balance, g.finalDownloads)}</p>
            {g.raw.bought && (
              <p className={cn(styles.leadLine, "chalk-soft")}>
                <b>✓ They bought the RAW files</b> on the extras page.
              </p>
            )}
            <label className={styles.toggle}>
              <input type="checkbox" checked={g.peekDownloads} disabled={busy !== null || closed} onChange={(e) => run("raw-downloads", () => api.galleryAction(lead.reference, { action: "peek-downloads", on: e.target.checked }), e.target.checked ? "RAW downloads on: their gallery shows Download all, and a download button on each sneak peek photo." : "RAW downloads off.")} />
              <span className="chalk-soft">Let them download the RAW files</span>
            </label>
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              {g.peekDownloads ? `On: they can download every file in Sneak peek${f?.peek?.count != null ? ` (${count(f.peek.count, "file")})` : ""} from their gallery, paid or not.` : "Off: they only see the sneak peek. Turn on when they buy the RAW files."}
            </p>
            {g.peekDownloads && !closed && (
              <>
                <p className={styles.contactActions}>
                  <button type="button" className={styles.smallButton} disabled={busy !== null || g.stage === "new"} onClick={() => run("raw", () => api.galleryAction(lead.reference, { action: "raw-ready" }), "Sent: their RAW files are ready to download.")}>
                    {busy === "raw" ? "Sending…" : "Email them: your RAW files are ready"}
                  </button>
                </p>
                <p className={cn(styles.hintSmall, "chalk-soft")}>
                  {g.stage === "new" ? "Their gallery opens when you email the sneak peek (or deliver). They can download right away then." : g.raw.readyAt ? `Last sent ${day(g.raw.readyAt)}.` : "Tells them their files are ready, with a button to their gallery."}
                </p>
              </>
            )}
            {delivered && !closed && (
              <>
                <p className={cn(styles.hintSmall, "chalk-soft")}>{fin?.closesAt ? `Open until ${day(fin.closesAt)}.` : ""}</p>
                <p className={styles.contactActions}>
                  <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("more", () => api.galleryAction(lead.reference, { action: "more-days" }), "30 more days added.")}>
                    {busy === "more" ? "Saving…" : "Add 30 more days"}
                  </button>
                </p>
              </>
            )}
          </div>
        </details>
      )}
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, styles.galleryNote, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
