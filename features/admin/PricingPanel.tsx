"use client";

import { isLifestyle, setupsOf } from "@/config/backdrops";
import { lookChoices } from "@/config/props";
import { useEffect, useState } from "react";
import AdminDialog from "./AdminDialog";
import type { AdminBundle, Bundle } from "@/lib/pricing/types";
import type { AdminApi } from "@/lib/admin/client";
import { activeOffer, formatMoney, MAX_OFFER_PERCENT, offerPercent, percentOffCents, toCents } from "@/lib/pricing/engine";
import QuickPrices from "./QuickPrices";
import OfferForAll from "./OfferForAll";
import type { DiscountCode } from "@/lib/pricing/types";
import { cleanCodeCategory, codeCategoryOptions, filterByCategory, NO_CATEGORY } from "@/lib/pricing/code-categories";
import type { BundleInput, CodeInput } from "@/lib/pricing/validation";
import { formatLongDate } from "@/lib/booking/dates";
import { todayInZone } from "@/lib/booking/timezone";
import { bookingRules, FAMILY_INCLUDED_PEOPLE } from "@/config/booking";
import { LANDING_PATH } from "@/config/landing";
import { site } from "@/config/site";
import { asksFamily } from "@/lib/booking/family";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { DEFAULT_DEPOSIT_CENTS } from "@/lib/deposit/types";
import type { ExtrasSettings } from "@/lib/photo-extras/types";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

type Note = { kind: "ok" | "error"; text: string } | null;
const errText = (e: unknown, f: string) => (e instanceof Error && e.message ? e.message : f);
const shortDate = (d: string) => formatLongDate(d).replace(/^\w+, /, "");

