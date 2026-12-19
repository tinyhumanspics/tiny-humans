"use client";

import { useEffect, useId, useRef, useState } from "react";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import Reveal from "@/components/layout/Reveal/Reveal";
import SectionHeading from "@/components/layout/SectionHeading/SectionHeading";
import { reviewPreview, type PublicReview } from "@/lib/reviews/public";
import { fill } from "@/lib/email/messages";
import { cn } from "@/lib/cn";
import type { AppLocale } from "@/i18n/config";
import en from "@/messages/en.json";
import styles from "./Reviews.module.css";

type Messages = typeof en.reviewsSection;
type Langs = typeof en.landing.proofLang;

/** Reviews per slide (owner, Nov 30): two at a time, then swipe or tap the arrow for the next two. */
const PER_SLIDE = 2;

/**
 * "What families say": the reviews the owner picked in /admin → Leads ("Use on the website"; only reviews the family
 * said OK to show), the page's language first (owner, Dec 19: his top pick for it leads, see reviewsForPage), between
 * the photographers and the questions on the ad page and the home page. Renders nothing while
 * there are none. Two reviews per slide (side by side from 700 px, stacked on phones); with more than two, the slides
 * swipe sideways and arrows + dots move between them. A review in the other language is shown as written, labelled
 * ("en inglés", brief 05).
 */
export default function Reviews({ reviews, messages = en.reviewsSection, locale = "en", langs = en.landing.proofLang }: { reviews: PublicReview[]; messages?: Messages; locale?: AppLocale; langs?: Langs }) {
  const trackRef = useRef<HTMLUListElement>(null);
  const [current, setCurrent] = useState(0);
  const slides: PublicReview[][] = [];
  for (let i = 0; i < reviews.length; i += PER_SLIDE) slides.push(reviews.slice(i, i + PER_SLIDE));
  const many = slides.length > 1;

  // The row is as tall as the slide on screen, so shorter reviews don't leave a gap above the arrows.
  useEffect(() => {
    const track = trackRef.current;
    if (!track || !many) return;
    const fit = () => {
      const slide = track.children[current] as HTMLElement | undefined;
      if (slide) track.style.height = `${slide.offsetHeight}px`;
    };
    fit();
    const ro = new ResizeObserver(fit);
    for (const slide of track.children) ro.observe(slide);
    return () => ro.disconnect();
  }, [current, many]);

  if (!reviews.length) return null;
  const id = "reviews-title";

  const onScroll = () => {
    const track = trackRef.current;
    if (track?.clientWidth) setCurrent(Math.round(track.scrollLeft / track.clientWidth));
  };
  const show = (slide: number) => {
    const track = trackRef.current;
    if (!track) return;
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    track.scrollTo({ left: slide * track.clientWidth, behavior: smooth ? "smooth" : "auto" });
  };

  return (
    <section className={cn("container", styles.section)} aria-labelledby={id}>
      <SectionHeading id={id} title={messages.title} subtitle={messages.subtitle} slot="portfolio" align="center" />
      <div role={many ? "region" : undefined} aria-roledescription={many ? messages.carousel : undefined} aria-labelledby={many ? id : undefined}>
        <ul ref={trackRef} className={styles.track} onScroll={many ? onScroll : undefined}>
          {slides.map((slide, s) => (
            <li
              key={s}
              className={styles.slide}
              data-count={slide.length}
              role={many ? "group" : undefined}
              aria-roledescription={many ? messages.slide : undefined}
              aria-label={many ? fill(messages.slideOf, { n: String(s + 1), total: String(slides.length) }) : undefined}
            >
              {slide.map((review, i) => {
                const index = s * PER_SLIDE + i;
                return (
                  <Reveal key={`${index}-${review.displayName}`} className={styles.item} delay={i * 90}>
                    <ReviewCard review={review} index={index} messages={messages} lang={review.lang !== locale ? langs[review.lang] : null} />
                  </Reveal>
                );
              })}
            </li>
          ))}
        </ul>
        {many && (
          <div className={styles.controls}>
            <button type="button" className={styles.arrow} onClick={() => show(current - 1)} disabled={current === 0} aria-label={messages.previous}>
              <ChalkDoodle name="arrowLeft" size={30} />
            </button>
            <div className={styles.dots}>
              {slides.map((_, s) => (
                <button
                  key={s}
                  type="button"
                  className={styles.dot}
                  onClick={() => show(s)}
                  aria-current={s === current ? "true" : undefined}
                  aria-label={fill(messages.slideOf, { n: String(s + 1), total: String(slides.length) })}
                >
                  <span aria-hidden="true" />
                </button>
              ))}
            </div>
            <button type="button" className={styles.arrow} onClick={() => show(current + 1)} disabled={current === slides.length - 1} aria-label={messages.next}>
              <ChalkDoodle name="arrowRight" size={30} />
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

function ReviewCard({ review, index, messages, lang }: { review: PublicReview; index: number; messages: Messages; lang: string | null }) {
  const [open, setOpen] = useState(false);
  const textId = useId();
  const preview = reviewPreview(review.body);
  return (
    <ChalkBox className={styles.card} seed={810 + index * 7} wobble={2.6} strokeWidth={2.4}>
      <span className={cn(styles.mark, "chalk")} aria-hidden="true">“</span>
      <figure className={styles.figure}>
        {/* one grain mask for the five stars */}
        <span className={cn(styles.stars, "chalk-grain")} role="img" aria-label={fill(messages.rating, { rating: String(review.rating) })}>
          {[1, 2, 3, 4, 5].map((n) => (
            <ChalkDoodle
              key={n}
              name="star"
              size={24}
              grain={false}
              strokeWidth={2.6}
              color={n <= review.rating ? "var(--sun-yellow)" : "var(--chalk-dim)"}
              fill={n <= review.rating ? "var(--sun-yellow)" : "none"}
            />
          ))}
        </span>
        <blockquote id={textId} className={cn(styles.quote, "chalk-soft")} lang={review.lang}>
          <p>{preview && !open ? preview : review.body}</p>
        </blockquote>
        {preview && (
          // the chalk texture goes on the words only: on the button it would also cut off the keyboard focus ring
          <button type="button" className={styles.more} aria-expanded={open} aria-controls={textId} onClick={() => setOpen((o) => !o)}>
            <span className="chalk-soft">{open ? messages.less : messages.more}</span>
          </button>
        )}
        <figcaption className={cn(styles.name, "chalk")}>
          {fill(messages.signature, { name: review.displayName })}
          {lang ? ` (${lang})` : ""}
        </figcaption>
      </figure>
    </ChalkBox>
  );
}
