"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { localePath } from "@/i18n/path";
import { waiverFacts } from "@/lib/waiver/facts";
import { waiverApi, WaiverApiError, waiverLinkApi } from "@/lib/waiver/client";
import { fillWords, placeUses, PLACES, waiverSnapshot, waiverVersionFor, waiverWords, type Place, type PlaceAnswer, type WaiverLanguage, type WaiverUse } from "@/lib/waiver/text";
import type { WaiverContext } from "@/lib/waiver/types";
import type { SignInput } from "@/lib/waiver/validation";
import SignaturePad, { type SignaturePadHandle } from "./SignaturePad";
import WaiverPaper, { ChoicePick, PlacePick } from "./WaiverPaper";
import css from "./Waiver.module.css";

/** Each choice starts unanswered: the parent taps an answer on every one (owner, Nov 29). */
type Answers = Partial<Record<WaiverUse, PlaceAnswer>>;
/** A signature needs more than a dot or a tap. */
const MIN_INK = 12;

/** The re-sign link's own words (messages/*.json → waiverPage.resign, the phone already filled in). */
export interface ResignWords {
  opening: string;
  invalid: string;
  signed: string;
  failed: string;
  done: string;
  back: string;
}

/**
 * The re-sign link (owner, Nov 29): the family signs the current release at home, from /waiver/sign. No owner
 * buttons; Done saves through the link's own route and ends on a thank-you (their copy comes by email). `gallery`:
 * opened from their gallery (the second ask, owner, Dec 13), in the language they read it in, with a way back to it.
 */
export interface WaiverLink {
  signature: string;
  gallery?: WaiverLanguage;
  words: Record<WaiverLanguage, ResignWords>;
}

/**
 * /admin/waiver/[reference]: the screen the parent reads and signs on the iPad. Full screen, no admin menu or
 * links (the parent can't wander into the owner area); only "For Adri & Alo: Cancel" (two taps) leaves it.
 * Done → thank-you screen → the owners tap "Next →" back to Leads. With `link`, the family's own phone instead (above).
 */
