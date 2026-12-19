"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { bookingRules } from "@/config/booking";
import { todayInZone } from "@/lib/booking/timezone";
import { deliveryDue, monthDay } from "@/lib/todo/rules";
import { useCatalog } from "@/components/providers/CatalogProvider";
import type { AdminApi } from "@/lib/admin/client";
import { isRaw } from "@/lib/gallery/names";
import type { AdminGalleryView, ClientFolderChoice, ClientGalleryView, TestFamily } from "@/lib/gallery/types";
import type { Lead } from "@/lib/leads/types";
import { formatMoney } from "@/lib/pricing/engine";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";
import { localePath } from "@/i18n/path";
import { saveDraft } from "@/lib/gallery/preview-draft";
import DownloadPicks from "./DownloadPicks";
import PhotoOrder from "./PhotoOrder";
import { smsHref } from "./contact-links";

/* Client gallery (brief 09): the Settings switch and the family's folder and gallery on their card. */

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

const photos = (n: number) => (n === 0 ? "No photos yet. Drop the sneak peek pictures in this folder." : `${n} ${n === 1 ? "photo" : "photos"} found`);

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

type GalleryStep = "peek" | "picks" | "deliver" | "raw";
const STEP_LABEL: Record<GalleryStep, string> = { peek: "Sneak peek", picks: "Picks", deliver: "Deliver", raw: "RAW" };

/** Where this family's gallery is now: the step it opens on (owner, Dec 16, Layout A). */
function currentStep(g: AdminGalleryView, peekBox: boolean): GalleryStep {
  if (g.finalOnly || g.stage === "editing" || g.stage === "final" || g.stage === "closed") return "deliver";
  if (g.stage === "peek") return g.limit.full ? "deliver" : "picks";
  return peekBox ? "peek" : "deliver";
}

/** Under each step's name: done, now, waiting… */
function stepState(s: GalleryStep, g: AdminGalleryView, now: GalleryStep): string {
  if (s === "peek") return g.sneakPeekSentAt ? "✓ Sent" : s === now ? "Now" : "";
  if (s === "picks") return g.limit.full ? "Not needed" : g.picksSentAt ? "✓ In" : g.stage === "peek" ? "Waiting" : "";
  if (s === "deliver") return g.final.deliveredAt && (g.stage === "final" || g.stage === "closed") ? "✓ Sent" : s === now ? "Now" : "";
  return g.raw.readyAt ? "✓ Sent" : g.peekDownloads ? "On" : "Off";
}

