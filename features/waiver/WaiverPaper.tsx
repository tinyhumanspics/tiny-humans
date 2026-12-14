import type { ReactNode } from "react";
import type { PortfolioAnswer, WaiverSnapshot } from "@/lib/waiver/text";
import css from "./Waiver.module.css";

/**
 * The cream "paper" of the photo and video release, drawn from a text snapshot: the signing screen builds the
 * snapshot from the current wording, the signed copy shows the one stored with the signature. `portfolio`, `choices`
 * and `you` are the parts that differ (buttons to tap vs the answers). From v4 (owner, Dec 13) our promises come before
 * the portfolio question; a copy signed before that has no such question and keeps its own order.
 */
export default function WaiverPaper({ snapshot, portfolio, choices, firstName, you }: { snapshot: WaiverSnapshot; portfolio: ReactNode; choices: ReactNode; firstName: ReactNode; you: ReactNode }) {
  const promises = (
    <>
      <h2 className={css.paperH}>{snapshot.promisesHeading}</h2>
      <ul className={css.paperList}>
        {snapshot.promises.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </>
  );
  return (
    <article className={css.paper} lang={snapshot.language}>
      <p className={css.paperBrand}>Tiny Humans</p>
      <h1 className={css.paperTitle}>{snapshot.title}</h1>
      <p>{snapshot.intro}</p>
      <p className={css.paperFacts}>{snapshot.facts}</p>

      {snapshot.portfolio && promises}
      <h2 className={css.paperH} id="w-portfolio">{snapshot.whereHeading}</h2>
      {snapshot.portfolio && (
        <>
          <p id="w-portfolio-note">{snapshot.whereNote}</p>
          {portfolio}
          <h2 className={css.paperH}>{snapshot.moreHeading}</h2>
        </>
      )}
      {choices}

      {firstName && snapshot.firstName && (
        <>
          <h2 className={css.paperH}>{snapshot.firstName.heading}</h2>
          {firstName}
        </>
      )}

      {!snapshot.portfolio && promises}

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

/**
 * The portfolio question on the signing screen (owner, Dec 13): yes, yes without the baby's face, or private. Starts
 * unanswered; the parent taps one.
 */
export function PortfolioPick({ options, value, onChange, missing }: { options: NonNullable<WaiverSnapshot["portfolio"]>; value: PortfolioAnswer | undefined; onChange: (answer: PortfolioAnswer) => void; missing: boolean }) {
  return (
    <div role="radiogroup" aria-labelledby="w-portfolio" aria-describedby="w-portfolio-note" className={css.choices}>
      {options.map((o) => (
        <label key={o.key} className={value === o.key ? `${css.option} ${css.optionOn}` : missing ? `${css.option} ${css.answerMissing}` : css.option}>
          <input type="radio" name="w-portfolio" className={css.dot} checked={value === o.key} onChange={() => onChange(o.key)} aria-describedby={`w-portfolio-${o.key}`} aria-labelledby={`w-portfolio-${o.key}-label`} />
          <span>
            <b id={`w-portfolio-${o.key}-label`}>{o.label}</b>
            <span id={`w-portfolio-${o.key}`} className={css.optionDetail}>{o.detail}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

/** The portfolio question on the signed copy: all three answers as they read them, "Your answer" on the one they chose. */
export function PortfolioSigned({ snapshot, answer }: { snapshot: WaiverSnapshot; answer: PortfolioAnswer }) {
  return (
    <ul className={css.choices}>
      {snapshot.portfolio?.map((o) => (
        <li key={o.key} className={o.key === answer ? `${css.answer} ${css.optionOn}` : css.answer}>
          <span className={css.answerText}>
            {o.key === answer ? <b>{o.label}</b> : o.label}
            <span className={css.optionDetail}>{o.detail}</span>
          </span>
          {o.key === answer && <span className={answer === "private" ? css.noTag : css.yesTag}>{snapshot.labels.chosen}</span>}
        </li>
      ))}
    </ul>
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
