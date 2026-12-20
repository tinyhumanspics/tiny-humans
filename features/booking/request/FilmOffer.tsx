import Image from "next/image";
import type { PortfolioPhoto } from "@/config/portfolio";
import { cn } from "@/lib/cn";
import type en from "@/messages/en.json";
import styles from "./FilmOffer.module.css";

const fill = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (m, k: string) => values[k] ?? m);

/**
 * Candid photos as an add-on on /book: a box right under the bundle with what it adds and one button, yellow once
 * added (owner, Dec 14: families didn't see the checkbox line above the calendar; Dec 20: no tiny movie any more).
 * `picture`: from /admin → Photos → Big box; none yet = only the words.
 */
export default function FilmOffer({ messages: m, price, minutes, photos, picture, on, onChange }: { messages: typeof en.bookingRequest.when.offer; price: string; minutes: number; photos: number; picture: PortfolioPhoto | null; on: boolean; onChange: (on: boolean) => void }) {
  const values = { price, minutes: String(minutes), photos: String(photos) };
  return (
    <div className={cn(styles.card, on && styles.on)}>
      {!on && picture && (
        <Image className={styles.picture} src={picture.src} width={picture.width} height={picture.height} sizes="216px" alt="" />
      )}
      <div className={cn(styles.text, "chalk-soft")} role="status">
        <p className={styles.title}>{on ? m.added : m.title}</p>
        {on ? (
          <p className={styles.line}>{fill(m.line, values)}</p>
        ) : (
          <ul className={styles.perks}>
            {[m.photos, m.time].map((perk) => (
              <li key={perk}>{fill(perk, values)}</li>
            ))}
          </ul>
        )}
      </div>
      <button type="button" className={cn(styles.button, "chalk-soft")} onClick={() => onChange(!on)}>
        {on ? m.remove : fill(m.yes, values)}
      </button>
    </div>
  );
}