/** The to-do for this family's gallery, on top of its steps (the same one To do shows). */
function galleryTodo(g: AdminGalleryView, lead: Lead): { text: string; tag: string | null; urgent: boolean; calendar: boolean } | null {
  const tz = bookingRules.timeZone;
  if (g.stage === "editing" && g.picksSentAt && !g.final.deliveredAt) {
    const sent = g.picks.filter((p) => p.sent).length;
    const w = deliveryDue(todayInZone(tz, new Date(g.picksSentAt)), todayInZone(tz));
    return { text: `To do: deliver ${sent === 1 ? "1 photo" : `${sent} photos`} by ${monthDay(w.due)}`, tag: w.tag, urgent: w.urgent, calendar: true };
  }
  if (g.stage === "new" && !g.finalOnly && lead.after?.ended) return { text: "To do: send the sneak peek", tag: null, urgent: false, calendar: false };
  if (g.stage === "peek" && !g.limit.full) return { text: "Waiting for their picks. Your delivery to-do starts when they send them.", tag: null, urgent: false, calendar: false };
  return null;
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

/**
 * The family's card, "After the Session": their OneDrive folder; with the switch on, the sneak peek (folder, photo
 * count, how many they can choose, the watermark, "Full edited gallery", "Email the sneak peek"), their picks, "3 · Deliver"
 * (with "Let them download the finished photos") and "RAW files" (let them download the sneak peek, owner Dec 15). `peek` and
 * `galleryEmail` are the card's own send flows (its "the session hasn't happened yet" check and its error line);
 * `onMode` tells the card to hide the Pixieset boxes; `onLead` refreshes the card after an action. A family whose
 * sneak peek already went out with a Pixieset link finishes on Pixieset (owner, Dec 4: nobody gets half of each), unless
 * the owner presses "Deliver on the new site instead" (owner, Dec 5): then only "Deliver" shows, and they don't choose.
 */
export function ClientGalleryBoxes({
  lead,
  api,
  onMode,
  onLead,
  peek,
  galleryEmail,
}: {
  lead: Lead;
  api: AdminApi;
  onMode: (galleryMode: boolean) => void;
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
  const [cover, setCover] = useState<string | null>(null);
  const [famNote, setFamNote] = useState("");
  // the saved note, or before delivery the one written for them (owner, Dec 17): the box only takes it when it changes,
  // so saving another switch doesn't undo what the owner typed
  const noteFrom = useRef<string | null>(null);
  const coverFrom = useRef<string | null | undefined>(undefined);
  const [againIn, setAgainIn] = useState<"en" | "es">(lead.locale ?? "en");
  // the step bar (owner, Dec 16): one step at a time, opening on where the gallery is now
  const [step, setStep] = useState<GalleryStep | null>(null);
  const stepsRef = useRef<HTMLDivElement>(null);
  const id = `folder-${lead.reference}`;
  // their sneak peek went out with a Pixieset link (before the switch was on): they finish on Pixieset, unless the owner
  // chose to deliver their finished photos here
  const onPixieset = (v: ClientGalleryView) => Boolean(lead.after?.sessionDone?.status === "sent" && v.gallery && !v.gallery.sneakPeekSentAt && !v.gallery.finalOnly);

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
    onMode(Boolean(v.enabled && v.gallery && (v.folder.state === "made" || v.folder.state === "linked") && !onPixieset(v)));
    // the step bar opens on where the gallery is when it first shows, and stays put while the owner works in it
    const gal = v.enabled && !onPixieset(v) ? v.gallery : null;
    if (gal) setStep((s) => s ?? currentStep(gal, !gal.finalOnly));
  };
  const arrivedFor = useRef(false);
  useEffect(() => {
    if (!view || arrivedFor.current) return;
    arrivedFor.current = true;
    if (new URLSearchParams(window.location.search).get("open") === "gallery") stepsRef.current?.scrollIntoView({ block: "start" });
  }, [view]);
  /** After a send that failed half way (delivered, email not sent), the card still shows what happened. */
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loads once per family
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
  const pixieset = view ? onPixieset(view) : false;
  const g = pixieset ? null : (view?.gallery ?? null);
  const hasFolder = f?.state === "made" || f?.state === "linked";
  const finalOnly = Boolean(g?.finalOnly);
  // "1 · Sneak peek" holds "Change folder"; without it (Pixieset families, switch off) the folder box does
  const peekBox = Boolean(view?.enabled && !pixieset && !finalOnly);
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
  // "Reopen sneak peek" (owner, Dec 18: a family picked the wrong ones): they change their picks and send them again
  const reopen = () => void run("unlock", () => api.galleryAction(lead.reference, { action: "unlock" }), "Sneak peek reopened: they can change their picks and send them again. Text them so they know. The new ones go into Their picks updated.");
  const reopenButton = (
    <button type="button" className={styles.smallButton} disabled={busy !== null || !sent.length} onClick={reopen}>
      {busy === "unlock" ? "Reopening…" : "Reopen sneak peek"}
    </button>
  );
  // after delivery (owner, Dec 18): their finished photos stay, and the owner says how many more they can choose
  const moreCount = Number(moreText) || 0;
  const reopenMore = () =>
    void run("reopen-more", () => api.galleryAction(lead.reference, { action: "reopen-more", count: moreCount }), `Sneak peek reopened: their gallery now lets them choose ${moreCount === 1 ? "1 more photo" : `${moreCount} more photos`}. Text them so they know.`);
  const moreBox = (where: string) => (
    <>
      <label htmlFor={`${id}-more-${where}`} className={cn(styles.label, "chalk-soft")}>Picked the wrong ones? How many more can they choose?</label>
      <input id={`${id}-more-${where}`} className={styles.input} inputMode="numeric" maxLength={3} autoComplete="off" value={moreText} onChange={(e) => setMoreText(e.target.value.replace(/\D/g, ""))} />
      <p className={styles.contactActions}>
        <button type="button" className={styles.smallButton} disabled={busy !== null || moreCount < 1} onClick={reopenMore}>
          {busy === "reopen-more" ? "Reopening…" : "Reopen sneak peek"}
        </button>
      </p>
      <p className={cn(styles.hintSmall, "chalk-soft")}>
        Their finished photos stay. Their gallery says &ldquo;You can choose {moreCount || "N"} more&rdquo; and opens their sneak peek{g?.watermark ? ", with the watermark" : " (the watermark is off: turn it on in 1 · Sneak peek)"}. What they send goes into a new folder in OneDrive, &ldquo;New picks&rdquo;, next to Their picks: those are the ones to edit.
      </p>
    </>
  );
  const included = g?.picks.filter((p) => !p.extra) ?? [];
  const askLine = g && secondAskLine(g);
  const missingCopies = g?.picksFolder?.count != null && g.picksFolder.count < sent.filter((p) => !p.late).length;
  // after delivery (owner, Dec 18): what they choose goes into New picks, the ones to edit now
  const newPicks = g?.final.pending ?? 0;
  const missingNew = g?.newPicksFolder?.count != null && newPicks > 0 && g.newPicksFolder.count < newPicks;
  const limitDirty = (limitText.trim() || null) !== (g?.limit.owner != null ? String(g.limit.owner) : null);
  const can: Record<GalleryStep, boolean> = {
    peek: Boolean(peekBox && view),
    picks: Boolean(view?.enabled && hasFolder && g && g.stage !== "new" && !finalOnly),
    deliver: Boolean(view?.enabled && hasFolder && g && fin && (g.stage !== "new" || finalOnly || g.limit.full)),
    raw: Boolean(view?.enabled && hasFolder && g),
  };
  const stepBar = Boolean(view?.enabled && g && !pixieset);
  const now = g ? currentStep(g, peekBox) : "peek";
  const steps: GalleryStep[] = finalOnly ? ["deliver", "raw"] : ["peek", "picks", "deliver", "raw"];
  const shown = step && can[step] ? step : can[now] ? now : steps.find((s) => can[s]);
  const showStep = (s: GalleryStep) => !stepBar || shown === s;
  const todo = g && stepBar ? galleryTodo(g, lead) : null;
  return (
    <div className={styles.ownerBookForm}>
      <div className={styles.adminReschedule}>
        <p className={cn(styles.h3, "chalk-soft")}>Client folder</p>
        {!view && <p className={cn(styles.hintSmall, "chalk-soft")}>{loadError ? `Couldn't check the folder: ${loadError}` : "Checking OneDrive…"}</p>}
        {f && hasFolder && (
          <>
            <p className={cn(styles.hintSmall, "chalk-soft")}>{f.state === "made" ? "✓ Made when the booking was confirmed" : "✓ Linked to a folder in OneDrive"}</p>
            <p className={cn(styles.leadMeta, "chalk-soft")}>OneDrive › Tiny Humans/Clients/{f.name}</p>
            <ul className={styles.historyList} aria-label={`Folders inside ${f.name}`}>
              <li><b className="chalk-soft">Sneak peek</b></li>
              <li><b className="chalk-soft">Finished pictures</b></li>
              {view?.gallery?.video && <li><b className="chalk-soft">Finalized video</b></li>}
              {g?.picksFolder && <li><b className="chalk-soft">Their picks</b></li>}
              {g?.newPicksFolder && <li><b className="chalk-soft">{g.newPicksFolder.name}</b></li>}
            </ul>
            {(f.webUrl || (!peekBox && view?.connected)) && (
              <p className={styles.contactActions}>
                {f.webUrl && <a className={styles.smallButton} href={f.webUrl} target="_blank" rel="noopener noreferrer">Open in OneDrive</a>}
                {!peekBox && pickButton}
              </p>
            )}
          </>
        )}
        {f && !hasFolder && (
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
                {!peekBox && pickButton}
              </p>
            )}
          </>
        )}
        {f && hasFolder && f.error && <p className={cn(styles.hintSmall, "chalk-soft")}>{f.error}</p>}
        {!peekBox && pickList}
      </div>

      {stepBar && g && (
        <div ref={stepsRef} className={styles.galleryTop} id={`gallery-${lead.reference}`}>
          <div className={styles.steps} role="group" aria-label="Gallery steps">
            {steps.map((s) => (
              <button key={s} type="button" className={styles.step} aria-pressed={shown === s} disabled={!can[s]} onClick={() => setStep(s)}>
                <span className={styles.stepState}>{stepState(s, g, now)}</span>
                <span>{STEP_LABEL[s]}</span>
              </button>
            ))}
          </div>
          {todo && (
            <div className={cn(styles.todoStrip, todo.urgent && styles.todoStripUrgent)}>
              <p className="chalk-soft">{todo.text}</p>
              {todo.tag && <span className={styles.todoTag}>{todo.tag}</span>}
              {todo.calendar && (
                <a className={styles.smallButton} href={`/api/admin/todos/calendar?reference=${encodeURIComponent(lead.reference)}`} aria-label="Add the delivery to your calendar">
                  Add to calendar
                </a>
              )}
            </div>
          )}
        </div>
      )}
      {lead.test && g && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>Test family</p>
          <label className={styles.toggle}>
            <input type="checkbox" checked={g.balance.paid} disabled={busy !== null} onChange={(e) => run("test-paid", () => api.galleryAction(lead.reference, { action: "test-paid", on: e.target.checked }), e.target.checked ? "Pretending they paid: downloads open and the logo comes off." : "Back to not paid.")} />
            <span className="chalk-soft">Pretend they paid</span>
          </label>
          <p className={cn(styles.hintSmall, "chalk-soft")}>No money moves. Don&apos;t press the Pay button in the test emails: that one is a real card payment. When you&apos;re done, press Delete Lead at the bottom of this card.</p>
        </div>
      )}

      {view?.enabled && pixieset && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.hintSmall, "chalk-soft")}>Their sneak peek went out with a Pixieset link. They can finish on Pixieset (the boxes below), or get their finished photos on the new site. They chose on Pixieset, so the new site doesn&apos;t ask them to choose again.</p>
          <p className={styles.contactActions}>
            <button type="button" className={styles.smallButton} disabled={busy !== null || !hasFolder} onClick={() => run("final-only", () => api.galleryAction(lead.reference, { action: "final-only", on: true }), "Saved. Export the edited photos into Finished pictures, then press Deliver below.")}>
              {busy === "final-only" ? "Saving…" : "Deliver on the new site instead"}
            </button>
          </p>
          {!hasFolder && <p className={cn(styles.hintSmall, "chalk-soft")}>Their folder isn&apos;t there yet: make it (or pick one) above first.</p>}
        </div>
      )}
      {peekBox && view && showStep("peek") && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>1 · Sneak peek</p>
          <p className={cn(styles.leadMeta, "chalk-soft")}>{hasFolder ? `Folder: Clients/${f!.name}/Sneak peek` : "No folder yet."}</p>
          <p className={styles.contactActions}>
            {hasFolder && f!.peek?.webUrl && (
              <a className={styles.smallButton} href={f!.peek.webUrl} target="_blank" rel="noopener noreferrer">Open in OneDrive</a>
            )}
            {pickButton}
          </p>
          {pickList}
          {hasFolder && <p className={cn(styles.leadLine, "chalk-soft")}>{f!.peek?.count == null ? "Couldn't count the photos right now." : photos(f!.peek.count)}</p>}
          {hasFolder && g && (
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
                <input type="checkbox" checked={g.watermark} disabled={busy !== null} onChange={(e) => run("watermark", () => api.galleryAction(lead.reference, { action: "watermark", on: e.target.checked }), e.target.checked ? "Watermark on." : "Watermark off: their sneak peek shows plain photos (still no downloads).")} />
                <span className="chalk-soft">Watermark in the middle</span>
              </label>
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
                {g.limit.fullBought
                  ? "They bought it on the extras page."
                  : g.limit.full
                    ? "You can skip the sneak peek: export every edited photo into Finished pictures, then deliver below. They can download all of them."
                    : "Turn on when they get every photo edited (paid by text, cash, or a gift). Families who buy it on the extras page get it by themselves."}
              </p>
              {g.sneakPeekSentAt && <p className={cn(styles.hintSmall, "chalk-soft")}>✓ Sneak peek emailed {day(g.sneakPeekSentAt)}.</p>}
              {peek.can && (
                <p className={styles.contactActions}>
                  <button
                    type="button"
                    className={styles.smallButton}
                    disabled={peek.busy || busy !== null || limitDirty}
                    onClick={() =>
                      peek.send(async () => {
                        const r = await api.galleryAction(lead.reference, { action: "sneak-peek" });
                        show(r.view);
                        return r.lead;
                      })
                    }
                  >
                    {peek.busy ? "Sending…" : lead.after?.sessionDone ? "Try again: email the sneak peek" : "Email the sneak peek"}
                  </button>
                </p>
              )}
              {peek.can && <p className={cn(styles.hintSmall, "chalk-soft")}>Sends the thank-you with &ldquo;choose your {g.limit.total} favorites&rdquo;; the button opens their gallery.</p>}
            </>
          )}
        </div>
      )}

      {can.picks && g && showStep("picks") && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>2 · Their picks</p>
          <p className={cn(styles.leadLine, "chalk-soft")}>
            {g.limit.full
              ? g.limit.fullBought ? "Full gallery bought: they don't choose." : "Full edited gallery: they don't choose."
              : g.picks.length
                ? `${g.picks.length} of ${g.limit.total} chosen${sent.length === g.picks.length ? (g.picksSentAt ? `, sent ${day(g.picksSentAt)}` : ", sent") : `, ${sent.length} sent`}`
                : "No picks yet."}
          </p>
          {included.length > 0 && <Thumbs picks={included.slice(0, 12)} more={included.length - 12} />}
          <BoughtExtras g={g} copied={Boolean(g.picksFolder) && !missingCopies} />
          {askLine && <p className={cn(styles.leadLine, "chalk-soft")}>{askLine}</p>}
          {g.picksFolder && (
            <p className={cn(styles.hintSmall, "chalk-soft")}>
              {missingCopies ? `${g.picksFolder.count} of ${sent.length} copied into OneDrive › Clients/${f!.name}/${g.picksFolder.name} so far.` : `✓ Copied into OneDrive › Clients/${f!.name}/${g.picksFolder.name}`}
            </p>
          )}
          {g.picksFolder?.again && <p className={cn(styles.leadLine, "chalk-soft")}>They chose again on {day(g.picksFolder.again)}. These are the new ones: you can trash the older picks folder in OneDrive.</p>}
          {g.newPicksFolder && (
            <p className={cn(styles.leadLine, "chalk-soft")}>
              {!newPicks
                ? `Their last new picks are in OneDrive › Clients/${f!.name}/${g.newPicksFolder.name}.`
                : missingNew
                  ? `${g.newPicksFolder.count} of ${newPicks} new picks copied into OneDrive › Clients/${f!.name}/${g.newPicksFolder.name} so far.`
                  : `✓ ${newPicks === 1 ? "1 new pick" : `${newPicks} new picks`} since delivery, in OneDrive › Clients/${f!.name}/${g.newPicksFolder.name}: those are the ones to edit.`}
            </p>
          )}
          <p className={styles.contactActions}>
            {sent.length > 0 && <DownloadPicks reference={lead.reference} folderName={f?.name ?? lead.parentName} ids={sent.map((p) => p.id)} />}
            {g.picksFolder?.webUrl && (
              <a className={styles.smallButton} href={g.picksFolder.webUrl} target="_blank" rel="noopener noreferrer">Open {g.picksFolder.name}</a>
            )}
            {g.newPicksFolder?.webUrl && (
              <a className={styles.smallButton} href={g.newPicksFolder.webUrl} target="_blank" rel="noopener noreferrer">Open {g.newPicksFolder.name}</a>
            )}
            {sent.length > 0 && (missingCopies || missingNew || !g.picksFolder) && (
              <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("copy", () => api.galleryAction(lead.reference, { action: "copy" }), "Copying into their picks folder. OneDrive takes a few seconds.")}>
                {busy === "copy" ? "Copying…" : "Copy again"}
              </button>
            )}
            {!delivered && reopenButton}
          </p>
          {delivered && !closed && !g.limit.full && moreBox("picks")}
          <p className={cn(styles.hintSmall, "chalk-soft")}>When they send their picks, the site copies those photos into a &ldquo;Their picks&rdquo; folder in their OneDrive folder. On your Mac, open it and drag them into Photoshop, or tap Download their picks (no OneDrive needed: one zip with Chrome or Edge on a computer). Picked the wrong ones? Reopen sneak peek lets them change their picks and send them again; the new ones go into &ldquo;Their picks updated&rdquo;. After delivery, what they choose goes into &ldquo;New picks&rdquo;.</p>
        </div>
      )}

      {can.deliver && g && fin && showStep("deliver") && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>{finalOnly ? "Deliver on the new site" : "3 · Deliver"}</p>
          {finalOnly && <p className={cn(styles.hintSmall, "chalk-soft")}>Their sneak peek and picks were on Pixieset, so their gallery shows only the finished photos.</p>}
          {finalOnly && !delivered && (
            <p className={styles.contactActions}>
              <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("final-only", () => api.galleryAction(lead.reference, { action: "final-only", on: false }), "Back to Pixieset: its boxes are below.")}>
                {busy === "final-only" ? "Saving…" : "Back to Pixieset"}
              </button>
            </p>
          )}
          <p className={cn(styles.leadMeta, "chalk-soft")}>
            Folder: Clients/{f!.name}/Finished pictures · {fin.count == null ? "couldn't count the photos" : fin.count === 1 ? "1 photo found" : `${fin.count} photos found`}
          </p>
          {(fin.webUrl || fin.photos.length > 0) && (
            <p className={styles.contactActions}>
              {fin.webUrl && <a className={styles.smallButton} href={fin.webUrl} target="_blank" rel="noopener noreferrer">Open in OneDrive</a>}
              {/* their gallery as they get it, with the cover and note on this card (owner, Dec 17) */}
              {fin.photos.length > 0 && (
                <a className={styles.smallButton} href={`${localePath("/gallery/preview", lead.locale ?? "en")}?b=${encodeURIComponent(lead.reference)}`} target="_blank" rel="noopener" onClick={() => saveDraft({ reference: lead.reference, cover, note: famNote, at: Date.now() })}>
                  See what they see
                </a>
              )}
            </p>
          )}
          {g.video && (
            <>
              <p className={cn(styles.leadMeta, "chalk-soft")}>
                Video: Clients/{f!.name}/Finalized video · {!g.video.files ? "couldn't check it" : g.video.files.length === 0 ? "no video yet" : g.video.files.length === 1 ? "1 video found" : `${g.video.files.length} videos found`}
              </p>
              {g.video.webUrl && (
                <p className={styles.contactActions}>
                  <a className={styles.smallButton} href={g.video.webUrl} target="_blank" rel="noopener noreferrer">Open the video folder</a>
                </p>
              )}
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
          )}
          {fin.count === 0 && <p className={cn(styles.hintSmall, "chalk-soft")}>{g.limit.full ? "Full edited gallery: export every edited photo (JPG) into Finished pictures; they show up here." : "Export the edited photos (JPG) into Finished pictures; they show up here."}</p>}
          {!g.limit.full && fin.count != null && fin.count > 0 && fin.count < sent.length && (
            <p className={cn(styles.error, "chalk-soft")}>They picked {sent.length}; {fin.count} {fin.count === 1 ? "is" : "are"} in Finished pictures. You can still deliver.</p>
          )}
          {fin.photos.length > 0 && (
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
          )}
          <p className={cn(styles.hintSmall, "chalk-soft")}>{balanceLine(g.balance, g.finalDownloads)}</p>
          {!closed && (
            <label className={styles.toggle}>
              <input type="checkbox" checked={g.finalDownloads} disabled={busy !== null} onChange={(e) => run("final-downloads", () => api.galleryAction(lead.reference, { action: "final-downloads", on: e.target.checked }), e.target.checked ? "Downloads on: they can download their photos once they've paid." : "Downloads off: their gallery is view only, even after they pay.")} />
              <span className="chalk-soft">Let them download the finished photos</span>
            </label>
          )}
          {!closed && (
            <label className={styles.toggle}>
              <input type="checkbox" checked={g.finalWatermark && !paidUp} disabled={busy !== null || paidUp} onChange={(e) => run("final-watermark", () => api.galleryAction(lead.reference, { action: "final-watermark", on: e.target.checked }), e.target.checked ? "Watermark on: until they pay, their photos show your logo in the middle." : "Watermark off: their photos show clean (downloads still wait until they pay).")} />
              <span className="chalk-soft">Watermark until they pay</span>
            </label>
          )}
          {!closed && paidUp && <p className={cn(styles.hintSmall, "chalk-soft")}>They&apos;ve paid, so their photos show no watermark.</p>}
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {closed && fin.closesAt
              ? `Closed ${day(fin.closesAt)}. They see "This gallery is closed" and how to reach you.`
              : delivered && fin.closesAt
                ? `✓ Delivered ${day(fin.deliveredAt!)}. Open until ${day(fin.closesAt)}. The reminder email goes out 7 days before.`
                : "Open 90 days after you deliver, with a reminder email 7 days before it closes."}
          </p>
          {delivered && (
            <p className={styles.contactActions}>
              <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("more", () => api.galleryAction(lead.reference, { action: "more-days" }), closed ? "Open again for 30 days: they can sign in again. Let them know, or press Email the family." : "30 more days added.")}>
                {busy === "more" ? "Saving…" : closed ? "Open 30 more days" : "Add 30 more days"}
              </button>
              {/* their gallery's address, in their language (owner, Dec 17: "I don't see it anywhere") */}
              {!closed && (
                <>
                  <a className={styles.smallButton} href={smsHref(lead.phone, g.link.sms)}>Text gallery link</a>
                  <button type="button" className={styles.smallButton} onClick={() => void copyLink(g.link.url)}>Copy gallery link</button>
                </>
              )}
            </p>
          )}
          {closed ? null : !delivered ? (
            <>
              <p className={styles.contactActions}>
                <button type="button" className={styles.smallButton} disabled={busy !== null || galleryEmail.busy || !fin.count} onClick={() => run("deliver", () => api.galleryAction(lead.reference, { action: "deliver", email: false, cover, note: famNote }), "Delivered without an email: their gallery shows the finished photos.")}>
                  {busy === "deliver" ? "Saving…" : "Save without emailing"}
                </button>
                <button type="button" className={cn(styles.smallButton, styles.primarySmall)} disabled={busy !== null || galleryEmail.busy || !fin.count} onClick={deliverWithEmail}>
                  {galleryEmail.busy ? "Delivering…" : "Deliver and email the family"}
                </button>
              </p>
              {/* while editing, a family that picked the wrong ones (owner, Dec 18) */}
              {g.stage === "editing" && !finalOnly && !g.limit.full && sent.length > 0 && (
                <>
                  <p className={cn(styles.hintSmall, "chalk-soft")}>Picked the wrong ones? Reopen their sneak peek: they change their picks and send them again.</p>
                  <p className={styles.contactActions}>{reopenButton}</p>
                </>
              )}
            </>
          ) : (
            <>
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
                <button type="button" className={styles.smallButton} disabled={busy !== null} onClick={() => run("extras", () => api.galleryAction(lead.reference, { action: "extras-ready" }), "Sent: their extra photos are ready.")}>
                  {busy === "extras" ? "Sending…" : "Email them: your extra photos are ready"}
                </button>
              </p>
              <p className={cn(styles.hintSmall, "chalk-soft")}>
                {fin.pending ? `They sent ${fin.pending} extra ${fin.pending === 1 ? "photo" : "photos"} to edit${g.newPicksFolder ? ` (in ${g.newPicksFolder.name})` : ""}. ` : ""}After you add extra photos to Finished pictures, they show up in their gallery; this button tells them.
                {fin.extrasReadyAt ? ` Last sent ${day(fin.extrasReadyAt)}.` : ""}
              </p>
              {!finalOnly && !g.limit.full && moreBox("deliver")}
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
            </>
          )}
        </div>
      )}
      {can.raw && g && showStep("raw") && (
        <div className={styles.adminReschedule}>
          <p className={cn(styles.h3, "chalk-soft")}>RAW files</p>
          <p className={cn(styles.leadMeta, "chalk-soft")}>
            The original files in Clients/{f!.name}/Sneak peek{f!.peek?.count != null ? ` · ${f!.peek.count === 1 ? "1 file" : `${f!.peek.count} files`}` : ""}
          </p>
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
            {g.peekDownloads ? "On: they can download every sneak peek file from their gallery, paid or not." : "Off: they only see the sneak peek. Turn on when they buy the RAW files."}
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
        </div>
      )}
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
