import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import en from "@/messages/en.json";
import { cn } from "@/lib/cn";
import { localePath } from "@/i18n/path";
import type { AppLocale } from "@/i18n/config";
import ReviewStars from "@/features/reviews/ReviewStars";
import styles from "./AfterSession.module.css";

export type PayState = keyof Omit<typeof en.pay, "metaTitle" | "home" | "review" | "gallery">;
export const PAY_STATES = ["paid", "deposit", "reserved", "already", "nothing", "cancelled", "invalid", "error"] as const satisfies readonly PayState[];

/**
 * Where the family lands after the Stripe payment page (or when a pay link can't be used). Paid after the session and
 * no review yet: "One tiny favor?" with five stars (owner, Dec 17). `gallery`: their gallery is open to them, so the
 * way on is back to their photos (owner, Dec 26: a sneak peek opens big once they pay).
 */
export default function PayStatus({ state, locale = "en", messages = en.pay, reviewUrl = null, gallery = false }: { state: PayState; locale?: AppLocale; messages?: typeof en.pay; reviewUrl?: string | null; gallery?: boolean }) {
  const m = messages[state];
  const good = state === "paid" || state === "deposit" || state === "reserved" || state === "already" || state === "nothing";
  return (
    <section className={cn("container", styles.page)} aria-labelledby="pay-title">
      <ChalkBox className={styles.panel} seed={411} wobble={3.4} strokeWidth={2.8}>
        <div className={styles.done} role="status">
          {good && <ChalkDoodle name="heart" size={64} color="var(--cloud-blue)" strokeWidth={3} />}
          <h1 id="pay-title" className={cn(styles.title, "chalk")}>{m.title}</h1>
          <p className={cn(styles.text, "chalk-soft")}>{state === "paid" && gallery ? messages.gallery.text : m.text}</p>
          {state === "paid" && reviewUrl && (
            <div className={styles.reviewAsk}>
              <h2 className={cn(styles.askTitle, "chalk")}>{messages.review.title}</h2>
              <p className={cn(styles.askText, "chalk-soft")}>{messages.review.text}</p>
              <ReviewStars url={reviewUrl} label={messages.review.stars} star={messages.review.star} />
            </div>
          )}
          <div className={styles.actions}>
            {gallery && <ChalkButton href={localePath("/gallery", locale)} variant="solid" seed={413}>{messages.gallery.button}</ChalkButton>}
            <ChalkButton href={localePath("/", locale)} variant="outline" seed={412}>{messages.home}</ChalkButton>
          </div>
        </div>
      </ChalkBox>
    </section>
  );
}
