"use client";

import { useState, type ReactNode } from "react";
import type { AdminApi } from "@/lib/admin/client";
import type { DueReservationRow } from "@/lib/due-date/types";
import type { Lead } from "@/lib/leads/types";
import { formatMoney } from "@/lib/pricing/engine";
import { cn } from "@/lib/cn";
import AdminDialog from "./AdminDialog";
import { smsHref, telHref } from "./contact-links";
import styles from "./Admin.module.css";

/** Families missing the deposit, and one button to email them a reminder (owner, Nov 11): Leads → Not paid, and Due dates. */

const when = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/New_York" }).format(new Date(iso)) : "");
const errText = (e: unknown) => (e instanceof Error ? e.message : "Couldn't send it. Please try again.");

export const NOT_PAID_INTRO =
  "Families whose time is held while they pay their deposit. They're the ones your dashboard counts as “waiting for the deposit” (it shows one month at a time). When the hold runs out they move to Cancelled, where you can hold their time again.";

/**
 * The reminder button (owner, Nov 11: "change the pill so I can see it was sent"): "Email deposit reminder" until one
 * is sent, then a "✓ Deposit reminder sent" pill with how many and when, and "Send again" for a deliberate resend.
 */
function ReminderControls({ name, sent, failed, busy, onSend, before, after }: { name: string; sent: { count: number; at: string | null } | null; failed: string | null; busy: boolean; onSend: () => void; before?: ReactNode; after?: ReactNode }) {
  return (
    <>
      <p className={styles.contactActions}>
        {before}
        {sent ? (
          <>
            <span className={cn(styles.statusPill, styles.reminderSent)} role="status">✓ Deposit reminder sent</span>
            <button type="button" className={styles.smallButton} disabled={busy} onClick={onSend} aria-label={`Send the deposit reminder again to ${name}`}>
              {busy ? "Sending…" : "Send again"}
            </button>
          </>
        ) : (
          <button type="button" className={styles.smallButton} disabled={busy} onClick={onSend} aria-label={`Email deposit reminder to ${name}`}>
            {busy ? "Sending…" : "Email deposit reminder"}
          </button>
        )}
        {after}
      </p>
      {sent && <p className={cn(styles.hintSmall, "chalk-soft")}>{sent.count > 1 ? `Sent ${sent.count} times` : "Sent once"}{sent.at ? ` · last ${when(sent.at)}` : ""}</p>}
      {!sent && failed && <p className={cn(styles.error, "chalk-soft")}>The last reminder didn&apos;t send ({failed}). Try again.</p>}
    </>
  );
}

/** What the screen shows as sent: the saved reminders, plus one sent from here just now (shown even before the list reloads). */
function sentState(saved: { count: number; at: string | null } | null, sentNow: string | null) {
  if (!sentNow) return saved;
  const at = saved?.at && saved.at > sentNow ? saved.at : sentNow;
  return { count: Math.max(saved?.count ?? 0, 1), at };
}

/** On a booking's card in Not paid: until when their time is held, and the reminder button. */
export function DepositReminder({ lead, api, onSent, onDelete }: { lead: Lead; api: AdminApi; onSent: () => void; onDelete: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sentNow, setSentNow] = useState<string | null>(null);
  const d = lead.deposit;
  if (!d) return null;
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.depositLink(lead.reference, true);
      setSentNow(new Date().toISOString());
      onSent();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const last = d.linkEmail;
  const saved = last && last.status !== "failed" ? { count: d.reminders, at: last.at } : null;
  return (
    <div className={styles.reminderBox}>
      <p className={cn(styles.leadLine, "chalk-soft")}>Waiting for the {formatMoney(d.amountCents)} deposit: their time is held until {when(d.holdUntil)}.</p>
      <p className={cn(styles.hintSmall, "chalk-soft")}>The reminder emails them the link to pay.</p>
      <ReminderControls
        name={lead.parentName}
        sent={sentState(saved, sentNow)}
        failed={last?.status === "failed" ? (last.error ?? "error") : null}
        busy={busy}
        onSend={send}
        after={<button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={onDelete} aria-label={`Delete ${lead.parentName}`}>Delete</button>}
      />
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
    </div>
  );
}

const DUE_WHY: Partial<Record<DueReservationRow["depositStatus"], string>> = {
  pending: "Still on the payment page (it stays open for a day).",
  expired: "The payment page ran out before they paid.",
  unpaid: "Reserved while Stripe was down: the deposit isn't paid yet.",
};

/** Due dates → a "Not born yet" reservation whose deposit isn't paid: the reminder, Call / Text, and Delete (tests). */
export function DueDepositReminder({ row, api, onChanged }: { row: DueReservationRow; api: AdminApi; onChanged: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [sentNow, setSentNow] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState<string | null>(null);
  const amount = formatMoney(row.depositCents);
  const doDelete = async () => {
    setDeleting(true);
    setDeleteErr(null);
    try {
      await api.deleteDueDate(row.id);
      setConfirmDelete(false);
      onChanged();
    } catch (e) {
      setDeleteErr(errText(e));
    } finally {
      setDeleting(false);
    }
  };
  const send = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api.remindDueDeposit(row.id);
      setSentNow(new Date().toISOString());
      onChanged();
    } catch (e) {
      setErr(errText(e));
    } finally {
      setBusy(false);
    }
  };
  const r = row.depositMissing?.reminders;
  return (
    <div className={styles.reminderBox}>
      <p className={cn(styles.leadLine, "chalk-soft")}>{DUE_WHY[row.depositStatus]}</p>
      <p className={cn(styles.hintSmall, "chalk-soft")}>The reminder emails them a link to pay the {amount} deposit (open for a day) and keeps their reservation and price.</p>
      <ReminderControls
        name={row.parentName}
        sent={sentState(r ? { count: r.count, at: r.lastAt } : null, sentNow)}
        failed={null}
        busy={busy}
        onSend={send}
        before={
          <>
            <a className={styles.smallButton} href={telHref(row.phone)} aria-label={`Call ${row.parentName}`}>Call</a>
            <a className={styles.smallButton} href={smsHref(row.phone, "")} aria-label={`Text ${row.parentName}`}>Text</a>
          </>
        }
        after={<button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={() => setConfirmDelete(true)} aria-label={`Delete ${row.parentName}`}>Delete</button>}
      />
      {err && <p className={cn(styles.error, "chalk-soft")} role="alert">{err}</p>}
      {confirmDelete && (
        <AdminDialog labelledBy={`due-del-t-${row.id}`} describedBy={`due-del-d-${row.id}`} onClose={() => setConfirmDelete(false)} busy={deleting}>
          <h3 id={`due-del-t-${row.id}`} className={cn(styles.h3, "chalk")}>Delete this reservation permanently?</h3>
          <p id={`due-del-d-${row.id}`} className={cn(styles.muted, "chalk-soft")}>
            {row.parentName} ({row.reference}) is removed from Due dates. This can&apos;t be undone and no email is sent.
            {row.depositStatus === "pending" ? " Its Stripe payment page is closed first, so it can't be paid anymore." : ""}
          </p>
          {deleteErr && <p className={cn(styles.error, "chalk-soft")} role="alert">{deleteErr}</p>}
          <div className={styles.photoBar}>
            <button type="button" className={styles.smallButton} onClick={() => setConfirmDelete(false)} disabled={deleting}>Cancel</button>
            <button type="button" className={cn(styles.smallButton, styles.deleteBtn)} onClick={doDelete} disabled={deleting}>{deleting ? "Deleting…" : "Delete Permanently"}</button>
          </div>
        </AdminDialog>
      )}
    </div>
  );
}
