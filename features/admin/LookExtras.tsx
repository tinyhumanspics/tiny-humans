"use client";

import { useState } from "react";
import { extraLooksOf, type LookId } from "@/config/props";
import ChalkDoodle, { type DoodleShape } from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import type { AdminApi } from "@/lib/admin/client";
import { propNames } from "@/lib/booking/backdrop-names";
import type { Lead } from "@/lib/leads/types";
import { addMinutes, formatTimeLabel } from "@/lib/booking/dates";
import { formatMoney } from "@/lib/pricing/engine";
import { cn } from "@/lib/cn";
import AdminDialog from "./AdminDialog";
import styles from "./Admin.module.css";
import picker from "@/features/booking/backdrops/BackdropPicker.module.css";
import en from "@/messages/en.json";

const DOODLES: Record<LookId, DoodleShape> = { wrap: "wrap", nest: "basket", swing: "swing", bed: "bed" };
const NAMES = en.bookingFlow.details.props.names;
const WHAT = en.bookingFlow.details.props.what;

type Change = { props?: string[]; photos?: number; candid?: boolean; title: string };

/** The drawings: a bundle with props, or Tiny Life at Home (no posed looks) while looks are on or some were added. */
function looksShown(lead: Lead): boolean {
  const x = lead.lookExtras;
  return (x?.choices.length ?? 0) > 0 && ((lead.propsAllowed ?? 0) > 0 || Boolean(x?.offer) || (lead.backdrops?.props.length ?? 0) > 0);
}
/** Something to add here: looks, extra photos or candid photos (the lead's Extras tab shows only then). */
export function hasLookExtras(lead: Lead): boolean {
  const x = lead.lookExtras;
  return Boolean(x && lead.after?.payment && (looksShown(lead) || x.photoCents !== null || x.photos || x.candid));
}

/**
 * Looks & extras in the lead's Extras tab (owner, Dec 15; its own tab Dec 20): the family's props as the same drawings they see (yellow =
 * chosen; past the included ones = extra looks, $75 with 5 photos each; on Tiny Life at Home all four looks, Cozy Wrap
 * too, each one an extra look) and edited photos to add one at a time, at the
 * gallery's price per extra photo. Candid photos (owner, Dec 16): the Tiny Life add-on on or off, which makes the
 * session (and the calendar event) longer or shorter. Every change asks first and says what the pay link charges after.
 */
