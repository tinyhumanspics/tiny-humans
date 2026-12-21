import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import type { FamilyGallery } from "@/lib/gallery/types";
import type { GalleryExtras } from "@/lib/photo-extras/types";
import { formatMoney } from "@/lib/pricing/engine";
import en from "@/messages/en.json";
import styles from "./Gallery.module.css";

type M = typeof en.gallery;

/** Their extras page with one option already picked (it checks the option is still there). */
export const pickUrl = (url: string, pick: "photos" | "full" | "raw") => `${url}${url.includes("?") ? "&" : "?"}pick=${pick}`;

/**
 * "Want more?" (owner, Dec 20: on the sneak peek and on the finished gallery): extra edited photos, the full gallery and
 * the RAW files they can still buy, each with its price, each opening their extras page with it picked.
 */
export function ExtrasBox({ x, m, seed }: { x: GalleryExtras; m: M; seed: number }) {
  const rows = [
    x.photosLeft > 0 ? { pick: "photos" as const, name: m.xPhotos, text: fill(m.xPhotosP, { price: formatMoney(x.photoCents), n: String(x.photosLeft) }) } : null,
    x.fullCents !== null ? { pick: "full" as const, name: m.xFull, text: fill(m.xFullP, { price: formatMoney(x.fullCents) }) } : null,
    x.rawCents !== null ? { pick: "raw" as const, name: m.xRaw, text: fill(m.xRawP, { price: formatMoney(x.rawCents) }) } : null,
  ].filter((r) => r !== null);
  if (!rows.length) return null;
  return (
    <ChalkBox className={styles.msg} seed={seed} wobble={2.4} strokeWidth={2.4} color="var(--cloud-blue)">
      <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.xH}</h2>
      <ul className={styles.xList}>
        {rows.map((r) => (
          <li key={r.pick}>
            <a className={styles.xRow} href={pickUrl(x.url, r.pick)}>
              <span className={styles.xName}>{r.name}</span>
              <span className={styles.xText}>{r.text}</span>
              <span className={styles.xGo} aria-hidden="true">→</span>
            </a>
          </li>
        ))}
      </ul>
    </ChalkBox>
  );
}

/** Owed after they paid in full (owner, Dec 20), most often black and white photos: the pay link charges just this. */
export function DueBox({ due, m, seed }: { due: NonNullable<FamilyGallery["due"]>; m: M; seed: number }) {
  const amount = formatMoney(due.cents);
  return (
    <ChalkBox className={cn(styles.msg, styles.payBar)} seed={seed} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
      <div>
        <h2 className={cn(styles.boxTitle, "chalk-soft")}>{due.bw ? m.dueBwH : m.dueH}</h2>
        <p>{fill(due.bw ? m.dueBwP : m.dueP, { amount })}</p>
      </div>
      <ChalkButton variant="solid" seed={seed + 1} href={due.url}>{fill(m.dueB, { amount })}</ChalkButton>
    </ChalkBox>
  );
}
