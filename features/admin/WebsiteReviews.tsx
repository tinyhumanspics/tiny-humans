"use client";

import { useEffect, useState } from "react";
import type { AdminApi, WebsiteReviewList } from "@/lib/admin/client";
import { reviewPreview, type WebsiteReview } from "@/lib/reviews/public";
import type { AppLocale } from "@/i18n/config";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

type Note = { kind: "ok" | "error"; text: string } | null;
const LANG: Record<AppLocale, string> = { en: "English", es: "Spanish" };
const day = (iso: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric" });

/** The review at the top of a language's pages: the owner's pick, else the newest picked one in that language (as the site does). */
function topOf(reviews: WebsiteReview[], locale: AppLocale): { review: WebsiteReview; chosen: boolean } | null {
  const chosen = reviews.find((r) => r.approved && r.top.includes(locale));
  if (chosen) return { review: chosen, chosen: true };
  const newest = reviews.find((r) => r.approved && r.lang === locale);
  return newest ? { review: newest, chosen: false } : null;
}

/**
 * /admin → Settings, "Reviews on the website" (owner, Dec 19: a review in Spanish was the quote on the English pages).
 * Every review the family said OK to show: on the website or not, and which one is the quote at the top of the English
 * pages and of the Spanish pages (home page and ad page).
 */
export default function WebsiteReviews({ api }: { api: AdminApi }) {
  const [list, setList] = useState<WebsiteReviewList | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  useEffect(() => {
    api.websiteReviews().then(setList, (e: unknown) => setNote({ kind: "error", text: e instanceof Error ? e.message : "Couldn't load the reviews." }));
  }, [api]);

  const change = async (key: string, fn: () => Promise<WebsiteReviewList>, ok: string) => {
    setBusy(key);
    setNote(null);
    try {
      setList(await fn());
      setNote({ kind: "ok", text: ok });
    } catch (e) {
      setNote({ kind: "error", text: e instanceof Error ? e.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(null);
    }
  };

  const reviews = list?.reviews ?? [];
  const tops = (["en", "es"] as const).map((locale) => ({ locale, top: topOf(reviews, locale) }));
  return (
    <>
      <h2 className={cn(styles.h2, "chalk")}>Reviews on the website</h2>
      <ChalkBox className={styles.publicationCard} seed={967} wobble={2.2} strokeWidth={2.2}>
        <p className={cn(styles.hintSmall, "chalk-soft")}>
          The top review is the quote under the first button on the home page and the ad page. Under &ldquo;What families say&rdquo;, reviews in the page&apos;s language come first.
        </p>
        {!list && !note && <p className={cn(styles.hintSmall, "chalk-soft")}>Loading…</p>}
        {list && !list.ready && <p className={cn(styles.hintSmall, "chalk-soft")}>Reviews need the database.</p>}
        {list?.ready && (
          <div>
            {tops.map(({ locale, top }) => (
              <p key={locale} className={cn(styles.leadLine, "chalk-soft")}>
                Top of the {LANG[locale]} pages: {top ? <b>{top.review.displayName}</b> : "none yet"}
                {top && !top.chosen && <span className={styles.leadMeta}> (the newest in {LANG[locale]}, until you choose)</span>}
              </p>
            ))}
          </div>
        )}
        {list?.ready && reviews.length === 0 && <p className={cn(styles.hintSmall, "chalk-soft")}>No reviews yet that the family said OK to show.</p>}
        {reviews.length > 0 && (
          <ul className={styles.reviewPicks} aria-label="Reviews the family said OK to show">
            {reviews.map((r) => {
              const preview = reviewPreview(r.body, 160);
              const isTop = tops.some((t) => t.top?.chosen && t.top.review.reference === r.reference);
              return (
                <li key={r.reference} className={cn(styles.reviewPick, isTop && styles.reviewPickTop)}>
                  <p className={cn(styles.leadLine, "chalk-soft")}>
                    <span aria-label={`${r.rating} of 5 stars`}>{"★".repeat(r.rating)}{"☆".repeat(5 - r.rating)}</span> <b>{r.displayName}</b>
                  </p>
                  <p className={cn(styles.leadMeta, "chalk-soft")}>
                    {r.parentName} · booked in {LANG[r.lang]} · {day(r.at)}
                  </p>
                  <p className={cn(styles.reviewQuote, "chalk-soft")} lang={r.lang}>
                    &ldquo;{preview && open !== r.reference ? preview : r.body}&rdquo;
                    {preview && (
                      <>
                        {" "}
                        <button type="button" className={styles.linkButton} aria-expanded={open === r.reference} onClick={() => setOpen(open === r.reference ? null : r.reference)}>
                          {open === r.reference ? "Less" : "Read more"}
                        </button>
                      </>
                    )}
                  </p>
                  <label className={styles.toggle}>
                    <input
                      type="checkbox"
                      checked={r.approved}
                      disabled={busy !== null}
                      onChange={(e) => change(`${r.reference}-on`, () => api.setWebsiteReview({ reference: r.reference, approved: e.target.checked }), e.target.checked ? `${r.displayName}'s review is on the website.` : `${r.displayName}'s review is off the website.`)}
                    />
                    <span className="chalk-soft">On the website</span>
                  </label>
                  <p className={styles.contactActions}>
                    {(["en", "es"] as const).map((locale) => {
                      const on = r.approved && r.top.includes(locale);
                      return (
                        <button
                          key={locale}
                          type="button"
                          className={styles.smallButton}
                          aria-pressed={on}
                          disabled={busy !== null}
                          onClick={() =>
                            change(
                              `${r.reference}-${locale}`,
                              () => api.setWebsiteReview({ reference: r.reference, locale, on: !on }),
                              on ? `Off the top of the ${LANG[locale]} pages: the newest review in ${LANG[locale]} is there now.` : `${r.displayName}'s review is at the top of the ${LANG[locale]} pages.`,
                            )
                          }
                        >
                          {busy === `${r.reference}-${locale}` ? "Saving…" : `${on ? "✓ " : ""}Top of ${LANG[locale]} pages`}
                        </button>
                      );
                    })}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        {note && (
          <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
            {note.text}
          </p>
        )}
        <p className={cn(styles.hintSmall, "chalk-soft")}>Only reviews the family said OK to show are here. Changes show on the website right away.</p>
      </ChalkBox>
    </>
  );
}
