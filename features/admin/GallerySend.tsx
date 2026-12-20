"use client";

import { useState } from "react";
import { cn } from "@/lib/cn";
import AdminDialog from "./AdminDialog";
import { smsHref } from "./contact-links";
import styles from "./Admin.module.css";

/**
 * One thing the owner can send a family from their gallery screen (owner, Dec 20: one Send button). `ready`: due now
 * (it counts in "2 ready" and is picked first); `blocked`: why it can't go yet. `email`: true/false = can email them
 * (on/off to start), "only" = always by email, null = no email (a text). `text`: what Messages opens with. `act`: the
 * button runs the send (onSend); false for a text only, where the button opens Messages.
 */
export type SendItem = {
  id: string;
  label: string;
  status: string;
  ready: boolean;
  blocked: string | null;
  email: boolean | "only" | null;
  text: string | null;
  copy?: { label: string; value: string; ok: string } | null;
  /** The send only emails (their gallery link): without Email, the button is "Text them". */
  emailOnly?: boolean;
  /** Their language, for an email the owner can send in English or Spanish ("Send the gallery email again"). */
  language?: boolean;
  will: (how: { email: boolean; text: boolean }) => (string | false | null | undefined)[];
  button: (how: { email: boolean; text: boolean }) => string;
  act: boolean;
};

/** The yellow button on top of their gallery screen: "Send to Ana · 1 ready". Nothing to send: a dashed line says why. */
export function SendButton({ first, items, idle, busy, onOpen }: { first: string; items: SendItem[]; idle: string; busy: boolean; onOpen: () => void }) {
  const ready = items.filter((i) => i.ready && !i.blocked).length;
  if (!items.length) return <p className={cn(styles.sendIdle, "chalk-soft")}>{idle}</p>;
  return (
    <button type="button" className={styles.sendButton} data-ready={ready > 0 || undefined} disabled={busy} onClick={onOpen}>
      {busy ? "Sending…" : `Send to ${first}`}
      {ready > 0 && !busy && <span className={styles.sendCount}> · {ready} ready</span>}
    </button>
  );
}

/** What are you sending? How? Then the one button that does all of it (it says what it will do first). */
export function SendSheet({ id, first, phone, locale, items, busy, onClose, onSend, onCopy }: { id: string; first: string; phone: string; locale: "en" | "es"; items: SendItem[]; busy: boolean; onClose: () => void; onSend: (id: string, how: { email: boolean; text: boolean; locale: "en" | "es" }) => void; onCopy: (value: string, ok: string) => void }) {
  const start = items.find((i) => i.ready && !i.blocked) ?? items.find((i) => !i.blocked) ?? items[0];
  const [pick, setPick] = useState(start?.id ?? "");
  const item = items.find((i) => i.id === pick) ?? start;
  // a text-only item, or their gallery link (a text unless the owner picks Email), starts on Text
  const startHow = (i: SendItem | undefined) => ({ email: i?.email === "only" || i?.email === true, text: Boolean(i?.text && (i.email === null || i.emailOnly)) });
  const [how, setHow] = useState(() => startHow(start));
  const [lang, setLang] = useState<"en" | "es">(locale);
  const choose = (i: SendItem) => {
    setPick(i.id);
    setHow(startHow(i));
  };
  const textOnly = Boolean(item && item.text && how.text && !how.email && (!item.act || item.emailOnly));
  const lines = item ? item.will(how).filter((l): l is string => Boolean(l)) : [];
  return (
    <AdminDialog labelledBy={`${id}-send-t`} role="dialog" busy={busy} onClose={onClose}>
      <h3 id={`${id}-send-t`} className={cn(styles.h3, "chalk")}>Send to {first}</h3>
      <fieldset className={styles.reopenGroup}>
        <legend className={cn(styles.label, "chalk-soft")}>What are you sending?</legend>
        {items.map((i) => (
          <label key={i.id} className={styles.sendOption} data-off={i.blocked ? "" : undefined}>
            <input type="radio" name={`${id}-send`} checked={pick === i.id} disabled={Boolean(i.blocked)} onChange={() => choose(i)} />
            <span className={styles.sendOptionText}>
              <span className="chalk-soft">{i.label}</span>
              <span className={cn(styles.hintSmall, "chalk-soft")}>{i.blocked ?? i.status}</span>
            </span>
            {i.ready && !i.blocked && <span className={styles.sendChip}>Ready</span>}
          </label>
        ))}
      </fieldset>
      {item && !item.blocked && (
        <>
          {(item.email !== null || (item.text && item.act)) && (
            <fieldset className={styles.reopenGroup}>
              <legend className={cn(styles.label, "chalk-soft")}>How?</legend>
              <div className={styles.sendHow}>
                {item.email !== null && (
                  <label className={styles.toggle}>
                    <input type="checkbox" checked={how.email} disabled={item.email === "only"} onChange={(e) => setHow({ ...how, email: e.target.checked })} />
                    <span className="chalk-soft">Email</span>
                  </label>
                )}
                {item.text && (
                  <label className={styles.toggle}>
                    <input type="checkbox" checked={how.text} onChange={(e) => setHow({ ...how, text: e.target.checked })} />
                    <span className="chalk-soft">{item.act && item.email !== null ? "Text too" : "Text"}</span>
                  </label>
                )}
              </div>
              {item.language && how.email ? (
                <div className={styles.sendHow}>
                  <label className={styles.toggle}>
                    <input type="radio" name={`${id}-lang`} checked={lang === "en"} onChange={() => setLang("en")} />
                    <span className="chalk-soft">English</span>
                  </label>
                  <label className={styles.toggle}>
                    <input type="radio" name={`${id}-lang`} checked={lang === "es"} onChange={() => setLang("es")} />
                    <span className="chalk-soft">Spanish</span>
                  </label>
                </div>
              ) : (
                <p className={cn(styles.hintSmall, "chalk-soft")}>They read it in {locale === "es" ? "Spanish" : "English"}.</p>
              )}
            </fieldset>
          )}
          {lines.length > 0 && (
            <>
              <p className={cn(styles.label, "chalk-soft")}>This will:</p>
              <ul className={styles.sendWill}>
                {lines.map((l) => (
                  <li key={l} className="chalk-soft">{l}</li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      <div className={styles.photoBar}>
        <button type="button" className={styles.smallButton} disabled={busy} onClick={onClose}>
          Cancel
        </button>
        {item?.copy && !item.blocked && (
          <button type="button" className={styles.smallButton} onClick={() => onCopy(item.copy!.value, item.copy!.ok)}>
            {item.copy.label}
          </button>
        )}
        {item && !item.blocked && textOnly && (
          <a className={cn(styles.smallButton, styles.primarySmall)} href={smsHref(phone, item.text!)} onClick={onClose}>
            Text {first}
          </a>
        )}
        {item && !item.blocked && !textOnly && item.act && (
          <button type="button" className={cn(styles.smallButton, styles.primarySmall)} disabled={busy || (item.emailOnly && !how.email)} onClick={() => onSend(item.id, { ...how, locale: lang })}>
            {item.button(how)}
          </button>
        )}
      </div>
    </AdminDialog>
  );
}
