"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import { listPeople, type PersonSummary } from "@/lib/admin/people-client";
import { cn } from "@/lib/cn";
import type { Lead } from "@/lib/leads/types";
import styles from "./Admin.module.css";

export const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

/**
 * "Who edits their photos" on a family's card (owner, Dec 18): him, or someone he added in Settings → People, who
 * then sees the family under To edit and gets an email. Owner only (the server refuses anyone else).
 */
export default function EditorPicker({ lead, api, onSaved }: { lead: Lead; api: AdminApi; onSaved: (lead: Lead) => void }) {
  const [people, setPeople] = useState<PersonSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => {
    listPeople()
      .then((l) => setPeople(l.people))
      .catch(() => setPeople([]));
  }, []);
  if (people === null) return null;
  if (people.length === 0 && !lead.editor) {
    return (
      <p className={cn(styles.hintSmall, "chalk-soft")}>
        Who edits their photos: you. To give them to someone, add them in <Link href="/admin/settings">Settings → People</Link>.
      </p>
    );
  }
  const choose = async (personId: string) => {
    setBusy(true);
    setNote(null);
    try {
      const { lead: saved, emailed } = await api.assignEditor(lead.reference, personId || null);
      onSaved(saved);
      const name = saved.editor && firstOf(saved.editor.name);
      setNote({
        ok: true,
        text: !name ? "You edit their photos." : emailed ? `${name} edits their photos: they got an email and see them under To edit.` : `${name} edits their photos and sees them under To edit (the email didn't go out).`,
      });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  };
  const id = `editor-${lead.reference}`;
  return (
    <div className={styles.editorPick}>
      <label htmlFor={id} className={cn(styles.label, "chalk-soft")}>
        Who edits their photos
      </label>
      <select id={id} className={styles.input} value={lead.editor?.id ?? ""} disabled={busy} onChange={(e) => void choose(e.target.value)}>
        <option value="">You</option>
        {people.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
            {p.state === "invited" ? " (hasn't joined yet)" : ""}
          </option>
        ))}
      </select>
      {note && (
        <p className={cn(note.ok ? styles.ok : styles.error, "chalk-soft")} role={note.ok ? "status" : "alert"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
