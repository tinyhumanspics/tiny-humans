"use client";

import { useState, type FormEvent, type RefObject } from "react";
import { site } from "@/config/site";
import { babyAgeOptions, currentAge } from "@/config/booking";
import { ageText } from "@/lib/booking/customer-page-format";
import { formatMoney } from "@/lib/pricing/engine";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import ChalkSelect from "./ChalkSelect";
import BackdropPicker from "@/features/booking/backdrops/BackdropPicker";
import PropPicker from "@/features/booking/backdrops/PropPicker";
import { propNames } from "@/lib/booking/backdrop-names";
import { JOINING_GROUPS, type JoiningGroup, type LinkBaby, type LinkDetails, type LinkHome } from "@/lib/deposit/types";
import { fill } from "@/lib/email/messages";
import { cn } from "@/lib/cn";
import type en from "@/messages/en.json";
import styles from "./Booking.module.css";
import { offeredOnly } from "@/config/backdrops";
import { offeredProps } from "@/config/props";

/**
 * A family's link once the deposit is paid (decision #22: the $50 first, these right after, on the same page), for a
 * session the owner confirmed for them (/admin → Requests): 1) their home address (owner Nov 16: no texting it; the ZIP
 * is the request's), each baby's age (required, owner Nov 20: it tells us which outfits to bring) and, optional, the
 * name and boy or girl (owner Nov 19), 2) their backdrops (as many as the bundle's setups, or "not sure yet"; none for
 * a bundle without backdrops), with the prop for each look after Cozy Wrap (owner, Dec 15: one per look).
 */
