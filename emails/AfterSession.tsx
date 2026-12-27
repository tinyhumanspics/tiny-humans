import { site } from "@/config/site";
import { formatMoney } from "@/lib/pricing/engine";
import type { AfterSessionDetails } from "@/lib/booking/templates";
import { emailImageSet, type EmailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme, type EmailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { ChalkBox, ChalkButton, ChalkList, Heading, Paragraph } from "./components/blocks";
import { ExtrasOffer, extrasOfferText, type EmailExtras } from "./components/ExtrasOffer";
import { ChalkLayout } from "./components/ChalkLayout";
import { ReviewStars, reviewStarsText } from "./components/ReviewStars";

interface Options {
  themeId: string;
  /** The Pixieset gallery where the family picks their favorites. */
  galleryUrl: string;
  /** How many favorites they choose (the bundle's edited photos, e.g. "20"). */
  favorites: string;
  /** Exact amount still due (cents). 0 = nothing to pay. */
  amountCents: number;
  /** Already paid (e.g. with the payment link before the session): no payment request. */
  paid: boolean;
  /** The booking's payment link (never expires). */
  payUrl?: string;
  /** Their gallery asks them to pay first (owner, Dec 26): the payment box says what opens then. */
  payFirst?: boolean;
  /** "Want more photos?" (owner, Nov 20): the extras page and what's still on offer; none = extras off or all bought. */
  extras?: EmailExtras;
  /** "Loving your first look?" (owner, Dec 17): their review form; none once they left a review. */
  reviewUrl?: string;
  /**
   * Two parents (owner, Dec 27): the other one's first name and, when they split the photos, how many that one chooses
   * (null = they pick together). `second`: this copy goes to the second parent: no pay button, no "for having us".
   */
  two?: { other: string; theirs: string | null; second?: boolean };
  images?: ImageMode;
  locale?: EmailLocale;
}

/**
 * "Send sneak peek" (from /admin after the session): thank-you, the Pixieset gallery to choose their favorites, more
 * photos to add (when extras are on), "Loving your first look?" with five stars (owner, Dec 17), and the payment button
 * only while the session is unpaid.
 */
export function SneakPeek({ details: d, theme: t, images, locale, galleryUrl, favorites, amountCents, paid, payUrl, payFirst, extras, reviewUrl, two }: { details: AfterSessionDetails; theme: EmailTheme; images: EmailImageSet; locale: EmailLocale } & Omit<Options, "themeId" | "images" | "locale">) {
  const m = emailMessages(locale);
  const x = m.afterSession;
  const first = d.parentName.split(" ")[0];
  const amount = formatMoney(amountCents);
  const v = { count: favorites, bundle: d.bundleName };
  return (
    <ChalkLayout theme={t} images={images} locale={locale} preheader={fill(x.preheader, v)}>
      <Heading theme={t} eyebrow={x.eyebrow} title={fill(two?.second ? x.secondTitle : x.title, { name: first })} />
      <Paragraph theme={t} align="center">
        {fill(x.intro, { baby: d.babyName || m.confirmation.babyFallback })}
      </Paragraph>
      <ChalkButton theme={t} label={x.galleryButton} href={galleryUrl} variant="solid" />
      {two && (
        <Paragraph theme={t} align="center">
          {twoText(x, two, favorites)}
        </Paragraph>
      )}
      <ChalkList theme={t} title={fill(x.pickTitle, v)} items={x.pick.map((i) => fill(i, v))} />
      {reviewUrl && <ReviewStars theme={t} locale={locale} url={reviewUrl} title={m.reviewAsk.peekTitle} text={m.reviewAsk.peekText} />}
      {extras && <ExtrasOffer theme={t} locale={locale} extras={extras} count={favorites} />}
      {two?.second ? (
        payFirst && amountCents > 0 && !paid && (
          <Paragraph theme={t} align="center">
            {x.secondPay}
          </Paragraph>
        )
      ) : amountCents <= 0 ? (
        <Paragraph theme={t} align="center">
          {x.nothingDue}
        </Paragraph>
      ) : paid || !payUrl ? (
        <Paragraph theme={t} align="center">
          {x.paid}
        </Paragraph>
      ) : (
        <>
          <ChalkBox
            theme={t}
            title={x.payTitle}
            rows={[
              [m.common.bundle, d.bundleName],
              [x.amountDue, amount],
            ]}
            note={payFirst ? `${x.payFirst} ${x.payNote}` : x.payNote}
          />
          <ChalkButton theme={t} label={fill(x.payButton, { amount })} href={payUrl} variant="outline" />
        </>
      )}
      <Paragraph theme={t} align="center" muted>
        {m.common.questions}
      </Paragraph>
    </ChalkLayout>
  );
}

/** Under the button: how two parents choose, and (the second one) that their own email opens it. */
const twoText = (x: ReturnType<typeof emailMessages>["afterSession"], two: NonNullable<Options["two"]>, count: string) =>
  [fill(two.theirs === null ? x.twoTogether : x.twoSplit, { other: two.other, count, theirs: two.theirs ?? "" }), two.second && x.secondSignIn].filter(Boolean).join(" ");

export async function sneakPeekEmail(d: AfterSessionDetails, opts: Options): Promise<RenderedEmail> {
  const locale = opts.locale ?? "en";
  const theme = emailTheme(opts.themeId);
  const images = emailImageSet(theme.id, opts.images ?? "cid");
  const m = emailMessages(locale);
  const x = m.afterSession;
  const first = d.parentName.split(" ")[0];
  const amount = formatMoney(opts.amountCents);
  const v = { count: opts.favorites, bundle: d.bundleName };
  const html = await renderHtml(<SneakPeek details={d} theme={theme} images={images} locale={locale} galleryUrl={opts.galleryUrl} favorites={opts.favorites} amountCents={opts.amountCents} paid={opts.paid} payUrl={opts.payUrl} payFirst={opts.payFirst} extras={opts.extras} reviewUrl={opts.reviewUrl} two={opts.two} />);
  const owes = opts.amountCents > 0 && !opts.paid && opts.payUrl;
  const second = opts.two?.second;
  const text = textLines([
    fill(second ? x.secondTitle : x.title, { name: first }),
    "",
    fill(x.intro, { baby: d.babyName || m.confirmation.babyFallback }),
    fill(x.galleryText, { url: opts.galleryUrl }),
    !!opts.two && twoText(x, opts.two, opts.favorites),
    "",
    `${fill(x.pickTitle, v)}:`,
    ...x.pick.map((i) => `- ${fill(i, v)}`),
    "",
    ...(opts.reviewUrl ? [...reviewStarsText(locale, opts.reviewUrl, m.reviewAsk.peekTitle, m.reviewAsk.peekText), ""] : []),
    ...(opts.extras ? extrasOfferText(locale, opts.extras, opts.favorites) : []),
    second ? !!opts.payFirst && opts.amountCents > 0 && !opts.paid && x.secondPay : opts.amountCents <= 0 ? x.nothingDue : owes ? `${x.amountDue}: ${amount} (${d.bundleName})` : x.paid,
    owes && opts.payFirst && x.payFirst,
    owes && fill(x.payText, { amount, url: opts.payUrl! }),
    "",
    m.common.questions,
    fill(m.layout.signature, { email: site.contact.email ?? "" }),
  ]);
  return { subject: fill(x.subject, { name: first, count: opts.favorites }), html, text, attachments: images.attachments };
}
