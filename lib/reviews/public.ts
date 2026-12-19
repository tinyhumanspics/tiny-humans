import type { AppLocale } from "@/i18n/config";

/** What the website shows of a review the owner picked in /admin (the family said OK): no booking or contact details. */
export interface PublicReview {
  rating: number;
  body: string;
  /** The name the family chose to show, e.g. "Ana M." */
  displayName: string;
  /** The language the family booked in (the review's most likely language, for screen readers). */
  lang: AppLocale;
}

/** How many picked reviews the home page and the ad landing page show. */
export const PUBLIC_REVIEWS_MAX = 6;

/** A picked review and the pages it's the top quote of (owner, Dec 19). */
export interface PickedReview extends PublicReview {
  top: AppLocale[];
}

/**
 * The reviews a page shows, in order (owner, Dec 19: a review in Spanish at the top of the English pages had nothing to
 * do with them). First the one the owner put at the top of this language's pages, else the newest in the page's
 * language: the quote under the first screen's button. Then the others in the page's language, then the rest, which
 * show labelled ("in Spanish", "en inglés"). `picked`: newest first.
 */
export function reviewsForPage(picked: PickedReview[], locale: AppLocale, max = PUBLIC_REVIEWS_MAX): PublicReview[] {
  const top = picked.find((r) => r.top.includes(locale)) ?? picked.find((r) => r.lang === locale);
  const rest = picked.filter((r) => r !== top);
  return [...(top ? [top] : []), ...rest.filter((r) => r.lang === locale), ...rest.filter((r) => r.lang !== locale)]
    .slice(0, max)
    .map((r) => ({ rating: r.rating, body: r.body, displayName: r.displayName, lang: r.lang }));
}

/** /admin → Settings, "Reviews on the website": a review the family said OK to show. */
export interface WebsiteReview {
  /** Their booking's reference (one review per booking). */
  reference: string;
  parentName: string;
  rating: number;
  body: string;
  displayName: string;
  lang: AppLocale;
  at: string;
  /** Picked for the website. */
  approved: boolean;
  /** The pages it's the top quote of. */
  top: AppLocale[];
}

/** Long reviews show about this many characters, then "Read more". */
export const REVIEW_PREVIEW_CHARS = 220;

/**
 * The start of a long review, cut after a whole word, with "…". Null when the review is short enough to show whole
 * (it never hides just a few words behind "Read more").
 */
export function reviewPreview(body: string, max = REVIEW_PREVIEW_CHARS): string | null {
  const text = body.trim();
  if (text.length <= max + 40) return null;
  const cut = text.slice(0, max);
  const lastSpace = cut.search(/\s\S*$/);
  const words = lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut;
  return `${words.replace(/[\s.,;:!?¡¿—–-]+$/u, "")}…`;
}
