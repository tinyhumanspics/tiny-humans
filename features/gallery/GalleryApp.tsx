"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Final from "./Final";
import ReviewStars from "@/features/reviews/ReviewStars";
import Lightbox from "./Lightbox";
import Originals from "./Originals";
import { downloadStraight, type SaveFile } from "./save";
import ChalkBox from "@/components/ui/ChalkBox/ChalkBox";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import ChalkDoodle from "@/components/chalk/ChalkDoodle/ChalkDoodle";
import { site } from "@/config/site";
import type { AppLocale } from "@/i18n/config";
import { cn } from "@/lib/cn";
import { fill } from "@/lib/email/messages";
import { bwCharge } from "@/lib/gallery/limit";
import type { FamilyGallery, FamilyGalleryItem } from "@/lib/gallery/types";
import { formatMoney } from "@/lib/pricing/engine";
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
 * /api/gallery; photos are our own URLs, never OneDrive's. No Meta Pixel, no analytics, not indexed. When the owner lets
 * them download the sneak peek (the RAW files, owner Dec 15): "Download all" and a download button on each photo.
 * While they owe their balance and pay first (owner, Dec 26): small previews and hearts; opening a photo big, sending
 * and downloading ask them to pay (the server refuses too), and it all opens by itself once it's paid.
 * Two parents (owner, Dec 27): each signs in with their own email. They share one list of hearts, or each has their own
 * number and Send, and the other one's photos are marked.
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
  const [capped, setCapped] = useState(false);
  // a photo they want in black and white past the free ones: asked first (owner, Dec 20)
  const [bwAsk, setBwAsk] = useState<string | null>(null);
  // they said yes to black and white past the free ones: asked once (owner, Dec 20)
  const [bwOk, setBwOk] = useState(false);
  // what they tapped that waits for their balance (owner, Dec 26)
  const [pay, setPay] = useState<"see" | "send" | "save" | null>(null);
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
    if (!res.ok) {
      const { error: code, limit } = data as { error?: string; limit?: number };
      if (limit) setG((cur) => (cur ? { ...cur, limit } : cur));
      throw Object.assign(new Error(code ?? "generic"), { limit });
    }
    return data;
  };
  const call = async (url: string, init: RequestInit) => handle(await fetch(url, { ...init, headers: { "content-type": "application/json" } }));
  /** One original (RAW) file: straight from OneDrive (they're big), never through the page's memory. */
  const saveOriginal = async (pid: string) => {
    if (g?.payFirst) return setPay("save");
    try {
      const { files } = (await call(`/api/gallery/${encodeURIComponent(id)}/downloads`, { method: "POST", body: JSON.stringify({ itemIds: [pid] }) })) as { files: SaveFile[] };
      downloadStraight(files[0]);
      say(m.dlStarted);
    } catch (e) {
      if ((e as Error).message !== "signed_out") say(m.dlFail);
    }
  };

  const load = () =>
    fetch(`/api/gallery/${encodeURIComponent(id)}?l=${locale}`, { cache: "no-store" })
      .then(handle)
      .then((d) => setG((d as { gallery: FamilyGallery }).gallery));
  useEffect(() => {
    load().catch((e: Error) => e.message !== "signed_out" && setError(m.generic));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per gallery
  }, [id, locale]);
  // back from paying (this tab or another): it opens by itself, after any heart still being saved. With two parents,
  // coming back to the page shows what the other one chose meanwhile
  const waiting = Boolean(g?.payFirst || g?.partner);
  useEffect(() => {
    if (!waiting) return;
    const again = () => {
      if (document.visibilityState === "visible") void saving.current.then(load).catch(() => undefined);
    };
    document.addEventListener("visibilitychange", again);
    window.addEventListener("pageshow", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      window.removeEventListener("pageshow", again);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- while it waits
  }, [waiting, id, locale]);

  if (!g) return error ? <Notice text={error} /> : <p className={cn(styles.loading, "chalk-soft")}>{m.loading}</p>;
  if (g.stage === "closed")
    return (
      <section className={cn("container", styles.page)}>
        <h1 className={cn(styles.title, "chalk")}>{fill(g.welcome.family ? m.welcomeFamily : m.welcome, { name: g.welcome.name })}</h1>
        <p className={cn(styles.lead, "chalk-soft")}>{m.subClosed}</p>
        <ChalkBox className={styles.msg} seed={53} wobble={2.4} strokeWidth={2.4}>
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.closedH}</h2>
          <p>{fill(m.closedP, { date: g.closedOn ? new Date(g.closedOn).toLocaleDateString(locale === "es" ? "es-US" : "en-US", { timeZone: "America/New_York", month: "long", day: "numeric", year: "numeric" }) : "", email: site.contact.email ?? "" })}</p>
        </ChalkBox>
        <button type="button" className={styles.textLink} onClick={onSignOut}>{m.out}</button>
      </section>
    );
  if (g.final && !adding) return <Final g={g} final={g.final} m={m} locale={locale} onChange={setG} onAddMore={() => (setAdding(true), setTab("all"), scrollTo({ top: 0 }))} onSignOut={onSignOut} onSignedOut={onSignedOut} />;

  const sent = new Set(g.sent);
  const picks = new Set(g.picks);
  // two parents (owner, Dec 27): what the other one chose. Split: those photos are theirs, nobody picks them twice
  const partner = g.partner ?? null;
  const theirs = new Set(partner?.picks ?? []);
  const taken = (pid: string) => Boolean(partner?.split && theirs.has(pid) && !picks.has(pid));
  const named = (text: string, values: Record<string, string> = {}) => fill(text, { name: partner?.name ?? "", ...values });
  /** The server's answer after a tap: their picks, the number, and what the other parent has now. */
  type Saved = { picks: string[]; limit: number; bw?: string[]; theirs?: string[] };
  const saved = (cur: FamilyGallery, d: Saved): FamilyGallery => ({ ...cur, picks: d.picks, limit: d.limit, bw: withBw(cur, d.bw), partner: cur.partner && d.theirs ? { ...cur.partner, picks: d.theirs } : cur.partner });
  const bw = new Set(g.bw?.ids ?? []);
  /** The picks' black and white ones from the server's answer (unpicking one drops it). */
  const withBw = (cur: FamilyGallery, ids: string[] | undefined) => (cur.bw && ids ? { ...cur.bw, ids } : cur.bw);
  const more = Math.max(0, g.limit - g.sent.length);
  const picking = g.choosing && (g.stage === "peek" || adding);
  const photoUrl = (pid: string, size: "web" | "view") => `/api/gallery/photo/${encodeURIComponent(pid)}?g=${g.id}&size=${size}&l=${locale}`;
  const tabs = picking ? ["all", ...g.sections, "mine"] : ["all", ...g.sections];
  const shown = g.stage === "editing" && !adding && !g.full ? g.photos.filter((p) => sent.has(p.id)) : g.photos.filter((p) => tab === "all" || (tab === "mine" ? picks.has(p.id) : p.section === tab));

  /**
   * Over the limit (the owner lowered the number after they chose): how many to unpick. At the limit: they can't choose
   * more, with a button to buy extra photos while there are some to buy (owner, Dec 13).
   */
  const sayFull = (count: number, limit: number) => {
    if (count > limit) say(fill(m.over, { l: String(limit), n: String(count - limit) }));
    else if (g.extrasUrl) setCapped(true);
    else say(fill(m.full, { l: String(limit) }));
  };
  const toggle = (pid: string) => {
    if (sent.has(pid)) return say(m.lockedPick);
    if (taken(pid)) return say(named(m.splitSay));
    const chosen = !picks.has(pid);
    // at the limit the heart waits for the server: the owner may have raised the number while this page was open
    const now = !chosen || picks.size < g.limit;
    if (now) setG((cur) => (cur ? { ...cur, picks: chosen ? [...cur.picks.filter((x) => x !== pid), pid] : cur.picks.filter((x) => x !== pid), bw: withBw(cur, chosen ? cur.bw?.ids : cur.bw?.ids.filter((x) => x !== pid)) } : cur));
    saving.current = saving.current.then(async () => {
      try {
        const d = (await handle(await fetch(`/api/gallery/${g.id}/picks`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId: pid, chosen }) }))) as Saved;
        setG((cur) => (cur ? saved(cur, d) : cur));
      } catch (e) {
        // undo just this tap
        if (now) setG((cur) => (cur ? { ...cur, picks: chosen ? cur.picks.filter((x) => x !== pid) : [...cur.picks, pid] } : cur));
        if ((e as Error).message === "full") sayFull(picks.size, (e as { limit?: number }).limit ?? g.limit);
        else if ((e as Error).message === "other") {
          // the other parent just chose it
          say(named(m.splitSay));
          await load().catch(() => undefined);
        } else if ((e as Error).message !== "signed_out") say(m.generic);
      }
    });
  };
  /** Black and white on a photo they chose, or back to color; saved like the hearts. */
  const saveBw = (pid: string, on: boolean) => {
    setG((cur) => (cur ? { ...cur, bw: withBw(cur, on ? [...(cur.bw?.ids ?? []).filter((x) => x !== pid), pid] : cur.bw?.ids.filter((x) => x !== pid)) } : cur));
    saving.current = saving.current.then(async () => {
      try {
        const d = (await handle(await fetch(`/api/gallery/${g.id}/picks`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ itemId: pid, bw: on }) }))) as Saved;
        setG((cur) => (cur ? saved(cur, d) : cur));
      } catch (e) {
        setG((cur) => (cur ? { ...cur, bw: withBw(cur, on ? cur.bw?.ids.filter((x) => x !== pid) : [...(cur.bw?.ids ?? []), pid]) } : cur));
        if ((e as Error).message !== "signed_out") say((e as Error).message === "sent" ? m.lockedPick : m.generic);
      }
    });
  };
  /**
   * Going past the free ones, they're asked once (owner, Dec 20: "prompt them one time, so they know"). More than the
   * free ones already (they said yes before), no question.
   */
  const flipBw = (pid: string) => {
    if (sent.has(pid)) return say(m.lockedPick);
    if (bw.has(pid)) return saveBw(pid, false);
    if (g.bw && bw.size === g.bw.free && !bwOk) return setBwAsk(pid);
    saveBw(pid, true);
  };
  // "The first one is free" (owner, Dec 26), or "the first 3 are free"
  const bwOne = g.bw?.free === 1;
  const bwNow = g.bw ? bwCharge(bw.size, g.bw) : null;
  const bwLine = !g.bw
    ? null
    : !bw.size
      ? fill(bwOne ? m.bwHintOne : m.bwHint, { free: String(g.bw.free), price: formatMoney(g.bw.priceCents) })
      : bwNow!.extra
        ? fill(g.bw.payUrl ? m.bwCountOverPay : m.bwCountOver, { n: String(bw.size), x: String(bwNow!.extra), price: formatMoney(g.bw.priceCents), total: formatMoney(bwNow!.cents) })
        : fill(m.bwCount, { n: String(bw.size), free: String(g.bw.free) });
  const fresh = g.picks.filter((x) => !sent.has(x)).length;
  // what sending these adds for black and white (the ones sent before were added then); paid in full: they pay it next
  const bwFresh = g.picks.filter((x) => !sent.has(x) && bw.has(x)).length;
  const bwAdds = g.bw && bwFresh ? bwCharge(bw.size, g.bw).cents - bwCharge(bw.size - bwFresh, g.bw).cents : 0;
  const payUrl = bwAdds > 0 ? (g.bw?.payUrl ?? null) : null;
  const askSend = () => (!fresh ? say(m.cfNone) : g.picks.length > g.limit ? sayFull(g.picks.length, g.limit) : g.payFirst ? setPay("send") : setConfirm(true));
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
      // black and white past the free ones, after they paid in full (owner, Dec 20): straight to the payment page
      if (payUrl) {
        window.location.assign(payUrl);
        return;
      }
      scrollTo({ top: 0 });
    } catch (e) {
      if ((e as Error).message === "full") {
        setConfirm(false);
        sayFull(g.picks.length, (e as { limit?: number }).limit ?? g.limit);
      } else if ((e as Error).message === "unpaid") {
        // the owner asked them to pay first while this page was open
        setConfirm(false);
        await load().catch(() => undefined);
        setPay("send");
      } else if ((e as Error).message !== "signed_out") say(m.generic);
    } finally {
      setBusy(false);
    }
  };

  /** "No, thanks" to the second ask (owner, Dec 13): the card goes away and they aren't asked again. */
  const keepPrivate = async () => {
    setBusy(true);
    try {
      await handle(await post(`/api/gallery/${g.id}/portfolio`));
      setG((cur) => (cur ? { ...cur, portfolioUrl: null } : cur));
      say(m.askKept);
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
  // fewer than they can choose: they can still send, and the question says how many are left (owner, Dec 18)
  const confirmBase = adding ? (fresh < more ? fill(m.cfLess, { n: String(fresh), l: String(more), m: String(more - fresh) }) : fresh === 1 ? m.cfMoreOne : fill(m.cfMore, { n: String(fresh) })) : g.picks.length >= g.limit ? (partner?.waiting ? named(m.cfSplit, { n: String(g.picks.length) }) : fill(m.cfAll, { n: String(g.picks.length) })) : fill(m.cfLess, { n: String(g.picks.length), l: String(g.limit), m: String(g.limit - g.picks.length) });
  const confirmText = [confirmBase, partner && !partner.split && named(m.cfTwo), bwAdds > 0 && fill(payUrl ? m.cfBwPay : m.cfBw, { n: String(bwFresh), total: formatMoney(bwAdds) })].filter(Boolean).join(" ");
  // split, theirs sent and the other parent's not yet: editing starts when both are in
  const holding = Boolean(!picking && g.stage === "editing" && partner?.waiting);

  return (
    <section className={cn("container", styles.page)}>
      <div className={styles.head}>
        <div>
          <h1 className={cn(styles.title, "chalk")}>{fill(g.welcome.family ? m.welcomeFamily : m.welcome, { name: g.welcome.name })}</h1>
          <p className={cn(styles.lead, "chalk-soft")}>
            {picking ? (adding ? m.subMore : fill(m.subPeek, { n: String(g.limit) })) : g.full ? m.subFull : holding ? m.waitSub : m.subEdit}
          </p>
          {picking && !adding && partner && (
            <p className={styles.two}>{partner.split ? named(m.splitLine, { n: String(g.limit), m: String(partner.limit) }) : named(m.twoLine)}</p>
          )}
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
              {partner?.split && !adding && <p className={styles.bwLine}>{partner.sent ? named(m.splitSent) : named(m.splitNow, { n: String(partner.picks.length), m: String(partner.limit) })}</p>}
              {bwLine && <p className={styles.bwLine} aria-live="polite">{bw.size ? `${bwLine}. ${m.bwBoth}` : bwLine}</p>}
            </div>
            <ChalkButton variant="solid" seed={14} onClick={askSend} disabled={busy}>
              {adding ? (fresh <= 1 ? m.sendMoreOne : fill(m.sendMore, { n: String(fresh) })) : m.sendPicks}
            </ChalkButton>
            {g.extrasUrl && <ChalkButton variant="outline" seed={13} href={g.extrasUrl}>{m.wantMore}</ChalkButton>}
          </div>
        )}
        {/* "Want more photos?" (owner, Dec 20): next to Send while they choose, and on its own after */}
        {!picking && g.extrasUrl && (
          <div className={styles.actions}>
            <ChalkButton variant="outline" seed={13} href={g.extrasUrl}>{m.wantMore}</ChalkButton>
          </div>
        )}
      </div>

      {!picking && g.portfolioUrl && (
        <ChalkBox className={styles.msg} seed={60} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.askH}</h2>
          <p>{m.askP}</p>
          <p>{m.askNote}</p>
          <div className={styles.askRow}>
            <ChalkButton variant="solid" seed={61} href={g.portfolioUrl}>{m.askYes}</ChalkButton>
            <ChalkButton variant="outline" seed={62} onClick={() => void keepPrivate()} disabled={busy}>{m.askNo}</ChalkButton>
          </div>
        </ChalkBox>
      )}
      {!picking && g.full && (
        <ChalkBox className={styles.msg} seed={50} wobble={2.4} strokeWidth={2.4}>
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.fullH}</h2>
          <p>{fill(m.fullP, { n: String(g.photos.length) })}</p>
        </ChalkBox>
      )}
      {!picking && !g.full && g.stage === "editing" && (
        <ChalkBox className={styles.msg} seed={50} wobble={2.4} strokeWidth={2.4}>
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{holding ? m.waitH : m.editH}</h2>
          <p>{holding ? named(m.waitP) : m.editP}</p>
        </ChalkBox>
      )}
      {/* "While you wait…" (owner, Dec 17): they sent their picks, so ask for a review until they leave one */}
      {!picking && !g.full && g.stage === "editing" && g.review && !g.review.done && (
        <ChalkBox className={styles.msg} seed={53} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{m.rvEditH}</h2>
          <p>{m.rvEditP}</p>
          <ReviewStars url={g.review.url} label={m.rvStars} star={m.rvStar} />
        </ChalkBox>
      )}
      {!picking && g.choosing && g.stage !== "peek" && more > 0 && (
        <ChalkBox className={styles.msg} seed={57} wobble={2.4} strokeWidth={2.4} color="var(--sun-yellow)">
          <h2 className={cn(styles.boxTitle, "chalk-soft")}>{more === 1 ? m.moreHOne : fill(m.moreH, { n: String(more) })}</h2>
          <p>{m.subMore}</p>
          <ChalkButton variant="solid" seed={58} onClick={() => (setAdding(true), setTab("all"), scrollTo({ top: 0 }))}>{m.moreB}</ChalkButton>
        </ChalkBox>
      )}

      <Originals g={g} m={m} call={call} say={say} onLocked={g.payFirst ? () => setPay("save") : undefined} />

      {(picking || g.stage === "peek") && tabs.length > 2 && (
        <div className={styles.tabs} role="tablist">
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>
              {t === "all" ? m.all : t === "mine" ? `${partner && !partner.split ? m.twoMine : m.mine}${g.picks.length ? ` (${g.picks.length})` : ""}` : t}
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
            const isBw = bw.has(p.id);
            const isTaken = taken(p.id);
            return (
              <li key={p.id} className={cn(styles.tile, on && styles.chosen, picking && isTaken && styles.taken)}>
                <ChalkBox className={styles.frame} seed={100 + i} wobble={2.4} strokeWidth={2.4}>
                  <span className={cn(styles.tape, styles[TAPES[i % 3]])} aria-hidden="true" />
                  <button type="button" className={styles.openPhoto} aria-label={fill(m.openPhoto, { n: String(i + 1) })} onClick={() => (g.payFirst ? setPay("see") : setLightbox(i))}>
                    {/* eslint-disable-next-line @next/next/no-img-element -- our own private photo URL (watermarked by the server) */}
                    <img src={photoUrl(p.id, "web")} alt="" loading="lazy" className={styles.photo} onContextMenu={(e) => e.preventDefault()} draggable={false} />
                  </button>
                  {g.originals && (
                    <div className={styles.tools}>
                      <button type="button" className={styles.icon} aria-label={`${m.origOne} ${i + 1}`} onClick={() => void saveOriginal(p.id)}>
                        <ChalkDoodle name="download" size={24} strokeWidth={3} grain={false} />
                      </button>
                    </div>
                  )}
                  {/* black and white (owner, Dec 20): on a photo they chose; a sent one keeps its tag. The photo stays in color (owner, Dec 27) */}
                  {g.bw && on && (picking || isBw) && (
                    <button type="button" className={styles.bwBtn} aria-pressed={isBw} aria-disabled={locked || !picking || undefined} aria-label={fill(m.bwLabel, { n: String(i + 1) })} onClick={() => picking && flipBw(p.id)}>
                      {isBw && <span aria-hidden="true">✓ </span>}
                      {m.bw}
                    </button>
                  )}
                  {/* one shared list: whose heart it is */}
                  {picking && partner && !partner.split && on && theirs.has(p.id) && <span className={styles.whoTag}>{partner.name}</span>}
                  {picking && (
                    <button
                      type="button"
                      className={styles.choose}
                      aria-pressed={on}
                      aria-disabled={locked || isTaken || undefined}
                      aria-label={`${locked ? m.sentTag : isTaken ? named(m.splitTheirs) : m.choose} ${i + 1}`}
                      onClick={() => toggle(p.id)}
                    >
                      <span>{locked ? m.sentTag : isTaken ? named(m.splitTheirs) : m.choose}</span>
                      <ChalkDoodle name="heart" size={26} strokeWidth={2.4} grain={false} />
                    </button>
                  )}
                </ChalkBox>
                {/* its number, so they can tell us which one (owner, Dec 18) */}
                <p className={styles.ref}>{p.name}</p>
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
          label={fill(m.openPhoto, { n: String(lightbox + 1) })}
          back={m.back}
          prev={m.prev}
          next={m.next}
          index={lightbox}
          count={shown.length}
          src={photoUrl(shown[lightbox].id, "view")}
          caption={shown[lightbox].name}
          foot={m.notEdited}
          onMove={(d) => setLightbox((lightbox + d + shown.length) % shown.length)}
          onClose={() => setLightbox(null)}
        >
          {picking && (
            <button type="button" className={cn(styles.lbLike, picks.has(shown[lightbox].id) && styles.lbLiked)} aria-pressed={picks.has(shown[lightbox].id)} onClick={() => toggle(shown[lightbox].id)}>
              <ChalkDoodle name="heart" size={28} strokeWidth={3} grain={false} />
              <span>{picks.has(shown[lightbox].id) ? m.chosenTag : taken(shown[lightbox].id) ? named(m.splitTheirs) : m.choose}</span>
            </button>
          )}
          {picking && g.bw && picks.has(shown[lightbox].id) && (
            <button type="button" className={cn(styles.lbLike, styles.lbBw, bw.has(shown[lightbox].id) && styles.lbBwOn)} aria-pressed={bw.has(shown[lightbox].id)} onClick={() => flipBw(shown[lightbox].id)}>
              {bw.has(shown[lightbox].id) && <span aria-hidden="true">✓</span>}
              <span>{m.bwBig}</span>
            </button>
          )}
          {g.originals && (
            <button type="button" className={cn(styles.lbLike, styles.lbSave)} onClick={() => void saveOriginal(shown[lightbox].id)}>
              <ChalkDoodle name="download" size={26} strokeWidth={3} grain={false} />
              <span>{m.origOne}</span>
            </button>
          )}
        </Lightbox>
      )}

      {/* the dialog, the full-screen view and the message sit on <body>, above the site's header */}
      {confirm && (
        <Ask title={m.cfH} text={confirmText} onClose={() => setConfirm(false)}>
          <ChalkButton variant="outline" seed={32} onClick={() => setConfirm(false)}>{m.cfNo}</ChalkButton>
          <ChalkButton variant="solid" seed={33} onClick={() => void send()} disabled={busy}>{payUrl ? fill(m.cfYesPay, { total: formatMoney(bwAdds) }) : m.cfYes}</ChalkButton>
        </Ask>
      )}
      {bwAsk && g.bw && (
        <Ask title={fill(bwOne ? m.bwAskHOne : m.bwAskH, { free: String(g.bw.free), price: formatMoney(g.bw.priceCents) })} text={fill(g.bw.payUrl ? (bwOne ? m.bwAskPPayOne : m.bwAskPPay) : bwOne ? m.bwAskPOne : m.bwAskP, { free: String(g.bw.free), price: formatMoney(g.bw.priceCents) })} onClose={() => setBwAsk(null)}>
          <ChalkButton variant="outline" seed={36} onClick={() => setBwAsk(null)}>{m.bwAskNo}</ChalkButton>
          <ChalkButton variant="solid" seed={37} onClick={() => (saveBw(bwAsk, true), setBwOk(true), setBwAsk(null))}>{m.bwAskYes}</ChalkButton>
        </Ask>
      )}
      {pay && g.payFirst && (
        <Ask
          title={partner?.second ? m.payTwoH : { see: m.paySeeH, send: m.paySendH, save: m.paySaveH }[pay]}
          text={partner?.second ? named(picking ? m.payTwoP : m.payTwoPFull, { amount: formatMoney(g.payFirst.cents) }) : fill(picking ? m.payFirstP : m.payFirstPFull, { amount: formatMoney(g.payFirst.cents) })}
          onClose={() => setPay(null)}
        >
          <ChalkButton variant="outline" seed={38} onClick={() => setPay(null)}>{m.capNo}</ChalkButton>
          {g.payFirst.url && <ChalkButton variant="solid" seed={39} href={g.payFirst.url}>{fill(m.payFirstB, { amount: formatMoney(g.payFirst.cents) })}</ChalkButton>}
        </Ask>
      )}
      {capped && g.extrasUrl && (
        <Ask title={fill(m.capH, { l: String(g.limit) })} text={fill(m.capP, { l: String(g.limit) })} onClose={() => setCapped(false)}>
          <ChalkButton variant="outline" seed={34} onClick={() => setCapped(false)}>{m.capNo}</ChalkButton>
          <ChalkButton variant="solid" seed={35} href={g.extrasUrl}>{m.capBuy}</ChalkButton>
        </Ask>
      )}
      {createPortal(<p className={cn(styles.toast, toast && styles.toastOn, lightbox !== null && styles.toastHigh)} role="status" aria-live="polite">{toast}</p>, document.body)}
    </section>
  );
}

/** A question on top of the page (and of the full-screen photo): tapping outside closes it. */
function Ask({ title, text, onClose, children }: { title: string; text: string; onClose: () => void; children: ReactNode }) {
  return createPortal(
    <div className={styles.dialogBack} role="presentation" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="ask-title" className={styles.dialog} onClick={(e) => e.stopPropagation()}>
        <ChalkBox className={styles.dlg} seed={31} wobble={2.4} strokeWidth={2.4}>
          <h2 id="ask-title" className={cn(styles.boxTitle, "chalk-soft")}>{title}</h2>
          <p>{text}</p>
          <div className={styles.dlgRow}>{children}</div>
        </ChalkBox>
      </div>
    </div>,
    document.body,
  );
}