/** Owner area: bundles (names, prices, inclusions, offers) and discount codes. */
export default function PricingPanel({ api }: { api: AdminApi }) {
  const [bundles, setBundles] = useState<AdminBundle[] | null>(null);
  const [codes, setCodes] = useState<DiscountCode[]>([]);
  const [dbReady, setDbReady] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<AdminBundle | "new" | null>(null);
  const [editingCode, setEditingCode] = useState<DiscountCode | "new" | null>(null);
  // codes list filter by campaign category ("" = all codes)
  const [codeFilter, setCodeFilter] = useState("");
  const [note, setNote] = useState<Note>(null);
  /** A link with this code already on (owner, Dec 25): the ad page for ads, the request page for texts. */
  const copyCodeLink = async (code: string, page: "ad" | "book") => {
    const url = `${site.url.replace(/\/$/, "")}${page === "ad" ? LANDING_PATH : "/book"}?code=${encodeURIComponent(code)}`;
    try {
      await navigator.clipboard.writeText(url);
      setNote({ kind: "ok", text: `Link copied. It opens the ${page === "ad" ? "ad page" : "request page"} with ${code} already on: ${url}` });
    } catch {
      setNote({ kind: "error", text: `Couldn't copy it. Here's the link: ${url}` });
    }
  };
  const [confirm, setConfirm] = useState<{ title: string; text: string; action: () => Promise<void> } | null>(null);
  const today = todayInZone(bookingRules.timeZone);

  useEffect(() => {
    api.getPricing().then((p) => { setBundles(p.bundles); setCodes(p.codes); setDbReady(p.databaseConfigured); }).catch((e) => setError(errText(e, "Couldn't load pricing.")));
  }, [api]);

  const nameOf = (id: string) => bundles?.find((b) => b.id === id)?.name ?? id;

  return (
    <section className={styles.section} aria-labelledby="pricing-title">
      <h2 id="pricing-title" className={cn(styles.h2, "chalk")}>Bundles</h2>
      <p className={cn(styles.muted, "chalk-soft")}>Every price on the website, in booking, emails and Leads comes from here. Past bookings always keep the price they were booked at.</p>
      {!dbReady && <p className={cn(styles.bannerError, "chalk-soft")} role="alert">The database isn&apos;t connected yet, so changes can&apos;t be saved.</p>}
      {error && <p className={cn(styles.error, "chalk-soft")} role="alert">{error}</p>}
      {note && <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>{note.text}</p>}

      {bundles && (
        <>
          <OfferForAll api={api} bundles={bundles} today={today} onSaved={(next, text) => { setBundles(next); setEditing(null); setNote({ kind: "ok", text }); }} />
          <QuickPrices key={bundles.map((b) => `${b.id}:${b.price}:${b.durationMinutes}:${b.photos}`).join("|")} api={api} bundles={bundles} onSaved={(next, text) => { setBundles(next); setEditing(null); setNote({ kind: "ok", text }); }} />
          <ul className={styles.bundleList}>
            {bundles.map((b) => {
              const offer = activeOffer(b, today);
              return (
                <li key={b.id} className={cn(styles.bundleRow, b.active === false ? styles.weekClosed : "")}>
                  <div>
                    <p className={cn(styles.leadName, "chalk-soft")}>{b.name}</p>
                    <p className={cn(styles.leadMeta, "chalk-soft")}>
                      {offer ? <><s>{formatMoney(toCents(b.price))}</s> {offer.label}: <b className={styles.offerInline}>{formatMoney(offer.cents)}</b>{offer.percent ? ` (${offer.percent}% off)` : ""}{offer.endsOn ? ` until ${shortDate(offer.endsOn)}` : ""}</> : formatMoney(toCents(b.price))}
                      {" · "}{b.duration}
                      {b.offer?.enabled && !offer ? " · offer ended (regular price shown)" : ""}
                    </p>
                    {b.extraPerson?.active && <p className={cn(styles.hintSmall, "chalk-soft")}>Extra family members: +{formatMoney(toCents(b.extraPerson.price))} per person over {FAMILY_INCLUDED_PEOPLE} (babies count) · up to {b.extraPerson.maxExtra} extra</p>}
                    {b.film?.active && <p className={cn(styles.hintSmall, "chalk-soft")}>Candid photos add-on: +{formatMoney(toCents(b.film.price))}, +{b.film.extraMinutes} min and +{b.film.extraPhotos} candid photos</p>}
                    {b.extraLook?.active && <p className={cn(styles.hintSmall, "chalk-soft")}>Extra look: +{formatMoney(toCents(b.extraLook.price))} with +{b.extraLook.extraPhotos} photos per extra look</p>}
                    {b.extraBaby?.active && <p className={cn(styles.hintSmall, "chalk-soft")}>Twins/triplets: +{formatMoney(toCents(b.extraBaby.price))}, +{b.extraBaby.extraMinutes} min and +{b.extraBaby.extraPhotos} photos per extra baby · max {b.extraBaby.maxBabies} babies</p>}
                    <p className={cn(styles.hintSmall, "chalk-soft")}>Spanish website copy: {b.spanish ? "ready for review" : "not added yet"}</p>
                  </div>
                  <span className={cn(styles.statusPill, b.active === false ? styles.status_pending : styles.status_confirmed)}>{b.active === false ? "Inactive" : "Active"}</span>
                  <button type="button" className={styles.smallButton} onClick={() => { setEditing(b); setNote(null); }}>Edit</button>
                </li>
              );
            })}
          </ul>
          <ChalkButton variant="outline" onClick={() => { setEditing("new"); setNote(null); }} seed={930}>Add Bundle</ChalkButton>
          {editing && (
            <BundleEditor
              key={editing === "new" ? "new" : editing.id}
              bundle={editing === "new" ? null : editing}
              sortOrder={bundles.length}
              onCancel={() => setEditing(null)}
              onSave={async (input) => {
                const next = await api.saveBundle(input);
                setBundles(next);
                setEditing(null);
                setNote({ kind: "ok", text: `${input.name} saved. ${input.active ? "It's live on the website." : "It's inactive, so it's hidden from the website."}` });
              }}
              onDelete={editing === "new" ? undefined : () =>
                setConfirm({
                  title: `Delete ${editing.name} permanently?`,
                  text: "This removes the bundle. Bundles with bookings in their history can't be deleted; turn them off (inactive) instead.",
                  action: async () => { setBundles(await api.deleteBundle(editing.id)); setEditing(null); setNote({ kind: "ok", text: "Bundle deleted." }); },
                })}
            />
          )}

          <Deposits api={api} bundles={bundles} />
          <PhotoExtras api={api} />

          <h2 className={cn(styles.h2, "chalk")}>Discount Codes</h2>
          <p className={cn(styles.muted, "chalk-soft")}>Families type it on the request page, where they leave their details, and the price changes right there. Or send a link with the code already on: Copy ad link for your ads (it opens the ad page), Copy booking link for texts (it opens the request page). Only one saving ever applies: if a bundle has a special offer, the better of the two is used.</p>
          {codes.some((c) => c.category) && (
            <label className={cn(styles.label, styles.codeFilter, "chalk-soft")}>Show
              <select className={styles.input} value={codeFilter} onChange={(e) => setCodeFilter(e.target.value)}>
                <option value="">All codes ({codes.length})</option>
                {codeCategoryOptions(codes.map((c) => c.category)).filter((cat) => codes.some((c) => c.category?.toLowerCase() === cat.toLowerCase())).map((cat) => (
                  <option key={cat} value={cat}>{cat} ({filterByCategory(codes, cat).length})</option>
                ))}
                {codes.some((c) => !c.category) && <option value={NO_CATEGORY}>No category ({filterByCategory(codes, NO_CATEGORY).length})</option>}
              </select>
            </label>
          )}
          <div className={styles.tableWrap}>
            <table className={styles.codeTable}>
              <thead><tr><th>Code</th><th>Type</th><th>Value</th><th>Bundles</th><th>Usage</th><th>Expires</th><th>Status</th><th>Actions</th></tr></thead>
              <tbody>
                {codes.length === 0 && <tr><td colSpan={8} className="chalk-soft">No codes yet.</td></tr>}
                {filterByCategory(codes, codeFilter).map((c) => {
                  const expired = Boolean(c.expiresOn && today > c.expiresOn);
                  const full = c.maxUses != null && c.usesCount + c.heldCount >= c.maxUses;
                  return (
                    <tr key={c.id}>
                      <td><b className={styles.codeName}>{c.code}</b>{c.category && <span className={styles.codeCategory}>{c.category}</span>}{c.internalNote && <span className={styles.codeNote}>{c.internalNote}</span>}</td>
                      <td>{c.type === "percent" ? "Percentage" : "Fixed amount"}</td>
                      <td>{c.type === "percent" ? `${c.value}%` : `${formatMoney(toCents(c.value))} off`}</td>
                      <td>{c.bundleIds.map(nameOf).join(", ")}</td>
                      <td>{c.usesCount}{c.maxUses != null ? ` / ${c.maxUses}` : ""}{c.heldCount ? ` · ${c.heldCount} waiting` : ""}{c.onePerEmail ? " · 1 per email" : ""}</td>
                      <td>{c.expiresOn ? shortDate(c.expiresOn) : "Never"}</td>
                      <td><span className={cn(styles.statusPill, !c.active || expired || full ? styles.status_pending : styles.status_confirmed)}>{!c.active ? "Disabled" : expired ? "Expired" : full ? "All taken" : "Active"}</span></td>
                      <td className={styles.codeActions}>
                        <button type="button" className={styles.smallButton} onClick={() => setEditingCode(c)}>Edit</button>
                        <button type="button" className={styles.smallButton} onClick={() => copyCodeLink(c.code, "ad")}>Copy ad link</button>
                        <button type="button" className={styles.smallButton} onClick={() => copyCodeLink(c.code, "book")}>Copy booking link</button>
                        <button type="button" className={styles.smallButton} onClick={async () => { try { setCodes(await api.saveCode(toCodeInput({ ...c, active: !c.active }))); setNote({ kind: "ok", text: `${c.code} ${c.active ? "disabled" : "enabled"}.` }); } catch (e) { setNote({ kind: "error", text: errText(e, "Couldn't update the code.") }); } }}>{c.active ? "Disable" : "Enable"}</button>
                        <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={() => setConfirm({ title: `Delete code ${c.code}?`, text: c.usesCount ? `It has been used ${c.usesCount} time${c.usesCount === 1 ? "" : "s"}. Those bookings keep their price and code; only the code itself is removed.` : "This removes the code.", action: async () => { setCodes(await api.deleteCode(c.id)); setNote({ kind: "ok", text: `${c.code} deleted.` }); } })}>Delete</button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ChalkButton variant="outline" onClick={() => setEditingCode("new")} seed={931}>Create Discount Code</ChalkButton>
          {editingCode && (
            <CodeEditor
              key={editingCode === "new" ? "new" : editingCode.id}
              code={editingCode === "new" ? null : editingCode}
              bundles={bundles}
              categories={codeCategoryOptions(codes.map((c) => c.category))}
              onCancel={() => setEditingCode(null)}
              onSave={async (input) => { setCodes(await api.saveCode(input)); setEditingCode(null); setNote({ kind: "ok", text: `Code ${input.code.toUpperCase()} saved.` }); }}
            />
          )}
        </>
      )}

      {confirm && (
          <AdminDialog labelledBy="pr-confirm-t" onClose={() => setConfirm(null)}>
            <h3 id="pr-confirm-t" className={cn(styles.h3, "chalk")}>{confirm.title}</h3>
            <p className={cn(styles.muted, "chalk-soft")}>{confirm.text}</p>
            <div className={styles.photoBar}>
              <button type="button" className={styles.smallButton} onClick={() => setConfirm(null)}>Cancel</button>
              <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={async () => { try { await confirm.action(); } catch (e) { setNote({ kind: "error", text: errText(e, "Couldn't delete.") }); } setConfirm(null); }}>Delete Permanently</button>
            </div>
          </AdminDialog>
      )}
    </section>
  );
}

const toCodeInput = (c: DiscountCode): CodeInput => ({ id: c.id, code: c.code, type: c.type, value: c.value, bundleIds: c.bundleIds, active: c.active, expiresOn: c.expiresOn, maxUses: c.maxUses, onePerEmail: c.onePerEmail, internalNote: c.internalNote, category: c.category });

const OTHER_CATEGORY = "__other__";

type ExtrasField = Exclude<keyof ExtrasSettings, "enabled">;
/** The photo extras form: dollar fields are shown in dollars and saved in cents. */
const EXTRAS_FIELDS: { key: ExtrasField; label: string; dollars?: boolean }[] = [
  { key: "extraPhotoCents", label: "Price per extra edited photo ($)", dollars: true },
  { key: "maxExtras", label: "Most extra photos per booking" },
  { key: "fullGalleryCents", label: "Full gallery, color-corrected and retouched ($)", dollars: true },
  { key: "rawFilesCents", label: "Unedited files ($)", dollars: true },
  { key: "openDays", label: "Page stays open (days after the sneak peek)" },
  { key: "extrasDeliveryHours", label: "Extra photos ordered after the finished gallery: delivered within (hours)" },
  { key: "fullDeliveryDays", label: "Full gallery delivered within (days)" },
  { key: "rawDeliveryHours", label: "Unedited files delivered within (hours)" },
  { key: "bwFree", label: "Black and white photos free per family" },
  { key: "bwPhotoCents", label: "Each black and white photo after the free ones ($)", dollars: true },
];

/** Photo extras after the session (owner, Nov 20): on/off, prices, the cap, how long the page stays open, delivery promises. */
function PhotoExtras({ api }: { api: AdminApi }) {
  const [enabled, setEnabled] = useState(false);
  const [values, setValues] = useState<Record<ExtrasField, string> | null>(null);
  const [stripeReady, setStripeReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const show = (s: ExtrasSettings | null) => {
    setEnabled(s?.enabled ?? false);
    setValues(Object.fromEntries(EXTRAS_FIELDS.map((f) => [f.key, s ? String(f.dollars ? s[f.key] / 100 : s[f.key]) : ""])) as Record<ExtrasField, string>);
  };

  useEffect(() => {
    api
      .getExtras()
      .then((r) => (setStripeReady(r.stripeReady), show(r.settings)))
      .catch((e) => setNote({ kind: "error", text: errText(e, "Couldn't load the photo extras.") }));
  }, [api]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!values) return;
    const numbers = Object.fromEntries(EXTRAS_FIELDS.map((f) => [f.key, f.dollars ? Math.round(Number(values[f.key]) * 100) : Number(values[f.key])])) as Record<ExtrasField, number>;
    const bad = EXTRAS_FIELDS.find((f) => !Number.isFinite(numbers[f.key]) || numbers[f.key] < (f.dollars ? 100 : 1) || !Number.isInteger(numbers[f.key]));
    if (bad) return setNote({ kind: "error", text: `Check "${bad.label}": ${bad.dollars ? "at least $1" : "a whole number, at least 1"}.` });
    setBusy(true);
    try {
      const r = await api.saveExtras({ enabled, ...numbers });
      show(r.settings);
      setStripeReady(r.stripeReady);
      setNote({ kind: "ok", text: enabled ? "Saved. The next sneak-peek and gallery emails offer these extras; earlier orders keep the prices they were bought at." : "Saved. Photo extras are off: the emails don't offer them and the extras page says it's closed." });
    } catch (err) {
      setNote({ kind: "error", text: errText(err, "Couldn't save. Please try again.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.availBlock}>
      <h2 className={cn(styles.h2, "chalk")}>Photo extras</h2>
      <p className={cn(styles.muted, "chalk-soft")}>
        The sneak-peek and finished-gallery emails offer more photos: extra edited photos (up to the most per booking, across all their
        orders), the full gallery (it replaces extra photos and costs less what they already paid for them) and the unedited RAW files.
        Extra photos ordered before the finished gallery come with it; ordered after it, they take the hours below. Families pick and pay on
        Stripe from the link in those emails; each lead shows what they added. Price changes apply to new orders only.
      </p>
      {!stripeReady && <p className={cn(styles.bannerError, "chalk-soft")}>Stripe isn&apos;t connected (STRIPE_SECRET_KEY in Vercel), so families can&apos;t pay for extras.</p>}
      {values && (
        <form onSubmit={save} noValidate>
          <label className={styles.toggle}>
            <input type="checkbox" checked={enabled} onChange={(e) => (setEnabled(e.target.checked), setNote(null))} />
            <span className="chalk-soft">Offer photo extras in the sneak-peek email</span>
          </label>
          <div className={styles.rulesGrid}>
            {EXTRAS_FIELDS.map((f) => (
              <div key={f.key} className={styles.ruleField}>
                <label className={cn(styles.label, "chalk-soft")} htmlFor={`extras-${f.key}`}>{f.label}</label>
                <input
                  id={`extras-${f.key}`}
                  className={cn(styles.input, styles.timeInput)}
                  type="number"
                  min={1}
                  step={f.dollars ? 0.01 : 1}
                  value={values[f.key]}
                  onChange={(e) => (setValues((v) => (v ? { ...v, [f.key]: e.target.value } : v)), setNote(null))}
                />
              </div>
            ))}
          </div>
          <ChalkButton type="submit" variant="outline" disabled={busy} seed={887}>
            {busy ? "Saving…" : "Save photo extras"}
          </ChalkButton>
        </form>
      )}
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}

/** Deposits on/off and each bundle's amount (new bookings only). */
function Deposits({ api, bundles }: { api: AdminApi; bundles: Bundle[] }) {
  const [enabled, setEnabled] = useState(false);
  const [savedOn, setSavedOn] = useState<boolean | null>(null);
  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [stripeReady, setStripeReady] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const ids = bundles.map((b) => b.id).join(",");
  const unsavedSwitch = savedOn !== null && enabled !== savedOn;

  useEffect(() => {
    api
      .getDeposit()
      .then((r) => {
        setStripeReady(r.stripeReady);
        setEnabled(r.settings?.enabled ?? false);
        setSavedOn(r.settings ? r.settings.enabled : null);
        setAmounts(Object.fromEntries(ids.split(",").filter(Boolean).map((id) => [id, String((r.settings?.amounts[id] ?? DEFAULT_DEPOSIT_CENTS) / 100)])));
      })
      .catch((e) => setNote({ kind: "error", text: errText(e, "Couldn't load the deposits.") }));
  }, [api, ids]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Object.fromEntries(Object.entries(amounts).map(([id, v]) => [id, Math.round(Number(v) * 100)]));
    const bad = bundles.find((b) => !(cents[b.id] >= 100));
    if (bad) return setNote({ kind: "error", text: `Enter ${bad.name}'s deposit in dollars (at least $1).` });
    setBusy(true);
    try {
      const r = await api.saveDeposit({ enabled, amounts: cents });
      setSavedOn(r.settings?.enabled ?? enabled);
      setStripeReady(r.stripeReady);
      setNote({
        kind: "ok",
        text: enabled
          ? "Deposits on and saved: new bookings pay their bundle's deposit while booking. The landing page, About page and Terms say so now."
          : "Deposits off and saved: new bookings are confirmed immediately with $0 paid today. Their permanent payment link and existing after-session emails remain available in Leads.",
      });
    } catch (err) {
      setNote({ kind: "error", text: errText(err, "Couldn't save. Please try again.") });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.availBlock}>
      <h2 className={cn(styles.h2, "chalk")}>Deposits</h2>
      <p className={cn(styles.muted, "chalk-soft")}>
        When deposits are on, families pay their bundle&apos;s deposit on Stripe as the last step of booking, and their date is confirmed once it&apos;s
        paid (we hold the time for 30 minutes while they pay). It counts toward their total and is never more than the total. It&apos;s refunded
        automatically when they cancel online in time; when you cancel, you choose. Off = &ldquo;pay after your session&rdquo;: new bookings are confirmed
        immediately, and Leads still creates a permanent payment link automatically. The existing sneak-peek and gallery emails include that link while
        the balance is unpaid. Changes apply to new bookings only.
      </p>
      {unsavedSwitch && (
        <p className={cn(styles.bannerError, "chalk-soft")} role="alert">
          This switch has not been saved yet. Click &ldquo;Save deposit settings&rdquo; below before testing a new booking.
        </p>
      )}
      {!unsavedSwitch && savedOn === false && (
        <p className={cn(styles.banner, "chalk-soft")}>
          Deposits are off and saved: new bookings show Confirmed, pay $0 today, and still get a permanent payment link in Leads.
        </p>
      )}
      {!stripeReady && <p className={cn(styles.bannerError, "chalk-soft")}>Stripe isn&apos;t connected (STRIPE_SECRET_KEY in Vercel), so deposits can&apos;t be turned on.</p>}
      {savedOn !== true && (
        <p className={cn(styles.hintSmall, "chalk-soft")}>
          Before you turn them on, in Stripe: 1. your restricted key → Refunds: Write. 2. Webhooks → your endpoint → add the event
          checkout.session.expired.
        </p>
      )}
      <form onSubmit={save} noValidate>
        <label className={styles.toggle}>
          <input type="checkbox" checked={enabled} onChange={(e) => (setEnabled(e.target.checked), setNote(null))} />
          <span className="chalk-soft">Require a deposit for new bookings</span>
        </label>
        <div className={styles.rulesGrid}>
          {bundles.map((b) => (
            <div key={b.id} className={styles.ruleField}>
              <label className={cn(styles.label, "chalk-soft")} htmlFor={`dep-${b.id}`}>
                {b.name} ($){b.active === false ? " · inactive" : ""}
              </label>
              <input
                id={`dep-${b.id}`}
                className={cn(styles.input, styles.timeInput)}
                type="number"
                min={1}
                max={1000}
                step={1}
                value={amounts[b.id] ?? ""}
                onChange={(e) => (setAmounts((a) => ({ ...a, [b.id]: e.target.value })), setNote(null))}
              />
            </div>
          ))}
        </div>
        <ChalkButton type="submit" variant="outline" disabled={busy} seed={886}>
          {busy ? "Saving…" : "Save deposit settings"}
        </ChalkButton>
      </form>
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
    </div>
  );
}

function BundleEditor({ bundle, sortOrder, onSave, onCancel, onDelete }: { bundle: AdminBundle | null; sortOrder: number; onSave: (b: BundleInput) => Promise<void>; onCancel: () => void; onDelete?: () => void }) {
  const [name, setName] = useState(bundle?.name ?? "");
  const [price, setPrice] = useState(bundle ? String(bundle.price) : "");
  const [description, setDescription] = useState(bundle?.description ?? "");
  const [minutes, setMinutes] = useState(String(bundle?.durationMinutes ?? 60));
  const [photos, setPhotos] = useState(bundle?.photos ?? "");
  const [badge, setBadge] = useState(bundle?.badge ?? "");
  const [badgeEnds, setBadgeEnds] = useState(bundle?.badgeEndsOn ?? "");
  const [features, setFeatures] = useState<string[]>(bundle?.features ?? []);
  const [spanishName, setSpanishName] = useState(bundle?.spanish?.name ?? "");
  const [spanishDescription, setSpanishDescription] = useState(bundle?.spanish?.description ?? "");
  const [spanishBadge, setSpanishBadge] = useState(bundle?.spanish?.badge ?? "");
  const [spanishOfferLabel, setSpanishOfferLabel] = useState(bundle?.spanish?.offerLabel ?? "");
  const [spanishFeatures, setSpanishFeatures] = useState<string[]>(
    (bundle?.features ?? []).map((_, index) => bundle?.spanish?.features[index] ?? ""),
  );
  const [active, setActive] = useState(bundle?.active !== false);
  const [onLanding, setOnLanding] = useState(bundle?.showOnLanding !== false);
  const [offerOn, setOfferOn] = useState(Boolean(bundle?.offer?.enabled));
  const [offerPrice, setOfferPrice] = useState(bundle?.offer?.price ? String(bundle.offer.price) : "");
  // "% off" or a set price (owner, Nov 10); a saved offer opens as % when its price is exactly a whole percent off
  const savedPercent = bundle?.offer?.price ? offerPercent(toCents(bundle.price), toCents(bundle.offer.price)) : null;
  const [offerMode, setOfferMode] = useState<"percent" | "price">(bundle?.offer?.price && savedPercent === null ? "price" : "percent");
  const [offerPct, setOfferPct] = useState(savedPercent ? String(savedPercent) : "");
  const [offerLabel, setOfferLabel] = useState(bundle?.offer?.label ?? "");
  const [offerEnds, setOfferEnds] = useState(bundle?.offer?.endsOn ?? "");
  const [extraBabyOn, setExtraBabyOn] = useState(bundle?.extraBaby?.active ?? true);
  const [extraBabyPrice, setExtraBabyPrice] = useState(String(bundle?.extraBaby?.price ?? 75));
  const [extraBabyMinutes, setExtraBabyMinutes] = useState(String(bundle?.extraBaby?.extraMinutes ?? 30));
  const [extraBabyPhotos, setExtraBabyPhotos] = useState(String(bundle?.extraBaby?.extraPhotos ?? 5));
  const [maxBabies, setMaxBabies] = useState(String(bundle?.extraBaby?.maxBabies ?? 3));
  // the Tiny Life add-on (owner, Nov 28): newborn bundles only, never Tiny Life at Home itself
  const [filmOn, setFilmOn] = useState(bundle?.film?.active ?? false);
  const [filmPrice, setFilmPrice] = useState(String(bundle?.film?.price ?? 199));
  const [filmMinutes, setFilmMinutes] = useState(String(bundle?.film?.extraMinutes ?? 45));
  const [filmPhotos, setFilmPhotos] = useState(String(bundle?.film?.extraPhotos ?? 10));
  const offersAddon = !isLifestyle(features);
  // extra looks (owner, Dec 15): bundles whose looks get props (2+ setups), and Tiny Life at Home (no posed looks:
  // the owner adds any of the four in Leads); never Little Moments
  const lookSetups = setupsOf(features);
  const offersLooks = lookChoices(lookSetups).length > 0 || Boolean(bundle?.extraLook);
  const ownerOnlyLooks = lookSetups === 0;
  const [lookOn, setLookOn] = useState(bundle?.extraLook?.active ?? true);
  const [lookPrice, setLookPrice] = useState(String(bundle?.extraLook?.price ?? 75));
  const [lookPhotos, setLookPhotos] = useState(String(bundle?.extraLook?.extraPhotos ?? 5));
  const [extraPersonOn, setExtraPersonOn] = useState(bundle?.extraPerson?.active ?? true);
  const [extraPersonPrice, setExtraPersonPrice] = useState(String(bundle?.extraPerson?.price ?? 75));
  const [maxExtraPeople, setMaxExtraPeople] = useState(String(bundle?.extraPerson?.maxExtra ?? 5));
  // the family charge is shown for bundles that include siblings (the ones whose booking asks who's in the photos)
  const familyBundle = asksFamily({ people: "", features }) || Boolean(bundle?.extraPerson);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const move = (i: number, d: number) => {
    const swap = (items: string[]) => { const n = [...items]; const j = i + d; if (j < 0 || j >= n.length) return items; [n[i], n[j]] = [n[j], n[i]]; return n; };
    setFeatures(swap);
    setSpanishFeatures(swap);
  };
  const pct = Number(offerPct);
  const pctOk = Number.isInteger(pct) && pct >= 1 && pct <= MAX_OFFER_PERCENT;
  const regularCents = toCents(Number(price) || 0);
  const pctPriceCents = pctOk && regularCents > 0 ? percentOffCents(regularCents, pct) : null;
  const switchMode = (mode: "percent" | "price") => {
    if (mode === "price" && pctPriceCents) setOfferPrice(String(pctPriceCents / 100));
    if (mode === "percent" && Number(offerPrice) > 0 && regularCents > 0) {
      const p = Math.round((1 - toCents(Number(offerPrice)) / regularCents) * 100);
      if (p >= 1 && p <= MAX_OFFER_PERCENT) setOfferPct(String(p));
    }
    setOfferMode(mode);
  };
  const save = async () => {
    if (offerOn && offerMode === "percent" && !pctOk) return setErr(`Enter the percent off: a whole number from 1 to ${MAX_OFFER_PERCENT}.`);
    const offerDollars = offerMode === "percent" ? (pctPriceCents ?? 0) / 100 : Number(offerPrice) || 0;
    setBusy(true);
    setErr(null);
    try {
      const spanish = {
        name: spanishName.trim(),
        description: spanishDescription.trim() || null,
        badge: spanishBadge.trim() || null,
        offerLabel: spanishOfferLabel.trim() || null,
        features: spanishFeatures.map((f) => f.trim()),
      };
      const spanishStarted = [spanish.name, spanish.description, spanish.badge, spanish.offerLabel, ...spanish.features].some(Boolean);
      await onSave({
        id: bundle?.id, name: name.trim(), price: Number(price), description: description.trim() || null, durationMinutes: Number(minutes), photos: photos.trim() || null, badge: badge.trim() || null, badgeEndsOn: (badge.trim() && badgeEnds) || null,
        features: features.map((f) => f.trim()).filter(Boolean), active, showOnLanding: onLanding, sortOrder: bundle?.sortOrder ?? sortOrder,
        offer: offerOn || offerDollars ? { enabled: offerOn, price: offerDollars, label: offerLabel.trim() || null, endsOn: offerEnds || null } : null,
        spanish: spanishStarted ? spanish : null,
        extraBaby: { active: extraBabyOn, price: Number(extraBabyPrice), extraMinutes: Number(extraBabyMinutes), extraPhotos: Number(extraBabyPhotos), maxBabies: Number(maxBabies) },
        ...(familyBundle ? { extraPerson: { active: extraPersonOn, price: Number(extraPersonPrice), maxExtra: Number(maxExtraPeople) } } : {}),
        ...(offersAddon && (filmOn || bundle?.film) ? { film: { active: filmOn, price: Number(filmPrice), extraMinutes: Number(filmMinutes), extraPhotos: Number(filmPhotos) } } : {}),
        ...(offersLooks ? { extraLook: { active: lookOn, price: Number(lookPrice), extraPhotos: Number(lookPhotos) } } : {}),
      });
    } catch (e) {
      setErr(errText(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.editorBox} role="group" aria-label={bundle ? `Edit ${bundle.name}` : "New bundle"}>
      <h3 className={cn(styles.h3, "chalk")}>{bundle ? `Edit ${bundle.name}` : "New bundle"}</h3>
      <div className={styles.editorGrid}>
        <label className={cn(styles.label, "chalk-soft")}>Bundle name<input className={styles.input} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Regular price ($)<input className={styles.input} type="number" min={0} step="0.01" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Session length (minutes)<input className={styles.input} type="number" min={15} max={480} step={15} value={minutes} onChange={(e) => setMinutes(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Edited photos (e.g. 5–8)<input className={styles.input} value={photos} maxLength={20} onChange={(e) => setPhotos(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Small label (optional, e.g. Most loved)<input className={styles.input} value={badge} maxLength={24} onChange={(e) => setBadge(e.target.value)} /></label>
        {badge.trim() && <label className={cn(styles.label, "chalk-soft")}>Show the label until (last day, optional)<input className={cn(styles.input, styles.timeInput)} type="date" value={badgeEnds} onChange={(e) => setBadgeEnds(e.target.value)} /></label>}
        <label className={cn(styles.label, "chalk-soft")}>Looks (optional, one per line: “2 looks”, then “Cozy Wrap: …”)<textarea className={styles.input} rows={5} value={description} maxLength={300} onChange={(e) => setDescription(e.target.value)} /></label>
      </div>
      <p className={cn(styles.label, "chalk-soft")}>What&apos;s included</p>
      <ul className={styles.incList}>
        {features.map((f, i) => (
          <li key={i} className={styles.incRow}>
            <input className={styles.input} value={f} maxLength={80} onChange={(e) => setFeatures((x) => x.map((v, k) => (k === i ? e.target.value : v)))} aria-label={`Included item ${i + 1}`} />
            <button type="button" className={styles.smallButton} onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move item ${i + 1} up`}>↑</button>
            <button type="button" className={styles.smallButton} onClick={() => move(i, 1)} disabled={i === features.length - 1} aria-label={`Move item ${i + 1} down`}>↓</button>
            <button type="button" className={cn(styles.smallButton, styles.danger)} onClick={() => { setFeatures((x) => x.filter((_, k) => k !== i)); setSpanishFeatures((x) => x.filter((_, k) => k !== i)); }} aria-label={`Delete item ${i + 1}`}>✕</button>
          </li>
        ))}
      </ul>
      {features.length < 12 && <button type="button" className={styles.smallButton} onClick={() => { setFeatures((x) => [...x, ""]); setSpanishFeatures((x) => [...x, ""]); }}>+ Add inclusion</button>}
      <div className={styles.offerBox}>
        <h4 className={cn(styles.h3, "chalk")}>Spanish website copy</h4>
        <p className={cn(styles.hintSmall, "chalk-soft")}>Leave a Spanish field blank and it&apos;s filled in from the English when you save (translated automatically). Anything you type here yourself is kept.</p>
        <div className={styles.editorGrid}>
          <label className={cn(styles.label, "chalk-soft")}>Bundle name (Spanish)<input className={styles.input} value={spanishName} maxLength={60} onChange={(e) => setSpanishName(e.target.value)} /></label>
          <label className={cn(styles.label, "chalk-soft")}>Small label (Spanish){badge ? ` · English: ${badge}` : " · optional"}<input className={styles.input} value={spanishBadge} maxLength={24} onChange={(e) => setSpanishBadge(e.target.value)} /></label>
          <label className={cn(styles.label, "chalk-soft")}>Looks (Spanish){description ? "" : " · optional"}<textarea className={styles.input} rows={5} value={spanishDescription} maxLength={300} onChange={(e) => setSpanishDescription(e.target.value)} /></label>
          <label className={cn(styles.label, "chalk-soft")}>Offer label (Spanish){offerLabel ? ` · English: ${offerLabel}` : " · optional"}<input className={styles.input} value={spanishOfferLabel} maxLength={30} onChange={(e) => setSpanishOfferLabel(e.target.value)} /></label>
        </div>
        {features.length > 0 && (
          <div className={styles.editorGrid}>
            {features.map((feature, index) => (
              <label key={index} className={cn(styles.label, "chalk-soft")}>
                Included item {index + 1} (Spanish)
                <span className={styles.translationSource}>English: {feature || "Add the English item first"}</span>
                <input className={styles.input} value={spanishFeatures[index] ?? ""} maxLength={80} onChange={(e) => setSpanishFeatures((items) => items.map((value, itemIndex) => (itemIndex === index ? e.target.value : value)))} />
              </label>
            ))}
          </div>
        )}
      </div>
      <label className={styles.toggle}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /><span className="chalk-soft">Active (shown on the website)</span></label>
      <label className={styles.toggle}><input type="checkbox" checked={onLanding} disabled={!active} onChange={(e) => setOnLanding(e.target.checked)} /><span className="chalk-soft">Show on the home page, the ad page and Bundles</span></label>
      <div className={styles.offerBox}>
        <label className={styles.toggle}><input type="checkbox" checked={extraBabyOn} onChange={(e) => setExtraBabyOn(e.target.checked)} /><span className="chalk-soft">Offer twins/triplets with this bundle</span></label>
        {extraBabyOn && (
          <div className={styles.editorGrid}>
            <label className={cn(styles.label, "chalk-soft")}>Per extra baby ($)<input className={styles.input} type="number" min={0} step="0.01" value={extraBabyPrice} onChange={(e) => setExtraBabyPrice(e.target.value)} /></label>
            <label className={cn(styles.label, "chalk-soft")}>Extra minutes<input className={styles.input} type="number" min={0} max={240} step={15} value={extraBabyMinutes} onChange={(e) => setExtraBabyMinutes(e.target.value)} /></label>
            <label className={cn(styles.label, "chalk-soft")}>Extra edited photos<input className={styles.input} type="number" min={0} max={100} step={1} value={extraBabyPhotos} onChange={(e) => setExtraBabyPhotos(e.target.value)} /></label>
            <label className={cn(styles.label, "chalk-soft")}>Maximum babies<input className={styles.input} type="number" min={2} max={3} step={1} value={maxBabies} onChange={(e) => setMaxBabies(e.target.value)} /></label>
          </div>
        )}
        <p className={cn(styles.hintSmall, "chalk-soft")}>The extra-baby charge stays full price even when the bundle has a special offer or discount code. Changes apply to new bookings only.</p>
      </div>
      {offersAddon && (
        <div className={styles.offerBox}>
          <label className={styles.toggle}><input type="checkbox" checked={filmOn} onChange={(e) => setFilmOn(e.target.checked)} /><span className="chalk-soft">Offer candid photos as an add-on with this bundle</span></label>
          {filmOn && (
            <div className={styles.editorGrid}>
              <label className={cn(styles.label, "chalk-soft")}>Add-on price ($)<input className={styles.input} type="number" min={0} step="0.01" value={filmPrice} onChange={(e) => setFilmPrice(e.target.value)} /></label>
              <label className={cn(styles.label, "chalk-soft")}>Extra minutes<input className={styles.input} type="number" min={0} max={240} step={15} value={filmMinutes} onChange={(e) => setFilmMinutes(e.target.value)} /></label>
              <label className={cn(styles.label, "chalk-soft")}>Extra candid photos<input className={styles.input} type="number" min={0} max={100} step={1} value={filmPhotos} onChange={(e) => setFilmPhotos(e.target.value)} /></label>
            </div>
          )}
          <p className={cn(styles.hintSmall, "chalk-soft")}>Same visit. The add-on stays full price even with a special offer or discount code, and the extra minutes are blocked on your calendar. Changes apply to new bookings only.</p>
        </div>
      )}
      {offersLooks && (
        <div className={styles.offerBox}>
          <label className={styles.toggle}><input type="checkbox" checked={lookOn} onChange={(e) => setLookOn(e.target.checked)} /><span className="chalk-soft">{ownerOnlyLooks ? "Let me add posed looks in Leads (Cozy Wrap or a prop)" : "Let families add an extra look (one more prop)"}</span></label>
          {lookOn && (
            <div className={styles.editorGrid}>
              <label className={cn(styles.label, "chalk-soft")}>Per extra look ($)<input className={styles.input} type="number" min={0} step="0.01" value={lookPrice} onChange={(e) => setLookPrice(e.target.value)} /></label>
              <label className={cn(styles.label, "chalk-soft")}>Extra edited photos<input className={styles.input} type="number" min={0} max={100} step={1} value={lookPhotos} onChange={(e) => setLookPhotos(e.target.value)} /></label>
            </div>
          )}
          <p className={cn(styles.hintSmall, "chalk-soft")}>{ownerOnlyLooks ? "You add them in Leads → Looks & extras: Cozy Wrap, Little Nest, Swing Time or Dreamland, each at this price. Families don't see it online." : "After booking, families can pick another prop as an extra look (or you add it in Leads)."} It goes on their pay link at full price, even with a special offer or discount code. The session length doesn&apos;t change.</p>
        </div>
      )}
      {familyBundle && (
        <div className={styles.offerBox}>
          <label className={styles.toggle}><input type="checkbox" checked={extraPersonOn} onChange={(e) => setExtraPersonOn(e.target.checked)} /><span className="chalk-soft">Charge for extra family members</span></label>
          {extraPersonOn && (
            <div className={styles.editorGrid}>
              <label className={cn(styles.label, "chalk-soft")}>Per extra person ($)<input className={styles.input} type="number" min={0} step="0.01" value={extraPersonPrice} onChange={(e) => setExtraPersonPrice(e.target.value)} /></label>
              <label className={cn(styles.label, "chalk-soft")}>Most extra people<input className={styles.input} type="number" min={1} max={9} step={1} value={maxExtraPeople} onChange={(e) => setMaxExtraPeople(e.target.value)} /></label>
            </div>
          )}
          <p className={cn(styles.hintSmall, "chalk-soft")}>This bundle includes {FAMILY_INCLUDED_PEOPLE} people, counting the baby (twins count as two). Each person over that is charged this, full price even with a special offer or discount code. Turned off, families can list only {FAMILY_INCLUDED_PEOPLE} people. Changes apply to new bookings only.</p>
        </div>
      )}
      <div className={styles.offerBox}>
        <label className={styles.toggle}><input type="checkbox" checked={offerOn} onChange={(e) => setOfferOn(e.target.checked)} /><span className="chalk-soft">Enable Special Offer</span></label>
        {offerOn && (
          <div className={styles.editorGrid}>
            <label className={cn(styles.label, "chalk-soft")}>Offer type
              <select className={styles.input} value={offerMode} onChange={(e) => switchMode(e.target.value as "percent" | "price")}><option value="percent">Percent off (%)</option><option value="price">Offer price ($)</option></select>
            </label>
            {offerMode === "percent" ? (
              <label className={cn(styles.label, "chalk-soft")}>Percent off (%)<input className={styles.input} type="number" min={1} max={MAX_OFFER_PERCENT} step={1} value={offerPct} placeholder="10" onChange={(e) => setOfferPct(e.target.value)} /></label>
            ) : (
              <label className={cn(styles.label, "chalk-soft")}>Offer price ($)<input className={styles.input} type="number" min={0} step="0.01" value={offerPrice} onChange={(e) => setOfferPrice(e.target.value)} /></label>
            )}
            <label className={cn(styles.label, "chalk-soft")}>Offer label<input className={styles.input} value={offerLabel} maxLength={30} placeholder="Special offer" onChange={(e) => setOfferLabel(e.target.value)} /></label>
            <label className={cn(styles.label, "chalk-soft")}>Offer ends (last day)<input className={cn(styles.input, styles.timeInput)} type="date" value={offerEnds} onChange={(e) => setOfferEnds(e.target.value)} /></label>
          </div>
        )}
        {offerOn && offerMode === "percent" && pctPriceCents !== null && <p className={cn(styles.hintSmall, "chalk-soft")}>Offer price: <s>{formatMoney(regularCents)}</s> <b className={styles.offerInline}>{formatMoney(pctPriceCents)}</b> ({pct}% off)</p>}
        <p className={cn(styles.hintSmall, "chalk-soft")}>The offer shows through its end date, then the regular price comes back automatically. To put one offer on every bundle at once, use &ldquo;Same offer on every bundle&rdquo; above.</p>
      </div>
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
      <div className={styles.photoBar}>
        <div>{onDelete && <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={onDelete}>Delete bundle</button>}</div>
        <div className={styles.editorActions}>
          <button type="button" className={styles.smallButton} onClick={onCancel}>Cancel</button>
          <ChalkButton variant="solid" onClick={save} disabled={busy} seed={932}>{busy ? "Saving…" : "Save bundle"}</ChalkButton>
        </div>
      </div>
    </div>
  );
}

function CodeEditor({ code, bundles, categories, onSave, onCancel }: { code: DiscountCode | null; bundles: Bundle[]; categories: string[]; onSave: (c: CodeInput) => Promise<void>; onCancel: () => void }) {
  const [text, setText] = useState(code?.code ?? "");
  const [type, setType] = useState<"percent" | "fixed">(code?.type ?? "percent");
  const [value, setValue] = useState(code ? String(code.value) : "");
  const [ids, setIds] = useState<string[]>(code?.bundleIds ?? []);
  const [active, setActive] = useState(code?.active ?? true);
  const [expires, setExpires] = useState(code?.expiresOn ?? "");
  const [maxUses, setMaxUses] = useState(code?.maxUses ? String(code.maxUses) : "");
  const [onePer, setOnePer] = useState(code?.onePerEmail ?? false);
  const [noteText, setNoteText] = useState(code?.internalNote ?? "");
  // campaign category: a preset, one used before, or "Other…" (typed)
  const [category, setCategory] = useState(code?.category ?? "");
  const [otherCategory, setOtherCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    setErr(null);
    try {
      if (category === OTHER_CATEGORY && !cleanCodeCategory(otherCategory)) throw new Error("Type the category, or pick one from the list.");
      await onSave({ id: code?.id, code: text.trim(), type, value: Number(value), bundleIds: ids, active, expiresOn: expires || null, maxUses: maxUses ? Number(maxUses) : null, onePerEmail: onePer, internalNote: noteText.trim() || null, category: cleanCodeCategory(category === OTHER_CATEGORY ? otherCategory : category) } as CodeInput);
    } catch (e) {
      setErr(errText(e, "Couldn't save."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={styles.editorBox} role="group" aria-label={code ? `Edit code ${code.code}` : "New discount code"}>
      <h3 className={cn(styles.h3, "chalk")}>{code ? `Edit ${code.code}` : "New discount code"}</h3>
      <div className={styles.editorGrid}>
        <label className={cn(styles.label, "chalk-soft")}>Code<input className={styles.input} value={text} maxLength={24} placeholder="FAMILY20" onChange={(e) => setText(e.target.value.toUpperCase())} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Discount type
          <select className={styles.input} value={type} onChange={(e) => setType(e.target.value as "percent" | "fixed")}><option value="percent">Percentage (%)</option><option value="fixed">Fixed amount ($ off)</option></select>
        </label>
        <label className={cn(styles.label, "chalk-soft")}>{type === "percent" ? "Percent off" : "Amount off ($)"}<input className={styles.input} type="number" min={0} step={type === "percent" ? 1 : 0.01} max={type === "percent" ? 100 : undefined} value={value} onChange={(e) => setValue(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Expiration date (last day, optional)<input className={cn(styles.input, styles.timeInput)} type="date" value={expires} onChange={(e) => setExpires(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>How many families can get it (optional)<input className={styles.input} type="number" min={1} step={1} placeholder="No limit" value={maxUses} onChange={(e) => setMaxUses(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Internal note (never shown to customers)<input className={styles.input} value={noteText} maxLength={200} placeholder="Friends and family only" onChange={(e) => setNoteText(e.target.value)} /></label>
        <label className={cn(styles.label, "chalk-soft")}>Category (optional, only you see it)
          <select className={styles.input} value={category} onChange={(e) => setCategory(e.target.value)}>
            <option value="">No category</option>
            {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value={OTHER_CATEGORY}>Other… (type your own)</option>
          </select>
        </label>
        {category === OTHER_CATEGORY && (
          <label className={cn(styles.label, "chalk-soft")}>Type the category<input className={styles.input} value={otherCategory} maxLength={60} placeholder="Mother's Day offer" onChange={(e) => setOtherCategory(e.target.value)} /></label>
        )}
      </div>
      <p className={cn(styles.hintSmall, "chalk-soft")}>If you set how many families can get it, the discount turns off by itself after the last one, and your regular prices are back.</p>
      <p className={cn(styles.hintSmall, "chalk-soft")}>The category tells you which campaign a booking came from (for example a Thanksgiving code used while the site still shows the Original theme). It shows here and on each lead that used the code.</p>
      <p className={cn(styles.label, "chalk-soft")}>Applies to</p>
      <div className={styles.checkGrid}>
        {bundles.map((b) => (
          <label key={b.id} className={styles.toggle}>
            <input type="checkbox" checked={ids.includes(b.id)} onChange={(e) => setIds((x) => (e.target.checked ? [...x, b.id] : x.filter((y) => y !== b.id)))} />
            <span className="chalk-soft">{b.name}{b.active === false ? " (inactive)" : ""}</span>
          </label>
        ))}
      </div>
      <label className={styles.toggle}><input type="checkbox" checked={onePer} onChange={(e) => setOnePer(e.target.checked)} /><span className="chalk-soft">One use per customer email</span></label>
      <label className={styles.toggle}><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /><span className="chalk-soft">Active</span></label>
      {code && <p className={cn(styles.hintSmall, "chalk-soft")}>Created {new Date(code.createdAt).toLocaleDateString()} · used {code.usesCount} time{code.usesCount === 1 ? "" : "s"}</p>}
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
      <div className={styles.photoBar}>
        <span />
        <div className={styles.editorActions}>
          <button type="button" className={styles.smallButton} onClick={onCancel}>Cancel</button>
          <ChalkButton variant="solid" onClick={save} disabled={busy} seed={933}>{busy ? "Saving…" : "Save code"}</ChalkButton>
        </div>
      </div>
    </div>
  );
}
