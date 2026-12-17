import { site } from "@/config/site";
import { emailImageSet, type EmailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme, type EmailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { Heading, Paragraph } from "./components/blocks";
import { ChalkLayout } from "./components/ChalkLayout";
import { ReviewStars, reviewStarsText } from "./components/ReviewStars";

interface Options {
  themeId: string;
  parentName: string;
  babyName: string | null;
  /** Their review form (the booking's permanent link). */
  reviewUrl: string;
  images?: ImageMode;
  locale?: EmailLocale;
}

/**
 * "A tiny favor?" (owner, Dec 17): one reminder a week after the gallery email, only while they haven't left a review.
 * Never sent twice.
 */
export function ReviewReminder({ theme: t, images, locale, parentName, babyName, reviewUrl }: { theme: EmailTheme; images: EmailImageSet; locale: EmailLocale } & Omit<Options, "themeId" | "images" | "locale">) {
  const m = emailMessages(locale);
  const x = m.reviewReminder;
  const first = parentName.split(" ")[0];
  return (
    <ChalkLayout theme={t} images={images} locale={locale} preheader={x.preheader}>
      <Heading theme={t} eyebrow={x.eyebrow} title={fill(x.title, { name: first })} />
      <Paragraph theme={t} align="center">
        {fill(x.intro, { baby: babyName?.trim() || m.confirmation.babyFallback })}
      </Paragraph>
      <ReviewStars theme={t} locale={locale} url={reviewUrl} title={x.starsTitle} text={m.reviewAsk.galleryText} />
      <Paragraph theme={t} align="center" muted>
        {x.once}
      </Paragraph>
    </ChalkLayout>
  );
}

export async function reviewReminderEmail(opts: Options): Promise<RenderedEmail> {
  const locale = opts.locale ?? "en";
  const theme = emailTheme(opts.themeId);
  const images = emailImageSet(theme.id, opts.images ?? "cid");
  const m = emailMessages(locale);
  const x = m.reviewReminder;
  const first = opts.parentName.split(" ")[0];
  const html = await renderHtml(<ReviewReminder theme={theme} images={images} locale={locale} parentName={opts.parentName} babyName={opts.babyName} reviewUrl={opts.reviewUrl} />);
  const text = textLines([
    fill(x.title, { name: first }),
    "",
    fill(x.intro, { baby: opts.babyName?.trim() || m.confirmation.babyFallback }),
    "",
    ...reviewStarsText(locale, opts.reviewUrl, x.starsTitle, m.reviewAsk.galleryText),
    "",
    x.once,
    fill(m.layout.signature, { email: site.contact.email ?? "" }),
  ]);
  return { subject: fill(x.subject, { name: first }), html, text, attachments: images.attachments };
}
