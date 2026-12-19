"use client";

import { useEffect, useState, type FormEvent } from "react";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import { changePeople, listPeople, type PeopleList, type PersonSummary } from "@/lib/admin/people-client";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

const day = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));
const first = (name: string) => name.trim().split(/\s+/)[0];
const textBody = (p: PersonSummary, url: string) => `Hi ${first(p.name)}! Here's your link to the Tiny Humans owner area. Choose your password, then sign in with your email: ${url}`;

function stateLine(p: PersonSummary): string {
  if (p.state === "invited") return p.linkExpiresAt ? `Hasn't chosen a password yet · link works until ${day(p.linkExpiresAt)}` : "Hasn't chosen a password yet";
  const seen = p.lastSignInAt ? `Last signed in ${day(p.lastSignInAt)}` : "Can sign in";
  return p.linkExpiresAt ? `${seen} · new link works until ${day(p.linkExpiresAt)}` : seen;
}

/**
 * Settings → People who can sign in (owner, Dec 18: "create a section where I can add some people to have access…
 * so I can add his email and he can log in"). The owner only. They get an email to choose their password; the link
 * can also be copied or texted.
 */
export default function PeoplePanel() {
  const [list, setList] = useState<PeopleList | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  // the newest link, to copy or text (only right after it's made)
  const [link, setLink] = useState<{ person: PersonSummary; url: string; emailed: boolean } | null>(null);

  useEffect(() => {
    listPeople()
      .then(setList)
      .catch((e: Error) => setNote({ kind: "error", text: e.message }));
  }, []);

  const change = async (key: string, body: Parameters<typeof changePeople>[0], done: (l: PeopleList) => string) => {
    setBusy(key);
    setNote(null);
    try {
      const next = await changePeople(body);
      setList(next);
      const person = next.link && next.people.find((p) => p.id === next.link!.id);
      setLink(person && next.link ? { person, url: next.link.url, emailed: next.link.emailed } : null);
      setNote({ kind: "ok", text: done(next) });
      return true;
    } catch (e) {
      setNote({ kind: "error", text: (e as Error).message });
      return false;
    } finally {
      setBusy(null);
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim()) return setNote({ kind: "error", text: "Their name and email, please." });
    const ok = await change("add", { action: "add", name: name.trim(), email: email.trim() }, (l) => (l.link?.emailed ? `${name.trim()} is added. Their link is in their email (${email.trim()}).` : `${name.trim()} is added, but the email didn't go out. Copy the link or text it to them.`));
    if (ok) {
      setName("");
      setEmail("");
    }
  };

  const remove = (p: PersonSummary) => {
    if (!window.confirm(`Remove ${p.name}? They're signed out right away and can't sign in again.`)) return;
    void change(p.id, { action: "remove", id: p.id }, () => `${p.name} is removed.`);
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setNote({ kind: "ok", text: "Link copied. It works once, for 7 days." });
    } catch {
      setNote({ kind: "error", text: `Couldn't copy. Their link: ${url}` });
    }
  };

  if (!list) return note ? <p className={cn(styles.error, "chalk-soft")} role="alert">{note.text}</p> : <p className={cn(styles.muted, "chalk-soft")}>Loading…</p>;
  if (!list.ready) return <p className={cn(styles.muted, "chalk-soft")}>Adding people needs a one-time database update (migration 0072). It runs with the next deploy.</p>;

  return (
    <>
      <p className={cn(styles.muted, "chalk-soft")}>
        Add someone who helps you, like an editor. They get an email to choose their password, then sign in here with their email. They see Families
        only: Requests, Leads, Galleries (the families they edit) and Shoots, with each family&apos;s gallery (download their picks, deliver, the gallery emails). Not the dashboard, To do,
        prices, availability or website settings. To give them a family to edit, open its card and choose them under Who edits their photos.
      </p>
      {list.people.length > 0 && (
        <ul className={styles.deviceList} aria-label="People who can sign in">
          {list.people.map((p) => (
            <li key={p.id} className={styles.personRow}>
              <div>
                <p className={styles.deviceName}>{p.name}</p>
                <p className={cn(styles.hintSmall, "chalk-soft")}>
                  {p.email} · {stateLine(p)}
                </p>
              </div>
              <div className={styles.personActions}>
                <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={() => void change(p.id, { action: "link", id: p.id }, (l) => (l.link?.emailed ? `New link emailed to ${p.email}. The old one stops working.` : "New link made, but the email didn't go out. Copy it or text it."))} disabled={busy !== null}>
                  {busy === p.id ? "Working…" : p.state === "invited" ? "Send a new link" : "New password link"}
                </button>
                <button type="button" className={cn(styles.linkButton, "chalk-soft")} onClick={() => remove(p)} disabled={busy !== null}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {note && (
        <p className={cn(note.kind === "ok" ? styles.ok : styles.error, "chalk-soft")} role={note.kind === "error" ? "alert" : "status"}>
          {note.text}
        </p>
      )}
      {link && (
        <p className={styles.contactActions}>
          <button type="button" className={styles.smallButton} onClick={() => void copy(link.url)}>
            Copy {first(link.person.name)}&apos;s link
          </button>
          <a className={styles.smallButton} href={`sms:?&body=${encodeURIComponent(textBody(link.person, link.url))}`}>
            Text it
          </a>
        </p>
      )}
      <form onSubmit={add} className={styles.loginForm} noValidate aria-label="Add someone">
        <label htmlFor="people-name" className={cn(styles.label, "chalk-soft")}>
          Their name
        </label>
        <input id="people-name" className={styles.input} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        <label htmlFor="people-email" className={cn(styles.label, "chalk-soft")}>
          Their email
        </label>
        <input id="people-email" className={styles.input} type="email" inputMode="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
        <div className={styles.signInActions}>
          <ChalkButton type="submit" variant="solid" disabled={busy !== null} seed={973}>
            {busy === "add" ? "Adding…" : "Add and email their link"}
          </ChalkButton>
        </div>
      </form>
    </>
  );
}
