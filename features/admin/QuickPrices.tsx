"use client";

import { useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import type { AdminBundle } from "@/lib/pricing/types";
import ChalkButton from "@/components/ui/ChalkButton/ChalkButton";
import styles from "./Admin.module.css";
import { cn } from "@/lib/cn";

type Row = { price: string; minutes: string; photos: string };
const rowOf = (b: AdminBundle): Row => ({ price: String(b.price), minutes: String(b.durationMinutes), photos: b.photos ?? "" });

/**
 * "Quick changes" (owner, Nov 28): every bundle's price, session length and photos side by side; change one, two or
 * all of them and save once. A running % offer follows the new price (the server keeps it the same percent).
 */
export default function QuickPrices({ api, bundles, onSaved }: { api: AdminApi; bundles: AdminBundle[]; onSaved: (bundles: AdminBundle[], text: string) => void }) {
  const [rows, setRows] = useState<Record<string, Row>>(() => Object.fromEntries(bundles.map((b) => [b.id, rowOf(b)])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const changed = bundles.filter((b) => {
    const r = rows[b.id] ?? rowOf(b);
    const was = rowOf(b);
    return r.price.trim() !== was.price || r.minutes.trim() !== was.minutes || r.photos.trim() !== was.photos;
  });
  const set = (id: string, key: keyof Row, value: string) => setRows((all) => ({ ...all, [id]: { ...(all[id] ?? { price: "", minutes: "", photos: "" }), [key]: value } }));

  const save = async () => {
    const bad = changed.find((b) => !(Number(rows[b.id].price) >= 0) || rows[b.id].price.trim() === "" || !(Number(rows[b.id].minutes) >= 15));
    if (bad) return setError(`Check ${bad.name}: a price, and a session of at least 15 minutes.`);
    setBusy(true);
    setError(null);
    try {
      const out = await api.saveQuickPrices(changed.map((b) => ({ id: b.id, price: Number(rows[b.id].price), durationMinutes: Math.round(Number(rows[b.id].minutes)), photos: rows[b.id].photos.trim() || null })));
      setRows(Object.fromEntries(out.bundles.map((b) => [b.id, rowOf(b)])));
      onSaved(out.bundles, out.count === 1 ? "1 bundle saved." : `${out.count} bundles saved.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save the changes. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.offerBox}>
      <h3 className={cn(styles.leadName, "chalk-soft")}>Quick changes</h3>
      <p className={cn(styles.hintSmall, "chalk-soft")}>Change the price, session length or photos of one or more bundles, then save once. A running % offer stays the same % of the new price.</p>
      {bundles.map((b) => {
        const r = rows[b.id] ?? rowOf(b);
        return (
          <fieldset key={b.id} className={styles.editorGrid} aria-label={b.name}>
            <legend className={cn(styles.label, "chalk-soft")}>{b.name}</legend>
            <label className={cn(styles.label, "chalk-soft")}>Price ($)<input className={styles.input} type="number" inputMode="decimal" min={0} step="0.01" value={r.price} onChange={(e) => set(b.id, "price", e.target.value)} /></label>
            <label className={cn(styles.label, "chalk-soft")}>Session (minutes)<input className={styles.input} type="number" inputMode="numeric" min={15} max={480} step={15} value={r.minutes} onChange={(e) => set(b.id, "minutes", e.target.value)} /></label>
            <label className={cn(styles.label, "chalk-soft")}>Edited photos<input className={styles.input} maxLength={20} value={r.photos} onChange={(e) => set(b.id, "photos", e.target.value)} /></label>
          </fieldset>
        );
      })}
      {error && <p className={cn(styles.error, "chalk-soft")} role="alert">{error}</p>}
      <ChalkButton variant="solid" onClick={save} disabled={busy || changed.length === 0} seed={931}>
        {busy ? "Saving…" : changed.length > 1 ? `Save changes (${changed.length} bundles)` : "Save changes"}
      </ChalkButton>
    </div>
  );
}
