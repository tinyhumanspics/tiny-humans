"use client";

import { useState, type ReactNode } from "react";
import { formatLongDate, formatTimeLabel } from "@/lib/booking/dates";
import type { Lead } from "@/lib/leads/types";
import { cn } from "@/lib/cn";
import AdminDialog from "./AdminDialog";
import styles from "./Admin.module.css";

type Send = (fn: () => Promise<Lead>) => void;

/**
 * The emails after the session, sent from a family's card or their gallery (owner, Dec 19): one at a time, the error
 * line, and before the session a "send anyway?" check (owner, Oct 7). `dialog` goes at the end of the box.
 */
export function useAfterSend(lead: Lead, onUpdated: (l: Lead) => void) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [early, setEarly] = useState<{ what: "done" | "gallery"; fn: () => Promise<Lead> } | null>(null);
  const run = async (what: string, fn: () => Promise<Lead>) => {
    setBusy(what);
    setErr(null);
    try {
      onUpdated(await fn());
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(null);
    }
  };
  const sendOrConfirm = (what: "done" | "gallery", fn: () => Promise<Lead>) => (lead.after?.started ? run(what, fn) : setEarly({ what, fn }));
  const id = `after-${lead.reference}`;
  const dialog: ReactNode = early && (
    <AdminDialog labelledBy={`${id}-early-t`} describedBy={`${id}-early-d`} onClose={() => setEarly(null)}>
      <h3 id={`${id}-early-t`} className={cn(styles.h3, "chalk")}>The session hasn&apos;t happened yet</h3>
      <p id={`${id}-early-d`} className={cn(styles.muted, "chalk-soft")}>
        {lead.parentName}&apos;s session is on {formatLongDate(lead.sessionDate)} at {formatTimeLabel(lead.start)}. Send the {early.what === "done" ? "sneak peek" : "gallery and review request"} anyway?
      </p>
      <div className={styles.photoBar}>
        <button type="button" className={styles.smallButton} onClick={() => setEarly(null)}>
          Cancel
        </button>
        <button
          type="button"
          className={styles.smallButton}
          onClick={() => {
            setEarly(null);
            void run(early.what, early.fn);
          }}
        >
          Send anyway
        </button>
      </div>
    </AdminDialog>
  );
  const peek: Send = (fn) => sendOrConfirm("done", fn);
  const gallery: Send = (fn) => sendOrConfirm("gallery", fn);
  return { busy, err, run, sendOrConfirm, peek, gallery, dialog };
}
