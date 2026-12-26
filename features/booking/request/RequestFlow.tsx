"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { useCatalog } from "@/components/providers/CatalogProvider";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import BookingPaused from "@/features/booking/BookingPaused";
import { bookingSettings } from "@/config/booking";
import { site } from "@/config/site";
import type { AppLocale } from "@/i18n/config";
import { addDays, formatLongDate, formatTimeLabel, fromDateKey, startOfDay, toDateKey, type DateKey, type TimeSlot } from "@/lib/booking";
import { HttpBookingClient } from "@/lib/booking/http-client";
import { cn } from "@/lib/cn";
import { featuresWithLooks, featuresWithPhotos, lifestyleLooks, looksOf, photosLine } from "@/lib/pricing/looks";
import { isLifestyle, setupsOf } from "@/config/backdrops";
import BundleLooks from "@/features/booking/BundleLooks";
import { dueWindow, type DueSummary } from "@/lib/due-date/types";
import type { BookingLinkSummary } from "@/lib/booking-links/types";
import type { BookingErrorReason } from "@/lib/booking/errors";
import { activeBadge, bundleOrder, codeForBundle, computeQuote, formatMoney, shownBundles } from "@/lib/pricing/engine";
import type { Bundle } from "@/lib/pricing/types";
import type { RequestSent, RequestType } from "@/lib/requests/types";
import { looksLikeEmail, REQUEST_HOLD_HOURS, usMobile } from "@/lib/requests/types";
import { travelHint } from "@/lib/travel/format";
import type { TravelQuote } from "@/lib/travel/types";
import { trackLead } from "@/lib/tracking/client";
import { countBookingStep } from "@/lib/funnel/client";
import type en from "@/messages/en.json";
import { useSiteSettings } from "@/components/providers/SiteSettingsProvider";
import { useBookingSelection } from "../flow/BookingSelectionContext";
import FilmOffer from "./FilmOffer";
import BundlePrice from "./BundlePrice";
import CodeBox from "./CodeBox";
import CodeLine from "../code/CodeLine";
import { useDiscountCode } from "../code/DiscountCodeProvider";
import Calendar from "../flow/Calendar";
import TimeStep from "../flow/steps/TimeStep";
import flowStyles from "../flow/Booking.module.css";
import styles from "./RequestFlow.module.css";

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);
/** How long the form has been open (the server refuses requests faster than a person). */
const elapsedSince = (t: number | null) => (t === null ? undefined : Date.now() - t);
const newId = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`);

/** Who's in the photos: the bundle's people field, or the detail that names the baby ("Baby + parents + siblings"). */
const whoOf = (b: Bundle) => b.people.trim() || b.features.find((f) => /(^|[^a-z])(baby|beb[eé])/i.test(f)) || "";
const lowerFirst = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

/**
 * "{hours} h · {who} · {photos} photos" from the bundle's /admin fields. Tiny Life at Home says its own photo line
 * ("30 candid photos", owner Dec 17; no tiny movie since Dec 20).
 */
function rowHint(b: Bundle, locale: AppLocale, w: { rowHours: string; rowPhotos: string }) {
  const hours = b.durationMinutes > 0 ? new Intl.NumberFormat(locale === "es" ? "es-US" : "en-US", { maximumFractionDigits: 1 }).format(b.durationMinutes / 60) : "";
  const who = whoOf(b);
  const own = isLifestyle(b.features) ? photosLine(b.features, b.photos.trim()) : null;
  const photos = own ? lowerFirst(own) : b.photos.trim() && fill(w.rowPhotos, { photos: b.photos.trim() });
  return [hours && fill(w.rowHours, { hours }), who && lowerFirst(who), photos].filter(Boolean).join(" · ");
}

type Step = "when" | "details" | "sent";
type Field = "firstName" | "mobile" | "email" | "zip";

export interface RequestFlowMessages {
  request: typeof en.bookingRequest;
  calendar: typeof en.bookingFlow.calendar;
  time: typeof en.bookingFlow.time;
  travel: typeof en.bookingFlow.details.travel;
  paused: typeof en.bundlesPage.paused;
  firstFamilies: string;
  due: typeof en.bookingFlow.due;
}

/**
 * The new /book (brief 02): 1) When ("Baby is here" → day + start time, or "Not born yet" → due date; bundle and twins)
 * 2) Your details (first name, mobile, email, ZIP; "Send request") 3) Request sent. Nothing is paid here.
 * `due`: opened from a due-date reservation's schedule link (/book?due=…): its bundle, babies and kept price, their
 * details filled in, a day and start time only; the owner confirms it like any request (no new deposit).
 */
/** Tiny Life at Home (no backdrops): the last step says we come with our cameras, not lights and backdrops. */
const withLifestyleStep = (steps: string[], bundle: Bundle | undefined, step: string) => (bundle && isLifestyle(bundle.features) ? [...steps.slice(0, -1), step] : steps);

export default function RequestFlow({ locale, messages, freeMiles, noticeHours, due, link }: { locale: AppLocale; messages: RequestFlowMessages; freeMiles: number | null; noticeHours: number; due?: { token: string; summary: DueSummary }; link?: { token: string; summary: BookingLinkSummary; babyLines: string[] } }) {
  const m = messages.request;
  const params = useSearchParams();
  const { bundles, getBundle, today, available, depositFor } = useCatalog();
  const { inspirationId } = useBookingSelection();
  const { media } = useSiteSettings();
  const provider = useMemo(() => new HttpBookingClient(), []);

  // no bundle in the link (the menu's Book, "Not born yet?"): the middle one is checked, as "Check dates" does, so the
  // calendar shows right away (owner, Nov 16)
  const [bundleId, setBundleId] = useState<string | null>(() => {
    if (due) return due.summary.bundleId;
    // the owner's booking link: the bundle they agreed (owner, Nov 19)
    if (link && getBundle(link.summary.bundleId)) return link.summary.bundleId;
    const linked = getBundle(params.get("bundle"))?.id;
    if (linked) return linked;
    const shown = shownBundles(bundles, today);
    return shown[Math.floor((shown.length - 1) / 2)]?.id ?? null;
  });
  const bundle = getBundle(bundleId);
  const asksProps = Boolean(bundle && setupsOf(bundle.features) >= 2);
  // a bundle card was clicked (the bundles page, the ad page's cards): their pick with "Change"; "Check dates" (?compare=1)
  // and links without a bundle: every bundle side by side (owner, Nov 16)
  const [comparing, setComparing] = useState(() => !link && (!params.get("bundle") || params.get("compare") === "1"));
  // "Not born yet?" buttons elsewhere on the site open this screen on the due date (?when=due)
  const [type, setType] = useState<RequestType>(() => (!due && !link && params.get("when") === "due" ? "due_date" : "date"));
  const [babyCount, setBabyCount] = useState(due?.summary.babyCount ?? link?.summary.babies.length ?? 1);
  // the Tiny Life at Home add-on on a newborn bundle (owner, Nov 28): same visit, +45 min, +10 photos, a tiny movie
  const [withFilm, setWithFilm] = useState(false);
  const [step, setStep] = useState<Step>("when");
  // their discount code, asked with their details (owner, Dec 25): it takes its amount off the bundle, or a running offer that takes off more
  // does; never both, and never off extra babies, candid photos or travel. A due-date reservation has its own kept price.
  const discount = useDiscountCode();
  const codeFor = (b: Bundle) => (due ? null : codeForBundle(discount.code, b.id));

  // screen 1: open days and start times (other families' held requests are already left out by the server)
  const earliest = addDays(startOfDay(fromDateKey(today)), bookingSettings.minDaysAhead);
  const [month, setMonth] = useState(() => {
    const first = link ? fromDateKey(link.summary.date) : earliest;
    return new Date(first.getFullYear(), first.getMonth(), 1);
  });
  const [daysBy, setDaysBy] = useState<Record<string, Record<DateKey, TimeSlot[]>>>({});
  const [loaded, setLoaded] = useState<Record<string, { reload: number; ok: boolean }>>({});
  const [reload, setReload] = useState(0);
  const [date, setDate] = useState<DateKey | null>(() => (link ? (link.summary.date as DateKey) : null));
  const [slot, setSlot] = useState<TimeSlot | null>(null);
  const [dueDate, setDueDate] = useState("");
  const dueRange = dueWindow(today);

  // screen 2
  const [fields, setFields] = useState<Record<Field, string>>(() => {
    const c = due?.summary.contact;
    return c ? { firstName: c.parentName.split(" ")[0], mobile: c.phone, email: c.email, zip: c.zip } : { firstName: "", mobile: "", email: "", zip: link?.summary.zip ?? "" };
  });
  // open times per bundle + baby count + home ZIP once typed (trip days) ("choice") and which months of it are loaded:
  // nothing to reset on a change
  const tripZip = /^\d{5}$/.test(fields.zip.trim()) ? fields.zip.trim() : "";
  // the Tiny Life add-on makes the session longer: its own open times (owner, Nov 28)
  const filmOn = withFilm && type === "date";
  const choice = `${bundleId}:${babyCount}:${tripZip}:${filmOn ? "film" : ""}`;
  const monthKey = `${choice}:${month.getFullYear()}-${month.getMonth()}`;
  const days = daysBy[choice] ?? {};
  const loadingDays = type === "date" && Boolean(bundleId) && loaded[monthKey]?.reload !== reload;
  // a month that was already shown stays (the server checks the time again when they send)
  const daysFailed = !loadingDays && loaded[monthKey]?.ok === false && !Object.keys(days).some((d) => d.startsWith(toDateKey(month).slice(0, 7)));
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [consent, setConsent] = useState(false);
  const [hp, setHp] = useState("");
  // bundles with 2+ setups: prop ideas for the second look, optional (owner, Nov 24)
  const [propIdeas, setPropIdeas] = useState("");
  // the travel answer for the ZIP it was asked for (a ZIP changed since shows nothing)
  const [travelFor, setTravelFor] = useState<{ zip: string; quote: TravelQuote | null } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<RequestSent | null>(null);
  const openedAt = useRef<number | null>(null);
  const clientId = useRef(newId());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    openedAt.current = Date.now();
  }, []);

  // the month on screen, for this bundle and baby count (an answer for an older choice is still kept under its own key)
  useEffect(() => {
    if (type !== "date" || step !== "when" || !bundleId) return;
    const from = toDateKey(new Date(month.getFullYear(), month.getMonth(), 1));
    const to = toDateKey(new Date(month.getFullYear(), month.getMonth() + 1, 0));
    provider
      .getAvailability({ bundleId, babyCount, from, to, zip: tripZip || undefined, film: filmOn || undefined })
      .then((result) => {
        setDaysBy((prev) => ({ ...prev, [choice]: { ...prev[choice], ...Object.fromEntries(result.map((d) => [d.date, d.slots])) } }));
        return true;
      })
      .catch(() => false)
      .then((ok) => setLoaded((prev) => ((prev[monthKey]?.reload ?? 0) > reload ? prev : { ...prev, [monthKey]: { reload, ok } })));
  }, [type, step, bundleId, babyCount, tripZip, filmOn, month, choice, monthKey, reload, provider]);

  // the owner's booking link with a time: that time is picked once the day's times are in (if it's still open)
  const linkTime = useRef(link?.summary.start ?? null);
  useEffect(() => {
    const start = linkTime.current;
    if (!start || !link || date !== link.summary.date || slot) return;
    const open = daysBy[choice]?.[date]?.find((s) => s.start === start);
    if (!open) return;
    linkTime.current = null;
    setSlot(open);
  }, [daysBy, choice, date, slot, link]);

  // anonymous step counts (no names, no ids): opened, picked when, saw the details screen; "sent" is counted on the server
  const counted = useRef(new Set<string>());
  const count = useCallback(
    (s: "when_viewed" | "when_done" | "details_viewed") => {
      if (!bundleId || counted.current.has(s)) return;
      counted.current.add(s);
      countBookingStep(s, bundleId);
    },
    [bundleId],
  );
  useEffect(() => count("when_viewed"), [count]);

  // each new screen: its title gets the focus (screen readers, keyboard) and the panel comes into view, at once: iPhones
  // drop a smooth scroll while the screen changes, so the details opened at the bottom (Dec 25)
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    panelRef.current?.scrollIntoView({ behavior: "instant", block: "start" });
  }, [step]);

  // the travel line under the ZIP box, once it's 5 digits
  const zip = fields.zip.trim();
  const travel = travelFor && travelFor.zip === zip ? travelFor.quote : null;
  useEffect(() => {
    if (!/^\d{5}$/.test(zip)) return;
    let live = true;
    const t = setTimeout(() => {
      fetch(`/api/booking/travel?zip=${zip}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j: { travel?: TravelQuote } | null) => live && setTravelFor({ zip, quote: j?.travel ?? null }))
        .catch(() => live && setTravelFor({ zip, quote: null }));
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [zip]);

  if (!available) return <BookingPaused messages={messages.paused} />;

  const extra = bundle?.extraBaby?.active && bundle.extraBaby.maxBabies >= 2 ? bundle.extraBaby : null;
  // a due-date reservation paid its deposit already: nothing more to hold the date
  const deposit = bundle && !due ? depositFor(bundle.id) : null;
  const depositText = deposit ? formatMoney(deposit) : null;
  const quote = bundle && !due ? computeQuote(bundle, today, codeFor(bundle)) : null;
  const usedCode = quote?.pricingType === "discount" ? quote.discountCode : null;
  const bundleCents = due ? due.summary.bundlePriceCents : (quote?.finalCents ?? 0);
  const film = bundle?.film?.active && !isLifestyle(bundle.features) ? bundle.film : null;
  // the add-on comes after the bundle's own price: the offer never takes money off it
  const filmCents = film && filmOn ? Math.round(film.price * 100) : 0;
  const priceCents = bundle ? bundleCents + (babyCount > 1 && extra ? Math.round(extra.price * 100) * (babyCount - 1) : 0) + filmCents : 0;
  const hint = travel ? travelHint(travel, messages.travel) : null;
  const whenLabel = type === "date" && date && slot ? `${formatLongDate(date, locale)} · ${formatTimeLabel(slot.start, locale)}` : type === "due_date" && dueDate ? fill(m.details.due, { date: formatLongDate(dueDate, locale) }) : "";
  const summary = bundle ? [whenLabel, filmCents ? `${bundle.name} + ${m.when.filmName}` : bundle.name].filter(Boolean).join(" · ") : "";
  const totalCents = priceCents + (travel?.status === "fee" ? travel.feeCents : 0);
  // with their code on: the same total at the regular price, crossed out next to it
  const beforeCodeCents = usedCode && quote ? totalCents + quote.regularCents - quote.finalCents : null;

  const goWhenNext = () => {
    setError(null);
    if (!bundle) return setError(m.when.pickBundle);
    if (type === "date" && !slot) return setError(m.when.pickTime);
    if (type === "due_date" && (!dueDate || dueDate < dueRange.from || dueDate > dueRange.to)) return setError(dueDate ? fill(m.when.dueWindow, { date: formatLongDate(dueRange.to, locale) }) : m.when.pickDue);
    count("when_done");
    count("details_viewed");
    setStep("details");
  };

  const validate = (): Partial<Record<Field, string>> => {
    const e: Partial<Record<Field, string>> = {};
    if (!fields.firstName.trim()) e.firstName = m.details.errors.firstName;
    if (!usMobile(fields.mobile)) e.mobile = m.details.errors.mobile;
    if (!looksLikeEmail(fields.email.trim())) e.email = m.details.errors.email;
    if (!/^\d{5}$/.test(fields.zip.trim())) e.zip = m.details.errors.zip;
    return e;
  };

  const send = async (ev: FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    setError(null);
    const e = validate();
    setErrors(e);
    const first = (Object.keys(e) as Field[])[0];
    if (first) return document.getElementById(`request-${first}`)?.focus();
    if (hint?.blocking) return setError(hint.text);
    if (!bundle) return;
    // a code typed but not applied yet: they see its price (or why it can't be used) before anything is sent
    if (discount.waiting) {
      document.getElementById("request-title")?.scrollIntoView();
      return void discount.apply();
    }
    setSending(true);
    try {
      const res = await fetch("/api/booking/request", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          clientId: clientId.current,
          locale,
          type,
          bundleId: bundle.id,
          babyCount,
          ...(filmCents ? { film: true } : {}),
          ...(type === "date" && date && slot ? { slot: { date, start: slot.start } } : { dueDate }),
          firstName: fields.firstName.trim(),
          mobile: fields.mobile.trim(),
          email: fields.email.trim(),
          zip: fields.zip.trim(),
          textConsent: consent,
          ...(due ? { dueToken: due.token } : {}),
          ...(link ? { linkToken: link.token } : {}),
          ...(inspirationId ? { inspiration: inspirationId } : {}),
          ...(asksProps && propIdeas.trim() ? { propIdeas: propIdeas.trim() } : {}),
          ...(usedCode ? { code: usedCode } : {}),
          hp,
          elapsedMs: elapsedSince(openedAt.current),
        }),
      });
      const j = (await res.json().catch(() => ({}))) as { request?: RequestSent; lead?: boolean; error?: string; code?: string; reason?: BookingErrorReason };
      if (res.ok && j.request) {
        // Meta Lead (the server sent the same one; one per person per 30 days, so only when the server says so)
        if (j.lead) trackLead({ eventId: j.request.reference, bundleId: bundle.id, firstName: fields.firstName, email: fields.email, mobile: fields.mobile, zip: fields.zip });
        setSent(j.request);
        setStep("sent");
        return;
      }
      // this submission was answered: the next one is a new request
      clientId.current = newId();
      if (j.code === "slot_unavailable") {
        // back to the times (what they typed stays), with that month's times fresh
        setSlot(null);
        setReload((n) => n + 1);
        setStep("when");
        setError(j.error ?? m.details.errors.slotTaken);
        return;
      }
      // their code stopped working since they applied it: the message says so, and the price is back without it
      if (j.reason === "code") discount.remove();
      setError(j.error ?? m.details.errors.generic);
    } catch {
      // no answer: the same clientId on the next try, so a request that did arrive isn't sent twice
      setError(m.details.errors.generic);
    } finally {
      setSending(false);
    }
  };

  const field = (name: Field, label: string, opts: { type: string; autoComplete: string; inputMode?: "tel" | "email" | "numeric" | "text"; maxLength: number; enterKeyHint: "next" | "send"; hint?: string }) => (
    <div className={flowStyles.field}>
      <label htmlFor={`request-${name}`} className={cn(flowStyles.label, "chalk-soft")}>
        {label}
      </label>
      {opts.hint && (
        <p id={`request-${name}-hint`} className={cn(styles.fieldHint, "chalk-soft")}>
          {opts.hint}
        </p>
      )}
      <input
        id={`request-${name}`}
        name={name}
        className={flowStyles.input}
        type={opts.type}
        inputMode={opts.inputMode}
        autoComplete={opts.autoComplete}
        maxLength={opts.maxLength}
        enterKeyHint={opts.enterKeyHint}
        value={fields[name]}
        onChange={(ev) => {
          const value = ev.target.value;
          setFields((f) => ({ ...f, [name]: value }));
          if (errors[name]) setErrors((x) => ({ ...x, [name]: undefined }));
        }}
        aria-invalid={Boolean(errors[name])}
        aria-describedby={[opts.hint && `request-${name}-hint`, errors[name] && `request-${name}-error`].filter(Boolean).join(" ") || undefined}
        required
      />
      {errors[name] && (
        <p id={`request-${name}-error`} className={cn(flowStyles.fieldError, "chalk-soft")}>
          {errors[name]}
        </p>
      )}
    </div>
  );

  // the bundles to choose from, newborn ones cheapest first then Tiny Life (bundleOrder), as a radio group: one row each on phones (name, "2 h · baby + parents ·
  // 20 photos", price), three columns with every feature from 640 px; a badge ("Most loved", "New") sits on the border (brief 05b),
  // and only the picked one is yellow (owner, Dec 12)
  const choices = [...bundles].sort(bundleOrder(today));
  // the calendar didn't load: say so and let them try again or text us (never "fully booked")
  const [failedBefore, failedAfter = ""] = messages.calendar.failed.split("{phone}");
  const daysFailedBox = daysFailed ? (
    <div className={cn(styles.daysFailed, "chalk-soft")} role="alert">
      <p>
        {failedBefore}
        <a href={`sms:${site.contact.sms}`} className={flowStyles.inlineLink}>
          {site.contact.phone}
        </a>
        {failedAfter}
      </p>
      <button type="button" className={cn(styles.pickedChange, "chalk-soft")} onClick={() => setReload((n) => n + 1)}>
        {messages.calendar.retry}
      </button>
    </div>
  ) : undefined;
  const pick = (b: Bundle) => {
    setBundleId(b.id);
    setSlot(null);
    setError(null);
    if (!(b.extraBaby?.active && b.extraBaby.maxBabies >= 2)) setBabyCount(1);
    if (!b.film?.active) setWithFilm(false);
  };
  // the Tiny Life at Home add-on, right under the bundle (owner, Dec 14): a longer session, so the time is picked again
  const filmOffer = film && type === "date" ? (
    <FilmOffer messages={m.when.offer} price={formatMoney(Math.round(film.price * 100))} minutes={film.extraMinutes} photos={film.extraPhotos} picture={media.bigBox} on={withFilm} onChange={(on) => (setWithFilm(on), setSlot(null), setError(null))} />
  ) : null;
  const [includesLead, includesRest = ""] = m.when.includes.split("{features}");
  // the picked bundle's looks (owner, Nov 24): "Our Little Story · 2 looks", then each look
  const looks = looksOf(bundle?.description);
  const looksBox = bundle && looks ? <BundleLooks looks={looks} heading={looks.title ? `${bundle.name} · ${looks.title}` : bundle.name} picked /> : null;
  // in the list, Tiny Life at Home's box also says what its row can't: the candid photos, the movie, no backdrops (owner, Dec 17)
  const lifeLooks = bundle && isLifestyle(bundle.features) ? lifestyleLooks(bundle.description, bundle.features, [bundle.duration, whoOf(bundle)], bundle.photos.trim()) : null;
  const listBox = bundle && lifeLooks ? <BundleLooks looks={lifeLooks} heading={bundle.name} picked /> : looksBox;
  // what their code does for the bundle that's picked
  const codeNote = () => {
    const c = discount.code;
    if (!c || !bundle) return "";
    if (!codeFor(bundle)) {
      const names = choices.filter(codeFor).map((b) => b.name);
      return names.length ? fill(m.code.onlyFor, { code: c.code, bundles: new Intl.ListFormat(locale, { type: "conjunction" }).format(names) }) : m.code.errors.notForBundle;
    }
    if (quote?.pricingType === "offer") return fill(m.code.offerBetter, { offer: quote.offerLabel ?? "" });
    return `✓ ${fill(m.code.on, { code: c.code, off: c.type === "percent" ? `${c.value}%` : formatMoney(c.value) })}`;
  };
  const bundleRow = bundle && !comparing ? (
    <div className={cn(styles.bundleRow, styles.picked)}>
      <p className={cn(styles.pickedLabel, "chalk-soft")}>{m.when.bundle}</p>
      <div className={styles.pickedCard}>
        <span className={styles.compareMark} data-on="true" aria-hidden="true">
          ✓
        </span>
        <span className={styles.pickedText}>
          <span className={cn(styles.pickName, "chalk-soft")}>
            {bundle.name} · <BundlePrice bundle={bundle} today={today} label={m.when.offerPrice} code={codeFor(bundle)} />
          </span>
          <span className={cn(styles.pickedFeatures, "chalk-soft")}>{featuresWithLooks(featuresWithPhotos(bundle.features, bundle.photos), looks, "drop").join(" · ")}</span>
        </span>
        <button type="button" className={cn(styles.pickedChange, "chalk-soft")} onClick={() => setComparing(true)} aria-expanded={false}>
          {m.when.change}
        </button>
      </div>
      {filmOffer}
      {looksBox}
    </div>
  ) : (
    <fieldset className={cn(flowStyles.fieldset, styles.bundleRow)}>
      <legend className={cn(flowStyles.subtle, styles.legend, "chalk-soft")}>{m.when.chooseBundle}</legend>
      <div className={styles.compare}>
        {choices.map((b) => {
          const on = b.id === bundleId;
          const badge = activeBadge(b, today);
          return (
            <label key={b.id} className={cn(styles.compareCard, on && styles.compareOn, badge && styles.tagged)}>
              <input type="radio" name="request-bundle" value={b.id} checked={on} onChange={() => pick(b)} className={styles.compareRadio} />
              {badge && <span className={styles.pickBadge}>{badge}</span>}
              <span className={cn(styles.compareText, "chalk-soft")}>
                <span className={styles.pickName}>{b.name}</span>
                <span className={styles.rowHint}>{rowHint(b, locale, m.when)}</span>
              </span>
              <span className={cn(styles.comparePrice, "chalk-soft")}>
                <BundlePrice bundle={b} today={today} label={m.when.offerPrice} code={codeFor(b)} />
              </span>
              <span className={cn(styles.compareFeatures, "chalk-soft")}>
                {featuresWithLooks(featuresWithPhotos(b.features, b.photos), looksOf(b.description), "swap").map((f) => (
                  <span key={f}>{f}</span>
                ))}
              </span>
            </label>
          );
        })}
      </div>
      {filmOffer}
      {listBox ??
        (bundle && (
          <p className={cn(styles.includes, "chalk-soft")} aria-live="polite">
            <b>{fill(includesLead, { bundle: bundle.name })}</b>
            {featuresWithPhotos(bundle.features, bundle.photos).join(" · ")}
            {includesRest}
          </p>
        ))}
    </fieldset>
  );

  return (
    <section className={cn(flowStyles.section, styles.tight)} aria-labelledby="request-title">
      <div className="container">
        <div ref={panelRef} className={flowStyles.panelAnchor}>
          <ChalkBox className={cn(flowStyles.panel, styles.panel)} seed={7} wobble={4} strokeWidth={3}>
            {step === "sent" && sent ? (
              <div className={flowStyles.stepBody}>
                <h1 id="request-title" ref={headingRef} tabIndex={-1} className={cn(flowStyles.stepTitle, styles.title, "chalk")}>
                  {fill(m.sent.title, { name: sent.firstName })}
                </h1>
                {sent.type === "due_date" && sent.dueDate ? (
                  <p className={cn(styles.lead, "chalk-soft")}>{fill(m.sent.textYouDue, { mobile: sent.mobile, date: formatLongDate(sent.dueDate, locale) })}</p>
                ) : (
                  <>
                    <p className={cn(styles.lead, "chalk-soft")}>
                      {fill(m.sent.textYou, {
                        mobile: sent.mobile,
                        when: sent.slot ? `${formatLongDate(sent.slot.date, locale)}, ${formatTimeLabel(sent.slot.start, locale)}` : "",
                        hours: String(REQUEST_HOLD_HOURS),
                      })}
                    </p>
                    <p className={cn(styles.nextTitle, "chalk")}>{m.sent.next}</p>
                    <ol className={cn(styles.nextSteps, "chalk-soft")}>
                      {withLifestyleStep(depositText ? m.sent.steps.map((s) => fill(s, { deposit: depositText })) : m.sent.stepsPlain, bundle, m.sent.stepLifestyle).map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </>
                )}
                {/* the number to text, both kinds of request: an sms: link (Meta's Contact event, brief 03) */}
                <p className={cn(styles.question, "chalk-soft")}>
                  <strong>{m.sent.noText}</strong> {m.sent.question.split("{phone}")[0]}
                  <a href={`sms:${site.contact.sms}`} className={flowStyles.inlineLink}>
                    {site.contact.phone}
                  </a>
                  {m.sent.question.split("{phone}")[1]}
                </p>
              </div>
            ) : step === "when" ? (
              <>
                <div className={flowStyles.stepBody}>
                  <h1 id="request-title" ref={headingRef} tabIndex={-1} className={cn(flowStyles.stepTitle, styles.title, "chalk")}>
                    {m.when.title}
                  </h1>
                  {link ? (
                    <>
                      <div className={cn(styles.dueNote, "chalk-soft")}>
                        <p className={styles.bundleChoiceName}>{m.link.title}</p>
                        {link.babyLines.map((line, i) => (
                          <p key={i}>{line}</p>
                        ))}
                        <p>{m.link.body}</p>
                      </div>
                      <CodeLine code={discount.code} messages={{ on: m.code.on, limit: messages.firstFamilies }} />
                      {bundleRow}
                    </>
                  ) : due && bundle ? (
                    <div className={cn(styles.dueNote, "chalk-soft")}>
                      <p className={styles.bundleChoiceName}>{messages.due.title}</p>
                      <p>{fill(messages.due.body, { bundle: bundle.name, price: formatMoney(priceCents) })}</p>
                      {due.summary.depositPaidCents > 0 && <p>{fill(messages.due.deposit, { deposit: formatMoney(due.summary.depositPaidCents) })}</p>}
                    </div>
                  ) : (
                    <>
                      <div className={styles.toggle} role="group" aria-label={m.when.title}>
                        {(["date", "due_date"] as const).map((t) => (
                          <button key={t} type="button" className={cn(styles.toggleButton, "chalk-soft", type === t && styles.toggleOn)} aria-pressed={type === t} onClick={() => (setType(t), setError(null))}>
                            {t === "date" ? m.when.here : m.when.notBorn}
                          </button>
                        ))}
                      </div>
                      <p className={cn(flowStyles.stepIntro, styles.help, "chalk-soft")}>{type === "date" ? m.when.hereHelp : m.when.notBornHelp}</p>
                      <CodeLine code={discount.code} messages={{ on: m.code.on, limit: messages.firstFamilies }} />
                      {bundleRow}
                    </>
                  )}

                  {due && filmOffer}
                  {film && type === "due_date" && <p className={cn(styles.travelNote, "chalk-soft")}>{m.when.offer.later}</p>}

                  {bundle && extra && !due && !link && (
                    <label className={cn(styles.twins, "chalk-soft")}>
                      <input type="checkbox" checked={babyCount === 2} onChange={(ev) => (setBabyCount(ev.target.checked ? 2 : 1), setSlot(null))} />{" "}
                      {/* what the extra pays for: this bundle's extra time and photos from /admin (owner, Nov 16) */}
                      {fill(extra.extraMinutes > 0 && extra.extraPhotos > 0 ? m.when.twinsPerks : m.when.twins, { price: formatMoney(Math.round(extra.price * 100)), minutes: String(extra.extraMinutes), photos: String(extra.extraPhotos) })}
                    </label>
                  )}

                  {bundle && type === "date" && (
                    <>
                      <Calendar todayKey={today} month={month} onMonthChange={setMonth} days={days} loading={loadingDays} failed={daysFailedBox} selected={date} onSelect={(d) => (setDate(d), setSlot(null), setError(null))} messages={messages.calendar} locale={locale} />
                      {date && !daysFailed && <TimeStep date={date} slots={days[date]} selectedId={slot?.id} onSelect={(s) => (setSlot(s), setError(null))} locale={locale} messages={messages.time} />}
                    </>
                  )}

                  {bundle && type === "due_date" && (
                    <div className={flowStyles.field}>
                      <label htmlFor="request-due" className={cn(flowStyles.label, "chalk-soft")}>
                        {m.when.dueLabel}
                      </label>
                      <input id="request-due" className={flowStyles.input} type="date" min={dueRange.from} max={dueRange.to} value={dueDate} onChange={(ev) => (setDueDate(ev.target.value), setError(null))} />
                    </div>
                  )}

                  {freeMiles !== null && <p className={cn(styles.travelNote, "chalk-soft")}>{fill(m.when.travel, { miles: String(freeMiles) })}</p>}

                  {error && (
                    <p className={cn(flowStyles.error, "chalk-soft")} role="alert">
                      {error}
                    </p>
                  )}
                </div>
                <div className={flowStyles.actions}>
                  <span />
                  <ChalkButton variant="solid" onClick={goWhenNext} seed={82}>
                    {m.when.next}
                  </ChalkButton>
                </div>
              </>
            ) : (
              <form onSubmit={send} noValidate>
                <div className={flowStyles.stepBody}>
                  <h1 id="request-title" ref={headingRef} tabIndex={-1} className={cn(flowStyles.stepTitle, styles.title, "chalk")}>
                    {m.details.title}
                  </h1>
                  <p className={cn(styles.summary, "chalk-soft")}>
                    {summary} ·{" "}
                    {beforeCodeCents !== null ? (
                      <span className={styles.prices}>
                        <span className="visually-hidden">{fill(m.when.offerPrice, { regular: formatMoney(beforeCodeCents), price: formatMoney(totalCents) })}</span>
                        <s aria-hidden="true">{formatMoney(beforeCodeCents)}</s> <span aria-hidden="true">{formatMoney(totalCents)}</span>
                      </span>
                    ) : (
                      formatMoney(totalCents)
                    )}
                  </p>
                  {!due && <CodeBox state={discount} note={codeNote()} messages={m.code} />}
                  <div className={styles.fields}>
                    {field("firstName", m.details.firstName, { type: "text", autoComplete: "given-name", maxLength: 60, enterKeyHint: "next" })}
                    {field("mobile", m.details.mobile, { type: "tel", autoComplete: "tel", inputMode: "tel", maxLength: 30, enterKeyHint: "next", hint: m.details.mobileHint })}
                    {field("email", m.details.email, { type: "email", autoComplete: "email", inputMode: "email", maxLength: 254, enterKeyHint: "next", hint: m.details.emailHint })}
                    {field("zip", m.details.zip, { type: "text", autoComplete: "postal-code", inputMode: "numeric", maxLength: 5, enterKeyHint: "send", hint: freeMiles !== null ? fill(m.details.zipHint, { miles: String(freeMiles) }) : m.details.zipHintPlain })}
                  </div>
                  {hint && <p className={cn(hint.blocking ? flowStyles.error : styles.travelNote, "chalk-soft")}>{hint.text}</p>}
                  {asksProps && (
                    <div className={styles.propsField}>
                    <div className={flowStyles.field}>
                      <label htmlFor="request-props" className={cn(flowStyles.label, "chalk-soft")}>
                        {m.details.props}
                      </label>
                      <p id="request-props-hint" className={cn(styles.fieldHint, "chalk-soft")}>
                        {m.details.propsHint}
                      </p>
                      <textarea
                        id="request-props"
                        name="propIdeas"
                        className={cn(flowStyles.input, flowStyles.textarea)}
                        rows={3}
                        maxLength={500}
                        value={propIdeas}
                        aria-describedby="request-props-hint"
                        onChange={(ev) => setPropIdeas(ev.target.value)}
                      />
                    </div>
                    </div>
                  )}
                  {/* never seen by people: a filled box marks a robot */}
                  <div className={styles.hp} aria-hidden="true">
                    <input id="request-hp" name="th-leave-empty" type="text" tabIndex={-1} autoComplete="off" value={hp} onChange={(ev) => setHp(ev.target.value)} />
                  </div>
                  <label className={cn(styles.consent, "chalk-soft")}>
                    <input type="checkbox" checked={consent} onChange={(ev) => setConsent(ev.target.checked)} /> {m.details.consent}
                  </label>
                  {error && (
                    <p className={cn(flowStyles.error, "chalk-soft")} role="alert">
                      {error}
                    </p>
                  )}
                </div>
                <div className={flowStyles.actions}>
                  <ChalkButton variant="outline" onClick={() => (setStep("when"), setError(null))} seed={81}>
                    {m.details.back}
                  </ChalkButton>
                  <ChalkButton type="submit" variant="solid" disabled={sending} seed={83}>
                    {sending ? m.details.sending : type === "due_date" ? m.details.sendDue : m.details.send}
                  </ChalkButton>
                </div>
                <p className={cn(styles.underButton, "chalk-soft")}>
                  {depositText ? fill(type === "due_date" ? m.details.underDue : m.details.under, { deposit: depositText, hours: String(noticeHours) }) : m.details.nothingToPayPlain}
                </p>
              </form>
            )}
          </ChalkBox>
        </div>
      </div>
    </section>
  );
}
