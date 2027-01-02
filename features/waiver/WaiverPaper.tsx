import type { ReactNode } from "react";
import { otherChoices, portfolioQuestions, type PlaceAnswer, type WaiverSnapshot, type WaiverUses } from "@/lib/waiver/text";
import css from "./Waiver.module.css";

/**
 * The cream "paper" of the photo and video release, drawn from a text snapshot: the signing screen builds the
 * snapshot from the current wording, the signed copy shows the one stored with the signature. `portfolio`, `choices`
 * and `you` are the parts that differ (buttons to tap vs the answers). From v4 (owner, Dec 13) our promises come before
 * the portfolio question (v5, Dec 16: one per place); a copy signed before that has no such question and keeps its own order.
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
  const asks = Boolean(snapshot.portfolio || snapshot.places);
  return (
    <article className={css.paper} lang={snapshot.language}>
      <p className={css.paperBrand}>Tiny Humans</p>
      <h1 className={css.paperTitle}>{snapshot.title}</h1>
      <p>{snapshot.intro}</p>
      <p className={css.paperFacts}>{snapshot.facts}</p>

      {asks && promises}
      <h2 className={css.paperH} id="w-portfolio">{snapshot.whereHeading}</h2>
      {asks && (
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

      {!asks && promises}

      <h2 className={css.paperH}>{snapshot.fineHeading}</h2>
      <p className={css.paperFine}>{snapshot.fine}</p>

      <h2 className={css.paperH}>{snapshot.youHeading}</h2>
      {you}
    </article>
  );
}

/**
 * A choice on the signing screen: the words, then Yes | No (owner, Nov 29: no tick boxes, so the signed copy reads
 * Yes / No). The behind-the-scenes videos have a third answer, yes without faces (owner, Jan 1): those get their own
 * line under the words. Starts unanswered; `missing` outlines it after the parent taps Done without answering.
 */
export function ChoicePick({ id, options, value, onChange, missing = false, children }: { id: string; options: { key: PlaceAnswer; label: string }[]; value: PlaceAnswer | undefined; onChange: (answer: PlaceAnswer) => void; missing?: boolean; children: ReactNode }) {
  return (
    <li className={missing ? `${css.answer} ${css.answerMissing}` : css.answer}>
      <span id={id} className={css.answerText}>{children}</span>
      <span role="radiogroup" aria-labelledby={id} className={options.length > 2 ? `${css.yesNo} ${css.three}` : css.yesNo}>
        {options.map((o) => (
          <label key={o.key} className={value !== o.key ? css.yesNoOff : o.key === "no" ? css.noOn : css.yesOn}>
            <input type="radio" name={id} className={css.srOnly} checked={value === o.key} onChange={() => onChange(o.key)} />
            {o.label}
          </label>
        ))}
      </span>
    </li>
  );
}

/**
 * One portfolio place on the signing screen (owner, Dec 16: our website, then Instagram): yes, yes without the baby's
 * face, or no. Starts unanswered; the parent taps one.
 */
export function PlacePick({ place, value, onChange, missing }: { place: NonNullable<WaiverSnapshot["places"]>[number]; value: PlaceAnswer | undefined; onChange: (answer: PlaceAnswer) => void; missing: boolean }) {
  const id = `w-${place.key}`;
  return (
    <>
      <h3 className={css.paperH3} id={id}>{place.heading}</h3>
      <div role="radiogroup" aria-labelledby={id} aria-describedby="w-portfolio-note" className={css.choices}>
        {place.options.map((o) => (
          <label key={o.key} className={value === o.key ? `${css.option} ${css.optionOn}` : missing ? `${css.option} ${css.answerMissing}` : css.option}>
            <input type="radio" name={id} className={css.dot} checked={value === o.key} onChange={() => onChange(o.key)} aria-describedby={`${id}-${o.key}`} aria-labelledby={`${id}-${o.key}-label`} />
            <span>
              <b id={`${id}-${o.key}-label`}>{o.label}</b>
              <span id={`${id}-${o.key}`} className={css.optionDetail}>{o.detail}</span>
            </span>
          </label>
        ))}
      </div>
    </>
  );
}

/** The portfolio question(s) on the signed copy: every answer as they read it, "Your answer" on the one they chose. */
export function PortfolioSigned({ snapshot, uses }: { snapshot: WaiverSnapshot; uses: Partial<WaiverUses> }) {
  return portfolioQuestions(snapshot, uses).map((q) => (
    <div key={q.key}>
      {q.heading && <h3 className={css.paperH3}>{q.heading}</h3>}
      <ul className={css.choices}>
        {q.options.map((o) => (
          <li key={o.key} className={o.chosen ? `${css.answer} ${css.optionOn}` : css.answer}>
            <span className={css.answerText}>
              {o.chosen ? <b>{o.label}</b> : o.label}
              <span className={css.optionDetail}>{o.detail}</span>
            </span>
            {o.chosen && <span className={o.no ? css.noTag : css.yesTag}>{snapshot.labels.chosen}</span>}
          </li>
        ))}
      </ul>
    </div>
  ));
}

/** The other choices on the signed copy, each with its answer. */
export function ChoicesSigned({ snapshot, uses }: { snapshot: WaiverSnapshot; uses: Partial<WaiverUses> }) {
  return (
    <ul className={css.choices}>
      {otherChoices(snapshot, uses).map((c) => (
        <Mark key={c.key} on={c.on} answer={c.answer} lang={snapshot.language}>{c.label}</Mark>
      ))}
    </ul>
  );
}

/** A choice on the signed copy: the words, then a Yes or No tag, or the `answer` they chose (owner, Nov 29: no ✓/✗ or crossed-out lines). */
export function Mark({ on, answer, children, lang = "en" }: { on: boolean; answer?: string | null; children: ReactNode; lang?: "en" | "es" }) {
  const [yes, no] = lang === "es" ? ["Sí", "No"] : ["Yes", "No"];
  return (
    <li className={css.answer}>
      <span className={css.answerText}>{children}</span>
      <span className={on ? css.yesTag : css.noTag}>{answer ?? (on ? yes : no)}</span>
    </li>
  );
}
