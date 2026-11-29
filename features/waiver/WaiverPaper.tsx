import type { ReactNode } from "react";
import type { WaiverSnapshot } from "@/lib/waiver/text";
import css from "./Waiver.module.css";

/**
 * The cream "paper" of the photo and video release, drawn from a text snapshot: the signing screen builds the
 * snapshot from the current wording, the signed copy shows the one stored with the signature. `choices` and
 * `you` are the parts that differ (Yes | No buttons vs Yes / No tags).
 */
export default function WaiverPaper({ snapshot, choices, firstName, you }: { snapshot: WaiverSnapshot; choices: ReactNode; firstName: ReactNode; you: ReactNode }) {
  return (
    <article className={css.paper} lang={snapshot.language}>
      <p className={css.paperBrand}>Tiny Humans</p>
      <h1 className={css.paperTitle}>{snapshot.title}</h1>
      <p>{snapshot.intro}</p>
      <p className={css.paperFacts}>{snapshot.facts}</p>

      <h2 className={css.paperH}>{snapshot.whereHeading}</h2>
      {choices}

      {snapshot.firstName && (
        <>
          <h2 className={css.paperH}>{snapshot.firstName.heading}</h2>
          {firstName}
        </>
      )}

      <h2 className={css.paperH}>{snapshot.promisesHeading}</h2>
      <ul className={css.paperList}>
        {snapshot.promises.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>

      <h2 className={css.paperH}>{snapshot.fineHeading}</h2>
      <p className={css.paperFine}>{snapshot.fine}</p>

      <h2 className={css.paperH}>{snapshot.youHeading}</h2>
      {you}
    </article>
  );
}

/**
 * A choice on the signing screen: the words, then Yes | No (owner, Nov 29: no tick boxes, so the signed copy reads
 * Yes / No). Starts unanswered; `missing` outlines it after the parent taps Done without answering.
 */
export function YesNo({ id, value, onChange, yes, no, missing = false, children }: { id: string; value: boolean | undefined; onChange: (on: boolean) => void; yes: string; no: string; missing?: boolean; children: ReactNode }) {
  return (
    <li className={missing ? `${css.answer} ${css.answerMissing}` : css.answer}>
      <span id={id} className={css.answerText}>{children}</span>
      <span role="radiogroup" aria-labelledby={id} className={css.yesNo}>
        {([true, false] as const).map((on) => (
          <label key={String(on)} className={value !== on ? css.yesNoOff : on ? css.yesOn : css.noOn}>
            <input type="radio" name={id} className={css.srOnly} checked={value === on} onChange={() => onChange(on)} />
            {on ? yes : no}
          </label>
        ))}
      </span>
    </li>
  );
}

/** A choice on the signed copy: the words, then a Yes or No tag (owner, Nov 29: no ✓/✗ or crossed-out lines). */
export function Mark({ on, children, lang = "en" }: { on: boolean; children: ReactNode; lang?: "en" | "es" }) {
  const [yes, no] = lang === "es" ? ["Sí", "No"] : ["Yes", "No"];
  return (
    <li className={css.answer}>
      <span className={css.answerText}>{children}</span>
      <span className={on ? css.yesTag : css.noTag}>{on ? yes : no}</span>
    </li>
  );
}
