import { site } from "@/config/site";
import { emailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { formatMoney } from "@/lib/pricing/engine";
import { ChalkButton, Heading, Paragraph } from "./components/blocks";
import { ChalkLayout } from "./components/ChalkLayout";

/**
 * "Your gallery closes in 7 days" (brief 09): sent once by the daily reminders, 7 days before the gallery closes
 * (90 days after delivery). The pay button only while they still owe (approved in the preview, Dec 3).
 */
export async function galleryClosingEmail(p: {
  parentName: string;
  /** "January 2, 2027", in the family's language. */
  date: string;
  galleryUrl: string;
  /** Still unpaid: what they owe and the booking's pay link. */
  pay: { amountCents: number; url: string } | null;
  themeId: string;
  locale?: EmailLocale;
  images?: ImageMode;
}): Promise<RenderedEmail> {
  const locale = p.locale ?? "en";
  const t = emailTheme(p.themeId);
  const images = emailImageSet(t.id, p.images ?? "cid");
  const m = emailMessages(locale);
  const x = m.galleryClosing;
  const name = p.parentName.split(" ")[0];
  const pay = p.pay && p.pay.amountCents > 0 ? { amount: formatMoney(p.pay.amountCents), url: p.pay.url } : null;
  const html = await renderHtml(
    <ChalkLayout theme={t} images={images} locale={locale} preheader={fill(x.preheader, { date: p.date })}>
      <Heading theme={t} eyebrow={x.eyebrow} title={fill(x.title, { name })} />
      <Paragraph theme={t} align="center">
        {fill(x.body, { date: p.date })}
      </Paragraph>
      <ChalkButton theme={t} label={x.button} href={p.galleryUrl} variant="solid" />
      {pay && (
        <>
          <Paragraph theme={t} align="center">
            {fill(m.gallery.payReminder, { amount: pay.amount })}
          </Paragraph>
          <ChalkButton theme={t} label={fill(m.gallery.payButton, { amount: pay.amount })} href={pay.url} variant="outline" />
        </>
      )}
      <Paragraph theme={t} align="center" muted>
        {m.common.questions}
      </Paragraph>
    </ChalkLayout>,
  );
  const text = textLines([
    fill(x.title, { name }),
    "",
    fill(x.body, { date: p.date }),
    fill(x.buttonText, { url: p.galleryUrl }),
    ...(pay ? ["", fill(m.gallery.payReminder, { amount: pay.amount }), fill(m.gallery.payText, { amount: pay.amount, url: pay.url })] : []),
    "",
    m.common.questions,
    fill(m.layout.signature, { email: site.contact.email ?? "" }),
  ]);
  return { subject: x.subject, html, text, attachments: images.attachments };
}
