"use client";

import { useState } from "react";
import { BACKDROPS, offeredOnly } from "@/config/backdrops";
import BackdropPicker from "@/features/booking/backdrops/BackdropPicker";
import type { AdminApi } from "@/lib/admin/client";
import { backdropName } from "@/lib/booking/backdrop-names";
import type { Lead } from "@/lib/leads/types";
import { cn } from "@/lib/cn";
import styles from "./Admin.module.css";

const day = (iso: string) => new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }).format(new Date(iso));

/**
 * The family's backdrops, first in the lead's Info tab (owner, Dec 27: some families text them instead of picking on
 * their page): what's chosen, and the same swatches the family sees to pick them here, as many as the bundle gets.
 * Works after the family's page closes, the day before the session. Nothing is sent to them.
 */
export default function LeadBackdrops({ lead, api, onUpdated }: { lead: Lead; api: AdminApi; onUpdated: (l: Lead) => void }) {
  const allowed = lead.backdropsAllowed ?? 0;
  const saved = lead.backdrops?.picks ?? [];
  // null = not choosing
  const [picks, setPicks] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  if (!allowed && !saved.length) return null;

  const title = allowed > 1 ? "Backdrops" : "Backdrop";
  const chosen = BACKDROPS.filter((b) => saved.includes(b.id));
  const from = !lead.backdrops || !saved.length ? null : lead.backdrops.source === "family" ? `Picked by the family ${day(lead.backdrops.at)}` : lead.backdrops.source === "admin" ? `Picked for them ${day(lead.backdrops.at)}` : "Picked when they booked";
  const line = [saved.length < allowed && saved.length ? `${saved.length} of ${allowed} chosen` : null, from].filter(Boolean).join(" · ");

  const save = async () => {
    if (!picks) return;
    setBusy(true);
    setNote(null);
    try {
      const updated = await api.saveBackdrops(lead.reference, picks);
      onUpdated(updated);
      setPicks(null);
      setNote({ ok: true, text: updated.calendarLinked ? "Saved. It's in your calendar and their shoot folder too." : "Saved. It's in their shoot folder too." });
    } catch (e) {
      setNote({ ok: false, text: e instanceof Error ? e.message : "Couldn't save. Please try again." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.leadBackdrops} role="group" aria-label={title}>
      <div className={styles.leadBackdropsHead}>
        <p className={cn(styles.h3, "chalk-soft")}>{title}</p>
        {allowed > 0 && lead.status !== "cancelled" && (
          <button type="button" className={cn(styles.smallButton, !saved.length && !picks && styles.smallButtonOn)} aria-expanded={picks !== null} disabled={busy}
            onClick={() => (setNote(null), setPicks(picks ? null : offeredOnly(saved)))}>
            {picks ? "Cancel" : saved.length ? "Change" : allowed > 1 ? "Choose backdrops" : "Choose backdrop"}
          </button>
        )}
      </div>
      {picks ? (
        <>
          <p className={cn(styles.hintSmall, "chalk-soft")}>{allowed > 1 ? `Tap up to ${allowed}, one per look.` : "Tap the one they want."} Nothing is sent to them.</p>
          <BackdropPicker max={allowed} value={picks} onChange={setPicks} label="Pick for them" />
          <div className={styles.leadBackdropsSave}>
            <button type="button" className={cn(styles.smallButton, styles.smallButtonOn)} disabled={busy || picks.join() === saved.join()} onClick={() => void save()}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </>
      ) : (
        <>
          {chosen.length ? (
            <ul className={styles.leadBackdropsList}>
              {chosen.map((b) => (
                <li key={b.id}>
                  <i style={{ background: b.color }} aria-hidden="true" />
                  <span className="chalk-soft">{backdropName(b.id)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className={cn(styles.hintSmall, "chalk-soft")}>Not chosen yet{allowed > 1 ? ` (they get ${allowed})` : ""}. If they text it to you, pick it here.</p>
          )}
          {line && <p className={cn(styles.hintSmall, "chalk-soft")}>{line}</p>}
        </>
      )}
      {note && (
        <p className={cn(note.ok ? styles.ok : styles.error, "chalk-soft")} role={note.ok ? "status" : "alert"}>
          {note.text}
        </p>
      )}
    </div>
  );
}
