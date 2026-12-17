import type { EmailTheme } from "@/lib/email/theme";
import { emailMessages, fill, type EmailLocale } from "@/lib/email/messages";
import { REVIEW_STARS, reviewStarUrl } from "@/lib/reviews/asks";
import { BODY_FONT, CHALK_FONT } from "./blocks";

/**
 * "Tap a star" (owner, Dec 17: push parents to leave a review): a yellow box with a title, a line and five star links;
 * each opens the review form with that star picked. Every family sees the same five stars.
 */
export function ReviewStars({ theme: t, locale, url, title, text }: { theme: EmailTheme; locale: EmailLocale; url: string; title: string; text: string }) {
  const m = emailMessages(locale).reviewAsk;
  return (
    <tr>
      <td className="th-pad" align="center" style={{ padding: "22px 36px 0" }}>
        <table role="presentation" width="100%" cellPadding="0" cellSpacing="0" border={0} style={{ border: `2px solid ${t.yellow}`, borderRadius: 12 }}>
          <tr>
            <td align="center" style={{ padding: "16px 18px 12px" }}>
              <p style={{ margin: 0, fontFamily: CHALK_FONT, fontSize: 24, lineHeight: 1.25, color: t.yellow }}>{title}</p>
              <p style={{ margin: "8px 0 0", fontFamily: BODY_FONT, fontSize: 15, lineHeight: 1.55, color: t.chalk }}>{text}</p>
              <table role="presentation" cellPadding="0" cellSpacing="0" border={0} align="center" style={{ margin: "10px auto 0" }} aria-label={m.stars}>
                <tr>
                  {REVIEW_STARS.map((n) => (
                    <td key={n} align="center" style={{ padding: "0 3px" }}>
                      <a href={reviewStarUrl(url, n)} target="_blank" title={fill(m.star, { n: String(n) })} aria-label={fill(m.star, { n: String(n) })} style={{ display: "inline-block", padding: "2px 4px", fontFamily: BODY_FONT, fontSize: 36, lineHeight: 1.1, color: t.yellow, textDecoration: "none" }}>
                        ★
                      </a>
                    </td>
                  ))}
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  );
}

/** The plain-text email's lines for the same ask. */
export const reviewStarsText = (locale: EmailLocale, url: string, title: string, text: string) => [title, text, fill(emailMessages(locale).reviewAsk.textLine, { url })];
