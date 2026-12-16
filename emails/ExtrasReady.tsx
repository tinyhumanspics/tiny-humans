import { site } from "@/config/site";
import { emailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { ChalkButton, Heading, Paragraph } from "./components/blocks";
import { ChalkLayout } from "./components/ChalkLayout";

/**
 * "Email them: your extra photos are ready" (owner, Dec 4): extra photos bought after delivery are edited and in
 * their gallery now. With `kind: "raw"`, "your RAW files are ready" (owner, Dec 15): they can download the original
 * files from their gallery. Sent from the family's card, in the family's language, with the live theme.
 */
export async function extrasReadyEmail(p: { kind?: "extras" | "raw"; parentName: string; galleryUrl: string; themeId: string; locale?: EmailLocale; images?: ImageMode }): Promise<RenderedEmail> {
  const locale = p.locale ?? "en";
  const t = emailTheme(p.themeId);
  const images = emailImageSet(t.id, p.images ?? "cid");
  const m = emailMessages(locale);
  const x = p.kind === "raw" ? m.rawReady : m.extrasReady;
  const name = p.parentName.split(" ")[0];
  const html = await renderHtml(
    <ChalkLayout theme={t} images={images} locale={locale} preheader={x.preheader}>
      <Heading theme={t} eyebrow={x.eyebrow} title={fill(x.title, { name })} />
      <Paragraph theme={t} align="center">
        {x.intro}
      </Paragraph>
      <ChalkButton theme={t} label={x.button} href={p.galleryUrl} variant="solid" />
      <Paragraph theme={t} align="center" muted>
        {m.common.questions}
      </Paragraph>
    </ChalkLayout>,
  );
  const text = textLines([fill(x.title, { name }), "", x.intro, fill(x.buttonText, { url: p.galleryUrl }), "", m.common.questions, fill(m.layout.signature, { email: site.contact.email ?? "" })]);
  return { subject: fill(x.subject, { name }), html, text, attachments: images.attachments };
}
