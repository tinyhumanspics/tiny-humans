"use client";

import { useCallback, useEffect, useState } from "react";
import type { AdminApi } from "@/lib/admin/client";
import { isWholeMonth } from "@/lib/admin/dashboard-period";
import type { Dashboard } from "@/lib/admin/dashboard-types";
import type { SlotCount } from "@/lib/admin/slots";
import { periodWords, plural, shortDate } from "./DashboardInsights";
import admin from "./Admin.module.css";
import styles from "./Dashboard.module.css";
import { cn } from "@/lib/cn";

/** "2-hour", "90-minute" */
const length = (minutes: number) => (minutes % 60 ? `${minutes}-minute` : `${minutes / 60}-hour`);

/** Where the open slots are: each day of a month ("Sat, Dec 26 (4)"), or each month of longer dates ("January (40)"). */
function openList(count: SlotCount, months: boolean): string {
  if (!months) return count.openDays.map((d) => `${shortDate(d.date, { weekday: "short", month: "short", day: "numeric" })} (${d.left})`).join(" · ");
  const byMonth = new Map<string, number>();
  for (const d of count.openDays) byMonth.set(d.date.slice(0, 7), (byMonth.get(d.date.slice(0, 7)) ?? 0) + d.left);
  return [...byMonth].map(([m, n]) => `${shortDate(`${m}-01`, { month: "long" })} (${n})`).join(" · ");
}

/**
 * Slots left in the picked month or dates (owner, Dec 12: to decide whether to push the ads): how many shoots still
 * fit, how many are pending and how many are booked.
 */
export default function SlotsLeft({ api, data }: { api: AdminApi; data: Dashboard }) {
  const [count, setCount] = useState<SlotCount | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { from, to } = data.period;
  const load = useCallback(() => {
    api
      .slots({ from, to })
      .then(setCount)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : "Couldn't read your calendar. Please try again."));
  }, [api, from, to]);
  useEffect(load, [load]);

  const { isThisMonth, name } = periodWords(data);
  const pending = count ? count.waiting + count.deposit : 0;
  const total = count ? count.booked + pending + count.left : 0;
  const parts = count ? [{ key: "booked", n: count.booked, label: "booked" }, { key: "pending", n: pending, label: "pending" }, { key: "left", n: count.left, label: "left" }] : [];
  const tile = (key: string, n: number, label: string, sub: string) => (
    <div className={cn(admin.stat, styles.slotTile)}>
      <span className={cn(admin.statNum, "chalk")}>{n}</span>
      <span className={cn(styles.slotLabel, "chalk-soft")}>
        <span className={cn(styles.slotKey, styles[key])} aria-hidden="true" />
        {label}
      </span>
      <span className={cn(styles.statSub, "chalk-soft")}>{sub}</span>
    </div>
  );
  return (
    <section aria-labelledby="dash-slots" aria-busy={!count && !error}>
      <h3 id="dash-slots" className={cn(styles.groupTitle, "chalk")}>{isThisMonth ? "Slots this month" : `Slots for ${name}`}</h3>
      {error ? (
        <>
          <p className={admin.error} role="alert">{error}</p>
          <button type="button" className={admin.smallButton} onClick={() => { setError(null); load(); }}>Try again</button>
        </>
      ) : !count ? (
        <p className={cn(admin.hintSmall, "chalk-soft")}>Counting your open times…</p>
      ) : (
        <>
          <p className={cn(admin.hintSmall, "chalk-soft")}>
            {plural(total, "slot")}: {parts.map((p) => `${p.n} ${p.label}`).join(", ")}.
          </p>
          {total > 0 && (
            <div className={styles.slotBar} aria-hidden="true">
              {parts.filter((p) => p.n > 0).map((p) => (
                <span key={p.key} className={styles[p.key]} style={{ flexGrow: p.n }} title={`${p.n} ${p.label}`} />
              ))}
            </div>
          )}
          <div className={cn(admin.stats, styles.periodStats)}>
            {tile("left", count.left, count.left === 1 ? "Slot left" : "Slots left", count.left ? "Families can still book these" : "Nothing open for families to book")}
            {tile("pending", pending, "Pending", [count.waiting && `${count.waiting} waiting for you`, count.deposit && `${count.deposit} waiting for the deposit`].filter(Boolean).join(" · ") || "Nobody waiting")}
            {tile("booked", count.booked, "Booked", "Shoots on your calendar")}
          </div>
          {count.left > 0 && <p className={cn(admin.hintSmall, "chalk-soft")}>Still open: {openList(count, !isWholeMonth(data.period) && from.slice(0, 7) !== to.slice(0, 7))}.</p>}
          {count.due > 0 && <p className={cn(admin.hintSmall, "chalk-soft")}>Keep room for {plural(count.due, "more family", "more families")}: reserved, baby due then, no day picked yet.</p>}
          <p className={cn(admin.hintSmall, "chalk-soft")}>
            One slot = one {length(count.shootMinutes)} shoot with {count.gapMinutes} minutes free around it, at the times your booking page offers today.
          </p>
        </>
      )}
    </section>
  );
}
