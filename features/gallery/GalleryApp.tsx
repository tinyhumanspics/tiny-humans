"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import { site } from "@/config/site";
import type { AppLocale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import type { FamilyGallery, FamilyGalleryItem } from "@/lib/gallery/types";
import en from "@/messages/en.json";
import styles from "./Gallery.module.css";

type M = typeof en.gallery;
type Screen = { kind: "loading" } | { kind: "login" } | { kind: "list"; galleries: FamilyGalleryItem[] } | { kind: "gallery"; id: string; many: boolean } | { kind: "unavailable" };

const TAPES = ["yellow", "blue", "white"] as const;
const post = (url: string, body?: unknown) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
const dateOf = (key: string, locale: AppLocale) => new Date(`${key}T12:00:00`).toLocaleDateString(locale === "es" ? "es-US" : "en-US", { month: "short", day: "numeric", year: "numeric" });

/**
 * /gallery and /es/gallery (brief 09): the family signs in with their email and a 6-digit code, then sees their sneak
 * peek (watermarked by the server), chooses their favorites (saved as they go) and sends them. Everything comes from
 * /api/gallery; photos are our own URLs, never OneDrive's. No Meta Pixel, no analytics, not indexed.
 */
export default function GalleryApp({ locale = "en", messages = en.gallery }: { locale?: AppLocale; messages?: M }) {
  const m = messages;
  const [screen, setScreen] = useState<Screen>({ kind: "loading" });

  const open = useCallback((galleries: FamilyGalleryItem[]) => {
    if (galleries.length === 1) setScreen({ kind: "gallery", id: galleries[0].id, many: false });
    else if (galleries.length > 1) setScreen({ kind: "list", galleries });
    else setScreen({ kind: "login" });
  }, []);

  useEffect(() => {
    fetch("/api/gallery", { cache: "no-store" })
      .then(async (res) => {
        if (res.status === 401) return setScreen({ kind: "login" });
        if (!res.ok) return setScreen({ kind: "unavailable" });
        open(((await res.json()) as { galleries: FamilyGalleryItem[] }).galleries);
      })
      .catch(() => setScreen({ kind: "unavailable" }));
  }, [open]);

  const signOut = async () => {
    await post("/api/gallery/logout").catch(() => null);
    setScreen({ kind: "login" });
  };

  if (screen.kind === "loading") return <p className={cn(styles.loading, "chalk-soft")}>{m.loading}</p>;
  if (screen.kind === "unavailable") return <Notice text={fill(m.unavailable, { phone: site.contact.phone ?? "" })} />;
  if (screen.kind === "login") return <Login m={m} locale={locale} onIn={open} />;
  if (screen.kind === "list")
    return (
      <section className={cn("container", styles.page)}>
        <h1 className={cn(styles.title, "chalk")}>{m.chooseTitle}</h1>
        <ul className={styles.list}>
          {screen.galleries.map((g, i) => (
            <li key={g.id}>
              <ChalkButton variant="outline" seed={300 + i} onClick={() => setScreen({ kind: "gallery", id: g.id, many: true })}>
                {g.babyName ? fill(m.galleryOf, { name: g.babyName, date: dateOf(g.sessionDate, locale) }) : fill(m.galleryOfFamily, { date: dateOf(g.sessionDate, locale) })}
              </ChalkButton>
            </li>
          ))}
        </ul>
        <button type="button" className={styles.textLink} onClick={signOut}>{m.out}</button>
      </section>
    );
  return <Gallery key={screen.id} id={screen.id} m={m} locale={locale} onSignOut={signOut} onSignedOut={() => setScreen({ kind: "login" })} />;
}

function Notice({ text }: { text: string }) {
  return (
    <section className={cn("container", styles.page)}>
      <p className={cn(styles.lead, "chalk-soft")} role="status">{text}</p>
    </section>
  );
}

/* ---------------- sign in ---------------- */

function Login({ m, locale, onIn }: { m: M; locale: AppLocale; onIn: (g: FamilyGalleryItem[]) => void }) {
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const ask = async (again = false) => {
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) return setError(m.badEmail);
    setBusy(true);
    setError(null);
    try {
      const res = await post("/api/gallery/code", { email: email.trim(), locale });
      if (res.status === 429) return setError(m.slowDown);
      if (res.status === 503) return setError(fill(m.unavailable, { phone: site.contact.phone ?? "" }));
      if (!res.ok) return setError(m.badEmail);
      setDigits(["", "", "", "", "", ""]);
      setStep("code");
      setStatus(again ? m.resent : null);
      setTimeout(() => boxes.current[0]?.focus(), 50);
    } catch {
      setError(m.generic);
    } finally {
      setBusy(false);
    }
  };
  const check = async () => {
    const code = digits.join("");
    if (code.length !== 6) return setError(fill(m.badCode, { n: "5" }));
    setBusy(true);
    setError(null);
    try {
      const res = await post("/api/gallery/login", { email: email.trim(), code });
      const data = (await res.json().catch(() => ({}))) as { galleries?: FamilyGalleryItem[]; error?: string; left?: number };
      if (res.ok && data.galleries) return onIn(data.galleries);
      if (res.status === 429) return setError(m.slowDown);
      if (data.error === "locked") return setError(m.locked);
      if (data.error === "expired") return setError(m.expired);
      setError(data.left === 1 ? m.badCodeOne : fill(m.badCode, { n: String(data.left ?? 0) }));
    } catch {
      setError(m.generic);
    } finally {
      setBusy(false);
    }
  };
  const type = (i: number, value: string) => {
    const d = value.replace(/\D/g, "");
    const next = [...digits];
    if (d.length > 1) {
      // a pasted or auto-filled code fills the boxes from here
      d.slice(0, 6 - i).split("").forEach((c, k) => (next[i + k] = c));
      setDigits(next);
      boxes.current[Math.min(5, i + d.length - 1)]?.focus();
      return;
    }
    next[i] = d;
    setDigits(next);
    if (d && i < 5) boxes.current[i + 1]?.focus();
  };
  const back = (i: number, e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace" && !digits[i] && i) boxes.current[i - 1]?.focus();
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void (step === "email" ? ask() : check());
  };

  return (
    <section className={cn("container", styles.door)}>
      <h1 className={cn(styles.title, "chalk")}>{m.h1}</h1>
      <p className={cn(styles.lead, "chalk-soft")}>{m.sub}</p>
      <ChalkBox className={styles.loginBox} seed={step === "email" ? 5 : 9} wobble={2.4} strokeWidth={2.4}>
        <form onSubmit={submit} noValidate>
          {step === "email" ? (
            <>
              <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.sign}</h2>
              <label htmlFor="gallery-email" className={styles.label}>{m.email}</label>
              <input id="gallery-email" className={styles.input} type="email" inputMode="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              {error && <p className={styles.error} role="alert">{error}</p>}
              <ChalkButton type="submit" variant="solid" seed={12} disabled={busy}>{busy ? m.sending : m.send}</ChalkButton>
              <p className={styles.hint}>{m.priv}</p>
            </>
          ) : (
            <>
              <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.check}</h2>
              <p className={styles.hint}>
                {m.sent} <b>{email.trim()}</b>
              </p>
              <span className={styles.label} id="gallery-code">{m.code}</span>
              <div className={styles.otp} role="group" aria-labelledby="gallery-code">
                {digits.map((d, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      boxes.current[i] = el;
                    }}
                    className={styles.input}
                    inputMode="numeric"
                    autoComplete={i ? "off" : "one-time-code"}
                    aria-label={fill(m.digit, { n: String(i + 1) })}
                    value={d}
                    onChange={(e) => type(i, e.target.value)}
                    onKeyDown={(e) => back(i, e)}
                  />
                ))}
              </div>
              {error && <p className={styles.error} role="alert">{error}</p>}
              {status && <p className={styles.hint} role="status">{status}</p>}
              <ChalkButton type="submit" variant="solid" seed={13} disabled={busy}>{busy ? m.opening : m.open}</ChalkButton>
              <div className={styles.links}>
                <button type="button" className={styles.textLink} onClick={() => (setStep("email"), setError(null))}>{m.wrong}</button>
                <button type="button" className={styles.textLink} disabled={busy} onClick={() => void ask(true)}>{m.resend}</button>
              </div>
            </>
          )}
        </form>
      </ChalkBox>
    </section>
  );
}