export default function WaiverKiosk({ reference, link }: { reference: string; link?: WaiverLink }) {
  const router = useRouter();
  const [ctx, setCtx] = useState<WaiverContext | null>(null);
  const [problem, setProblem] = useState<{ kind: "signedOut" | "notReady" | "error"; text: string } | null>(null);
  const [lang, setLang] = useState<WaiverLanguage>(link?.gallery ?? "en");
  /** The portfolio, place by place (owner, Dec 16): our website, and Instagram; each yes, yes without the baby's face, or no. */
  const [places, setPlaces] = useState<Partial<Record<Place, PlaceAnswer>>>({});
  const [uses, setUses] = useState<Answers>({});
  const [firstNameOk, setFirstNameOk] = useState<boolean | undefined>(undefined);
  const [name, setName] = useState("");
  const [rel, setRel] = useState<"parent" | "guardian">("parent");
  const [agree, setAgree] = useState(false);
  const [ink, setInk] = useState(0);
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [done, setDone] = useState<{ first: string; private: boolean } | null>(null);
  const [cancelArmed, setCancelArmed] = useState(false);
  /** Re-sign link only: "you already signed the new release", or a link that isn't valid. */
  const [linkState, setLinkState] = useState<"signed" | "invalid" | null>(null);
  const pad = useRef<SignaturePadHandle>(null);
  const thanksRef = useRef<HTMLHeadingElement>(null);
  const cancelTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    let stale = false;
    (async () => {
      if (link) {
        try {
          const view = await waiverLinkApi.view(reference, link.signature);
          if (stale) return;
          if (view.state === "open") {
            setCtx(view.context);
            setLang(link.gallery ?? view.context.locale);
          } else {
            if (view.state === "signed") setLang(link.gallery ?? view.locale);
            setLinkState(view.state);
          }
        } catch {
          if (!stale) setProblem({ kind: "error", text: "" });
        }
        return;
      }
      try {
        if (!(await waiverApi.session())) return !stale && setProblem({ kind: "signedOut", text: "Sign in to the owner area first, then open the waiver again from Leads." });
        const c = await waiverApi.context(reference);
        if (stale) return;
        setCtx(c);
        setLang(c.locale);
      } catch (err) {
        if (stale) return;
        const e = err as WaiverApiError;
        setProblem({ kind: e.notReady ? "notReady" : e.status === 401 ? "signedOut" : "error", text: e.message });
      }
    })();
    return () => {
      stale = true;
      clearTimeout(cancelTimer.current);
    };
  }, [reference, link]);

  useEffect(() => {
    if (done) thanksRef.current?.focus();
  }, [done]);

  const words = waiverWords(lang);
  // Our Family Story gets the family release (owner, Nov 11); the server rebuilds the same words when saving
  const snapshot = useMemo(() => (ctx ? waiverSnapshot(lang, waiverFacts(ctx, lang), ctx.kind) : null), [ctx, lang]);
  const back = "/admin/leads";
  const toGallery = link?.gallery && <Link className={css.barButton} href={localePath("/gallery", lang)} lang={lang}>{link.words[lang].back}</Link>;

  if (link && (problem || linkState || !ctx || !snapshot)) {
    // the language isn't known before the page opens, so a link that isn't valid (or doesn't open) says it in both
    const lines: { text: string; lang: WaiverLanguage }[] =
      linkState === "signed"
        ? [{ text: link.words[lang].signed, lang }]
        : linkState === "invalid" || problem
          ? (["en", "es"] as const).map((l) => ({ text: link.words[l][linkState === "invalid" ? "invalid" : "failed"], lang: l }))
          : [{ text: link.words.en.opening, lang: "en" }];
    return (
      <div className={css.kiosk}>
        <div className={css.bar}>
          <span className={css.brand}><span className={css.sun} aria-hidden="true" />Tiny Humans</span>
          {toGallery}
        </div>
        <div className={css.body}>
          {lines.map((l, i) => (
            <p key={l.lang} className={css.notice} role={i === 0 ? (linkState || problem ? "alert" : "status") : undefined} lang={l.lang}>
              {l.text}
            </p>
          ))}
        </div>
      </div>
    );
  }

  if (problem || !ctx || !snapshot) {
    return (
      <div className={css.kiosk}>
        <div className={css.bar}>
          <span className={css.brand}><span className={css.sun} aria-hidden="true" />Tiny Humans</span>
        </div>
        <div className={css.body}>
          <p className={css.notice} role={problem ? "alert" : "status"}>{problem?.text ?? "Opening the photo release…"}</p>
          {problem && <Link className={css.ownerLink} href={problem.kind === "signedOut" ? "/admin" : back}>{problem.kind === "signedOut" ? "Go to the owner area" : "Back to Leads"}</Link>}
        </div>
      </div>
    );
  }

  // No in every place: ads and first-name captions have nothing to use, so they aren't asked (saved as No)
  const privateAll = PLACES.every((p) => places[p] === "no");
  const asked = snapshot.uses.filter((u) => !privateAll || u.key !== "ads");
  const asksName = snapshot.firstName !== null && !privateAll;
  const said = (key: WaiverUse) => asked.some((u) => u.key === key) && uses[key] === "yes";
  const unanswered = PLACES.some((p) => !places[p]) || asked.some((u) => !uses[u.key]) || (asksName && firstNameOk === undefined);
  /** They answered everything, and it's all No. */
  const nothing = !unanswered && privateAll && asked.every((u) => uses[u.key] === "no");
  const missing = [unanswered && words.mChoices, name.trim().length < 2 && words.mName, !agree && words.mAgree, ink < MIN_INK && words.mSign].filter((m): m is string => Boolean(m));

  if (ctx.status === "cancelled") {
    return (
      <div className={css.kiosk}>
        <div className={css.bar}>
          <span className={css.brand}><span className={css.sun} aria-hidden="true" />Tiny Humans</span>
          <Link className={css.ownerLink} href={back}>Back to Leads</Link>
        </div>
        <div className={css.body}>
          <p className={css.notice} role="alert">This booking was cancelled, so it can&apos;t get a photo release.</p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className={css.kiosk}>
        <div className={css.bar}>
          <span className={css.brand}><span className={css.sun} aria-hidden="true" />Tiny Humans</span>
          {!link && (
            <span className={css.ownerBox}>
              <span className={css.ownerTag}>{words.owner}:</span>
              <button type="button" className={css.nextButton} onClick={() => router.push(`${back}?waiver=saved&ref=${encodeURIComponent(ctx.reference)}`)}>
                {words.next}
              </button>
            </span>
          )}
        </div>
        <div className={`${css.body} ${css.thanks}`} lang={lang}>
          <div className={css.bigSun} aria-hidden="true" />
          <h1 ref={thanksRef} tabIndex={-1} className={css.thanksTitle}>{fillWords(words.thanks, { name: done.first })}</h1>
          <p className={css.thanksSub}>
            {done.private ? `${words.thanksPrivate} ` : ""}
            {link ? link.words[lang].done : words.thanksSub}
          </p>
          {toGallery && <p className={css.thanksSub}>{toGallery}</p>}
        </div>
      </div>
    );
  }

  const cancel = () => {
    if (!cancelArmed) {
      setCancelArmed(true);
      cancelTimer.current = setTimeout(() => setCancelArmed(false), 4000);
      return;
    }
    router.push(back);
  };

  const submit = async () => {
    if (saving) return;
    setTried(true);
    setSaveError(null);
    const signature = pad.current?.toPng() ?? null;
    if (missing.length || !signature) return;
    setSaving(true);
    try {
      const input: SignInput = {
        reference: ctx.reference,
        version: waiverVersionFor(ctx.kind),
        language: lang,
        uses: { ...placeUses(places), ads: said("ads"), bts: said("bts"), btsFaceless: uses.bts === "faceless", btsPhotos: said("btsPhotos") },
        firstNameOk: asksName && firstNameOk === true,
        signerName: name.trim(),
        relationship: rel,
        agree: true,
        signature,
      };
      if (link) {
        const out = await waiverLinkApi.sign(link.signature, input);
        if ("state" in out) return setLinkState(out.state);
      } else {
        await waiverApi.sign(input);
      }
      setDone({ first: name.trim().split(/\s+/)[0], private: nothing });
      window.scrollTo(0, 0);
    } catch (err) {
      setSaveError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const today = new Intl.DateTimeFormat(lang === "es" ? "es-US" : "en-US", { dateStyle: "long", timeZone: "America/New_York" }).format(new Date());
  const yesNo = [{ key: "yes" as const, label: words.yes }, { key: "no" as const, label: words.no }];
  // "Yes to all" shows faces in the videos only for a family who said yes to faces in the portfolio (owner, Jan 1)
  const facesOk = PLACES.some((p) => places[p] === "yes");
  const yesToAll = () => setUses(Object.fromEntries(asked.map((u) => [u.key, u.options && !facesOk ? "faceless" : "yes"])));

  return (
    <div className={css.kiosk}>
      <div className={css.bar}>
        <span className={css.brand}><span className={css.sun} aria-hidden="true" />Tiny Humans</span>
        <span className={css.ownerBox}>
          <button type="button" className={css.barButton} onClick={() => setLang(lang === "en" ? "es" : "en")} lang={lang === "en" ? "es" : "en"}>
            {words.lang}
          </button>
          {toGallery}
          {!link && (
            <>
              <span className={css.ownerTag}>{words.owner}:</span>
              <button type="button" className={css.ownerLink} onClick={cancel}>
                {cancelArmed ? words.cancelSure : words.cancel}
              </button>
            </>
          )}
        </span>
        {ctx.signed && <p className={css.ownerNote}>For Adri &amp; Alo: signing again replaces the release signed {new Date(ctx.signed.signedAt).toLocaleDateString("en-US", { dateStyle: "medium" })}.</p>}
      </div>
      <div className={css.body}>
        <WaiverPaper
          snapshot={snapshot}
          portfolio={snapshot.places?.map((p) => (
            <PlacePick key={p.key} place={p} value={places[p.key]} onChange={(a) => setPlaces((x) => ({ ...x, [p.key]: a }))} missing={tried && !places[p.key]} />
          ))}
          choices={
            <>
              <button type="button" className={css.paperButton} onClick={yesToAll}>
                {words.yesAll}
              </button>
              <ul className={css.choices}>
                {asked.map((u) => (
                  <ChoicePick key={u.key} id={`w-use-${u.key}`} options={u.options ?? yesNo} value={uses[u.key]} onChange={(a) => setUses((x) => ({ ...x, [u.key]: a }))} missing={tried && !uses[u.key]}>
                    {u.label}
                  </ChoicePick>
                ))}
              </ul>
            </>
          }
          firstName={
            asksName &&
            snapshot.firstName && (
              <ul className={css.choices}>
                <ChoicePick id="w-first-name" options={yesNo} value={firstNameOk === undefined ? undefined : firstNameOk ? "yes" : "no"} onChange={(a) => setFirstNameOk(a === "yes")} missing={tried && firstNameOk === undefined}>
                  {snapshot.firstName.label}
                </ChoicePick>
              </ul>
            )
          }
          you={
            <>
              <label className={css.paperLabel} htmlFor="w-name">{snapshot.labels.fullName}</label>
              <input id="w-name" className={css.field} autoComplete="name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              <fieldset className={css.relation}>
                <legend className={css.paperLabel}>{snapshot.labels.relationship}</legend>
                <div className={css.segment}>
                  {(["parent", "guardian"] as const).map((r) => (
                    <label key={r} className={rel === r ? css.segmentOn : css.segmentOff}>
                      <input type="radio" name="w-rel" className={css.srOnly} checked={rel === r} onChange={() => setRel(r)} />
                      {r === "parent" ? snapshot.labels.parent : snapshot.labels.guardian}
                    </label>
                  ))}
                </div>
              </fieldset>
              <label className={`${css.choice} ${css.agree}`}>
                <input type="checkbox" className={css.tick} checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>{snapshot.labels.agree}</span>
              </label>
              <div className={css.signHead}>
                <span className={css.paperLabel} id="w-sign-label">{snapshot.labels.sign}</span>
                <button type="button" className={`${css.paperButton} ${css.paperButtonSmall}`} onClick={() => pad.current?.clear()}>
                  {words.clear}
                </button>
              </div>
              <div className={css.signBox}>
                <SignaturePad ref={pad} label={snapshot.labels.sign} onInk={setInk} />
                <span className={css.signX} aria-hidden="true">✕</span>
              </div>
              <p className={css.paperMeta}>
                {snapshot.labels.date}: {today}
              </p>
              <p className={css.missing} role="status">
                {tried && missing.length ? fillWords(words.missing, { list: missing.join(", ") }) : ""}
              </p>
              {saveError && <p className={css.missing} role="alert">{saveError}</p>}
              <button type="button" className={css.doneButton} aria-disabled={missing.length > 0 || saving} onClick={submit}>
                {saving ? (lang === "es" ? "Guardando…" : "Saving…") : nothing ? words.donePrivate : words.done}
              </button>
            </>
          }
        />
      </div>
    </div>
  );
}
