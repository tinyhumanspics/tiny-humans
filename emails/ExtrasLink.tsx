import { site } from "@/config/site";
import { formatLongDate } from "@/lib/booking/dates";
import { emailImageSet, type EmailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme, type EmailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { ChalkButton, Heading, Paragraph } from "./components/blocks";
import { ChalkLayout } from "./components/ChalkLayout";

interface Options {
  themeId: string;
  /** The family's signed extras page. */
  url: string;
  /** The page's last open day (YYYY-MM-DD, Miami). */
  openUntil: string;
  images?: ImageMode;
  locale?: EmailLocale;
}

const lines = (parentName: string, o: Options, locale: EmailLocale) => {
  const x = emailMessages(locale).extrasLink;
  const date = formatLongDate(o.openUntil, locale);
  return { x, preheader: fill(x.preheader, { date }), title: fill(x.title, { name: parentName.split(" ")[0] }), open: fill(x.open, { date }) };
};

/**
 * Sent from /admin → Leads ("Email the extras link", owner Nov 28): a family who asked for more photos gets their extras
 * page; sending it opens the page again for the days set in Pricing.
 */
export function ExtrasLink({ parentName, theme: t, images, locale, o }: { parentName: string; theme: EmailTheme; images: EmailImageSet; locale: EmailLocale; o: Options }) {
  const { x, preheader, title, open } = lines(parentName, o, locale);
  return (
    <ChalkLayout theme={t} images={images} locale={locale} preheader={preheader}>
      <Heading theme={t} eyebrow={x.eyebrow} title={title} />
      <Paragraph theme={t} align="center">
        {x.intro}
      </Paragraph>
      <ChalkButton theme={t} label={x.button} href={o.url} variant="solid" />
      <Paragraph theme={t} align="center">
        {open}
      </Paragraph>
      <Paragraph theme={t} align="center" muted>
        {x.help}
      </Paragraph>
    </ChalkLayout>
  );
}

export async function extrasLinkEmail(parentName: string, opts: Options): Promise<RenderedEmail> {
  const locale = opts.locale ?? "en";
  const theme = emailTheme(opts.themeId);
  const images = emailImageSet(theme.id, opts.images ?? "cid");
  const { x, title, open } = lines(parentName, opts, locale);
  const html = await renderHtml(<ExtrasLink parentName={parentName} theme={theme} images={images} locale={locale} o={opts} />);
  const text = textLines([title, "", x.intro, fill(x.buttonText, { url: opts.url }), "", open, "", x.help, fill(emailMessages(locale).layout.signature, { email: site.contact.email ?? "" })]);
  return { subject: x.subject, html, text, attachments: images.attachments };
}