export default function OwnerBookedSteps({ link, reference, signature, messages, headingRef }: { link: LinkDetails; reference: string; signature: string; messages: typeof en.bookingFlow; headingRef: RefObject<HTMLHeadingElement | null> }) {
  const t = messages.depositReturn;
  const names = messages.details.backdrops.names as Record<string, string>;
  const allowed = link.backdrops.allowed;
  const savedAtStart = link.backdrops.picks;
  const [picks, setPicks] = useState<string[]>(() => offeredOnly(savedAtStart));
  // the props for the looks after Cozy Wrap: one per look (0 = a bundle with one look)
  const propsMax = link.backdrops.propsAllowed;
  const pr = messages.details.props;
  const [props, setProps] = useState<string[]>(() => offeredProps(link.backdrops.props));
  // null = still choosing; nothing picked = "not sure yet"; else what was saved
  const [saved, setSaved] = useState<{ picks: string[]; props: string[] } | null>(savedAtStart.length || link.backdrops.props.length ? { picks: savedAtStart, props: link.backdrops.props } : null);
  // the home: saved when it has a street (a request books with the ZIP only)
  const [home, setHome] = useState({ street: link.home.street, city: link.home.city, accessNotes: link.home.accessNotes });
  // saved once it has a street and every baby's age (an address saved before the age was asked opens again)
  const [homeSaved, setHomeSaved] = useState<LinkHome | null>(link.home.street && link.babies.every((b) => b.age) ? link.home : null);
  // their babies: the age (required), the name and boy or girl (optional); asked with the home, saved with it
  // an age from before the new ranges (owner, Dec 19) isn't on the list any more: they choose again if they change it
  const [babies, setBabies] = useState<LinkBaby[]>(link.babies.map((b) => ({ ...b, age: (babyAgeOptions as readonly string[]).includes(currentAge(b.age)) ? currentAge(b.age) : "" })));
  const [ageMissing, setAgeMissing] = useState(false);
  const genders = messages.details.baby.genders;
  const ageLabel = (age: string) => ageText(age, messages.details.baby);
  // a session with a tiny movie (owner, Nov 28): the family name for the movie, how many people (baby counted) and,
  // optional, who's joining; no names (less to fill: we ask them at the session)
  const film = link.film ?? null;
  const [familyName, setFamilyName] = useState(film?.familyName ?? "");
  const minPeople = Math.max(babies.length, 1);
  const maxPeople = film ? film.included + film.maxExtra : 0;
  const [people, setPeople] = useState(film ? Math.min(Math.max(film.people, minPeople), maxPeople) : 0);
  const [groups, setGroups] = useState<JoiningGroup[]>(film?.groups ?? []);
  const extraPeople = film ? Math.max(0, people - film.included) : 0;
  const peopleLine = !film
    ? ""
    : extraPeople > 0
      ? fill(t.joiningExtra, { count: String(people), extra: String(extraPeople), price: formatMoney(film.extraCents), total: formatMoney(film.extraCents * extraPeople) })
      : fill(t.joiningCount, { count: String(people), included: String(film.included), price: formatMoney(film.extraCents) });
  const [busy, setBusy] = useState<"home" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const post = async (path: string, body: Record<string, unknown>) => {
    const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ b: reference, k: signature, ...body }) });
    const data = (await res.json().catch(() => null)) as { error?: string; picks?: string[]; props?: string[]; home?: LinkHome; babies?: LinkBaby[] } | null;
    if (!res.ok || !data) throw new Error(data?.error || t.error);
    return data;
  };

  const saveHome = async (e: FormEvent) => {
    e.preventDefault();
    if (home.street.trim().length < 4 || home.city.trim().length < 2) return setError(t.missingHome);
    const missing = babies.findIndex((b) => !b.age);
    if (missing >= 0) {
      // said right under the age box, where the family is looking
      setAgeMissing(true);
      setError(null);
      document.getElementById(`link-age-${missing}`)?.focus();
      return;
    }
    setBusy("home");
    setError(null);
    try {
      const data = await post("/api/booking/deposit/home", { home, ...(babies.length ? { babies } : {}), ...(film ? { familyName: familyName.trim(), people, groups } : {}) });
      if (data.babies) setBabies(data.babies);
      setHomeSaved(data.home ?? null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const homeLine = (h: LinkHome) => [h.street, h.city, h.zip ? `FL ${h.zip}` : ""].filter(Boolean).join(", ");
  // "Mia · Girl · Newborn (1–2 weeks)", "Baby 2 · 2–6 weeks": what they told us
  const babyLine = babies
    .map((b, i) => [b.name.trim() || (babies.length > 1 ? fill(t.babyN, { n: String(i + 1) }) : ""), b.gender ? genders[b.gender] : "", b.age ? ageLabel(b.age) : ""].filter(Boolean).join(" · "))
    .filter(Boolean)
    .join(", ");
  const field = (id: string, label: string, input: React.ReactNode) => (
    <div className={styles.field}>
      <label htmlFor={id} className={cn(styles.label, "chalk-soft")}>
        {label}
      </label>
      {input}
    </div>
  );

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!picks.length && !props.length) return;
    setBusy("save");
    setError(null);
    try {
      const data = await post("/api/booking/deposit/backdrops", { picks, ...(propsMax ? { props } : {}) });
      setSaved({ picks: data.picks ?? picks, props: data.props ?? props });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className={styles.confirm}>
      <h2 ref={headingRef} tabIndex={-1} className={cn(styles.confirmTitle, "chalk")}>{t.paidTitle}</h2>
      <p className={cn(styles.confirmText, "chalk-soft")}>{link.lifestyle ? t.paidTextLifestyle : t.paidText}</p>

      <div className={styles.ownerStep}>
        <h3 className={cn(styles.ownerStepTitle, "chalk")}>{t.stepHome}</h3>
        {homeSaved === null ? (
          <form className={styles.ownerHome} noValidate onSubmit={saveHome}>
            {field("link-street", t.street, <input id="link-street" className={styles.input} autoComplete="street-address" enterKeyHint="next" maxLength={200} value={home.street} onChange={(e) => setHome((h) => ({ ...h, street: e.target.value }))} />)}
            {field("link-city", t.city, <input id="link-city" className={styles.input} autoComplete="address-level2" enterKeyHint="next" maxLength={100} value={home.city} onChange={(e) => setHome((h) => ({ ...h, city: e.target.value }))} />)}
            {link.home.zip && <p className={cn(styles.ownerStepNote, "chalk-soft")}>{fill(t.zip, { zip: link.home.zip, phone: site.contact.phone })}</p>}
            {field("link-access", t.access, <input id="link-access" className={styles.input} maxLength={300} value={home.accessNotes} onChange={(e) => setHome((h) => ({ ...h, accessNotes: e.target.value }))} />)}
            {film && field("link-family-name", t.familyName, <input id="link-family-name" className={styles.input} autoComplete="family-name" maxLength={80} placeholder={t.familyNameHint} value={familyName} onChange={(e) => setFamilyName(e.target.value)} />)}
            {babies.length > 0 && (
              <fieldset className={styles.ownerBabies}>
                <legend className={cn(styles.label, "chalk-soft")}>{t.baby}</legend>
                {babies.map((b, i) => (
                  <div key={i} className={styles.ownerBaby}>
                    {field(
                      `link-age-${i}`,
                      babies.length > 1 ? fill(t.ageN, { n: String(i + 1) }) : t.age,
                      <ChalkSelect
                        id={`link-age-${i}`}
                        label={babies.length > 1 ? fill(t.ageN, { n: String(i + 1) }) : t.age}
                        placeholder={t.chooseAge}
                        options={babyAgeOptions.map((age) => ({ value: age, label: ageLabel(age) }))}
                        value={b.age}
                        invalid={ageMissing && !b.age}
                        describedBy={ageMissing && !b.age ? `link-age-${i}-error` : undefined}
                        onChange={(age) => (setBabies((l) => l.map((x, j) => (j === i ? { ...x, age } : x))), setError(null))}
                      />,
                    )}
                    {ageMissing && !b.age && (
                      <p id={`link-age-${i}-error`} className={cn(styles.error, "chalk-soft")} role={i === babies.findIndex((x) => !x.age) ? "alert" : undefined}>
                        {t.missingAge}
                      </p>
                    )}
                    {/* Tiny Life at Home asks the family name instead of the baby's name and boy or girl (owner, Nov 28) */}
                    {!link.lifestyle && field(`link-baby-${i}`, babies.length > 1 ? fill(t.babyNameN, { n: String(i + 1) }) : t.babyName, <input id={`link-baby-${i}`} className={styles.input} maxLength={80} value={b.name} onChange={(e) => setBabies((l) => l.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} />)}
                    {!link.lifestyle && field(
                      `link-gender-${i}`,
                      babies.length > 1 ? fill(t.genderN, { n: String(i + 1) }) : t.gender,
                      <select id={`link-gender-${i}`} className={styles.input} value={b.gender} onChange={(e) => setBabies((l) => l.map((x, j) => (j === i ? { ...x, gender: e.target.value as LinkBaby["gender"] } : x)))}>
                        <option value="">{t.chooseGender}</option>
                        {(["boy", "girl"] as const).map((g) => (
                          <option key={g} value={g}>{genders[g]}</option>
                        ))}
                      </select>,
                    )}
                  </div>
                ))}
              </fieldset>
            )}
            {film && (
              <fieldset className={styles.ownerBabies}>
                <legend className={cn(styles.label, "chalk-soft")}>{t.howMany}</legend>
                <div className={styles.stepper}>
                  <button type="button" className={styles.stepperButton} aria-label={t.fewer} disabled={people <= minPeople} onClick={() => setPeople((n) => Math.max(minPeople, n - 1))}>−</button>
                  <output className={cn(styles.stepperCount, "chalk")} aria-live="polite">{people}</output>
                  <button type="button" className={styles.stepperButton} aria-label={t.more} disabled={people >= maxPeople} onClick={() => setPeople((n) => Math.min(maxPeople, n + 1))}>+</button>
                </div>
                <p className={cn(styles.ownerStepNote, "chalk-soft")}>{people >= maxPeople ? `${peopleLine} ${fill(t.joiningFull, { phone: site.contact.phone })}` : peopleLine}</p>
                <p className={cn(styles.label, "chalk-soft")}>{t.whoJoining}</p>
                <div className={styles.joiningGroups}>
                  {JOINING_GROUPS.map((g) => (
                    <label key={g} className={cn(styles.consent, "chalk-soft")}>
                      <input type="checkbox" checked={groups.includes(g)} onChange={(e) => setGroups((l) => (e.target.checked ? [...l, g] : l.filter((x) => x !== g)))} />
                      <span>{t.groups[g]}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            )}
            <div className={styles.depositActions}>
              <ChalkButton variant="solid" type="submit" disabled={busy !== null} seed={100}>
                {busy === "home" ? t.savingHome : t.saveHome}
              </ChalkButton>
            </div>
          </form>
        ) : (
          <p className={cn(styles.confirmText, "chalk-soft")}>
            {fill(t.homeSaved, { address: homeLine(homeSaved) })}
            {babyLine && ` ${fill(t.babySaved, { list: babyLine })}`}
            {film && [familyName.trim(), fill(t.joiningSaved, { count: String(people) }), groups.map((g) => t.groups[g]).join(", ")].filter(Boolean).map((s) => ` ${s}.`).join("")}{" "}
            <button type="button" className={styles.ownerStepChange} onClick={() => setHomeSaved(null)}>
              {t.changeHome}
            </button>
          </p>
        )}
      </div>

      {allowed > 0 && (
      <div className={styles.ownerStep}>
        <h3 className={cn(styles.ownerStepTitle, "chalk")}>{propsMax ? t.stepLooks : allowed > 1 ? t.stepBackdrops : t.stepBackdrop}</h3>
        {saved === null ? (
          <form className={styles.ownerForm} noValidate onSubmit={save}>
            {propsMax > 0 && (
              <>
                <p className={cn(styles.ownerStepNote, "chalk-soft")}>{propsMax > 1 ? pr.pickMany : pr.pickOne}</p>
                <PropPicker max={link.backdrops.extraLook ? propsMax : Math.max(propsMax, link.backdrops.props.length)} value={props} onChange={setProps} label={propsMax > 1 ? pr.titleMany : pr.title} text={pr} extra={link.backdrops.extraLook} />
                <p className={cn(styles.label, "chalk-soft")}>{allowed > 1 ? messages.details.backdrops.titleMany : messages.details.backdrops.title}</p>
              </>
            )}
            <BackdropPicker max={allowed} value={picks} onChange={setPicks} label={allowed > 1 ? messages.details.backdrops.titleMany : messages.details.backdrops.title} names={names} />
            <div className={styles.depositActions}>
              <ChalkButton variant="solid" type="submit" disabled={busy !== null || (!picks.length && !props.length)} seed={101}>
                {busy === "save" ? t.savingBackdrops : t.saveBackdrops}
              </ChalkButton>
              <ChalkButton variant="outline" onClick={() => (setSaved({ picks: [], props: [] }), setError(null))} disabled={busy !== null} seed={102}>
                {t.skipBackdrops}
              </ChalkButton>
            </div>
          </form>
        ) : (
          <p className={cn(styles.confirmText, "chalk-soft")}>
            {saved.picks.length || saved.props.length ? fill(t.backdropsSaved, { list: [...(saved.props.length ? [propNames(saved.props, { names: pr.names }, messages.review.and)] : []), ...saved.picks.map((id) => names[id] ?? id)].join(", ") }) : t.backdropsLater}{" "}
            <button type="button" className={styles.ownerStepChange} onClick={() => setSaved(null)}>
              {t.changeBackdrops}
            </button>
          </p>
        )}
      </div>
      )}

      {error && <p className={cn(styles.error, "chalk-soft")} role="alert">{error}</p>}
      <p className={cn(styles.ownerStepNote, "chalk-soft")}>{fill(t.otherTime, { phone: site.contact.phone })}</p>
    </div>
  );
}
