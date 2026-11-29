import { site } from "@/config/site";
import { formatMoney } from "@/lib/pricing/engine";
import { formatLongDate, formatTimeLabel } from "@/lib/booking/dates";
import { formatAddress, totalDueCents, type BookingDetails } from "@/lib/booking/templates";
import { paymentDue, prepGuideItems } from "@/lib/email/payment";
import { customerBabiesLabel, customerBabyNames, customerFamilyLabel, customerPricingRows, emailChangePolicyText } from "@/lib/email/customer-format";
import { emailImageSet, type EmailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme, type EmailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { backdropSwatches, type EmailSwatch } from "./components/backdrops";
import { BackdropChoice, backdropTextLine } from "./components/BackdropChoice";
import { ChalkBox, ChalkButton, ChalkList, Details, Heading, Paragraph, PhotographersIntro } from "./components/blocks";
import { ChalkLayout } from "./components/ChalkLayout";
import { addPhotos } from "@/lib/booking/extra-babies";
import { isLifestyle } from "@/config/backdrops";

interface Options {
  themeId: string;
  cancelUrl?: string;
  rescheduleUrl?: string;
  rescheduleNoticeHours?: number;
  /** "Adrian & Alondra" photo from /admin (absolute URL), if uploaded. */
  photographersPhoto?: string | null;
  /** The backdrop page (pick or change their backdrop). */
  backdropUrl?: string;
  /** Their street is still to come (booked from a website request): the backdrop block asks them to prepare instead. */
  prepare?: boolean;
  images?: ImageMode;
  locale?: EmailLocale;
}

/** A candid at-home session (Tiny Life at Home): no backdrops, its own arrival and next steps, no newborn prep guide. */
const lifestyleOf = (d: BookingDetails) => isLifestyle(d.bundle.features ?? []);

/**
 * "What happens next", with the bundle's photo count ("choose your 20 favorites"); its last line is about paying. Tiny
 * Life at Home: photos and the tiny movie within 5 days in a download link (owner, Nov 28).
 */
const nextSteps = (d: BookingDetails, locale: EmailLocale) => {
  const m = emailMessages(locale);
  const paid = d.deposit?.status === "paid";
  const items = lifestyleOf(d)
    ? paid ? [...m.lifestyle.next.slice(0, -1), m.lifestyle.nextPaidLast] : m.lifestyle.next
    : paid ? [...m.confirmation.next.slice(0, -1), m.deposit.nextLast] : m.confirmation.next;
  const extraPhotos = d.pricing.addons.reduce((sum, addon) => sum + addon.extraPhotos, 0);
  // the Tiny Life add-on (owner, Nov 28): its tiny movie within 5 days, said before the paying line
  const withFilm = !lifestyleOf(d) && d.pricing.addons.some((a) => a.kind === "film") ? [...items.slice(0, -1), m.confirmation.filmNext, ...items.slice(-1)] : items;
  return withFilm.map((i) => fill(i, { count: addPhotos(d.bundle.photos, extraPhotos) }).replace(/\s+/g, " "));
};

function content(d: BookingDetails, locale: EmailLocale) {
  const m = emailMessages(locale);
  const date = formatLongDate(d.date, locale);
  const due = paymentDue(locale, totalDueCents(d.pricing, d.travel), d.deposit);
  const babyLed = d.babies.length > 1 ? `${m.confirmation.babyLedMany} ${m.confirmation.promiseMany}` : `${m.confirmation.babyLed} ${m.confirmation.promise}`;
  return {
    m,
    date,
    first: d.contact.parentName.split(" ")[0],
    time: fill(m.common.timeRange, { start: formatTimeLabel(d.start, locale), end: formatTimeLabel(d.end, locale) }),
    paymentRows: [...customerPricingRows(d.pricing, locale), ...travelRows(d, locale), ...due.rows] as [string, string][],
    due,
    prepGuide: lifestyleOf(d) ? [] : prepGuideItems(locale, d.deposit?.status === "paid"),
    lifestyle: lifestyleOf(d),
    arrival: lifestyleOf(d) ? m.lifestyle.arrival : m.common.arrival,
    location: d.location ?? formatAddress(d.address),
    babyLed,
  };
}

/** Travel fee + new total, only when there's a fee. */
function travelRows(d: BookingDetails, locale: EmailLocale): [string, string][] {
  const m = emailMessages(locale);
  const fee = d.travel?.feeCents ?? 0;
  if (fee <= 0) return [];
  return [
    [m.common.travelFee, d.travel?.miles === null || d.travel?.miles === undefined ? formatMoney(fee) : fill(m.common.travelFeeValue, { fee: formatMoney(fee), miles: String(d.travel.miles) })],
    [m.common.total, formatMoney(totalDueCents(d.pricing, d.travel))],
  ];
}

/** Customer booking confirmation (follows the active website theme). */
export function BookingConfirmation({
  details: d,
  theme: t,
  images,
  locale,
  cancelUrl,
  rescheduleUrl,
  rescheduleNoticeHours,
  photographersPhoto,
  backdropUrl,
  prepare,
  swatches,
}: Omit<Options, "themeId" | "images"> & { details: BookingDetails; theme: EmailTheme; images: EmailImageSet; locale: EmailLocale; swatches: EmailSwatch[] }) {
  const { m, date, first, time, paymentRows, due, prepGuide, location, babyLed, lifestyle, arrival } = content(d, locale);
  const c = m.confirmation;
  return (
    <ChalkLayout theme={t} images={images} locale={locale} preheader={fill(c.preheader, { date })}>
      <Heading theme={t} eyebrow={c.eyebrow} title={fill(c.title, { name: first })} />
      <Paragraph theme={t} align="center">
        {fill(c.intro, { baby: customerBabyNames(d.babies, locale) || (d.babies.length > 1 ? c.babyFallbackMany : c.babyFallback) })}
      </Paragraph>
      <Details
        theme={t}
        rows={[
          [m.common.reference, d.reference],
          [m.common.bundle, d.bundle.name],
          [m.common.date, date],
          [m.common.time, time],
          [m.common.location, location],
          [d.babies.length > 1 ? m.common.babies : m.common.baby, customerBabiesLabel(d.babies, locale)],
          ...(d.family?.length ? [[m.common.family, customerFamilyLabel(d.family, locale)] as [string, string]] : []),
          ...customerPricingRows(d.pricing, locale),
          ...travelRows(d, locale),
        ]}
      />
      <Paragraph theme={t} align="center">{arrival}</Paragraph>
      <ChalkBox theme={t} title={m.common.payment} rows={paymentRows} note={due.note} />
      {prepare && backdropUrl ? (
        <>
          <Paragraph theme={t} align="center">
            <b>{m.prepare.title}</b>
            <br />
            {lifestyle ? m.lifestyle.prepareText : m.prepare.text}
          </Paragraph>
          <ChalkButton theme={t} label={m.prepare.button} href={backdropUrl} />
        </>
      ) : lifestyle ? null : (
        <BackdropChoice theme={t} locale={locale} picks={d.backdrops ?? []} swatches={swatches} url={backdropUrl} />
      )}
      {prepGuide.length > 0 && <ChalkList theme={t} title={m.prepGuide.title} items={prepGuide} />}
      <ChalkList theme={t} title={c.nextTitle} items={nextSteps(d, locale)} color={t.chalk} mark="•" />
      <PhotographersIntro theme={t} title={c.meetTitle} text={c.meet} footnote={c.spanish} photo={photographersPhoto ? { src: photographersPhoto, alt: c.meetPhotoAlt } : null} />
      <Paragraph theme={t}>{babyLed}</Paragraph>
      <Paragraph theme={t}>{c.changes}</Paragraph>
      {rescheduleUrl && rescheduleNoticeHours !== undefined && (
        <Paragraph theme={t} align="center">
          {emailChangePolicyText(rescheduleNoticeHours, locale)}
        </Paragraph>
      )}
      {rescheduleUrl && <ChalkButton theme={t} label={c.reschedule} href={rescheduleUrl} variant="outline" />}
      {cancelUrl && <ChalkButton theme={t} label={c.cancel} href={cancelUrl} variant="outline" caption={c.cancelCaption} />}
    </ChalkLayout>
  );
}

export async function bookingConfirmationEmail(d: BookingDetails, opts: Options): Promise<RenderedEmail> {
  const locale = opts.locale ?? "en";
  const theme = emailTheme(opts.themeId);
  const images = emailImageSet(theme.id, opts.images ?? "cid");
  const picks = d.backdrops ?? [];
  const backdrop = backdropSwatches(locale, opts.images ?? "cid", picks.length ? picks : undefined);
  const { m, date, first, time, due, prepGuide, location, babyLed, lifestyle, arrival } = content(d, locale);
  const c = m.confirmation;
  const html = await renderHtml(
    <BookingConfirmation
      details={d}
      theme={theme}
      images={images}
      locale={locale}
      cancelUrl={opts.cancelUrl}
      rescheduleUrl={opts.rescheduleUrl}
      rescheduleNoticeHours={opts.rescheduleNoticeHours}
      photographersPhoto={opts.photographersPhoto}
      backdropUrl={opts.backdropUrl}
      prepare={opts.prepare}
      swatches={backdrop.swatches}
    />,
  );
  const text = textLines([
    fill(c.title, { name: first }),
    "",
    `${m.common.reference}: ${d.reference}`,
    `${m.common.bundle}: ${d.bundle.name}`,
    `${m.common.date}: ${date}`,
    `${m.common.time}: ${time}`,
    `${m.common.location}: ${location}`,
    `${d.babies.length > 1 ? m.common.babies : m.common.baby}: ${customerBabiesLabel(d.babies, locale)}`,
    ...(d.family?.length ? [`${m.common.family}: ${customerFamilyLabel(d.family, locale)}`] : []),
    ...customerPricingRows(d.pricing, locale).map(([k, v]) => `${k}: ${v}`),
    ...travelRows(d, locale).map(([k, v]) => `${k}: ${v}`),
    "",
    arrival,
    "",
    ...due.rows.map(([k, v]) => `${k}: ${v}`),
    "",
    due.note,
    "",
    opts.prepare && opts.backdropUrl ? fill(lifestyle ? m.lifestyle.prepareTextLine : m.prepare.textLine, { url: opts.backdropUrl }) : lifestyle ? "" : backdropTextLine(locale, picks, opts.backdropUrl),
    "",
    ...(prepGuide.length ? [`${m.prepGuide.title}:`, ...prepGuide.map((i) => `- ${i}`), ""] : []),
    `${c.nextTitle}:`,
    ...nextSteps(d, locale).map((i) => `- ${i}`),
    "",
    `${c.meetTitle}: ${c.meet} ${c.spanish}`,
    "",
    babyLed,
    c.changes,
    opts.rescheduleUrl && opts.rescheduleNoticeHours !== undefined && `\n${emailChangePolicyText(opts.rescheduleNoticeHours, locale)}`,
    opts.rescheduleUrl && fill(c.rescheduleText, { url: opts.rescheduleUrl }),
    opts.cancelUrl && fill(c.cancelText, { url: opts.cancelUrl }),
    "",
    fill(m.layout.signature, { email: site.contact.email ?? "" }),
  ]);
  const subject = fill(c.subject, { reference: d.reference, date, time: formatTimeLabel(d.start, locale) });
  return { subject, html, text, attachments: [...images.attachments, ...backdrop.attachments] };
}