export default function LookExtras({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const x = lead.lookExtras;
  const pay = lead.after?.payment;
  const included = lead.propsAllowed ?? 0;
  const saved = lead.backdrops?.props ?? [];
  const [photos, setPhotos] = useState(x?.photos ?? 0);
  const [asking, setAsking] = useState<Change | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const choices = x?.choices ?? [];
  const showLooks = looksShown(lead);
  const candid = x?.candid ?? null;
  if (!x || !pay || !hasLookExtras(lead)) return null;

  const offer = x.offer;
  const most = offer ? choices.length : Math.max(included, saved.length);
  const looksCents = (props: number) => (offer ? extraLooksOf(props, included) * offer.priceCents : x.looksCents);
  const photosCents = (n: number) => n * (x.photoCents ?? 0);
  const candidCents = (c: Change) => (c.candid === undefined || !candid ? 0 : c.candid ? candid.priceCents : -candid.priceCents);
  const changeCents = (c: Change) => (c.props ? looksCents(c.props.length) - x.looksCents : 0) + (c.photos !== undefined ? photosCents(c.photos) - photosCents(x.photos) : 0) + candidCents(c);
  // the session's time with candid photos on or off ("3:00 PM to 5:45 PM")
  const span = (end: string) => `${formatTimeLabel(lead.start)} to ${formatTimeLabel(end)}`;
  const candidEnd = (on: boolean) => (candid ? addMinutes(lead.end, on ? candid.minutes : -candid.minutes) : lead.end);
  // what the pay link charges now and after (paid in full: just the extras still owed)
  const paid = pay.status === "paid";
  const nowCents = paid ? pay.extrasOwedCents : pay.amountCents;

  const tap = (id: string) => {
    setNote(null);
    setErr(null);
    let next: string[];
    let title: string;
    if (saved.includes(id)) {
      next = saved.filter((p) => p !== id);
      title = saved.length > included ? `Remove ${NAMES[id as LookId]}? It's one of their extra looks.` : `Remove ${NAMES[id as LookId]} from their looks?`;
    } else if (saved.length < included) {
      next = [...saved, id];
      title = `Add ${NAMES[id as LookId]} to their looks?`;
    } else if (saved.length < most) {
      next = [...saved, id];
      title = `Add ${NAMES[id as LookId]} as an extra look?`;
    } else {
      next = [...saved.slice(1), id];
      title = `Use ${NAMES[id as LookId]} instead of ${NAMES[saved[0] as LookId]}?`;
    }
    setAsking({ props: next, title });
  };
  const askPhotos = () => {
    setNote(null);
    setErr(null);
    const diff = photos - x.photos;
    setAsking({ photos, title: diff > 0 ? `Add ${diff} extra photo${diff === 1 ? "" : "s"}?` : `Take off ${-diff} extra photo${diff === -1 ? "" : "s"}?` });
  };
  const askCandid = () => {
    if (!candid) return;
    setNote(null);
    setErr(null);
    setAsking({ candid: !candid.on, title: candid.on ? "Take off candid photos?" : "Add candid photos?" });
  };
  const confirm = async () => {
    if (!asking) return;
    setBusy(true);
    setErr(null);
    try {
      const updated =
        asking.candid !== undefined
          ? await api.saveCandid(lead.reference, asking.candid)
          : await api.saveLookExtras(lead.reference, { ...(asking.props ? { props: asking.props } : {}), ...(asking.photos !== undefined ? { photos: asking.photos } : {}) });
      onUpdated(updated);
      setPhotos(updated.lookExtras?.photos ?? 0);
      setNote(asking.candid !== undefined ? `Saved. Their session is now ${span(updated.end)}, in your calendar too.` : "Saved. Their pay link charges the new amount.");
      setAsking(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Couldn't save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const extraLooks = Math.max(0, saved.length - included);
  const diff = asking ? changeCents(asking) : 0;
  const after = nowCents + diff;
  const id = `look-extras-${lead.reference}`;
  return (
    <div className={styles.history}>
      <p className={cn(styles.h3, "chalk-soft")}>Looks &amp; extras</p>
      {showLooks && (
        <>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {included > 0 ? `Cozy Wrap, then ${included === 1 ? "1 prop" : `${included} props`} included.` : "No posed looks included. Add any of these as a look."}
            {offer ? ` Each extra look is ${formatMoney(offer.priceCents)} with ${offer.photos} more photos.` : " Extra looks are off for this bundle (turn them on in Pricing)."}
            {" "}Tap a drawing to change it.
          </p>
          <div role="group" aria-label={included > 0 ? "Their props" : "Their looks"} className={cn(picker.grid, choices.length > 3 ? picker.lookGrid : picker.propGrid)}>
            {choices.map((p) => {
              const on = saved.includes(p);
              return (
                <button key={p} type="button" aria-pressed={on} className={cn(picker.item, on && picker.on)} disabled={busy} onClick={() => tap(p)}>
                  <span className={cn(picker.swatch, picker.prop)} aria-hidden="true">
                    <ChalkDoodle name={DOODLES[p]} size={40} color={on ? "var(--sun-yellow)" : "var(--chalk-white)"} strokeWidth={2.6} />
                  </span>
                  <span className={cn(picker.name, "chalk-soft")}>{NAMES[p]}</span>
                  <span className={cn(picker.what, "chalk-soft")}>{WHAT[p]}</span>
                </button>
              );
            })}
          </div>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {saved.length ? `Chosen: ${propNames(saved)}.` : "Not chosen yet."}
            {extraLooks > 0 ? ` ${extraLooks} extra look${extraLooks === 1 ? "" : "s"} on the pay link: ${formatMoney(x.looksCents)}.` : ""}
          </p>
        </>
      )}
      {x.photoCents !== null ? (
        <>
          <div className={styles.photoBarRight}>
            <span className="chalk-soft">Extra photos</span>
            <button type="button" className={styles.smallButton} aria-label="One photo less" disabled={busy || photos <= 0} onClick={() => setPhotos((n) => Math.max(0, n - 1))}>−</button>
            <span className="chalk-soft" aria-live="polite">{photos}</span>
            <button type="button" className={styles.smallButton} aria-label="One photo more" disabled={busy || photos >= 100} onClick={() => setPhotos((n) => n + 1)}>+</button>
            {photos !== x.photos && (
              <button type="button" className={cn(styles.smallButton, styles.smallButtonOn)} disabled={busy} onClick={askPhotos}>Save</button>
            )}
          </div>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {formatMoney(x.photoCents)} each (Pricing → Photo extras).{photos > 0 ? ` ${photos} × ${formatMoney(x.photoCents)} = ${formatMoney(photosCents(photos))}.` : ""} Their gallery lets them choose that many more.
          </p>
        </>
      ) : (
        <p className={cn(styles.hintSmall, "chalk-soft")}>To add photos here, set the price per extra photo in Pricing → Photo extras.</p>
      )}
      {candid && (
        <>
          <div className={styles.photoBarRight}>
            <span className="chalk-soft">{candid.on ? "Candid photos ✓" : "Candid photos"}</span>
            <button type="button" className={cn(styles.smallButton, !candid.on && styles.smallButtonOn)} aria-label={candid.on ? "Take off candid photos" : "Add candid photos"} disabled={busy} onClick={askCandid}>
              {candid.on ? "Take off" : "Add"}
            </button>
          </div>
          <p className={cn(styles.hintSmall, "chalk-soft")}>
            {formatMoney(candid.priceCents)} for {candid.photos} candid photos and a tiny movie, {candid.minutes} min longer.{" "}
            {candid.on ? `On their booking: ${span(lead.end)}.` : "Your calendar event gets longer too."}
          </p>
        </>
      )}
      {note && <p className={cn(styles.hintSmall, "chalk-soft")} role="status">{note}</p>}
      {err && !asking && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
      {asking && (
        <AdminDialog labelledBy={`${id}-t`} describedBy={`${id}-d`} onClose={() => (setAsking(null), setPhotos(x.photos), setErr(null))} busy={busy}>
          <h3 id={`${id}-t`} className={cn(styles.h3, "chalk")}>{asking.title}</h3>
          <p id={`${id}-d`} className={cn(styles.muted, "chalk-soft")}>
            {diff === 0
              ? "Nothing changes on their pay link."
              : paid && after < 0
                ? `They already paid in full, so their pay link charges nothing more. They paid ${formatMoney(-after)} more than the new total (refund it in Stripe if needed).`
                : paid
                  ? `They already paid in full. Their pay link will charge ${formatMoney(after)} for the extras${nowCents ? ` (now ${formatMoney(nowCents)})` : ""}.`
                : `Their pay link goes from ${formatMoney(nowCents)} to ${formatMoney(after)}.`}
            {asking.props && offer && extraLooksOf(asking.props.length, included) !== extraLooks ? ` Their photos: ${extraLooksOf(asking.props.length, included) > extraLooks ? "+" : "−"}${offer.photos * Math.abs(extraLooksOf(asking.props.length, included) - extraLooks)}.` : ""}
            {asking.candid !== undefined && candid
              ? ` Their photos: ${asking.candid ? "+" : "−"}${candid.photos}. Their session: ${span(lead.end)} → ${span(candidEnd(asking.candid))}, in your calendar too. No email goes to them, so text them the new time.`
              : ""}
          </p>
          {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
          <div className={styles.photoBar}>
            <button type="button" className={styles.smallButton} disabled={busy} onClick={() => (setAsking(null), setPhotos(x.photos), setErr(null))}>Cancel</button>
            <button type="button" className={cn(styles.smallButton, styles.smallButtonOn)} disabled={busy} onClick={confirm}>{busy ? "Saving…" : "Yes, I'm sure"}</button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
