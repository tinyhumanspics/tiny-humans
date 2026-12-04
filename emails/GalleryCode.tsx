import { site } from "@/config/site";
import { emailImageSet } from "@/lib/email/images";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { renderHtml, textLines } from "@/lib/email/render";
import { emailTheme, type EmailTheme } from "@/lib/email/theme";
import type { ImageMode, RenderedEmail } from "@/lib/email/types";
import { BODY_FONT, Heading, Paragraph } from "./components/blocks";
import { ChalkLayout } from "./components/ChalkLayout";

/** The 6 digits in a dashed yellow box, like the PIN box (plain bold digits: easy to read and copy). */
function CodeBox({ theme: t, code, note }: { theme: EmailTheme; code: string; note: string }) {
  return (
    <tr>
      <td className="th-pad" align="center" style={{ padding: "18px 36px 0" }}>
        <table role="presentation" cellPadding="0" cellSpacing="0" border={0} align="center" style={{ border: `2px dashed ${t.yellow}`, borderRadius: 10 }}>
          <tr>
            <td align="center" style={{ padding: "14px 28px" }}>
              <p style={{ margin: 0, fontFamily: BODY_FONT, fontSize: 36, fontWeight: "bold", letterSpacing: 8, lineHeight: 1.2, color: t.yellow }}>{code}</p>
              <p style={{ margin: "6px 0 0", fontFamily: BODY_FONT, fontSize: 14, lineHeight: 1.5, color: t.chalk }}>{note}</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  );
}

/**
 * The gallery sign-in code (brief 09): "Your Tiny Humans code: 123456. It works for 10 minutes." The code is in the
 * subject too, so the parent sees it without opening the email. In the language of the page they asked from.
 */
export async function galleryCodeEmail(p: { code: string; parentName: string; babyName: string | null; themeId: string; locale?: EmailLocale; images?: ImageMode }): Promise<RenderedEmail> {
  const locale = p.locale ?? "en";
  const t = emailTheme(p.themeId);
  const images = emailImageSet(t.id, p.images ?? "cid");
  const m = emailMessages(locale);
  const x = m.galleryCode;
  const name = p.parentName.split(" ")[0];
  const baby = p.babyName?.trim() ? fill(x.baby, { name: p.babyName.trim().split(/\s+/)[0] }) : x.yourBaby;
  const html = await renderHtml(
    <ChalkLayout theme={t} images={images} locale={locale} preheader={x.preheader}>
      <Heading theme={t} eyebrow={x.eyebrow} title={fill(x.title, { name })} />
      <Paragraph theme={t} align="center">
        {fill(x.intro, { baby })}
      </Paragraph>
      <CodeBox theme={t} code={p.code} note={x.expires} />
      <Paragraph theme={t} align="center" muted>
        {x.notYou}
      </Paragraph>
    </ChalkLayout>,
  );
  const text = textLines([fill(x.title, { name }), "", fill(x.intro, { baby }), "", p.code, x.expires, "", x.notYou, fill(m.layout.signature, { email: site.contact.email ?? "" })]);
  return { subject: fill(x.subject, { code: p.code }), html, text, attachments: images.attachments };
}
