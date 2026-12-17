import { fill } from "@/lib/email/messages";
import { REVIEW_STARS, reviewStarUrl } from "@/lib/reviews/asks";
import styles from "./ReviewStars.module.css";

/**
 * Five stars that each open the review form with that star picked (owner, Dec 17: push parents to leave a review).
 * `label` names the row ("Rate your session"); `star` each star ("{n} out of 5 stars").
 */
export default function ReviewStars({ url, label, star }: { url: string; label: string; star: string }) {
  return (
    <div className={styles.stars} role="group" aria-label={label}>
      {REVIEW_STARS.map((n) => (
        <a key={n} className={styles.star} href={reviewStarUrl(url, n)} aria-label={fill(star, { n: String(n) })}>
          ★
        </a>
      ))}
    </div>
  );
}