/* ---------------- the gallery ---------------- */

function Gallery({ id, m, locale, onSignOut, onSignedOut }: { id: string; m: M; locale: AppLocale; onSignOut: () => void; onSignedOut: () => void }) {
  const [g, setG] = useState<FamilyGallery | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [tab, setTab] = useState("all");
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lightbox, setLightbox] = useState<number | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // picks are saved one after another (fast taps never cross on the way), the screen changes at once
  const saving = useRef<Promise<unknown>>(Promise.resolve());

  const say = (text: string) => {
    setToast(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  };
  const handle = async (res: Response) => {
    if (res.status === 401) {
      onSignedOut();
      throw new Error("signed_out");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error((data as { error?: string }).error ?? "generic");
    return data;
  };

  useEffect(() => {
    fetch(`/api/gallery/${encodeURIComponent(id)}?l=${locale}`, { cache: "no-store" })
      .then(handle)
      .then((d) => setG((d as { gallery: FamilyGallery }).gallery))
      .catch((e: Error) => e.message !== "signed_out" && setError(m.generic));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per gallery
  }, [id, locale]);

  if (!g) return error ? <Notice text={error} /> : <p className={cn(styles.loading, "chalk-soft")}>{m.loading}</p>;

  const sent = new Set(g.sent);
  const picks = new Set(g.picks);
  const more = Math.max(0, g.limit - g.sent.length);
  const picking = g.choosing && (g.stage === "peek" || adding);
  const photoUrl = (pid: string, size: "web" | "view") => `/api/gallery/photo/${encodeURIComponent(pid)}?g=${g.id}&size=${size}&l=${locale}`;
  const tabs = picking ? ["all", ...g.sections, "mine"] : ["all", ...g.sections];
  const shown = g.stage === "editing" && !adding && !g.full ? g.photos.filter((p) => sent.has(p.id)) : g.photos.filter((p) => tab === "all" || (tab === "mine" ? picks.has(p.id) : p.section === tab));

  const toggle = (pid: string) => {
    if (sent.has(pid)) return say(m.lockedPick);
    const chosen = !picks.has(pid);
    if (chosen && picks.size >= g.limit) return say(fill(m.full, { l: String(g.limit) }));
    setG((cur) => (cur ? { ...cur, picks: chosen ? [...cur.picks.filter((x) => x !== pid), pid] : cur.picks.filter((x) => x !== pid) } : cur));
    saving.current = saving.current.then(async () => {
      try {
        const d = (await handle(await fetch(`/api/gallery/${g.id}/picks`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId: pid, chosen }) }))) as { picks: string[] };
        setG((cur) => (cur ? { ...cur, picks: d.picks } : cur));
      } catch (e) {
        // undo just this tap
        setG((cur) => (cur ? { ...cur, picks: chosen ? cur.picks.filter((x) => x !== pid) : [...cur.picks, pid] } : cur));
        if ((e as Error).message === "full") say(fill(m.full, { l: String(g.limit) }));
        else if ((e as Error).message !== "signed_out") say(m.generic);
      }
    });
  };
  const fresh = g.picks.filter((x) => !sent.has(x)).length;
  const askSend = () => (fresh ? setConfirm(true) : say(m.cfNone));
  const send = async () => {
    setBusy(true);
    try {
      await saving.current;
      const d = (await handle(await post(`/api/gallery/${g.id}/send?l=${locale}`))) as { gallery: FamilyGallery };
      setConfirm(false);
      const wasAdding = adding;
      setAdding(false);
      setTab("all");
      setG(d.gallery);
      say(wasAdding ? m.tSentMore : m.tSent);
      scrollTo({ top: 0 });
    } catch (e) {
      if ((e as Error).message !== "signed_out") say(m.generic);
    } finally {
      setBusy(false);
    }
  };

  const steps = m.steps.map((s, i) => {
    const at = g.stage === "peek" || adding ? 0 : g.stage === "editing" ? 1 : 2;
    return { s, state: i === at ? "on" : i < at ? "done" : "" };
  });
  const confirmText = adding ? (fresh === 1 ? m.cfMoreOne : fill(m.cfMore, { n: String(fresh) })) : g.picks.length >= g.limit ? fill(m.cfAll, { n: String(g.picks.length) }) : fill(m.cfLess, { n: String(g.picks.length), l: String(g.limit), m: String(g.limit - g.picks.length) });

  return (
    <section className={cn("container", styles.page)}>
      <div className={styles.head}>
        <div>
          <h1 className={cn(styles.title, "chalk")}>{g.babyName ? fill(m.welcome, { name: g.babyName }) : m.welcomeFamily}</h1>
          <p className={cn(styles.lead, "chalk-soft")}>
            {picking ? (adding ? m.subMore : fill(m.subPeek, { n: String(g.limit) })) : g.full && g.stage !== "final" ? m.subFull : g.stage === "editing" ? m.subEdit : m.readyP}
          </p>
          <p className={styles.meta}>
            <span>{fill(m.metaPeek, { n: String(g.photos.length) })}</span>
            <span>{fill(m.date, { date: dateOf(g.sessionDate, locale) })}</span>
            <span>{g.bundleName}</span>
          </p>
          <ol className={styles.steps}>
            {steps.map((x) => (
              <li key={x.s} className={x.state ? styles[x.state] : undefined} aria-current={x.state === "on" ? "step" : undefined}>
                {x.state === "done" ? "✓ " : ""}
                {x.s}
              </li>
            ))}
          </ol>
        </div>
        {picking && (
          <div className={styles.actions}>
            <div className={styles.counter}>
              <p className={styles.counterText} aria-live="polite">{fill(m.counter, { n: String(g.picks.length), l: String(g.limit) })}</p>
              <div className={styles.meter}><i style={{ width: `${Math.min(100, (g.picks.length / Math.max(1, g.limit)) * 100)}%` }} /></div>
              {!adding && g.extrasUrl && <a className={styles.textLink} href={g.extrasUrl}>{fill(m.addPhotos, { n: String(g.limit) })}</a>}
            </div>
            <ChalkButton variant="solid" seed={14} onClick={askSend} disabled={busy}>
              {adding ? (fresh === 1 ? m.sendMoreOne : fill(m.sendMore, { n: String(Math.max(fresh, 1)) })) : m.sendPicks}
            </ChalkButton>
          </div>
        )}
      </div>

      {!picking && g.full && g.stage !== "final" && (
        <ChalkBox className={styles.msg} seed={50} wobble={2.4} strokeWidth={2.4}>
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.fullH}</h2>
          <p>{fill(m.fullP, { n: String(g.photos.length) })}</p>
        </ChalkBox>
      )}
      {!picking && !g.full && g.stage === "editing" && (
        <ChalkBox className={styles.msg} seed={50} wobble={2.4} strokeWidth={2.4}>
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.editH}</h2>
          <p>{m.editP}</p>
        </ChalkBox>
      )}
      {!picking && g.stage === "final" && (
        <ChalkBox className={styles.msg} seed={51} wobble={2.4} strokeWidth={2.4}>
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.readyH}</h2>
          <p>{m.readyP}</p>
        </ChalkBox>
      )}
      {!picking && g.choosing && g.stage !== "peek" && more > 0 && (
        <ChalkBox className={styles.msg} seed={57} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{more === 1 ? m.moreHOne : fill(m.moreH, { n: String(more) })}</h2>
          <p>{m.subMore}</p>
          <ChalkButton variant="solid" seed={58} onClick={() => (setAdding(true), setTab("all"), scrollTo({ top: 0 }))}>{m.moreB}</ChalkButton>
        </ChalkBox>
      )}

      {(picking || g.stage === "peek") && tabs.length > 2 && (
        <div className={styles.tabs} role="tablist">
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === "all" ? m.all : t === "mine" ? `${m.mine}${g.picks.length ? ` (${g.picks.length})` : ""}` : t}
            </button>
          ))}
        </div>
      )}

      <div className={styles.bar}>
        <span className={styles.sp} />
        <button type="button" className={styles.textLink} onClick={onSignOut}>{m.out}</button>
      </div>

      {shown.length ? (
        <ul className={styles.wall} aria-label={m.metaTitle}>
          {shown.map((p, i) => {
            const on = picks.has(p.id);
            const locked = sent.has(p.id);
            return (
              <li key={p.id} className={cn(styles.tile, on && styles.chosen)}>
                <ChalkBox className={styles.frame} seed={100 + i} wobble={2.4} strokeWidth={2.4}>
                  <span className={cn(styles.tape, styles[TAPES[i % 3]])} aria-hidden="true" />
                  <button type="button" className={styles.openPhoto} aria-label={fill(m.openPhoto, { n: String(i + 1) })} onClick={() => setLightbox(i)}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL (watermarked by the server) */}
                    <img src={photoUrl(p.id, "web")} alt="" loading="lazy" className={styles.photo} onContextMenu={(e) => e.preventDefault()} draggable={false} />
                  </button>
                  {picking && (
                    <button
                      type="button"
                      className={styles.choose}
                      aria-pressed={on}
                      aria-disabled={locked || undefined}
                      aria-label={`${locked ? m.sentTag : m.choose} ${i + 1}`}
                      onClick={() => toggle(p.id)}
                    >
                      <span>{locked ? m.sentTag : m.choose}</span>
                      <ChalkDoodle name="heart" size={26} strokeWidth={2.4} grain={false} />
                    </button>
                  )}
                </ChalkBox>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className={styles.empty}>
          <h3 className={cn(styles.boxTitle, "chalk-soft")}>{g.photos.length ? m.noPickH : ""}</h3>
          <p>{g.photos.length ? m.noPick : m.noPhotos}</p>
        </div>
      )}

      {lightbox !== null && shown[lightbox] && (
        <Lightbox
          m={m}
          index={lightbox}
          count={shown.length}
          src={photoUrl(shown[lightbox].id, "view")}
          chosen={picks.has(shown[lightbox].id)}
          canChoose={picking}
          onChoose={() => toggle(shown[lightbox].id)}
          onMove={(d) => setLightbox((lightbox + d + shown.length) % shown.length)}
          onClose={() => setLightbox(null)}
        />
      )}

      {/* the dialog, the full-screen view and the message sit on <body>, above the site's header */}
      {confirm &&
        createPortal(
          <div className={styles.dialogBack} role="presentation" onClick={() => setConfirm(false)}>
          <div role="dialog" aria-modal="true" aria-labelledby="send-title" className={styles.dialog} onClick={(e) => e.stopPropagation()}>
            <ChalkBox className={styles.dlg} seed={31} wobble={2.4} strokeWidth={2.4}>
              <h2 id="send-title" className={cn(styles.boxTitle, "chalk-soft")}>{m.cfH}</h2>
              <p>{confirmText}</p>
              <div className={styles.dlgRow}>
                <ChalkButton variant="outline" seed={32} onClick={() => setConfirm(false)}>{m.cfNo}</ChalkButton>
                <ChalkButton variant="solid" seed={33} onClick={() => void send()} disabled={busy}>{m.cfYes}</ChalkButton>
              </div>
            </ChalkBox>
          </div>
          </div>,
          document.body,
        )}
      {createPortal(<p className={cn(styles.toast, toast && styles.toastOn, lightbox !== null && styles.toastHigh)} role="status" aria-live="polite">{toast}</p>, document.body)}
    </section>
  );
}

function Lightbox({ m, index, count, src, chosen, canChoose, onChoose, onMove, onClose }: { m: M; index: number; count: number; src: string; chosen: boolean; canChoose: boolean; onChoose: () => void; onMove: (d: number) => void; onClose: () => void }) {
  const start = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onMove(-1);
      if (e.key === "ArrowRight") onMove(1);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose, onMove]);
  return createPortal(
    <div className={styles.lightbox} role="dialog" aria-modal="true" aria-label={fill(m.openPhoto, { n: String(index + 1) })}>
      <div className={styles.lbBar}>
        <button ref={closeRef} type="button" className={styles.lbBack} onClick={onClose}>
          <ChalkDoodle name="arrowLeft" size={24} strokeWidth={3} grain={false} />
          <span>{m.back}</span>
        </button>
        <span className={styles.sp} />
        <span>{`${index + 1} / ${count}`}</span>
      </div>
      <div
        className={styles.lbStage}
        onPointerDown={(e) => (start.current = e.clientX)}
        onPointerUp={(e) => {
          if (start.current !== null && Math.abs(e.clientX - start.current) > 50) onMove(e.clientX < start.current ? 1 : -1);
          start.current = null;
        }}
      >
        <button type="button" className={cn(styles.lbNav, styles.lbPrev)} aria-label={m.prev} onClick={() => onMove(-1)}>
          <ChalkDoodle name="arrowLeft" size={26} strokeWidth={3} />
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL (watermarked by the server) */}
        <img src={src} alt="" className={styles.lbImg} onContextMenu={(e) => e.preventDefault()} draggable={false} />
        <button type="button" className={cn(styles.lbNav, styles.lbNext)} aria-label={m.next} onClick={() => onMove(1)}>
          <ChalkDoodle name="arrowRight" size={26} strokeWidth={3} />
        </button>
      </div>
      {/* under the photo: the heart (owner, Dec 4), with previous / next beside it on phones */}
      <div className={styles.lbBottom}>
        <button type="button" className={cn(styles.icon, styles.lbStep)} aria-label={m.prev} onClick={() => onMove(-1)}>
          <ChalkDoodle name="arrowLeft" size={24} strokeWidth={3} grain={false} />
        </button>
        {canChoose && (
          <button type="button" className={cn(styles.lbLike, chosen && styles.lbLiked)} aria-pressed={chosen} onClick={onChoose}>
            <ChalkDoodle name="heart" size={28} strokeWidth={3} grain={false} />
            <span>{chosen ? m.chosenTag : m.choose}</span>
          </button>
        )}
        <button type="button" className={cn(styles.icon, styles.lbStep)} aria-label={m.next} onClick={() => onMove(1)}>
          <ChalkDoodle name="arrowRight" size={24} strokeWidth={3} grain={false} />
        </button>
      </div>
      <p className={styles.lbFoot}>{m.notEdited}</p>
    </div>,
    document.body,
  );
}
